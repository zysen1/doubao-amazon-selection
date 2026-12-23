import assert from 'node:assert/strict'
import test from 'node:test'
import { shops, queryShop } from './shops.js'

const options = { host: 'www.keychron.com', site: 'US', query: 'keyboard' }
const variant = {
  id: 'gid://shopify/ProductVariant/98765432101234567',
  title: 'Black',
  availableForSale: true,
  price: { amount: '29.99', currencyCode: 'USD' },
}
const item = {
  onlineStoreUrl: 'https://keychron.com/products/test-item?variant=1&tracking=1#x',
  title: 'Test item',
  vendor: 'Keychron',
  availableForSale: true,
  updatedAt: '2024-03-01T01:59:00Z',
  variants: { nodes: [variant] },
}
const payload = (nodes = [item], isoCode = 'US') => ({
  data: { localization: { country: { isoCode } }, search: { nodes } },
})
const reply =
  (body, status = 200) =>
  async () =>
    Response.json(body, { status })
const withVariants = (...nodes) => ({ ...item, variants: { nodes } })

test('Only the country and public keyword leave the workbench, once, without credentials', async () => {
  const start = Date.now()
  let request,
    count = 0
  const result = await queryShop({ ...options, query: '  keyboard  ', memo: 'internal' }, async (url, init) => {
    count++
    request = { url, ...init }
    return Response.json(payload())
  })
  assert.equal(count, 1)
  assert.match(request.url, /^https:\/\/www\.keychron\.com\/api\/\d{4}-\d{2}\/graphql\.json$/)
  assert.equal(request.method, 'POST')
  assert.equal(request.cache, 'no-store')
  assert.equal(request.redirect, 'error')
  assert.equal(request.credentials, 'omit')
  assert.equal(request.referrerPolicy, 'no-referrer')
  assert.deepEqual(request.headers, { 'Content-Type': 'application/json' })
  const { variables, query } = JSON.parse(request.body)
  assert.deepEqual(variables, { q: 'keyboard', country: 'US' })
  assert.doesNotMatch(query, /internal|keyboard|mutation/)
  assert.equal(result.query, 'keyboard')
  assert.equal(result.site, 'US')
  assert.equal(result.source, 'Keychron')
  assert.ok(Date.parse(result.queriedAt) >= start && Date.parse(result.queriedAt) <= Date.now())
  assert.deepEqual(result.products, [
    {
      url: 'https://keychron.com/products/test-item?variant=98765432101234567&country=US',
      title: 'Test item',
      brand: 'Keychron',
      price: 29.99,
      variant: 'Black',
      updatedAt: item.updatedAt,
    },
  ])
  assert.match(result.note, /官网标价/)
})

test('Bad hosts, unsupported markets, pasted links and sensitive input do not trigger requests', async () => {
  let count = 0
  for (const values of [
    { host: 'www.keychron.com.evil.test' },
    { host: 'keychron.com' },
    { host: 'other.test' },
    { site: '__proto__' },
    { site: ['US'] },
    { site: 'GB' },
    { query: '   ' },
    { query: 'a'.repeat(111) },
    { query: 'https://example.org' },
    { query: 'a@b.test' },
    { query: 'api_key=mock-value' },
  ]) {
    await assert.rejects(
      queryShop({ ...options, ...values }, () => count++),
      /[\u4e00-\u9fff]/,
    )
  }
  assert.equal(count, 0)
  assert.equal(shops.length, new Set(shops.map((s) => s.host)).size)
})

test('A sold-out default does not mask an available variant or produce duplicate offers', async () => {
  const product = withVariants(
    { ...variant, availableForSale: false },
    { ...variant, id: 'gid://shopify/ProductVariant/21', title: 'Blue' },
    { ...variant, id: 'gid://shopify/ProductVariant/22', title: 'Red' },
  )
  const { products } = await queryShop(options, reply(payload([product, item])))
  assert.equal(products.length, 1)
  assert.equal(products[0].variant, 'Blue')
  assert.equal(new URL(products[0].url).searchParams.get('variant'), '21')
})

test('UK uses GB and GBP. A fallback to US or another currency is rejected', async () => {
  const uk = { ...options, site: 'UK' }
  const gbp = withVariants({ ...variant, title: 'Default Title', price: { amount: '25', currencyCode: 'GBP' } })
  let country
  const result = await queryShop(uk, async (_, init) => {
    country = JSON.parse(init.body).variables.country
    return Response.json(payload([gbp], 'GB'))
  })
  assert.equal(country, 'GB')
  assert.equal(result.site, 'UK')
  assert.equal(result.products[0].price, 25)
  assert.equal(result.products[0].variant, '默认款')
  assert.equal(new URL(result.products[0].url).searchParams.get('country'), 'GB')
  await assert.rejects(queryShop(uk, reply(payload([gbp], 'US'))), /英国/)
  await assert.rejects(queryShop(uk, reply(payload([item], 'GB'))), /GBP/)
})

test('Unsafe links, invalid dates, unverifiable variants, stock and malformed prices are filtered', async () => {
  const bad = [
    ...[
      'http://keychron.com/products/test',
      'https://keychron.com.evil.test/products/test',
      'https://keychron.com@evil.test/products/test',
      'https://u:p@keychron.com/products/test',
      'https://keychron.com:81/products/test',
      'https://keychron.com/admin',
      'bad',
      null,
    ].map((onlineStoreUrl) => ({ ...item, onlineStoreUrl })),
    ...[null, 'not-a-date', '2025-02-29T05:00:00Z', '2999-12-31T00:00:00Z'].map((updatedAt) => ({
      ...item,
      updatedAt,
    })),
    ...['0', '-2', '29 euros', '1e3', 'Infinity', '1.2.3', null, true].map((amount) =>
      withVariants({ ...variant, price: { amount, currencyCode: 'USD' } }),
    ),
    { ...item, availableForSale: false },
    { ...item, title: '' },
    withVariants({ ...variant, availableForSale: 'false' }),
    withVariants({ ...variant, id: 'gid://shopify/Product/12' }),
    withVariants({ ...variant, id: 'gid://shopify/ProductVariant/12&x=3' }),
  ]
  await assert.rejects(queryShop(options, reply(payload(bad))), /可核实/)
})

test('No fabricated fallback for empty, partial, throttled, or failed requests', async () => {
  await assert.rejects(queryShop(options, reply(payload([]))), /keyboard/)
  await assert.rejects(queryShop(options, reply({ ...payload(), errors: [{ message: 'private' }] })), /未返回完整/)
  await assert.rejects(queryShop(options, reply({ errors: [{ extensions: { code: 'THROTTLED' } }] })), /频率/)
  await assert.rejects(queryShop(options, reply({}, 429)), /频率/)
  await assert.rejects(queryShop(options, reply({}, 403)), /未返回完整/)
  await assert.rejects(
    queryShop(options, async () => {
      throw Error('private')
    }),
    /^Error: 暂时无法读取 Keychron 的报价，请检查网络或换一家店。$/,
  )
})

test('An aborted query cannot populate the next search, even if a late response arrives', async () => {
  const controller = new AbortController()
  await assert.rejects(
    queryShop({ ...options, signal: controller.signal }, async () => {
      controller.abort()
      return Response.json(payload())
    }),
    { name: 'AbortError' },
  )
  await assert.rejects(queryShop({ ...options, signal: controller.signal }, reply(payload())), {
    name: 'AbortError',
  })
})

test('A timeout is visible and offers a next step', async (t) => {
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort())
  await assert.rejects(queryShop(options, reply(payload())), /超时.*重试/)
})
