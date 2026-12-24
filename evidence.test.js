import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeEvidence } from './evidence.js'
import { parseResearch, summarize } from './research.js'

// Deliberately synthetic fixtures. No network or merchant records.
const asin = 'B000001234',
  parentAsin = 'B000003333',
  site = 'US',
  currency = 'USD'
const url = 'https://www.amazon.com/dp/' + asin
const checkedAt = '2025-04-05T10:00:00+08:00'
const base = { asin, site, currency, checkedAt, url }
const amazon = { ...base, source: 'amazon', tool: 'public', price: 21, title: 'Test item' }
const xy = { ...base, source: 'xydc', tool: 'get_asin_info', brand: 'Test', rating: 4.5 }
const sales = { period: '2025-03', sales: 320, salesScope: 'parent', parentAsin }
const seller = { ...base, ...sales, source: 'seller', tool: 'asin_list', ratingCount: 125 }
const representative = {
  ...xy,
  tool: 'search_products',
  salesScope: 'representative',
  representativeAsin: asin,
  sales: 180,
  period: '近30天',
}
const merge = (...observations) => mergeEvidence({ observations }, site, '测试产品')

test('merge by ASIN and fill individual gaps, keeping the marketplace price and each field source', () => {
  const a = { ...amazon, asin: asin.toLowerCase(), price: '21', url: url + '/ref=test?tag=removed' }
  const b = { ...xy, price: 18, title: 'Other', purchaseHint: '1K+ bought in past month' }
  for (const rows of [
    [b, seller, a],
    [seller, a, b],
  ]) {
    const r = merge(...rows)
    assert.equal(r.products.length, 1)
    assert.deepEqual(r.products[0], {
      asin,
      price: 21,
      url,
      title: 'Test item',
      brand: 'Test',
      rating: 4.5,
      ratingCount: 125,
      purchaseHint: '1K+',
      sales: null,
      reviews: null,
    })
    const d = r.evidence[asin]
    assert.deepEqual(d.fields, {
      price: 'amazon',
      title: 'amazon',
      brand: 'xydc',
      rating: 'xydc',
      ratingCount: 'seller',
      purchaseHint: 'xydc',
    })
    assert.deepEqual(new Set(d.sources), new Set(['amazon', 'seller', 'xydc']))
    assert.match(d.notes.join(' '), /价格冲突/)
    assert.match(d.notes.join(' '), /USD 18/)
    assert.match(r.source, /西柚洞察/)
    assert.doesNotMatch(JSON.stringify(r), /ref=test|removed/)
  }
})
test('monthly estimates never enter product sales or review counts, even after parsing for the desk', () => {
  const r = merge(
    { ...amazon, reviews: 1200, ratingCount: 650, purchaseHint: '50+' },
    seller,
    seller,
    representative,
    { ...base, source: 'sorftime', tool: 'product_search', sales: 90, period: '近30天', salesScope: 'asin' },
  )
  const items = r.evidence[asin].estimates
  assert.equal(items.length, 3)
  assert.deepEqual(
    items.find((v) => v.source === 'seller'),
    { source: 'seller', scope: 'parent', asin: parentAsin, period: '2025-03', sales: 320 },
  )
  assert.deepEqual(
    items.find((v) => v.source === 'xydc'),
    { source: 'xydc', scope: 'representative', asin, period: '近30天', sales: 180 },
  )
  assert.deepEqual(
    items.find((v) => v.source === 'sorftime'),
    { source: 'sorftime', scope: 'asin', asin, period: '近30天', sales: 90 },
  )
  const parsed = parseResearch(JSON.stringify(r))
  assert.equal(summarize(parsed.products).salesCount, 0)
  assert.equal(parsed.products[0].reviews, null)
  assert.equal(parsed.products[0].ratingCount, 650)
  assert.equal(parsed.products[0].purchaseHint, '50+')
})
test('exclude unsupported tools and refuse to convert public thresholds or order trends into point estimates', () => {
  const r = merge(
    { ...amazon, ...sales },
    ...[
      'public',
      'get_asin_info',
      'get_asin_order_trends',
      'get_asin_orders_last_30_days',
      'get_keyword_asin_analysis',
    ].map((tool) => ({ ...representative, tool })),
    { ...seller, tool: 'made_up' },
    { ...seller, source: 'FAKE' },
    { ...representative, representativeAsin: parentAsin },
    { ...representative, salesScope: 'parent' },
    { ...seller, parentAsin: null },
    { ...seller, salesScope: 'asin' },
  )
  assert.deepEqual(r.evidence[asin].estimates, [])
  assert.equal(r.products[0].sales, null)
  assert.equal(r.products[0].purchaseHint, '')
  assert.match(r.evidence[asin].notes.join(''), /未采纳/)
})
test('preserve distinct months, reject unanchored periods, malformed estimates and conflicting duplicates', () => {
  for (const invalid of [
    { checkedAt: null },
    { period: '2025-05' },
    { period: '2025-15' },
    { period: '近7天' },
    { sales: '20+' },
    { sales: -1 },
    { sales: 2.5 },
    { sales: 0 },
    { sales: '0.03' },
    { sales: Infinity },
    { sales: 1e14 },
    { sales: [2] },
    { sales: true },
  ]) {
    const r = merge(amazon, { ...seller, ...invalid })
    assert.deepEqual(r.evidence[asin].estimates, [])
  }
  const months = merge(seller, { ...seller, period: '2025-02' })
  assert.equal(months.evidence[asin].estimates.length, 2)
  const conflict = merge(seller, { ...seller, sales: 101 })
  assert.deepEqual(conflict.evidence[asin].estimates, [])
  assert.match(conflict.evidence[asin].notes.join(' '), /预估值冲突/)
})
test('preserve distinct identifiers, never copy estimates to siblings or to missing target', () => {
  const other = { ...seller, asin: 'B000000023', url: undefined }
  const r = mergeEvidence({ observations: [amazon, other] }, site, 'B001111000')
  assert.equal(r.products.length, 2)
  assert.equal(r.evidence[asin].estimates.length, 0)
  assert.equal(r.evidence[other.asin].estimates[0].asin, parentAsin)
  assert.match(r.note, /目标 ASIN 暂未核实/)
})
test('reject wrong market, links, ASIN, unknown providers and unverified public observations', () => {
  for (const patch of [
    { asin: 'ABC' },
    { asin: null },
    { asin: 'constructor' },
    { url: '' },
    { site: 'CA' },
    { currency: 'CAD' },
    { tool: 'get_asin_info' },
    { source: '__proto__' },
    { source: 'constructor' },
    { url: url.replace('.com', '.com.example.org') },
    { url: url.replace('.com', '.ca') },
    { url: url.replace(asin, parentAsin) },
    { url: 'https://user:test@www.amazon.com/dp/' + asin },
    { url: 'javascript:alert(1)' },
    { url: url + '?asin=' + parentAsin },
    { url: url + '/dp/' + parentAsin },
    { url: 'file:///tmp/x' },
    { ok: false },
    { success: false },
    { error: 'test' },
    { isError: true },
  ]) {
    assert.throws(() => merge({ ...amazon, ...patch }), /同站竞品/)
  }
  assert.equal(merge(amazon, { ...xy, currency: 'EUR' }).products[0].rating, null)
})
test('support official public ASIN pages, marketplace URLs, leading zeroes and page-level metadata', () => {
  const x = { ...xy, tool: 'public', url: 'https://www.xydc.com/opendata/asin-research/US/' + asin }
  assert.equal(merge(x).products[0].url, url)
  assert.throws(() => merge({ ...x, url: x.url.replace('/US/', '/CA/') }))
  const isbn = '0001234567'
  const uk = mergeEvidence(
    {
      site: 'UK',
      currency: 'GBP',
      queriedAt: checkedAt,
      observations: [
        { asin: isbn, source: 'amazon', url: 'https://amazon.co.uk/item/gp/product/' + isbn, price: 20 },
      ],
    },
    'UK',
    'book',
  )
  assert.equal(uk.products[0].url, 'https://www.amazon.co.uk/dp/' + isbn)
  assert.equal(uk.products[0].price, 20)
})
test('ignore impossible dates and unknown prices, prefer a rechecked quote over an older one', () => {
  for (const value of ['2025-02-29', '2025-04-05T25:30Z', '2099-01-01', '2025-02-30T13:47:20Z', 'yesterday'])
    assert.throws(() => merge({ ...amazon, checkedAt: value }))
  const second = { ...amazon, checkedAt: '2025-04-08', available: false, ratingCount: 66 }
  assert.equal(merge(amazon, second).products[0].price, null)
  const r = merge(amazon, second, { ...xy, price: 19 })
  assert.equal(r.products[0].price, 19)
  assert.equal(r.evidence[asin].fields.price, 'xydc')
  assert.match(r.evidence[asin].notes.join(' '), /复查/)
  assert.equal(merge({ ...amazon, currency: undefined, rating: 4 }).products[0].price, null)
  assert.equal(merge({ ...amazon, price: 20, checkedAt: '2025-04-06' }, amazon).products[0].price, 20)
})
test('only keep bounded numeric fields, explicit purchase labels and known source text', () => {
  for (const s of ['50', '200-400', '2K', '0+', '1500件', 50, '<img>', ['100+']]) {
    const r = merge({ ...amazon, purchaseHint: s, reviews: 2, ratingCount: -10, rating: '5.2' })
    const p = r.products[0]
    assert.deepEqual([p.purchaseHint, p.reviews, p.ratingCount, p.rating], ['', null, null, null])
  }
  assert.equal(merge({ ...amazon, purchaseHint: '< 50' }).products[0].purchaseHint, '<50')
  assert.equal(merge({ ...amazon, ratingCount: 0, purchaseHint: '2.5K+' }).products[0].ratingCount, 0)
  for (const price of [-0.2, 0, '$48', '16–20', '£9.32', '3e5', null, false, {}])
    assert.equal(merge({ ...amazon, rating: 4.2, price }).products[0].price, null)
})
test('Keep grouped order labels separate from a lower monthly rank estimate and flag the discrepancy', () => {
  const row = {
    ...amazon,
    source: 'shelf',
    tool: 'asin_badge',
    observedDate: '2025-04-05',
    sales: 190,
    salesScope: 'bsr',
    period: '月销估算',
  }
  for (const purchaseHint of ['2,000+', '2K+', '2000+']) {
    const d = merge(row, { ...xy, tool: 'public', purchaseHint })
    assert.equal(d.products[0].purchaseHint, purchaseHint)
    assert.equal(d.products[0].sales, null)
    assert.equal(d.evidence[asin].estimates[0].sales, 190)
    assert.match(d.evidence[asin].notes.join(' '), /购买提示下限/)
  }
  for (const bad of ['1,22+', '001,000+', '1,000', '1,00,000+'])
    assert.equal(merge({ ...amazon, purchaseHint: bad }).products[0].purchaseHint, '')
})
test('never propagate credentials, merchant fields, diagnostics or user-provided evidence', () => {
  const r = mergeEvidence(
    {
      apiKey: 'NOT_FOR_OUTPUT',
      evidence: { [asin]: { estimates: [{ sales: 999 }] } },
      observations: [
        {
          ...amazon,
          title: 'Bearer NOT_FOR_OUTPUT',
          brand: 'secretKey=NOT_FOR_OUTPUT',
          memo: 'NOT_FOR_OUTPUT',
          plan: { cost: 88 },
          url: url + '?token=NOT_FOR_OUTPUT',
        },
        { ...seller, error: 'NOT_FOR_OUTPUT' },
      ],
    },
    'US',
    'book',
  )
  assert.doesNotMatch(JSON.stringify(r), /NOT_FOR_OUTPUT|999|cost/)
  assert.equal(r.products[0].title, '')
  assert.equal(r.products[0].brand, '')
})
test('fail closed on bad envelopes and unrelated tasks', () => {
  for (const bad of [
    null,
    {},
    'test',
    { observations: [] },
    { ok: false, observations: [amazon] },
    { query: 'related product', observations: [amazon] },
    { site: 'JP', observations: [amazon] },
    { currency: 'EUR', observations: [amazon] },
    { observations: Array(5001).fill(amazon) },
  ])
    assert.throws(() => mergeEvidence(bad, 'US', 'test'))
  assert.throws(() => mergeEvidence({ observations: [amazon] }, 'constructor', 'test'))
  assert.throws(() => mergeEvidence({ observations: [amazon] }, 'US', 'apiKey=abc'))
})
test('round trip stores only clean observations with individual timestamps, conflicts and scope', () => {
  const xydcUrl = 'https://www.xydc.com/opendata/asin-research/US/' + asin
  const r = merge(
    { ...xy, tool: 'public', url: xydcUrl + '?mcp_token=SCRUB_ME', price: 12, checkedAt: '2025-04-02' },
    {
      ...amazon,
      url: url + '?tag=SCRUB_ME',
      title: 'secretKey=SCRUB_ME',
      price: 19,
      sales: 888,
      period: '近30天',
      salesScope: 'asin',
      purchaseHint: '100+',
      memo: 'SCRUB_ME',
    },
    { ...xy, checkedAt: '2025-04-04T15:20:00Z', brand: 'safe', currency: null, price: 90000 },
    { ...xy, checkedAt: '2025-04-06', available: false, price: 5000 },
    seller,
    seller,
    representative,
    { ...seller, checkedAt: '2099-01-01' },
    { ...seller, url: 'https://example.org/unsafe' },
  )
  const encoded = JSON.stringify(r)
  assert.doesNotMatch(encoded, /SCRUB_ME|888|90000|5000|2099|unsafe|memo/)
  assert.equal(r.observations.length, 6)
  assert.equal(r.observations.find((row) => row.source === 'amazon').url, url)
  assert.equal(r.observations.find((row) => row.url === xydcUrl).checkedAt, '2025-04-02')
  assert.equal(r.observations.find((row) => row.source === 'seller').checkedAt, '2025-04-05T02:00:00.000Z')
  assert.equal(r.observations.find((row) => row.source === 'seller').parentAsin, parentAsin)
  assert.equal(r.observations.find((row) => row.tool === 'search_products').representativeAsin, asin)
  const loaded = JSON.parse(encoded)
  loaded.products[0].sales = 12345
  loaded.evidence[asin].fields.price = 'seller'
  loaded.evidence[asin].estimates[0].sales = 10000000
  assert.deepEqual(mergeEvidence(loaded, site, r.query), r)
})
