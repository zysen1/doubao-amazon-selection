import test from 'node:test'
import assert from 'node:assert/strict'
import { isSellerSpritePayload, normalizeSellerSprite, querySellerSprite } from './sellersprite.js'

// Synthetic responses only. These tests never contact a data service.
const search = { site: 'US', query: 'desk tray' }
const product = {
  asin: 'B0TEST0001',
  title: 'Test desk tray',
  brand: 'Example',
  price: 25.5,
  currency: 'USD',
  monthlySales: 120,
  rating: 4.2,
  reviewCount: 70,
  totalReview: 24,
}
const page = (r = product) => ({ items: [r], dataMode: 'NEAR_30_DAYS', dataMonth: null })
function fixture(response) {
  const calls = []
  return {
    calls,
    async callServerTool(params) {
      calls.push(params)
      if (response instanceof Error) throw response
      return response
    },
  }
}

test('SellerSprite keyword search makes exactly one read, even when more pages are available', async () => {
  const result = {
    ...page(),
    page: { hasMore: true, nextCursor: 12 },
    billing: { chargedUnits: 1, requestId: 'private_id' },
  }
  const host = fixture({
    structuredContent: result,
    content: [{ type: 'text', text: JSON.stringify(result) }],
  })
  const start = Date.now()
  const data = await querySellerSprite(host, search)
  assert.deepEqual(host.calls, [
    {
      server: 'sellersprite',
      name: 'asin_list',
      arguments: {
        marketplace: 'US',
        keyword: 'desk tray',
        searchType: 'TITLE',
        orderField: 'total_units',
        desc: true,
        page: { cursor: 0, size: 12 },
        includeFields: [
          'asin',
          'title',
          'brand',
          'price',
          'currency',
          'rating',
          'reviewCount',
          'monthlySales',
        ],
      },
    },
  ])
  assert.equal(data.site, 'US')
  assert.equal(data.period, '近30天')
  assert.equal(data.date, '')
  assert.ok(Date.parse(data.queriedAt) >= start && Date.parse(data.queriedAt) <= Date.now())
  assert.deepEqual(data.products, [
    {
      asin: product.asin,
      title: product.title,
      brand: product.brand,
      price: product.price,
      sales: 120,
      reviews: 70,
      rating: product.rating,
      url: 'https://www.amazon.com/dp/B0TEST0001',
    },
  ])
  assert.match(data.note, /估算.*父体.*评分人数/)
  assert.match(data.warnings.join(' '), /翻页/)
  assert.doesNotMatch(JSON.stringify(data), /private_id/)
})

test('A UK ASIN stays a single item, not a competitor search. Text results retain zero counts', async () => {
  const raw = page({ ...product, monthlySales: 0, reviewCount: 0, currency: 'GBP' })
  for (const params of [
    { site: 'UK', asin: 'b0test0001' },
    { site: 'GB', query: 'b0test0001' },
  ]) {
    const host = fixture({ content: [{ type: 'text', text: JSON.stringify(raw) }] })
    const data = await querySellerSprite(host, params)
    assert.equal(host.calls.length, 1)
    const request = host.calls[0].arguments
    assert.equal(request.marketplace, 'UK')
    assert.deepEqual(request.asins, [product.asin])
    assert.equal(request.keyword, undefined)
    assert.equal(request.page.size, 1)
    assert.equal(data.query, product.asin)
    assert.equal(data.products[0].sales, 0)
    assert.equal(data.products[0].reviews, 0)
    assert.equal(data.products[0].url, 'https://www.amazon.co.uk/dp/B0TEST0001')
    assert.match(data.note, /仅查询指定 ASIN/)
  }
})

test('No host calls for malformed inputs, unsupported markets or sensitive queries', async () => {
  const host = fixture({ structuredContent: page() })
  for (const params of [
    {},
    { site: 'DE', query: '' },
    { site: 'XX', query: 'cup' },
    { ...search, query: 'a\nb' },
    { ...search, query: 'secret-key: sample' },
    { ...search, query: 'http://example.com' },
    { ...search, asin: 'bad' },
  ])
    await assert.rejects(querySellerSprite(host, params))
  assert.equal(host.calls.length, 0)
  await assert.rejects(querySellerSprite(null, search), /未连接/)
})

test('Provider and host failures take precedence over any echo or mirrored data. Never retry or leak diagnostics', async () => {
  for (const [error, pattern] of [
    [new Error('401 private_marker'), /授权/],
    [new Error('network timeout private_marker'), /网络/],
    [{ isError: true, content: [{ type: 'text', text: 'quota exceeded private_marker' }] }, /额度/],
    [{ structuredContent: { error: { code: 'INVALID_ARGUMENT', message: 'private_marker' } } }, /参数/],
    [{ structuredContent: { data: { ...page(), status: 403, msg: 'private_marker' } } }, /授权/],
    [{ structuredContent: { ...page(), status: 401, code: 'business_error' } }, /授权/],
    [{ structuredContent: { ...page(), metadata: { code: 'quota_exceeded' } } }, /额度/],
    [{ content: [{ type: 'text', text: '429 private_marker' }] }, /频繁/],
    [{ structuredContent: { ...page(), success: false } }, /未完成/],
    [{ structuredContent: { ...page(), code: 'CONTROL_PLANE_UNAVAILABLE' } }, /未完成/],
    [{ content: [] }, /未返回/],
  ]) {
    if (error.structuredContent) error.content = [{ type: 'text', text: JSON.stringify(page()) }]
    const host = fixture(error)
    await assert.rejects(
      querySellerSprite(host, search),
      (e) => pattern.test(e.message) && !e.message.includes('private_marker'),
    )
    assert.equal(host.calls.length, 1)
  }
})

test('Skip malformed rows, no_data, duplicates and words without numbers. Never promote lower bounds to sales', () => {
  const valid = {
    ...page(),
    items: [
      { ...product, asin: 'bad' },
      { ...product, asin: 'B0TEST0002', resultStatus: 'no_data' },
      {
        ...product,
        monthlySales: '100+',
        price: 0,
        rating: 7,
        reviewCount: 20,
        resultStatus: 'PARTIAL',
        amzUnit: 9,
      },
      product,
      { asin: 'B0TEST0004', title: 'Echo' },
      { asin: 'B0TEST0005', price: 3.99, currency: null, monthlySales: '12' },
    ],
  }
  const d = normalizeSellerSprite(valid, search)
  assert.equal(d.products.length, 2)
  assert.equal(d.products[0].sales, null)
  assert.equal(d.products[0].price, null)
  assert.equal(d.products[0].rating, null)
  assert.equal(d.products[1].sales, 12)
  assert.equal(d.products[1].price, null)
  assert.match(d.warnings.join(' '), /币种/)
  for (const row of [{}, { asin: product.asin, title: 'Echo' }, { ...product, resultStatus: 'no_data' }])
    assert.throws(() => normalizeSellerSprite(page(row), search), /未返回/)
})

test('Reject inconsistent site, currency, ASIN and time periods, including nested metadata', async () => {
  for (const payload of [
    { marketplace: 'DE', data: page() },
    page({ ...product, currency: 'JPY' }),
    { metadata: { currency: 'EUR' }, ...page() },
    page({ ...product, marketplace: 'JP' }),
    { ...page(), dataMonth: '202401' },
    { ...page(), dataMode: 'MONTHLY', dataMonth: '202413' },
    { ...page(), endDate: '2999-05-02' },
    { ...page(), asOf: '2024-06-01', dataDate: '2024-06-02' },
  ])
    assert.throws(() => normalizeSellerSprite(payload, search), /不符|周期/)
  assert.throws(() => normalizeSellerSprite(page(), { site: 'US', asin: 'B0TEST0002' }), /不符/)
  assert.throws(() => normalizeSellerSprite(page()), /请选择/)
  const archived = { ...page(), dataMode: 'MONTHLY', dataMonth: '202401' }
  await assert.rejects(querySellerSprite(fixture({ structuredContent: archived }), search), /归档月份/)
})

test('A raw archive can be imported without inventing a day or a query time', () => {
  const archive = {
    result: { data: { marketplace: 'US', dataMode: 'MONTHLY', dataMonth: '202401', items: [product] } },
  }
  assert.ok(isSellerSpritePayload(archive))
  assert.equal(isSellerSpritePayload({ items: [{ asin: product.asin, price: 15 }] }), false)
  assert.equal(isSellerSpritePayload(page({ category: 'pet supplies', monthlySales: 100 })), false)
  const data = normalizeSellerSprite(JSON.stringify(archive))
  assert.equal(data.period, '2024-01')
  assert.equal(data.date, '')
  assert.equal(data.queriedAt, '')
  assert.equal(data.products[0].sales, 120)
  const latest = normalizeSellerSprite(
    { ...page(), asOf: '2025-03-01', queriedAt: '2025-03-04T12:00:00Z' },
    search,
  )
  assert.equal(latest.date, '2025-03-01')
  assert.equal(latest.queriedAt, '2025-03-04T12:00:00.000Z')
})
