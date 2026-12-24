// Offline preview check. All prices, rates, listings and review excerpts are fixtures.
// The separate network smoke test is test-live.mjs.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const preview = new URL('./release/跨境电商选品预览.html', import.meta.url).href
const dir = fileURLToPath(new URL('./.scratch/selection/', import.meta.url))
fs.mkdirSync(dir, { recursive: true })
const now = new Date().toISOString()
const today = now.slice(0, 10)
const fixture = {
  query: '测试款旅行杯',
  site: 'DE',
  currency: 'EUR',
  source: '人工测试夹具',
  date: today,
  products: [
    { asin: 'B000000011', title: '杯子甲', brand: '甲', price: 24.5, sales: 370, reviews: 20 },
    { asin: 'B000000012', title: '杯子乙', brand: '乙', price: 40, sales: 22, reviews: 76 },
  ],
  keywords: [{ word: 'Reisebecher', volume: 320 }],
  painPoints: [
    { issue: '杯盖渗漏', count: 1, action: '倒置检查密封圈', evidence: ['测试评论 01 · 倒置后杯盖漏水'] },
  ],
}
const keyboard = {
  vendor: 'Keychron',
  title: '测试键盘',
  updatedAt: now,
  availableForSale: true,
  onlineStoreUrl: 'https://www.keychron.com/products/fixture',
  variants: {
    nodes: [
      {
        id: 'gid://shopify/ProductVariant/123',
        title: '缺货款',
        availableForSale: false,
        price: { amount: '8', currencyCode: 'USD' },
      },
      {
        id: 'gid://shopify/ProductVariant/456',
        title: '测试白色款',
        availableForSale: true,
        price: { amount: '40.0', currencyCode: 'USD' },
      },
    ],
  },
}

const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({
  headless: true,
  timeout: 90000,
  ...(fs.existsSync(chrome) ? { executablePath: chrome } : {}),
})
const page = await browser.newPage({ viewport: { width: 980, height: 820 } })
page.setDefaultTimeout(30000)
page.setDefaultNavigationTimeout(60000)
const requests = [],
  errors = []
page.on('pageerror', (error) => errors.push(error.message))
await page.route(/^https?:/, async (route) => {
  const req = route.request(),
    url = new URL(req.url())
  const headers = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  }
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
  if (
    url.origin === 'https://www.keychron.com' &&
    /^\/api\/\d{4}-\d{2}\/graphql\.json$/.test(url.pathname) &&
    req.method() === 'POST'
  ) {
    requests.push(req.postDataJSON().variables)
    return route.fulfill({
      headers,
      json: { data: { localization: { country: { isoCode: 'US' } }, search: { nodes: [keyboard] } } },
    })
  }
  if (url.href === 'https://api.frankfurter.dev/v1/latest?from=USD&to=CNY' && req.method() === 'GET') {
    requests.push('USD/CNY')
    return route.fulfill({ headers, json: { amount: 1, base: 'USD', rates: { CNY: 7 }, date: today } })
  }
  errors.push('Unexpected HTTP request to ' + url.origin)
  return route.abort()
})

const btn = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => btn(name).first().click()
const label = (name) => page.getByLabel(name, { exact: true })
const txt = (text) => page.getByText(text).first().waitFor()
const shot = (name) => page.screenshot({ path: dir + name + '.png' })
async function load() {
  await page.goto(preview)
  await label('选品搜索').waitFor()
  await page.evaluate(() => document.querySelector('#covers').decode())
}
async function testWidth(tag, ...widths) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 500 ? 790 : 820 })
    const ov = await page.evaluate(() =>
      Math.max(
        document.getElementById('root').scrollWidth - window.innerWidth,
        document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    assert(ov < 2, tag + ' overflow ' + width + ' ' + ov)
    if ([375, 980].includes(width)) await shot(tag + width)
  }
}
async function download(name) {
  const event = page.waitForEvent('download')
  await click(name)
  return fs.readFileSync(await (await event).path(), 'utf8')
}
const upload = (name, mimeType, contents) =>
  label('选择文件').setInputFiles({
    name,
    mimeType,
    buffer: Buffer.from(contents),
  })

try {
  await load()
  await testWidth('home', 320, 375, 490, 651, 760, 900, 1330, 980)
  assert.equal(await label('选品搜索').inputValue(), '')
  assert.equal(await btn('卖家精灵查销量').count(), 0)
  assert.equal(await btn('豆包查竞品').isVisible(), true)
  await click('更多选项')
  const product = label('商品名称或链接')
  await product.waitFor()
  assert.equal(await product.inputValue(), '')
  const provider = page.getByRole('dialog').getByRole('combobox')
  assert.equal(await provider.inputValue(), 'free')
  await provider.selectOption('seller')
  assert.equal(await btn('复制到豆包使用').isDisabled(), true)
  await product.fill('https://www.amazon.de/dp/B000000011')
  await txt('德国站 · Amazon')
  assert.equal(await btn('复制到豆包使用').isEnabled(), true)
  await provider.selectOption('xydc')
  await page.getByText('查看发给豆包的内容').click()
  const xydcPrompt = await page.locator('dialog textarea[readonly]').inputValue()
  assert.match(xydcPrompt, /西柚/)
  assert.match(xydcPrompt, /B000000011/)
  await click('关闭')
  assert.deepEqual(requests, [])
  const first = page.locator('.case').first()
  assert.match(await first.innerText(), /Keychron/)
  await first.click()
  await txt('测试键盘')
  await txt('测试白色款')
  assert.equal(await page.getByText('缺货款').count(), 0)
  assert.deepEqual(requests, [{ q: 'keyboard', country: 'US' }])
  await testWidth('offers', 320, 375, 650, 980)

  await click('按此价试算')
  assert.equal(+(await label('单件售价').inputValue()), 40)
  assert.equal(await label('采购价').inputValue(), '')
  await click('更新参考汇率')
  await page.waitForFunction(() => Number(document.querySelector('input[aria-label="汇率"]')?.value) === 7)
  assert.equal(requests[1], 'USD/CNY')
  for (const [field, value] of Object.entries({
    采购价: 70,
    头程: 10,
    履约费: 4,
    平台佣金: 15,
    广告占比: 10,
    退货预留: 5,
    其他费用: 4,
    目标贡献率: 15,
  }))
    await label(field).fill(String(value))
  await txt('达标采购上限')
  await txt('¥84.00')
  await txt('¥112.00')
  await testWidth('profit', 320, 375, 980)
  await label('采购价').fill('999')
  await txt('投放前已亏损')
  await label('采购价').fill('70')
  await label('选品笔记').fill('只保存在项目里的备注')
  await click('加入对比')
  const report = await download('导出报告')
  for (const value of ['只保存在项目里的备注', 'variant=456', '测试白色款', '¥84.00', today])
    assert.ok(report.includes(value), value)

  await click('跨境电商选品')
  await click('导入竞品表')
  await label('粘贴数据').fill(JSON.stringify(fixture))
  await txt('2 款竞品')
  await click('生成报告')
  await txt('€32.25')
  await txt('392')
  await click('加入对比')
  await testWidth('detail', 320, 375, 650, 980)
  await page
    .locator('button.bar')
    .filter({ has: page.locator('b', { hasText: /^[1-9]/ }) })
    .first()
    .click()
  await txt('按此价试算')
  await testWidth('rivals', 320, 375, 980)
  await click('关键词与差评')
  await txt('杯盖渗漏')
  await txt('倒置检查密封圈')
  await page.locator('.issue summary').click()
  await txt(fixture.painPoints[0].evidence[0])
  await testWidth('voice', 320, 375, 980)
  await page.locator('button.word').first().click()
  await txt('德国站 · Amazon')
  assert.equal(await page.locator('dialog .body h2').innerText(), 'Reisebecher')
  await click('关闭')
  await click('生成打样清单')
  await page.getByText('查看发给豆包的内容').click()
  const prompt = await page.locator('dialog textarea[readonly]').inputValue()
  assert.match(prompt, /倒置后杯盖漏水/)
  assert.doesNotMatch(prompt, /只保存在项目里的备注/)
  await click('关闭')

  await page.locator('nav button').filter({ hasText: '候选对比' }).click()
  await testWidth('compare', 320, 375, 980)
  const csv = await download('导出对比')
  assert.ok(csv.includes(fixture.query) && csv.includes('Keychron') && csv.includes('¥84.00'))
  const backup = await download('保存项目')
  const records = JSON.parse(backup).list
  assert.equal(records.length, 2)
  assert.ok(records.every((record) => record.pinned))
  const saved = records.find((record) => record.store === 'www.keychron.com')
  assert.equal(saved.fxDay, today)
  assert.match(saved.products[0].url, /variant=456/)
  await load()
  await click('导入竞品表')
  await upload('restore.json', 'application/json', backup)
  await click('恢复项目')
  await txt(fixture.query)
  await click('打开 ' + saved.query)
  await txt('项目快照')
  await txt('测试白色款')
  await click('算利润')
  assert.equal(await label('采购价').inputValue(), '70')
  assert.equal(+(await label('汇率').inputValue()), 7)
  assert.equal(await label('选品笔记').inputValue(), '只保存在项目里的备注')

  await click('跨境电商选品')
  await click('还没想好卖什么')
  await txt('首批预算')
  await shot('start')
  await click('关闭')
  await click('看图找同款')
  await txt('拍了照片')
  await click('关闭')
  await click('导入竞品表')
  await label('粘贴数据').fill('{"ideas":[{"query":"测试收纳袋","note":"先核对尺寸"}]}')
  await click('加入候选对比')
  await txt('测试收纳袋')
  await click('跨境电商选品')
  await label('选品搜索').fill('https://www.amazon.de/dp/B000000011?tag=test')
  await click('豆包查竞品')
  await txt('德国站 · Amazon')
  await txt('B000000011')
  await click('关闭')

  await click('导入竞品表')
  await upload(
    'rivals.csv',
    'text/csv',
    'ASIN,品牌,价格,月销量,评论数,站点\nB000000081,A,19.50,51,7,DE\nB000000082,B,30,23,18,DE',
  )
  await label('调研名称').fill('CSV 测试')
  await click('生成报告')
  await txt('€24.75')
  await txt('74')
  assert.deepEqual(requests, [{ q: 'keyboard', country: 'US' }, 'USD/CNY'])
  assert.deepEqual(errors, [])
  console.log(
    'PASS offline preview fixtures: storefront, FX, profit, comparison, exports, restore, JSON/CSV, reviews, keywords, prompts, responsive widths',
  )
} catch (e) {
  await shot('failure').catch(() => {})
  console.error(
    errors,
    await page
      .locator('body')
      .innerText()
      .catch(() => ''),
  )
  throw e
} finally {
  await browser.close()
}
