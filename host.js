import { App } from '@modelcontextprotocol/ext-apps'
import { CallToolResultSchema, ResultSchema } from '@modelcontextprotocol/sdk/types.js'
import { name, version } from './package.json'
export const portable = !!document.getElementById('selection-data')
export const xyEdition = document.documentElement.dataset.xy === 'yes'
export const embedded = !portable && window.parent !== window,
  sellerEdition = document.documentElement.dataset.enterprise === 'seller',
  enterprise = sellerEdition || document.documentElement.dataset.enterprise === 'yes'
let connection
async function connect() {
  if (!embedded) return null
  const app = new App(
    {
      name: sellerEdition ? name + '-seller' : enterprise ? name + '-pro' : xyEdition ? name + '-xy' : name,
      version,
    },
    { availableDisplayModes: ['fullscreen'] },
    { autoResize: false },
  )
  const theme = (ctx) => (document.documentElement.dataset.theme = ctx?.theme || 'light')
  app.addEventListener('hostcontextchanged', () => theme(app.getHostContext()))
  await app.connect(undefined, { timeout: 12000 })
  theme(app.getHostContext())
  const caps = app.getHostCapabilities() || {}
  // Credentials stay in the host. Only route to providers declared by this ZIP.
  const sdk = {}
  if ((enterprise || xyEdition) && caps.experimental?.['doubao/workbench']?.serverRouting === true) {
    sdk.workbench = {
      callServerTool(params) {
        const provider = sellerEdition ? 'sellersprite' : enterprise ? 'sorftime' : 'xydc'
        if (
          params.server !== provider &&
          !(params.server === 'shelf' && params.name === 'search' && !enterprise)
        )
          throw Error('当前工作台未声明这个数据来源。')
        // Personal connectors share one namespace with the merchant's other workbenches.
        const server = enterprise ? provider : 'scout' + version.replaceAll('.', '') + '-' + params.server
        return app.request(
          { method: 'doubao/callServerTool', params: { ...params, server } },
          CallToolResultSchema,
          {
            timeout: 30000,
          },
        )
      },
    }
  }
  return { app, sdk, caps }
}
export function host() {
  return (connection ??= connect().catch(() => {
    throw Error('豆包未连接。请先复制任务或内容，稍后重新打开工作台。')
  }))
}
export async function copy(s) {
  try {
    await navigator.clipboard.writeText(s)
    return
  } catch {}
  const root = document.querySelector('dialog[open]') || document.body
  const t = document.createElement('textarea')
  t.value = s
  t.style.cssText = 'position:fixed;top:0;opacity:.01'
  root.append(t)
  t.select()
  try {
    if (!document.execCommand('copy')) throw Error('请展开任务全文，手动复制。')
  } finally {
    t.remove()
  }
}
function received(result) {
  const receipt = result?._meta?.['doubao/message'] || result
  const status = receipt?.status
  if (status === 'cancelled' || result?.isError) throw Error('本次任务未发送，已取消。')
  const id = receipt?.conversationId
  return { status, conversationId: typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : '' }
}
export async function send(s, draft = false, contextText = '') {
  const h = await host()
  if (!h) return copy(s)
  const message = { role: 'user', content: [{ type: 'text', text: s }] }
  // Prefer the standard transport advertised by the host. Some Doubao
  // desktop versions expose ui/message but reject the new-conversation RPC.
  const create = !h.caps.message || draft
  if (!create && contextText) message._meta = { 'doubao/message': { target: 'new', send: true } }
  let result
  try {
    if (create) {
      result = await h.app.request(
        {
          method: 'doubao/createConversationWithMessage',
          params: {
            version: 1,
            send: !draft,
            message,
            context: contextText ? { content: [{ type: 'text', text: contextText }] } : {},
          },
        },
        ResultSchema,
        { timeout: 20000 },
      )
    } else result = await h.app.sendMessage(message)
  } catch (e) {
    if (
      e?.code === -32601 &&
      draft &&
      h.caps.message &&
      h.app.getHostContext?.()?._meta?.['doubao/context']
    ) {
      // Only an explicit unsupported-method reply can fall back to another draft API.
      const draftReceipt = received(
        await h.app.sendMessage({ ...message, _meta: { 'doubao/message': { target: 'new', send: false } } }),
      )
      if (draftReceipt.status === 'drafted') return draftReceipt
      throw Error('请检查豆包会话中的草稿，再附上商品图片。')
    }
    if (e?.code === -32601)
      throw Error('这个版本未开放所需的会话能力。可用「更多选项」里的「复制任务」或直接打开公开页。')
    throw Error('暂时无法确认是否发出，请先查看豆包最近对话，避免重复查询。')
  }
  const info = received(result)
  if (draft && info.status !== 'drafted') throw Error('请先检查豆包新会话，确认已添加图片后再发送。')
  return info
}
export async function openStudy(id) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id || '')) throw Error('请从最近对话查看本次任务。')
  const h = await host()
  const res = await h.app.request(
    {
      method: 'doubao/deepLink',
      params: { url: 'sslocal://flow/chat/chat_page?conversation_id=' + encodeURIComponent(id) },
    },
    ResultSchema,
    { timeout: 8000 },
  )
  if (res?.isError || res?.success === false) throw Error('请从最近对话查看本次任务。')
}
export async function openLink(url) {
  if (!/^https:\/\//.test(url)) throw Error('仅支持 HTTPS 地址。')
  if (!embedded) {
    window.open(url, '_blank', 'noreferrer,noopener')
    return
  }
  const { app, caps } = await host()
  if (!caps.openLinks || (await app.openLink({ url })).isError) {
    await copy(url)
    throw Error('已复制网址，请在浏览器打开。')
  }
}
export async function save(name, text, mime = 'text/plain') {
  const b = new Blob([text], { type: mime })
  if (b.size > 20971520) throw Error('文件过大，请分开导出。')
  name = name.replace(/[\\/:*?"<>|\x00-\x1F]/g, '_')
  if (!embedded) {
    const a = document.createElement('a')
    a.download = name
    a.href = URL.createObjectURL(b)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 15000)
    return
  }
  const { app, caps } = await host()
  if (!caps.downloadFile) throw Error('当前豆包无法下载文件，先复制数据再关闭。')
  const blob = await new Promise((r, j) => {
    let f = new FileReader()
    f.onload = () => r(f.result.split(',')[1])
    f.onerror = j
    f.readAsDataURL(b)
  })
  const result = await app.downloadFile({
    contents: [
      { type: 'resource', resource: { uri: 'file:///' + encodeURIComponent(name), mimeType: mime, blob } },
    ],
  })
  if (result?.isError) throw Error('未能下载文件，请再试一次。')
}
