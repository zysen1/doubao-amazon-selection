import test from 'node:test'
import assert from 'node:assert/strict'
import { queryXY, checkXY } from './xydc.js'
import { mergeEvidence } from './evidence.js'

// All data and server replies are synthetic. No provider is contacted.
const site = 'US',
  asin = 'B001112222',
  query = 'keyboard',
  other = 'B002223333'
const quota = 'get_account_credit_quota',
  keyword = 'get_keyword_asin_analysis',
  search = 'search_products',
  info = 'get_asin_info',
  orders = 'get_asin_orders_last_30_days'
const free = {
  planId: 'FREE',
  planName: '免费套餐',
  accountStatus: 'ACTIVE',
  callable: true,
  restrictions: [],
  weekly: { status: 'ACTIVE', limit: 10000, used: 9900, remaining: 100 },
  monthly: { status: 'ACTIVE', limit: 30000, used: 29910, remaining: 90 },
  maxSingleCall: 90,
  totalAvailable: 90,
  creditPacks: { count: 0, remaining: 0, earliestExpiring: null },
}
const item = {
  asin,
  country: site,
  price: '29.99',
  stars: '4.2',
  ratings: '177',
  title: 'Fixture',
  currency: 'USD',
  amazonUrl: 'https://www.amazon.com/dp/' + asin + '?tag=SCRUB_ME',
}
const listed = { asin, country: site, asinInfo: item, sales: '50+' }
const representative = {
  country: site,
  primaryAsin: asin,
  sales: { value: 583 },
  priceDistribution: { value: 77 },
  brand: 'Test',
}
function mock(extra = {}) {
  const replies = {
    [quota]: { structuredContent: free },
    [keyword]: { list: [listed] },
    [info]: { entities: [item] },
    [orders]: { country: site, entities: [{ asin, orders: '1K+' }] },
    [search]: { list: [representative] },
    ...extra,
  }
  const calls = []
  return {
    calls,
    async callServerTool(req) {
      calls.push(req)
      const result = replies[req.name]
      if (result instanceof Error) throw result
      return result
    },
  }
}
function names(w) {
  return w.calls.map((c) => c.name)
}
const lookup = (w) => queryXY(w, { site, query })
const byId = (w) => queryXY(w, { site, query: asin, asin })
test('authorization checks use the one free method only and never log or expose account details', async () => {
  const w = mock({
    [quota]: { content: [{ type: 'text', text: JSON.stringify({ data: { ...free, user: 'SCRUB_ME' } }) }] },
  })
  const response = await checkXY(w)
  assert.equal(response.usable, true)
  assert.doesNotMatch(JSON.stringify(response), /SCRUB_ME/)
  assert.deepEqual(w.calls, [{ server: 'xydc', name: quota, arguments: {} }])
  assert.equal((await checkXY(null)).usable, false)
  await lookup(w)
  assert.deepEqual(names(w), [quota, quota, keyword, search])
})
test('unknown, disabled, exhausted, inconsistent or paid quota cannot result in metered calls', async () => {
  for (const patch of [
    { accountStatus: 'DISABLED' },
    { weekly: undefined },
    { monthly: { ...free.monthly, status: 'EXHAUSTED' } },
    { weekly: { ...free.weekly, remaining: -2 } },
    { weekly: { ...free.weekly, used: 1 } },
    { monthly: { ...free.monthly, remaining: 14, used: 29986 }, maxSingleCall: 14, totalAvailable: 14 },
    { restrictions: ['WEEKLY_EXHAUSTED'] },
    { restrictions: null },
    { callable: false },
    { creditPacks: undefined },
    { creditPacks: { count: 1, remaining: 0 } },
    { creditPacks: { count: 0, remaining: 15 } },
    { creditPacks: { count: 0, remaining: 0, earliestExpiring: { remaining: 1 } } },
    { maxSingleCall: 400 },
    { totalAvailable: 120 },
    { planName: 'Pro', planId: 'custom' },
    { planName: 'PAID' },
    { planId: 'VIP' },
  ]) {
    const w = mock({ [quota]: { ...free, ...patch } })
    await assert.rejects(lookup(w))
    assert.deepEqual(names(w), [quota])
  }
})
test('legacy or ambiguous responses and diagnostic text never expose credentials', async () => {
  for (const reply of [
    new Error('Auth token=SCRUB_ME'),
    { isError: true, message: 'SCRUB_ME' },
    { code: 403, data: free },
    { content: [{ type: 'text', text: 'error SCRUB_ME ' + JSON.stringify(free) }] },
    {
      content: [
        { type: 'text', text: JSON.stringify(free) },
        { type: 'text', text: 'SCRUB_ME' },
      ],
    },
    {
      isError: false,
      structuredContent: { accountStatus: 'ACTIVE', weekly: free.weekly, monthly: free.monthly },
    },
  ]) {
    const w = mock({ [quota]: reply })
    const check = await checkXY(w)
    assert.equal(check.usable, false)
    assert.doesNotMatch(check.message, /SCRUB_ME/)
    await assert.rejects(lookup(w), (e) => !e.message.includes('SCRUB_ME'))
    assert.deepEqual(names(w), [quota, quota])
  }
})
test('keyword lookup caps each page, matches representative sales and keeps an actual quoted price', async () => {
  const w = mock({
    [keyword]: { result: { content: [{ type: 'text', text: JSON.stringify({ list: [listed] }) }] } },
  })
  const result = await lookup(w)
  assert.deepEqual(names(w), [quota, keyword, search])
  assert.deepEqual(w.calls[1], {
    server: 'xydc',
    name: keyword,
    arguments: { country: site, keyword: query, page: 1, page_size: 20 },
  })
  assert.deepEqual(w.calls[2].arguments, {
    country: site,
    query,
    page: 1,
    pageSize: 10,
    cycleFilter: { period: 'last30days' },
  })
  assert.doesNotMatch(JSON.stringify(result), /SCRUB_ME/)
  const r = mergeEvidence(result, site, query)
  assert.equal(r.products.length, 1)
  const p = r.products[0]
  assert.equal(p.asin, asin)
  assert.equal(p.price, 29.99)
  assert.equal(p.rating, 4.2)
  assert.equal(p.ratingCount, 177)
  assert.equal(p.sales, null)
  assert.equal(p.purchaseHint, '50+')
  assert.deepEqual(r.evidence[asin].estimates, [
    { source: 'xydc', scope: 'representative', asin, period: '近30天', sales: 583 },
  ])
})
test('ASIN uses a single entity, one bulk order call, then a single representative record', async () => {
  const w = mock()
  const result = await byId(w)
  assert.deepEqual(names(w), [quota, info, orders, search])
  for (const c of w.calls.slice(1, 3)) assert.deepEqual(c.arguments, { country: site, asins: [asin] })
  assert.deepEqual(w.calls[3].arguments, {
    country: site,
    query: asin,
    page: 1,
    pageSize: 1,
    cycleFilter: { period: 'last30days' },
  })
  const r = mergeEvidence(result, site, asin)
  assert.equal(r.products[0].purchaseHint, '1K+')
  assert.equal(r.products[0].price, 29.99)
  assert.equal(r.evidence[asin].estimates.length, 1)
})
test('do not infer sales, order thresholds, current price or scope from invalid, unrelated or mixed data', async () => {
  for (const patch of [
    { primaryAsin: other },
    { country: 'CA' },
    { asin: other },
    { currency: 'EUR' },
    { sales: 100 },
    { sales: { value: '50+' } },
    { sales: { value: 0 } },
    { cycleFilter: { cycle: 'monthly' } },
  ]) {
    const w = mock({
      [keyword]: { list: [{ ...listed, sales: 500 }] },
      [search]: { list: [{ ...representative, ...patch }] },
    })
    const r = mergeEvidence(await lookup(w), site, query)
    assert.deepEqual(r.evidence[asin].estimates, [])
    assert.equal(r.products[0].purchaseHint, '')
    assert.equal(r.products[0].price, 29.99)
    assert.equal(r.products[0].sales, null)
  }
})
test('partial failure preserves good data, never retries and does not echo the error', async () => {
  const w = mock({ [orders]: new Error('SCRUB_ME') })
  const result = await byId(w)
  assert.deepEqual(names(w), [quota, info, orders])
  assert.equal(result.observations[0].price, 29.99)
  assert.ok(result.warnings.length > 0)
  assert.doesNotMatch(JSON.stringify(result), /SCRUB_ME/)
})
test('failed, mixed or empty results stop before any optional query', async () => {
  for (const reply of [
    { list: [] },
    { list: Array(21).fill(listed) },
    { result: { error: 'SCRUB_ME', list: [listed] } },
    { list: [{ ...listed, country: 'CA' }] },
    { list: [{ ...listed, asinInfo: { ...item, asin: other } }] },
    { list: [{ ...listed, asinInfo: { ...item, currency: 'CAD' } }] },
    { list: [{ ...listed, asinInfo: { ...item, amazonUrl: 'https://example.org' } }] },
  ]) {
    const w = mock({ [keyword]: reply })
    await assert.rejects(lookup(w), (e) => !e.message.includes('SCRUB_ME'))
    assert.deepEqual(names(w), [quota, keyword])
  }
})
test('reject unsafe keywords, sites and ASIN mismatches before contacting any provider', async () => {
  const w = mock()
  for (const input of [
    { site, query: 'token=SCRUB_ME' },
    { site, query, asin },
    { site: 'constructor', query },
    { site, query: 'https://example.org' },
    { site, query: 'Bearer SCRUB_ME' },
  ])
    await assert.rejects(queryXY(w, input))
  assert.equal(w.calls.length, 0)
})
