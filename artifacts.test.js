import test from 'node:test'
import assert from 'node:assert/strict'
import { canReadReport, readReport } from './artifacts.js'

const filename = 'selection-7c96621f-fde2-4544-98d4-c1410a6d6952.json'
const conversationId = 'session-12'
const uri = 'file:///workspace/' + filename
const text = JSON.stringify({ query: '测试品', site: 'US', products: [] })
const meta = {
  artifactId: 'report-1',
  type: 'file',
  state: 'active',
  name: filename,
  sourceConversation: { conversationId },
  file: { uri, contentType: 'application/json; charset=UTF-8' },
}
const target = { conversationId, filename }
const disabled = { code: 'UNSUPPORTED' }

function fixture({ pages = [{ items: [meta] }], body = { uri, text } } = {}) {
  const calls = [],
    reads = []
  const session = { epoch: 'a', binding: { instanceRef: 'workbench-1' }, access: { plugin: 'enabled' } }
  return {
    caps: { experimental: { 'doubao/workbench': { listArtifacts: {} } }, serverResources: {} },
    app: {
      getHostContext: () => ({ _meta: { 'doubao/context': session } }),
      request: async (request, schema, options) => {
        calls.push({ request, options })
        return schema.parse(pages[calls.length - 1])
      },
      readServerResource: async (params, options) => {
        reads.push({ params, options })
        return { contents: [body] }
      },
    },
    session,
    calls,
    reads,
  }
}

test('Only the current session is listed, and only its exact report URI is read', async () => {
  const host = fixture({
    pages: [
      { items: [{ ...meta, name: 'other.json' }], nextCursor: 'more' },
      { items: [{ ...meta, sourceConversation: null }, meta] },
    ],
  })
  const signal = new AbortController().signal
  assert.equal(canReadReport(host, conversationId), true)
  assert.equal(await readReport(host, { ...target, signal }), text)
  assert.deepEqual(
    host.calls.map((c) => c.request),
    [
      { method: 'doubao/listWorkbenchArtifacts', params: { session_id: conversationId, limit: 20 } },
      {
        method: 'doubao/listWorkbenchArtifacts',
        params: { session_id: conversationId, limit: 20, cursor: 'more' },
      },
    ],
  )
  assert.equal(host.reads.length, 1)
  assert.deepEqual(host.reads[0].params, { uri, _meta: { 'doubao/resource': { representation: 'text' } } })
  for (const c of [...host.calls, ...host.reads]) assert.equal(c.options.signal, signal)
})

test('Declined, unavailable and incomplete capabilities make no requests', async () => {
  for (const change of [
    (h) => delete h.caps.serverResources,
    (h) => (h.caps.serverResources = false),
    (h) => (h.caps.experimental = {}),
    (h) => (h.caps.experimental['doubao/workbench'].listArtifacts = true),
    (h) => delete h.app.readServerResource,
    (h) => delete h.app.request,
  ]) {
    const host = fixture()
    change(host)
    assert.equal(canReadReport(host, conversationId), false)
    await assert.rejects(readReport(host, target), disabled)
    assert.equal(host.calls.length, 0)
  }
  assert.equal(canReadReport(null, conversationId), false)
  const host = fixture()
  for (const id of [undefined, null, '', '  ', 'a\nb', 43]) {
    await assert.rejects(readReport(host, { ...target, conversationId: id }), disabled)
  }
  for (const name of ['../file.json', '/a.json', '*', 'a.json.js', 'report.txt', 'a?b.json']) {
    await assert.rejects(readReport(host, { ...target, filename: name }), /文件名/)
  }
  assert.equal(host.calls.length, 0)
})

test('Unrelated, deleted, ambiguous or unavailable artifacts are not read', async () => {
  const host = fixture({
    pages: [
      {
        items: [
          { ...meta, sourceConversation: { conversationId: 'another' } },
          { ...meta, sourceConversation: null },
          { ...meta, type: 'document' },
          { ...meta, state: 'deleted' },
          { ...meta, name: filename + '-copy' },
          { ...meta, name: 'unrelated.json' },
        ],
      },
    ],
  })
  assert.equal(await readReport(host, target), null)
  assert.equal(host.reads.length, 0)
  const dupe = fixture({ pages: [{ items: [meta, meta] }] })
  await assert.rejects(readReport(dupe, target), /同名/)
  const unavailable = fixture({
    pages: [{ items: [{ ...meta, file: { url: 'https://example.invalid/a.json' } }] }],
  })
  await assert.rejects(readReport(unavailable, target), disabled)
  const loop = fixture({ pages: Array(2).fill({ items: [], nextCursor: 'same' }) })
  await assert.rejects(readReport(loop, target), /列表异常/)
  for (const h of [dupe, unavailable, loop]) assert.equal(h.reads.length, 0)
})

test('No web URLs, remote or ambiguous paths, non-report types or excessive sizes', async () => {
  const invalid = [
    { contentType: 'text/html' },
    { size: 2 * 1024 * 1024 + 1 },
    { size: -1 },
    ...[
      'javascript:run()',
      'data:,{}',
      'https://example.invalid/' + filename,
      'file://remote/' + filename,
      'file:////remote/' + filename,
      'file:///workspace/other.json',
      uri + '?a=b',
      uri + '#other',
      'file:///workspace/%2E%2E/' + filename,
      'file:///workspace/%252e%252e/' + filename,
      'file:///workspace/..%2f' + filename,
      'artifact://foo:bar@myapp/' + filename,
      'resource://myapp/wrong-id',
    ].map((uri) => ({ uri })),
  ]
  for (const item of invalid) {
    const host = fixture({ pages: [{ items: [{ ...meta, file: { uri, ...item } }] }] })
    await assert.rejects(readReport(host, target), /不符合/)
    assert.equal(host.reads.length, 0)
  }
})

test('UTF-8 text and encoded UTF-8 JSON are accepted, wrong URI or malformed payload rejected', async () => {
  const report = 'artifact://workbench/report-1'
  const host = fixture({
    pages: [{ items: [{ ...meta, file: { uri: report } }] }],
    body: { uri: report, mimeType: 'application/json', blob: Buffer.from(text).toString('base64') },
  })
  assert.equal(await readReport(host, target), text)
  assert.equal(await readReport(fixture({ body: { uri, text: '\uFEFF' + text } }), target), text)
  for (const body of [
    { uri: 'file:///mismatch', text },
    { uri, text, mimeType: 'text/html' },
    { uri, blob: '%%%' },
    { uri, text: 'not json' },
    { uri, text: 'null' },
    { uri, text: '[]' },
    { uri, text: JSON.stringify({ value: '字'.repeat(720000) }) },
  ]) {
    await assert.rejects(readReport(fixture({ body }), target), /不一致|完整/)
  }
})

test('Permission errors and revocation stop further reads and diagnostics stay private', async () => {
  for (const code of [-32601, 403, 401, 'PERMISSION_DENIED']) {
    const host = fixture()
    host.app.request = async () => {
      throw Object.assign(Error('private'), { code })
    }
    await assert.rejects(readReport(host, target), disabled)
  }
  const host = fixture()
  host.app.request = async () => {
    host.session.epoch = 'b'
    return { items: [meta] }
  }
  await assert.rejects(readReport(host, target), disabled)
  assert.equal(host.reads.length, 0)
  const bad = fixture()
  bad.app.readServerResource = async () => {
    throw Error('private')
  }
  await assert.rejects(
    readReport(bad, target),
    (e) => e.message.includes('暂时无法') && !e.message.includes('private'),
  )
})

test('Cancelling before listing, during listing or during a read never returns data', async () => {
  for (const step of ['before', 'request', 'readServerResource']) {
    const host = fixture(),
      controller = new AbortController()
    if (step === 'before') controller.abort()
    else {
      const original = host.app[step]
      host.app[step] = async (...args) => {
        controller.abort()
        return original(...args)
      }
    }
    await assert.rejects(readReport(host, { ...target, signal: controller.signal }), { name: 'AbortError' })
    if (step !== 'readServerResource') assert.equal(host.reads.length, 0)
  }
})
