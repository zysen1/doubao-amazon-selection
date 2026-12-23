import test from 'node:test'
import assert from 'node:assert/strict'
import { freshness, origin, parseInput, promptFor, rateFor, record, report, toCSV } from './engine.js'
import { parseResearch, timestamp } from './research.js'

// Fixed clock and synthetic listings only. No account or live connection is used.
const checked = '2026-03-11T02:00:00.000Z'
const now = Date.parse(checked)
const product = { asin: 'B0TEST0001', title: '测试样品 A', price: 12 }
const make = (fields) => record({ ...fields, query: '测试样品', site: 'US' })
const restore = (r) => parseInput(JSON.stringify({ format: 'amazon-selection-v1', list: [r] })).archive[0]
const fx = { amount: 1, base: 'GBP', date: '2026-03-10', rates: { CNY: 9.125 } }

test('A rate refresh asks only for the marketplace currency and CNY, keeping the quote day', async (t) => {
  t.mock.method(Date, 'now', () => now)
  const fetcher = t.mock.fn(async (url, options) => {
    const request = new URL(url)
    assert.equal(request.origin, 'https://api.frankfurter.dev')
    assert.deepEqual(Object.fromEntries(request.searchParams), { from: 'GBP', to: 'CNY' })
    assert.equal(options.credentials, 'omit')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.equal(options.redirect, 'error')
    assert.equal(options.body, undefined)
    return Response.json(fx)
  })
  assert.deepEqual(await rateFor('UK', fetcher), { rate: 9.125, date: fx.date })
  assert.equal(fetcher.mock.callCount(), 1)
  await assert.rejects(rateFor('XX', fetcher))
  assert.equal(fetcher.mock.callCount(), 1)
})

test('Stale, future, malformed and wrong-currency quotes fail without a made-up rate', async (t) => {
  t.mock.method(Date, 'now', () => now)
  for (const changes of [
    { date: '2026-03-02' },
    { date: '2026-03-15' },
    { date: '2026-02-30' },
    { base: 'USD' },
    { amount: 2 },
    { rates: { USD: 1.12 } },
    { rates: { CNY: 0 } },
    { rates: { CNY: -1 } },
    { rates: { CNY: '9.125' } },
  ]) {
    await assert.rejects(
      rateFor('UK', async () => Response.json({ ...fx, ...changes })),
      /汇率|币种|日期/,
    )
  }
  await assert.rejects(
    rateFor('UK', async () => Response.json(fx, { status: 503 })),
    /汇率/,
  )
})

test('Collection dates and zoned query timestamps never fill the statistics date', () => {
  for (const key of ['collectedAt', 'fetchedAt', '查询日期', '采集日期', '查询时间']) {
    const data = parseResearch({ [key]: '2026-03-11T10:00:00+08:00', products: [product] })
    assert.equal(data.queriedAt, checked)
    assert.equal(data.date, '')
    assert.match(freshness(data, now), /统计日未提供/)
  }
  const actual = parseResearch({ 统计日期: '2026-03-01', queriedAt: checked, products: [product] })
  assert.equal(actual.date, '2026-03-01')
  assert.equal(actual.queriedAt, checked)
  assert.match(freshness(actual, now), /统计日 2026-03-01.*历史数据/)
  const undated = parseResearch({ date: fx.date, products: [product] })
  assert.ok(!undated.queriedAt)
  assert.match(freshness(undated, now), /查询时间未知/)
  assert.equal(timestamp('2026-02-30T00:00:00Z'), '')
  assert.equal(timestamp('2026-03-01 garbage'), '')
  assert.match(freshness({ queriedAt: '2026-03-15T12:00:00Z' }, now), /异常/)
})

test('Multiple snapshots do not get a single spurious reporting date', () => {
  const data = parseResearch({
    products: [
      { ...product, date: '2026-03-01', queriedAt: '2026-03-01T00:00:00Z' },
      { ...product, asin: 'B0TEST0002', date: '2026-03-10', queriedAt: checked },
    ],
  })
  assert.equal(data.date, '')
  assert.ok(!data.queriedAt)
  assert.match(data.warnings.join(' '), /多个日期|多个统计日/)
})

test('History case zero remains a labeled example after archive restore and report export', () => {
  const r = restore(
    make({
      caseNo: 0,
      example: true,
      source: '内部练习样本',
      date: '2025-12-01',
      products: [product],
      warnings: ['历史练习数据', '历史练习数据'],
    }),
  )
  assert.equal(r.caseNo, 0)
  assert.equal(r.restored, true)
  assert.equal(origin(r), '历史案例')
  assert.equal(r.date, '2025-12-01')
  assert.ok(!r.queriedAt)
  assert.equal(r.warnings.filter((m) => m === '历史练习数据').length, 1)
  const md = report(r)
  for (const label of ['历史案例', '内部练习样本', '2025-12-01', '演示成本', '历史练习数据'])
    assert.ok(md.includes(label), label)
})

test('A saved MCP lookup retains the original tool and times without claiming a new query', () => {
  const original = make({
    channel: 'mcp',
    source: 'Sorftime · product_search',
    date: fx.date,
    queriedAt: checked,
    products: [product],
  })
  const r = restore(original)
  assert.equal(r.channel, 'mcp')
  assert.equal(r.source, original.source)
  assert.equal(r.queriedAt, checked)
  assert.equal(r.date, fx.date)
  assert.match(origin(r), /项目快照.*Sorftime/)
  assert.match(report(r), /项目快照.*Sorftime/)
})

test('Store offers retain variant, link and independent timestamps through repeated backup', () => {
  const offer = {
    title: '测试款 A',
    variant: '深蓝 / 大号',
    price: 16.25,
    url: 'https://shop.example.invalid/products/test?variant=22&country=US',
    updatedAt: '2026-03-04T00:15:00.000Z',
  }
  const original = make({
    source: '测试店铺',
    store: 'shop.example.invalid',
    term: 'fixture',
    queriedAt: checked,
    products: [offer],
    priced: offer.title + ' · ' + offer.variant,
    fxDay: fx.date,
    plan: { price: offer.price, fx: '7.21' },
    warnings: ['核对套装件数'],
  })
  const r = restore(restore(original))
  assert.match(origin(r), /项目快照.*独立站/)
  for (const field of ['store', 'source', 'term', 'priced', 'queriedAt', 'fxDay'])
    assert.equal(r[field], original[field])
  for (const [k, v] of Object.entries(offer)) assert.equal(r.products[0][k], v, k)
  assert.equal(r.date, '')
  assert.equal(r.products[0].sales, null)
  assert.equal(r.products[0].reviews, null)
  assert.equal(r.plan.fx, '7.21')
  assert.equal(r.plan.price, String(offer.price))
  const md = report(r)
  for (const value of [offer.url, original.priced, '$16.25', '官网标价', '核对套装件数', fx.date])
    assert.ok(md.includes(value), value)
  assert.doesNotMatch(md, /amazon\.com\/dp\/|统计日 2026-03-04/)
})

test('Review excerpts remain deduplicated, attributable and distinct from a mention count', () => {
  const quotes = ['B0TEST0001 侧放渗漏', 'B0TEST0002 盖口渗水']
  const data = parseResearch({
    painPoints: [{ issue: '盖口渗漏', evidence: [quotes[0], quotes[0], '', quotes[1]], action: '复核密封圈' }],
  })
  const r = restore(make(data))
  assert.deepEqual(r.painPoints[0].evidence, quotes)
  assert.equal(r.painPoints[0].count, null)
  assert.ok(report(r).includes(quotes[0]))
  assert.ok(report(r).includes(quotes[1]))
  const local = promptFor(r, 'sample', 'local')
  assert.ok(local.includes(quotes[0]))
  assert.match(local, /不联网/)
  assert.match(local, /验收/)
  const review = promptFor(r, 'reviews', 'free')
  assert.doesNotMatch(review, /侧放渗漏|盖口渗水/)
  assert.match(review, /"evidence"/)
  assert.match(review, /不含个人信息|匿名|隐去/)
})

test('Reviewer identifiers are excluded from excerpts, backups, sample drafts and reports', () => {
  const data = parseResearch({
    B0TEST0001: {
      reviews: [
        {
          rating: 1,
          body: '测试问题 A',
          email: 'buyer@example.invalid',
          name: 'private-buyer',
          order: 'private-order',
        },
        { rating: 5, body: '不相关好评' },
      ],
    },
  })
  const r = restore(make(data))
  assert.equal(r.painPoints[0].count, null)
  for (const out of [JSON.stringify(data), JSON.stringify(r), promptFor(r, 'sample', 'local'), report(r)]) {
    assert.match(out, /测试问题 A/)
    assert.doesNotMatch(out, /private-buyer|private-order|buyer@example|不相关好评/)
  }
})

test('Market and photo prompts omit private costs, contacts and unneeded store fields', () => {
  const r = make({
    store: 'shop.example.invalid',
    source: 'internal-source',
    memo: 'internal-contact',
    plan: { cost: '9675.21' },
    products: [
      { title: '样品名', variant: '蓝色测试款', price: 9471.11, url: 'https://shop.example.invalid/private' },
    ],
  })
  for (const action of ['market', 'rivals', 'photo']) {
    const text = promptFor(r, action, 'free')
    assert.doesNotMatch(text, /internal-|9675\.21|9471\.11|shop\.example\.invalid/)
    assert.match(text, /"queriedAt"/)
    if (action === 'photo') {
      assert.match(text, /OCR.*待核实/)
      assert.doesNotMatch(text, /样品名|蓝色测试款/)
    } else {
      assert.match(text, /样品名.*蓝色测试款/)
    }
  }
})

test('Exported excerpts cannot inject spreadsheet formulas or Markdown links', () => {
  const evidence = ['=3+7', '[样本](https://example.invalid)', '<script>']
  const r = restore(make({ painPoints: [{ issue: '表面缺陷', evidence }] }))
  assert.doesNotMatch(report(r), /\[样本\]\(|<script>/)
  assert.match(toCSV([r.painPoints[0].evidence]), /"'=3\+7"/)
})

test('Email addresses and order numbers inside reviews stay out of saved records and drafts', () => {
  const address = 'fixture+demo@example.invalid'
  const order = '000-1234567-7654321'
  const raw = '测试接缝开裂 ' + address + ' / ' + order
  for (const input of [
    { B0TEST0001: { reviews: [{ rating: 2, body: raw }] } },
    { painPoints: [{ issue: raw, evidence: ['B0TEST0001 ' + raw], action: '检查接缝' }] },
  ]) {
    const data = parseResearch(input)
    const r = restore(make(data))
    for (const text of [JSON.stringify(data), JSON.stringify(r), promptFor(r, 'sample', 'local'), report(r)]) {
      assert.match(text, /测试接缝开裂/)
      assert.ok(!text.includes(address))
      assert.ok(!text.includes(order))
    }
  }
})
