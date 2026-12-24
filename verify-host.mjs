// Offline integration test of dist/ inside sandboxed MCP Apps frames.
// Neither messages nor file requests leave the in-memory host.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { build } from 'esbuild'

const dir = dirname(fileURLToPath(import.meta.url))
const dist = join(dir, 'dist')
const { version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
const withNetwork = process.argv.includes('--live')
const domains = ['https://www.keychron.com', 'https://api.frankfurter.dev']
const hostOrigin = 'https://merchant-host.test'
const appOrigin = 'https://selection.test'
const entry = readFileSync(join(dist, 'index.html'), 'utf8')
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const assets = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
}
const source = `
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge'
import { EmptyResultSchema } from '@modelcontextprotocol/sdk/types.js'
const view = document.querySelector('iframe')
// AppBridge's generic schema can strip host-specific metadata before
// dispatch. Check the actual outgoing request from the test frame as well.
window.uiRequests=[]
window.addEventListener('message', event=>{
 if(event.source===view.contentWindow && event.data?.method==='ui/message') window.uiRequests.push(event.data.params)
})
const variant = location.search
const autoRead = ['?auto','?autoSeller'].includes(variant)
const caps = {openLinks: {}}
if (variant !== '?limited') Object.assign(caps, {message:{text:{}},downloadFile:{}})
if (['?enterprise','?seller','?personal'].includes(variant)) caps.experimental = {'doubao/workbench':{serverRouting:true}}
if (autoRead) {
  caps.experimental = {'doubao/workbench':{listArtifacts:{}}}
  // Routing on the host alone does not grant the personal app its own server.
  if (variant === '?autoSeller') caps.experimental['doubao/workbench'].serverRouting = true
  caps.serverResources = {}
}
if (variant === '?linked') caps.experimental = {'doubao/deepLink':{sslocal:{versions:[1]}}}
const bridge = new AppBridge(null, {name:'Selection-Offline-Host', version:'1.0.0'}, caps,
  {hostContext:{theme:'light',platform:'web',displayMode:'fullscreen'}})
const events = window.log = {messages:[], downloads:[], links:[], tools:[]}
const sync = window.syncLog = {lists:[], reads:[], opens:[]}
const conversationId='attached-study-19'
let filename
window.ping = () => bridge.request({method:'ping'}, EmptyResultSchema, {timeout:12000})
window.changeTheme = theme => bridge.setHostContext({theme})
bridge.oninitialized = () => {window.ready = true}
bridge.onmessage = async message => {
  events.messages.push(message)
  if (variant==='?lost-receipt') throw Error('Lost receipt after accepting a message')
  const receipt = {status:window.statusOverride || 'submitted'}
  if (variant === '?linked' || autoRead) receipt.conversationId=conversationId
  if (autoRead) filename = message.content[0].text.match(/selection-[a-f0-9-]+\\.json/)?.[0]
  return {_meta:{'doubao/message':receipt}}
}
if (autoRead) {
  bridge.onreadresource = async params => {
    sync.reads.push(params.uri)
    if (!filename || params.uri !== 'file:///workspace/'+filename) throw Error('Unrelated file requested')
    const report = {
      site:'US',query:'desk lamp',source:'Amazon US',queriedAt:new Date().toISOString(),
      products:[{asin:'B0TEST0042',title:'Test desk lamp',brand:'Mock',price:28.75,sales:null,
        rating:4.2,reviews:34,url:'https://www.amazon.com/dp/B0TEST0042'}],
      keywords:[],painPoints:[],note:'Synthetic public-page report'
    }
    if (variant === '?autoSeller') {
      report.source='卖家精灵 · asin_list'
      report.period='近30天'
      report.products[0].sales=96
      report.note='Synthetic SellerSprite report'
    }
    return {contents:[{uri:params.uri,mimeType:'application/json',text:JSON.stringify(report)}]}
  }
}
bridge.onopenlink = async args => {events.links.push(args.url); return {}}
bridge.ondownloadfile = async args => {events.downloads.push(args.contents[0].resource); return {}}
bridge.fallbackRequestHandler = async req => {
  if (req.method==='doubao/listWorkbenchArtifacts' && autoRead) {
    sync.lists.push(req.params)
    if (!filename || req.params.session_id!==conversationId) throw Error('No matching session')
    const row = {artifactId:'matched',type:'file',state:'active',name:filename,
      sourceConversation:{conversationId},file:{uri:'file:///workspace/'+filename,contentType:'application/json'}}
    return {items:[{...row,artifactId:'other',sourceConversation:{conversationId:'unrelated'},
      file:{uri:'file:///other/'+filename}},row]}
  }
  if (req.method==='doubao/deepLink' && variant==='?linked') {
    sync.opens.push(req.params.url)
    return {}
  }
  if(req.method==='doubao/createConversationWithMessage'){
    events.messages.push(req.params)
    if (variant==='?lost-receipt') throw Error('The host stopped responding after accepting the message')
    return {status:req.params.send===false?'drafted':'submitted'}
  }
  if (req.method !== 'doubao/callServerTool') throw Error('Unexpected host method: '+req.method)
  events.tools.push(req.params)
  if (variant === '?personal') return {content:[],isError:true}
  if (variant==='?seller') {
    return {content:[],structuredContent:{dataMode:'NEAR_30_DAYS',dataMonth:null,
      items:[{asin:'B0TEST1001',title:'Test desk tray',brand:'Mock',currency:'USD',
        price:25.5,rating:4.2,monthlySales:120,reviewCount:70},
        {asin:'B0TEST1002',title:'Second test tray',brand:'Demo',currency:'USD',
        price:34.5,rating:4.8,monthlySales:63,reviewCount:42}]}}
  }
  return {content:[],structuredContent:{date:'2026-03-15',products:[
    {asin:'B0TEST0001', title:'Mock pack', brand:'Test', price:12.5, sales:157, reviews:16, rating:4.5}
  ]}}
}
await bridge.connect(new PostMessageTransport(view.contentWindow,view.contentWindow))
view.src = '${appOrigin}/index.html' + variant
`
const bundle = await build({
  stdin: { contents: source, resolveDir: dir },
  format: 'esm',
  platform: 'browser',
  bundle: true,
  write: false,
  minify: true,
  logLevel: 'silent',
})
const hostPage = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0}iframe{display:block;border:0;width:100%;height:100vh}
</style><iframe sandbox="allow-scripts allow-forms" allow="clipboard-write"></iframe>
<script type="module" src="host.js"></script>`
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Content-Security-Policy': [
    "default-src 'none'",
    'connect-src https://parseshelf.com ' + (withNetwork ? domains.join(' ') : ''),
    "base-uri 'none'",
    "form-action 'none'",
    'script-src ' + appOrigin,
    "style-src 'unsafe-inline' " + appOrigin,
    'img-src data: blob: ' + appOrigin,
    'font-src data: ' + appOrigin,
  ].join('; '),
}
const browser = await chromium.launch({
  headless: true,
  timeout: 90000,
  ...(existsSync(chrome) ? { executablePath: chrome } : {}),
})
const page = await browser.newPage({ viewport: { width: 920, height: 752 }, serviceWorkers: 'block' })
page.setDefaultTimeout(30000)
page.setDefaultNavigationTimeout(60000)
const failures = []
page.on('pageerror', (e) => failures.push(e.message))
page.on('console', (msg) => {
  if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) failures.push(msg.text())
})
let publicMock = false
const shelfCalls = []
await page.route('**/*', async (route) => {
  const u = new URL(route.request().url())
  if (withNetwork && domains.includes(u.origin)) return route.continue()
  if (u.origin === 'https://parseshelf.com') {
    const headers = { 'Access-Control-Allow-Origin': '*' }
    if (!publicMock) return route.fulfill({ status: 403, headers })
    const req = route.request()
    assert.equal(req.headers().authorization, undefined)
    assert.equal(req.headers().cookie, undefined)
    if (u.pathname === '/mcp') {
      const { id, method, params } = req.postDataJSON()
      shelfCalls.push(method)
      if (method === 'notifications/initialized') return route.fulfill({ status: 202, headers })
      const results = ['B0TEST0061', 'B0TEST0062'].map((asin) => ({
        id: 'asin:' + asin,
        title: 'Test Packing Cubes ' + asin,
      }))
      if (method === 'tools/call')
        assert.deepEqual(params, { name: 'search', arguments: { query: 'packing cubes' } })
      const result =
        method === 'initialize' ? { capabilities: { tools: {} } } : { structuredContent: { results } }
      return route.fulfill({ headers, json: { jsonrpc: '2.0', id, result } })
    }
    const asin = u.pathname.match(/^\/api\/v1\/public\/asin-badge\/(B0TEST006[12])\.json$/)?.[1]
    assert.ok(asin)
    shelfCalls.push(asin)
    return route.fulfill({
      headers,
      json: {
        asin,
        title: 'Test Packing Cubes ' + asin,
        price_now: asin.endsWith('1') ? 8.9 : 16.99,
        rating: 4.4,
        est_monthly_units: asin.endsWith('1') ? 430 : 870,
        observed_date: new Date().toISOString().slice(0, 10),
      },
    })
  }
  if (u.origin === hostOrigin) {
    if (u.pathname === '/host.js')
      return route.fulfill({
        contentType: 'text/javascript',
        body: Buffer.from(bundle.outputFiles[0].contents),
      })
    return route.fulfill({ contentType: assets['.html'], body: hostPage })
  }
  if (u.origin !== appOrigin || !/^\/[\w.-]+$/.test(u.pathname) || !assets[extname(u.pathname)]) {
    failures.push('Unexpected request ' + u.origin + u.pathname)
    return route.abort('blockedbyclient')
  }
  const path = join(dist, u.pathname.slice(1))
  if (!existsSync(path)) {
    failures.push('Missing asset ' + path)
    return route.abort('failed')
  }
  const edition = u.search === '?seller' ? 'seller' : u.search === '?enterprise' ? 'yes' : ''
  const body =
    u.pathname === '/index.html' && u.search === '?personal'
      ? entry.replace('<html lang="zh-CN">', '<html lang="zh-CN" data-xy="yes">')
      : u.pathname === '/index.html' && edition
        ? entry.replace('<html lang="zh-CN">', '<html lang="zh-CN" data-enterprise="' + edition + '">')
        : readFileSync(path)
  return route.fulfill({ contentType: assets[extname(path)], body, headers })
})

const log = () => page.evaluate(() => window.log)
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const settle = (frame) =>
  frame.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
async function start(mode = '') {
  await page.goto(hostOrigin + '/' + mode)
  await page.waitForFunction(() => window.ready)
  await page.evaluate(() => window.ping())
  const frame = page.frames().find((f) => f.url().startsWith(appOrigin))
  assert.ok(frame, 'Missing sandboxed selection frame')
  await frame.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  await frame.getByLabel('选品搜索').waitFor()
  await frame.evaluate(() => Promise.all([...document.images].map((image) => image.decode())))
  const site = frame.getByLabel('亚马逊站点')
  const task = frame.getByRole('dialog')
  const search = async (query) => {
    await frame.getByLabel('选品搜索').fill(query)
    await button(frame, '更多选项').click()
    await task.waitFor()
  }
  const quick = async (query) => {
    await frame.getByLabel('选品搜索').fill(query)
    await button(frame, '豆包查竞品').click()
    await page.waitForFunction(() => window.log.messages.length > 0)
  }
  return { frame, task, site, search, quick }
}

async function expandReport(frame) {
  const summary = frame.locator('summary').filter({ hasText: '使用报告文件' })
  await summary.waitFor()
  const file = button(frame, '导入报告文件')
  assert.equal(await file.isVisible(), false)
  await summary.click()
  await file.waitFor()
}

async function assertPublicRequest(label) {
  const { messages, tools, downloads, links } = await log()
  assert.equal(messages.length, 1)
  const [request] = messages
  if (!request.message) {
    assert.equal(request.role, 'user')
    assert.equal(request.content.length, 1)
    assert.equal(request.content[0].type, 'text')
    const text = request.content[0].text
    assert.ok(text.includes(label))
    assert.match(text, /不调用计费/)
    assert.match(text, /ASIN/)
    assert.match(text, /购买提示/)
    assert.doesNotMatch(text, /selection-|painPoints|JSON/)
    const sent = await page.evaluate(() => window.uiRequests)
    assert.equal(sent.length, 1)
    assert.deepEqual(sent[0]._meta?.['doubao/message'], { target: 'new', send: true })
    assert.deepEqual({ tools, downloads, links }, { tools: [], downloads: [], links: [] })
    return
  }
  assert.equal(request.version, 1)
  assert.notEqual(request.send, false)
  assert.equal(request.message.role, 'user')
  assert.equal(request.message.content.length, 1)
  const short = request.message.content[0]
  assert.equal(short.type, 'text')
  assert.ok(short.text.includes(label))
  assert.match(short.text, /不调用计费/)
  const detailed = request.context.content[0]
  assert.equal(detailed.type, 'text')
  assert.ok(short.text.length < detailed.text.length)
  assert.match(detailed.text, /ASIN/)
  assert.doesNotMatch(
    short.text + detailed.text,
    /selection-[a-f\d-]+\.json|painPoints|"products"\s*:|写成可下载/,
  )
  assert.deepEqual({ tools, downloads, links }, { tools: [], downloads: [], links: [] })
  assert.deepEqual(await page.evaluate(() => window.syncLog), { lists: [], reads: [], opens: [] })
}

async function aboveInput(frame, control) {
  await settle(frame)
  const box = await control.boundingBox()
  const bottom = page.viewportSize().height - 172
  assert.ok(
    box && box.y >= 0 && box.y + box.height <= bottom + 1,
    'Button overlaps the native composer: ' + (await control.innerText()) + ' ' + JSON.stringify(box),
  )
}

try {
  const { frame, task, site, search } = await start()
  const palette = () =>
    frame.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
  const initial = await palette()
  assert.ok(initial, 'The bundled stylesheet was not applied')
  for (const theme of ['dark', 'light']) {
    await page.evaluate((value) => window.changeTheme(value), theme)
    await frame.waitForFunction((value) => document.documentElement.dataset.theme === value, theme)
    assert.equal((await palette()) === initial, theme === 'light')
  }
  for (const width of [1280, 620, 920]) {
    await page.setViewportSize({ width, height: 752 })
    await settle(frame)
    const overflow = await frame.evaluate(() =>
      [document.documentElement, document.querySelector('#root')].map(
        (el) => el.scrollWidth - el.clientWidth,
      ),
    )
    assert.ok(Math.max(...overflow) <= 1, 'Horizontal overflow at ' + width + ' px: ' + overflow)
  }
  assert.equal(await site.inputValue(), 'US')
  assert.equal(await button(frame, '检查西柚连接').count(), 0)
  await site.selectOption('DE')
  assert.equal(await site.inputValue(), 'DE')
  await aboveInput(frame, button(frame, '豆包查竞品'))
  assert.equal(await button(frame, '卖家精灵查销量').count(), 0)
  await search('收纳袋')
  assert.match(await task.innerText(), /德国站/)
  assert.equal(await task.getByRole('combobox').inputValue(), 'free')
  assert.equal(await task.locator('option[value=direct]').count(), 0)
  assert.equal(await task.locator('option[value=sellerDirect]').count(), 0)
  await task.getByLabel(/补充要求/).fill('只看轻便款')
  const send = button(task, '发送给豆包')
  await send.waitFor()
  await aboveInput(frame, send)
  assert.deepEqual(await log(), { messages: [], downloads: [], links: [], tools: [] })
  await send.click()
  await expandReport(frame)
  assert.equal(await button(frame, '粘贴结果').count(), 0)
  assert.equal(await button(frame, '查看豆包调研').count(), 0)
  const sent = await log()
  assert.equal(sent.messages.length, 1)
  assert.equal(sent.messages[0].role, 'user')
  assert.equal(sent.messages[0].content.length, 1)
  const content = sent.messages[0].content[0]
  assert.equal(content.type, 'text')
  for (const expected of [
    '收纳袋',
    '德国站',
    'DE',
    'EUR',
    '只看轻便款',
    '公开',
    '不调用计费',
    'pick-result',
    'observations',
  ]) {
    assert.ok(content.text.includes(expected), 'Missing prompt text: ' + expected)
  }
  assert.equal(sent.tools.length, 0)
  assert.match(content.text, /跨境电商选品\.html/)
  assert.doesNotMatch(content.text, /selection-[a-f0-9-]+\.json/)
  await frame.getByLabel('选品笔记').fill('向工厂核对包装尺寸')
  await button(frame, '加入对比').click()
  await frame.getByTitle('保存全部调研和试算').click()
  await page.waitForFunction(() => window.log.downloads.length === 1)
  const saved = (await log()).downloads[0]
  assert.equal(saved.mimeType, 'application/json')
  assert.match(decodeURIComponent(saved.uri), /^file:\/\/\/选品项目-\d{4}-\d\d-\d\d\.json$/)
  const project = JSON.parse(Buffer.from(saved.blob, 'base64').toString('utf8'))
  assert.equal(project.format, 'amazon-selection-v1')
  assert.equal(project.list.length, 1)
  const [r] = project.list
  assert.equal(r.site, 'DE')
  assert.equal(r.query, '收纳袋')
  assert.equal(r.phase, '待回填')
  assert.equal(r.memo, '向工厂核对包装尺寸')
  assert.equal(r.pinned, true)
  assert.deepEqual(r.products, [])

  await button(frame, '跨境电商选品').click()
  await button(frame, '还没想好卖什么').click()
  assert.equal(await task.getByRole('combobox').inputValue(), 'skill')
  await button(task, '关闭').click()
  await search('https://www.amazon.co.jp/dp/B0TEST0002')
  assert.match(await task.innerText(), /日本站/)
  await button(task, '关闭').click()
  assert.equal((await log()).messages.length, 1)
  await button(frame, '数据来源与帮助').click()
  await task.getByRole('button', { name: /电商选品/ }).click()
  await page.waitForFunction(() => window.log.links.length === 1)
  assert.match((await log()).links[0], /^https:\/\/www\.doubao\.com\/share-skill\//)

  const cancelled = await start('?cancelled')
  await page.evaluate(() => {
    window.statusOverride = 'cancelled'
  })
  await cancelled.search('旅行收纳袋')
  await button(cancelled.task, '发送给豆包').click()
  await cancelled.task.getByText(/未发送|已取消/).waitFor()
  assert.equal((await log()).messages.length, 1)
  assert.equal(await button(cancelled.frame, '导入报告文件').count(), 0)

  const linked = await start('?linked')
  await linked.search('desk lamp')
  await button(linked.task, '发送给豆包').click()
  await expandReport(linked.frame)
  await button(linked.frame, '查看豆包调研').click()
  await page.waitForFunction(() => window.syncLog.opens.length === 1)
  assert.deepEqual(await page.evaluate(() => window.syncLog), {
    opens: ['sslocal://flow/chat/chat_page?conversation_id=attached-study-19'],
    lists: [],
    reads: [],
  })
  assert.equal((await log()).messages.length, 1)

  // Hosts advertising ui/message may not support the separate creation RPC.
  const plain = await start('?plain')
  await button(plain.frame, '豆包查竞品').click()
  await plain.frame.getByRole('alert').waitFor()
  assert.equal((await log()).messages.length, 0)
  await plain.quick('desk lamp')
  await plain.frame.getByLabel('选品笔记').waitFor()
  assert.equal(await plain.task.count(), 0)
  await assertPublicRequest('desk lamp')
  assert.equal((await log()).messages[0].role, 'user')

  // An error may follow successful submission. Never use another method
  // and submit a second query when the status of the first request is unknown.
  const lost = await start('?lost-receipt')
  await lost.quick('travel bag')
  await lost.frame
    .getByText(/重复|最近对话|是否收到/)
    .first()
    .waitFor()
  await settle(lost.frame)
  await assertPublicRequest('travel bag')

  const auto = await start('?auto')
  await auto.quick('desk lamp')
  assert.equal(await auto.task.count(), 0)
  const prompt = (await log()).messages[0].content[0].text
  const name = prompt.match(/selection-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json/)?.[0]
  assert.ok(name, 'Report request must contain a unique JSON filename')
  await auto.frame.getByText('$28.75', { exact: true }).first().waitFor()
  const sync = await page.evaluate(() => window.syncLog)
  assert.ok(sync.lists.length >= 1 && sync.lists.every((p) => p.session_id === 'attached-study-19'))
  assert.deepEqual(sync.reads, ['file:///workspace/' + name])
  assert.deepEqual((await log()).tools, [])
  assert.equal((await log()).messages.length, 1)
  await auto.frame.getByTitle('保存全部调研和试算').click()
  await page.waitForFunction(() => window.log.downloads.length === 1)
  const restored = JSON.parse(Buffer.from((await log()).downloads[0].blob, 'base64').toString('utf8'))
  assert.equal(restored.list.length, 1)
  assert.equal(restored.list[0].products[0].asin, 'B0TEST0042')
  assert.equal(restored.list[0].products[0].sales, null)

  const chat = await start('?autoSeller')
  assert.equal(await chat.frame.getByLabel('选品搜索').inputValue(), '')
  await button(chat.frame, '更多选项').click()
  const sellerInput = chat.task.getByLabel('商品名称或链接')
  await sellerInput.waitFor()
  assert.equal(await sellerInput.inputValue(), '')
  assert.equal(await chat.task.locator('option[value=sellerDirect]').count(), 0)
  assert.equal(await chat.task.getByRole('combobox').inputValue(), 'free')
  await chat.task.getByRole('combobox').selectOption('seller')
  const sendSeller = button(chat.task, '发送给豆包')
  assert.equal(await sendSeller.isDisabled(), true)
  await sellerInput.fill('desk lamp')
  assert.equal(await sendSeller.isEnabled(), true)
  assert.equal((await log()).messages.length, 0)
  await sendSeller.click()
  await chat.frame.getByText('$28.75', { exact: true }).first().waitFor()
  const chatLog = await log()
  assert.equal(chatLog.messages.length, 1)
  assert.match(chatLog.messages[0].content[0].text, /asin_list/)
  assert.match(chatLog.messages[0].content[0].text, /desk lamp/)
  assert.deepEqual(chatLog.tools, [])
  await chat.frame.getByRole('button', { name: /竞品明细/ }).click()
  await chat.frame
    .getByRole('row')
    .filter({ hasText: 'B0TEST0042' })
    .getByText('96', { exact: true })
    .waitFor()
  assert.match(await chat.frame.locator('main').innerText(), /近\s*30\s*天/)

  const limited = await start('?limited')
  assert.deepEqual(await log(), { messages: [], downloads: [], links: [], tools: [] })
  await limited.quick('手提袋')
  await limited.frame.getByLabel('选品笔记').waitFor()
  assert.equal(await limited.task.count(), 0)
  await assertPublicRequest('手提袋')
  assert.equal(await button(limited.frame, '西柚公开页').count(), 0)
  assert.doesNotMatch((await log()).messages[0].context.content[0].text, /opendata\/search-term-analysis/)
  await button(limited.frame, '跨境电商选品').click()
  await limited.search('旅行枕')
  await button(limited.task, '发送给豆包').click()
  await expandReport(limited.frame)
  const noMessage = (await log()).messages
  assert.equal(noMessage.length, 2)
  assert.equal(noMessage[1].version, 1)
  assert.notEqual(noMessage[1].send, false)
  assert.match(noMessage[1].message.content[0].text, /旅行枕/)
  assert.deepEqual((await log()).tools, [])

  // Local bridge only. Unavailable web access must not route to an existing
  // personal connector of the same vendor, or touch a metered service.
  const prefix = 'scout' + version.replaceAll('.', '') + '-'
  const personal = await start('?personal')
  await personal.quick('旅行收纳袋')
  assert.deepEqual((await log()).tools, [
    { server: prefix + 'shelf', name: 'search', arguments: { query: 'packing cubes' } },
  ])
  const quotaMock = await start('?personal')
  assert.deepEqual((await log()).tools, [])
  await button(quotaMock.frame, '检查西柚连接').click()
  await page.waitForFunction(() => window.log.tools.length === 1)
  assert.deepEqual((await log()).tools, [
    { server: prefix + 'xydc', name: 'get_account_credit_quota', arguments: {} },
  ])
  assert.deepEqual((await log()).messages, [])
  const publicPage = await start('?xydc')
  const amazonUrl = 'https://www.amazon.com/dp/B0TEST0002'
  const openData = 'https://www.xydc.com/opendata/asin-research/US/B0TEST0002'
  await publicPage.frame.getByLabel('选品搜索').fill(amazonUrl + '?tag=ref')
  assert.deepEqual(await log(), { messages: [], downloads: [], tools: [], links: [] })
  await button(publicPage.frame, 'Amazon 原页').click()
  await page.waitForFunction(() => window.log.links.length === 1)
  await button(publicPage.frame, '西柚公开页').click()
  await page.waitForFunction(() => window.log.links.length === 2)
  assert.deepEqual(await log(), { messages: [], downloads: [], tools: [], links: [amazonUrl, openData] })
  await button(publicPage.frame, '更多选项').click()
  await button(publicPage.task, '西柚公开页').click()
  await page.waitForFunction(() => window.log.links.length === 3)
  assert.deepEqual(await log(), {
    messages: [],
    downloads: [],
    tools: [],
    links: [amazonUrl, openData, openData],
  })
  await publicPage.task.getByRole('combobox').selectOption('xydc')
  assert.equal((await log()).messages.length, 0)
  await button(publicPage.task, '发送给豆包').click()
  await expandReport(publicPage.frame)
  const xydc = await log()
  assert.equal(xydc.messages.length, 1)
  assert.match(xydc.messages[0].content[0].text, /西柚/)
  assert.match(xydc.messages[0].content[0].text, /B0TEST0002/)
  assert.match(xydc.messages[0].content[0].text, /get_asin_orders_last_30_days/)
  assert.doesNotMatch(xydc.messages[0].content[0].text, /tag=ref/)
  assert.deepEqual(xydc.tools, [])
  // The attachment from an opted-in connector is a range, not an exact unit count.
  const uploaded = {
    query: 'B0TEST0002',
    site: 'US',
    source: '西柚洞察',
    currency: 'USD',
    products: [
      {
        asin: 'B0TEST0002',
        url: amazonUrl,
        price: 42.5,
        rating: 4.4,
        ratingCount: 93,
        reviews: null,
        purchaseHint: '200+',
        sales: null,
      },
    ],
  }
  const chooser = page.waitForEvent('filechooser')
  await button(publicPage.frame, '导入报告文件').click()
  await (
    await chooser
  ).setFiles({
    name: 'study.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(uploaded)),
  })
  await publicPage.frame.getByText('$42.50', { exact: true }).first().waitFor()
  await publicPage.frame.getByRole('button', { name: /竞品明细/ }).click()
  await publicPage.frame.getByRole('columnheader', { name: '近30天购买提示' }).waitFor()
  await publicPage.frame.getByRole('columnheader', { name: '评分人数' }).waitFor()
  assert.equal(await publicPage.frame.getByRole('columnheader', { name: /评论数|月销量/ }).count(), 0)
  const publicRow = publicPage.frame.getByRole('row').filter({ hasText: 'B0TEST0002' })
  await publicRow.getByText('200+', { exact: true }).waitFor()
  await publicRow.getByText('93', { exact: true }).waitFor()
  await button(publicRow, '按此价试算').click()
  assert.equal(Number(await publicPage.frame.getByLabel('单件售价').inputValue()), 42.5)
  assert.equal((await log()).messages.length, 1)

  publicMock = true
  const shelf = await start('?shelf')
  await button(shelf.frame, '试试旅行收纳袋').click()
  assert.equal(await shelf.frame.getByLabel('选品搜索').inputValue(), '旅行收纳袋')
  await button(shelf.frame, '豆包查竞品').click()
  const match = shelf.frame.getByRole('row').filter({ hasText: 'B0TEST0062' })
  await match.getByRole('cell').filter({ hasText: '$16.99' }).waitFor()
  assert.deepEqual(shelfCalls.slice(0, 3), ['initialize', 'notifications/initialized', 'tools/call'])
  assert.deepEqual(shelfCalls.slice(3).sort(), ['B0TEST0061', 'B0TEST0062'])
  assert.match(await match.innerText(), /870/)
  await shelf.frame.getByLabel('竞品排序').selectOption('model')
  assert.match(await shelf.frame.locator('tbody tr').first().innerText(), /B0TEST0062/)
  await button(match, '按此价试算').click()
  assert.equal(await shelf.frame.getByLabel('单件售价').inputValue(), '16.99')
  for (const [k, v] of Object.entries({
    汇率: 7,
    采购价: 30,
    头程: 3,
    履约费: 3,
    平台佣金: 15,
    广告占比: 10,
    退货预留: 5,
    其他费用: 0,
    目标贡献率: 15,
  }))
    await shelf.frame.getByLabel(k, { exact: true }).fill(String(v))
  const table = shelf.frame.getByRole('table', { name: '同成本跟价试算' })
  assert.match(await table.innerText(), /10\.39/)
  assert.match(await table.innerText(), /29\.25/)
  await button(table, '$8.90').click()
  assert.equal(await shelf.frame.getByLabel('单件售价').inputValue(), '8.9')
  assert.equal(await shelf.frame.getByLabel('采购价', { exact: true }).inputValue(), '30')
  assert.deepEqual(await log(), { messages: [], tools: [], downloads: [], links: [] })
  await button(shelf.frame, '豆包补查').click()
  await button(shelf.task, '发送给豆包').click()
  await shelf.frame.getByText(/原有明细和试算已保留/).waitFor()
  assert.match(await match.innerText(), /870/)
  const morePrompt = (await log()).messages[0].content[0].text
  assert.match(morePrompt, /B0TEST0062/)
  assert.doesNotMatch(morePrompt, /"plan"|"cost"|"memo"/)
  await button(shelf.frame, '算利润').click()
  assert.equal(await shelf.frame.getByLabel('采购价', { exact: true }).inputValue(), '30')
  assert.match(await table.innerText(), /29\.25/)
  publicMock = false
  const photo = await start('?photo')
  await button(photo.frame, '看图找同款').click()
  await page.evaluate(() => {
    window.statusOverride = 'drafted'
  })
  await button(photo.task, '去豆包添加图片').click()
  await photo.frame.getByText(/请在豆包会话附上商品图/).waitFor()
  const draft = (await log()).messages[0]
  assert.equal(draft.send, false)
  assert.equal(draft.version, 1)
  assert.match(draft.message.content[0].text, /没有图/)
  const manual = await start('?manual')
  await manual.search('https://www.amazon.de/dp/B0TEST0002?ref=something')
  await button(manual.task, '打开 Amazon 商品页').click()
  await page.waitForFunction(() => window.log.links.length === 1)
  assert.equal((await log()).links[0], 'https://www.amazon.de/dp/B0TEST0002')
  await manual.task.getByText('手动记下价格').click()
  await manual.task.getByLabel('核价商品').fill('https://www.amazon.com/dp/B0TEST0002')
  await manual.task.getByLabel(/页面售价/).fill('24.99')
  await button(manual.task, '记录并试算').click()
  await manual.task.getByText(/站点与本次查询不符/).waitFor()
  await manual.task.getByLabel('核价商品').fill('B0TEST0002')
  await button(manual.task, '记录并试算').click()
  await manual.frame.getByText(/商家手工核价/).waitFor()
  assert.equal(await manual.frame.getByLabel('单件售价').inputValue(), '24.99')
  assert.equal((await log()).messages.length, 0)

  if (withNetwork) {
    const live = await start('?live')
    await live.frame.locator('.case').first().click()
    await button(live.frame, '按此价试算').first().waitFor({ timeout: 19000 })
    const count = await live.frame.locator('.offer').count()
    await button(live.frame, '按此价试算').first().click()
    await button(live.frame, '更新参考汇率').click()
    await live.frame.getByText(/Frankfurter ·/).waitFor({ timeout: 13500 })
    const fx = Number(await live.frame.getByLabel('汇率').inputValue())
    const price = Number(await live.frame.getByLabel('单件售价').inputValue())
    assert.ok(count && price > 0 && fx > 0)
    console.log('PASS public network in simulated host', { count, price, fx })
  }
  const pro = await start('?enterprise')
  await pro.site.selectOption('UK')
  await pro.search('packing cubes')
  await pro.task.getByRole('combobox').selectOption('direct')
  const direct = button(pro.task, '确认查询一次')
  await aboveInput(pro.frame, direct)
  assert.equal((await log()).tools.length, 0)
  await direct.click()
  await page.waitForFunction(() => window.log.tools.length === 1)
  const request = (await log()).tools[0]
  assert.equal(request.server, 'sorftime')
  assert.equal(request.name, 'product_search')
  assert.equal(request.arguments.amzSite, 'GB')
  assert.equal(request.arguments.searchName, 'packing cubes')
  await pro.frame.getByRole('heading', { name: 'packing cubes', level: 1 }).waitFor()
  assert.match(await pro.frame.locator('main').innerText(), /157/)
  assert.equal((await log()).tools.length, 1)
  assert.equal((await log()).messages.length, 0)

  const seller = await start('?seller')
  await seller.search('desk tray')
  await seller.task.getByRole('combobox').selectOption('sellerDirect')
  const confirm = button(seller.task, '确认查询一次')
  await aboveInput(seller.frame, confirm)
  assert.deepEqual((await log()).tools, [])
  await confirm.click()
  await seller.frame.getByRole('heading', { name: 'desk tray', level: 1 }).waitFor()
  const directLog = await log()
  assert.equal(directLog.tools.length, 1)
  assert.equal(directLog.messages.length, 0)
  const call = directLog.tools[0]
  assert.equal(call.server, 'sellersprite')
  assert.equal(call.name, 'asin_list')
  assert.equal(call.arguments.marketplace, 'US')
  assert.equal(call.arguments.keyword, 'desk tray')
  assert.ok(call.arguments.includeFields.includes('monthlySales'))
  const report = await seller.frame.locator('main').innerText()
  assert.match(report, /卖家精灵/)
  assert.match(report, /近\s*30\s*天/)
  await seller.frame.getByRole('button', { name: /竞品明细/ }).click()
  for (const [asin, sales, reviews] of [
    ['B0TEST1001', '120', '70'],
    ['B0TEST1002', '63', '42'],
  ]) {
    const row = seller.frame.getByRole('row').filter({ hasText: asin })
    await row.getByText(sales, { exact: true }).waitFor()
    await row.getByText(reviews, { exact: true }).waitFor()
  }
  // Several variants may share a parent estimate. Never add them together.
  await button(seller.frame, '市场概况').click()
  assert.equal(await seller.frame.getByText('183', { exact: true }).count(), 0)
  assert.equal((await log()).tools.length, 1)
  assert.deepEqual(failures, [])
  console.log(
    'PASS dist / MCP handshake / public search / no retries / deep link / automatic report import / JSON download / limited host / mocked XYDC, Sorftime and SellerSprite queries',
  )
} finally {
  if (failures.length) console.error('Host diagnostics:', failures.slice(0, 5))
  await browser.close()
}
