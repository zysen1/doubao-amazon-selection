import { ResultSchema } from '@modelcontextprotocol/sdk/types.js'

// A submission receipt is not a report. Only the host can establish which
// artifacts belong to the current workbench and grant access to file contents.
const maxBytes = 2 * 1024 * 1024
const isObject = (value) => value != null && typeof value === 'object' && !Array.isArray(value)
const unsupported = () =>
  Object.assign(Error('当前豆包没有开放这份报告的读取权限，请在对话查看或导入报告文件。'), {
    code: 'UNSUPPORTED',
  })

function context(app) {
  return app?.getHostContext?.()?._meta?.['doubao/context']
}

export function canReadReport(host, conversationId) {
  return (
    typeof conversationId === 'string' &&
    /^[^\s\x00-\x1f\x7f]{1,512}$/u.test(conversationId) &&
    supportsReport(host)
  )
}
export function supportsReport(host) {
  const caps = host?.caps
  return (
    isObject(caps?.experimental?.['doubao/workbench']?.listArtifacts) &&
    isObject(caps?.serverResources) &&
    typeof host.app?.request === 'function' &&
    typeof host.app?.readServerResource === 'function'
  )
}

// The app never fetches a download URL. Only pass the exact host-provided
// resource URI to resources/read. Reject remote files and path normalization.
function validResource(uri, filename, artifactId) {
  if (typeof uri !== 'string' || uri.length > 4096 || /[\x00-\x20\x7f\\?#]/.test(uri)) return false
  if (!/^(?:file:\/\/\/(?!\/)|(?:artifact|resource):\/\/)/.test(uri)) return false
  let decoded, parsed
  try {
    decoded = decodeURIComponent(uri)
    parsed = new URL(uri)
  } catch {
    return false
  }
  if (parsed.username || parsed.password || parsed.port || (parsed.protocol === 'file:' && parsed.host))
    return false
  if (/%(?:25|2f|5c)/i.test(uri) || /[\x00-\x1f\x7f\\?#]|(?:^|\/)\.{1,2}(?:\/|$)/.test(decoded)) return false
  const leaf = decoded.split('/').at(-1)
  return leaf === filename || (parsed.protocol !== 'file:' && leaf === artifactId)
}

function isJsonType(mime) {
  return (
    mime == null ||
    (typeof mime === 'string' &&
      /^(?:application\/(?:json|octet-stream)|text\/(?:plain|json))(?:;|$)/i.test(mime.trim()))
  )
}

function reportText(result, uri) {
  const rows = result?.contents
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.uri !== uri || !isJsonType(rows[0].mimeType))
    throw Error('豆包返回的文件与本次调研不一致，未导入。')
  const { text, blob } = rows[0]
  try {
    let body = text
    if (typeof blob === 'string' && text === undefined && blob.length <= 4 * Math.ceil(maxBytes / 3)) {
      const bytes = Uint8Array.from(atob(blob), (c) => c.charCodeAt(0))
      body = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } else if (blob !== undefined) {
      throw Error()
    }
    if (
      typeof body !== 'string' ||
      body.length > maxBytes ||
      new TextEncoder().encode(body).length > maxBytes
    )
      throw Error()
    body = body.replace(/^\uFEFF/, '')
    if (!isObject(JSON.parse(body))) throw Error()
    return body
  } catch {
    throw Error('报告不是完整的 JSON 对象或超过 2 MB，请查看原对话。')
  }
}

export async function readReport(host, { conversationId, filename, signal } = {}) {
  signal?.throwIfAborted()
  if (!canReadReport(host, conversationId)) throw unsupported()
  if (typeof filename !== 'string' || !/^[\p{L}\p{N}_-]{1,160}\.json$/u.test(filename))
    throw Error('请使用本次调研生成的 JSON 文件名。')
  const { app } = host
  // Snapshot primitive fields. A host may update the context object in place.
  const { epoch, pluginId, binding } = context(app) ?? {}
  const instance = binding?.instanceRef
  const options = { signal, timeout: 10000 }
  function guard() {
    signal?.throwIfAborted()
    const now = context(app)
    if (
      !canReadReport(host, conversationId) ||
      epoch !== now?.epoch ||
      pluginId !== now?.pluginId ||
      instance !== now?.binding?.instanceRef ||
      (now?.access?.plugin && now.access.plugin !== 'enabled')
    )
      throw unsupported()
  }
  const call = async (request) => {
    guard()
    let response
    try {
      response = await request()
    } catch (e) {
      signal?.throwIfAborted()
      if (e?.name === 'AbortError') throw e
      if (
        [-32601, 401, 403, 'UNSUPPORTED', 'PERMISSION_DENIED'].includes(e?.code) ||
        [401, 403].includes(e?.status) ||
        e?.name === 'NotAllowedError' ||
        /权限|不支持|未授权|unauthori[sz]ed|forbidden|not (?:supported|allowed)|permission denied/i.test(
          e?.message,
        )
      )
        throw unsupported()
      // Never surface resource URLs, tokens or host diagnostics in a message.
      throw Error('暂时无法读取本次调研，请稍后重试或在豆包会话查看。')
    }
    guard()
    return response
  }

  const params = { session_id: conversationId, limit: 20 }
  const cursors = new Set()
  let match
  while (true) {
    const page = await call(() =>
      app.request(
        {
          method: 'doubao/listWorkbenchArtifacts',
          params: { ...params },
        },
        ResultSchema,
        options,
      ),
    )
    if (!Array.isArray(page?.items)) throw Error('豆包没有返回有效的报告列表。')
    for (const row of page.items) {
      if (
        row?.sourceConversation?.conversationId !== conversationId ||
        row.type !== 'file' ||
        row.name !== filename ||
        (row.state != null && row.state !== 'active')
      )
        continue
      if (match) throw Error('本次会话中有多份同名报告，请手动选择。')
      match = row
    }
    if (!page.nextCursor) break
    if (typeof page.nextCursor !== 'string' || cursors.size >= 2 || cursors.has(page.nextCursor))
      throw Error('本次调研文件过多或列表异常，请手动选择。')
    cursors.add(page.nextCursor)
    params.cursor = page.nextCursor
  }
  if (!match) return null
  const { artifactId, file } = match
  if (!file?.uri) throw unsupported()
  const { uri, size, contentType } = file
  if (
    typeof artifactId !== 'string' ||
    !artifactId ||
    !validResource(uri, filename, artifactId) ||
    !isJsonType(contentType) ||
    (size != null && (!Number.isSafeInteger(size) || size < 0 || size > maxBytes))
  )
    throw Error('文件地址、类型或大小不符合本次调研要求，未读取。')
  const result = await call(() =>
    app.readServerResource(
      {
        uri,
        _meta: { 'doubao/resource': { representation: 'text' } },
      },
      options,
    ),
  )
  return reportText(result, uri)
}
