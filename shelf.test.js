import test from 'node:test'
import assert from 'node:assert/strict'
import { publicTerm, normalizeBadge, shelfURL, queryShelf } from './shelf.js'

const id = (i) => 'B0CASE' + String(i).padStart(4, '0')
const asin = id(1)
const title = 'Travel Packing Cubes 6 Piece'
const hit = (i, name = title) => ({ id: 'asin:' + id(i), title: name })
const args = { site: 'US', query: '旅行收纳袋 6件套' }
const day = new Date().toISOString().slice(0, 10)
const badge = (asin, extra = {}) => ({
  asin,
  title,
  country: 'US',
  currency: 'USD',
  observed_date: day,
  price_now: 18,
  price_points: [[day, 18]],
  est_monthly_units: 301,
  ...extra,
})
const root = 'https://parseshelf.com'
const badgeURL = (asin) => root + '/api/v1/public/asin-badge/' + asin + '.json'

test('Public terms translate known product types while leaving private or unsupported requests offline', async () => {
  assert.equal(publicTerm('机械键盘'), 'mechanical keyboard')
  assert.equal(publicTerm('Test 旅行收纳袋'), 'Test packing cubes')
  assert.equal(shelfURL(asin), root + '/best-sellers/asin/' + asin + '/')
  assert.equal(shelfURL('../invalid'), '')
  let calls = 0
  const forbidden = () => {
    calls++
  }
  for (const options of [
    { ...args, site: 'UK' },
    { ...args, asin },
    { query: '../invalid', site: 'US', asin: '../invalid' },
    ...[
      '',
      '尚未支持的词',
      'test@example.invalid',
      '123-4567890-1234567',
      'sk-' + 'x'.repeat(18),
      'a'.repeat(81),
      '00000000000',
      'token=x',
      'https://example.invalid',
      'name\nquery',
    ].map((query) => ({ site: 'US', query })),
  ])
    assert.deepEqual(await queryShelf(options, { callServerTool: forbidden }, forbidden), [])
  assert.equal(calls, 0)
})

test('Badge validation separates retrieval and snapshot dates, rejects stale or inconsistent identifiers', () => {
  const clock = new Date('2025-03-20T04:00:00Z')
  const normalize = (changes = {}) =>
    normalizeBadge(
      badge(asin, {
        observed_date: '2025-03-18',
        price_points: [['2025-03-18', 18]],
        ...changes,
      }),
      asin,
      clock,
    )
  const row = normalize()
  assert.equal(row.checkedAt, clock.toISOString())
  assert.equal(row.observedDate, '2025-03-18')
  assert.equal(row.salesScope, 'bsr')
  assert.equal(row.period, '月销估算')
  assert.equal(row.sales, 301)
  assert.equal(row.price, 18)
  assert.equal(normalize({ price_now: 17 }).price, null)
  assert.equal(normalize({ price_now: '18' }).price, null)
  for (const sales of [0, -1, '200+', 0.5]) assert.equal(normalize({ est_monthly_units: sales }).sales, undefined)
  for (const change of [
    { asin: id(2) },
    { country: 'CA' },
    { currency: 'CAD' },
    { title: ' ' },
    ...['2025-02-30', '2025-03-25', '2025-02-01', 'not-a-day'].map((observed_date) => ({ observed_date })),
  ])
    assert.equal(normalize(change), undefined)
})

test('Direct ASIN uses a single anonymous badge lookup, no account, merchant fields or keyword search', async () => {
  const requests = []
  const fetcher = async (url, init) => {
    requests.push({ url, init })
    return Response.json(badge(asin))
  }
  const rows = await queryShelf({ site: 'US', query: asin, asin, memo: 'private-marker' }, undefined, fetcher)
  assert.equal(requests.length, 1)
  const { url, init } = requests[0]
  assert.equal(url, badgeURL(asin))
  assert.equal(init.credentials, 'omit')
  assert.equal(init.cache, 'no-store')
  assert.equal(init.referrerPolicy, 'no-referrer')
  assert.equal(init.redirect, 'error')
  assert.equal(init.body, undefined)
  assert.equal(rows[0].source, 'shelf')
  assert.equal(rows[0].url, 'https://www.amazon.com/dp/' + asin)
})

test('Public search accepts SSE, deduplicates ASINs, filters sizes and accessories, and caps network work', async () => {
  const rpc = [],
    requested = []
  let active = 0,
    max = 0,
    fallback = 0
  const results = [
    hit(99, 'Packing Cubes 4 Piece'),
    hit(98, 'Backpack Packing Cubes 6 Piece'),
    hit(1),
    hit(1),
    ...Array.from({ length: 9 }, (_, i) => hit(i + 2)),
  ]
  const fetcher = async (url, init) => {
    if (url === root + '/mcp') {
      const p = JSON.parse(init.body)
      rpc.push(p)
      if (p.method === 'initialize') return Response.json({ id: 1, result: { capabilities: { tools: {} } } })
      if (p.method === 'notifications/initialized') return new Response(null, { status: 202 })
      const payload = { id: 2, result: { structuredContent: { results } } }
      return new Response('event: message\r\ndata: ' + JSON.stringify(payload) + '\r\n\r\n', {
        headers: { 'content-type': 'text/event-stream' },
      })
    }
    requested.push(url)
    active++
    max = Math.max(max, active)
    await new Promise((resolve) => setImmediate(resolve))
    active--
    const key = url.split('/').at(-1).split('.')[0]
    if (key === id(1)) return new Response('unavailable', { status: 503 })
    if (key === id(2)) return Response.json(badge(key, { title: 'Unrelated 6 Piece' }))
    return Response.json(badge(key))
  }
  const result = await queryShelf(
    { ...args, plan: { cost: 'private-marker' } },
    {
      callServerTool() {
        fallback++
      },
    },
    fetcher,
  )
  assert.deepEqual(
    rpc.map((p) => p.method),
    ['initialize', 'notifications/initialized', 'tools/call'],
  )
  assert.deepEqual(rpc.at(-1).params, { name: 'search', arguments: { query: 'packing cubes' } })
  assert.doesNotMatch(JSON.stringify(rpc), /private-marker|旅行收纳袋/)
  assert.equal(fallback, 0)
  assert.deepEqual(
    requested.sort(),
    [1, 2, 3, 4, 5, 6].map((i) => badgeURL(id(i))),
  )
  assert.ok(max <= 3)
  assert.deepEqual(
    result.map((r) => r.asin),
    [3, 4, 5, 6].map(id),
  )
})

test('A blocked public search falls back once to the shelf service and only sends the product term', async () => {
  const calls = []
  const fetcher = async (url) => {
    if (url === root + '/mcp') throw Error('offline')
    return Response.json(badge(asin))
  }
  const host = {
    async callServerTool(req) {
      calls.push(req)
      return { content: [{ type: 'text', text: JSON.stringify({ results: [hit(1)] }) }] }
    },
  }
  const rows = await queryShelf({ ...args, memo: 'private-marker' }, host, fetcher)
  assert.deepEqual(calls, [{ server: 'shelf', name: 'search', arguments: { query: 'packing cubes' } }])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].asin, asin)
  assert.deepEqual(
    await queryShelf(
      args,
      { callServerTool: async () => ({ isError: true, structuredContent: { results: [hit(1)] } }) },
      fetcher,
    ),
    [],
  )
})

test('Malformed, oversized and interrupted badge replies cannot create a price or trigger paid retries', async () => {
  let calls = 0
  const host = {
    callServerTool() {
      calls++
    },
  }
  for (const fetcher of [
    async () => new Response('broken JSON'),
    async () => Response.json(badge(asin), { headers: { 'content-length': '2000001' } }),
    async () => new Response(' '.repeat(2000001) + JSON.stringify(badge(asin))),
    async () => {
      throw Error('offline')
    },
    async () => Response.json(badge(id(2))),
  ])
    assert.deepEqual(await queryShelf({ site: 'US', query: asin, asin }, host, fetcher), [])
  assert.equal(calls, 0)
})
