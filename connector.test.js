import test from 'node:test'
import assert from 'node:assert/strict'
import { querySorftime } from './connector.js'

const params = { site: 'US', query: 'cat food' }
const item = {
  产品ASIN码: 'B000000001',
  标题: 'Chicken',
  品牌: 'Test',
  价格: 23.38,
  月销额: 5000,
  月销量: 120,
  星级: 4.7,
  评论数: 800,
}
function mock(result) {
  const calls = []
  return {
    calls,
    async callServerTool(payload) {
      calls.push(payload)
      if (result instanceof Error) throw result
      return result
    },
  }
}

test('One product_search call through the configured server uses searchName and a supported site', async () => {
  const workbench = mock({ structuredContent: { data: { items: [item] }, date: '2026-01-01' } })
  const data = await querySorftime(workbench, params)
  assert.deepEqual(workbench.calls, [
    { server: 'sorftime', name: 'product_search', arguments: { amzSite: 'US', searchName: 'cat food' } },
  ])
  assert.deepEqual(data.products, [
    {
      asin: item.产品ASIN码,
      title: 'Chicken',
      brand: 'Test',
      price: 23.38,
      sales: 120,
      rating: 4.7,
      reviews: 800,
      url: '',
    },
  ])
  assert.equal(data.query, 'cat food')
  assert.equal(data.site, 'US')
  assert.equal(data.date, '2026-01-01')
  assert.match(data.source, /Sorftime/)
})

test('ASIN is uppercased and UK becomes GB only on the wire', async () => {
  const workbench = mock({
    content: [{ type: 'text', text: JSON.stringify({ 产品详情: { 标题: 'Cup', 价格: 12 } }) }],
  })
  const data = await querySorftime(workbench, { site: 'UK', asin: 'b001000001' })
  assert.deepEqual(workbench.calls, [
    { server: 'sorftime', name: 'product_detail', arguments: { amzSite: 'GB', asin: 'B001000001' } },
  ])
  assert.equal(data.products[0].asin, 'B001000001')
  assert.equal(data.site, 'UK')
  assert.equal(data.date, '')
  assert.equal(data.products[0].sales, null)
})

test('Raw search capture with a text preamble and UTF-8 decoded as Latin-1', async () => {
  const raw = '数据如下\r\n' + JSON.stringify([item])
  for (const text of [raw, Buffer.from(raw).toString('latin1')]) {
    const workbench = mock({ content: [{ type: 'text', text }] })
    const data = await querySorftime(workbench, params)
    assert.equal(data.products[0].asin, item.产品ASIN码)
    assert.equal(data.products[0].sales, 120)
    assert.equal(workbench.calls.length, 1)
  }
})

test('No retries or diagnostic leaks on host, quota, permission and provider errors', async () => {
  for (const [result, pattern] of [
    [new Error('HTTP 403 secret_marker'), /授权/],
    [new Error('network timeout secret_marker'), /网络/],
    [{ isError: true, content: [{ type: 'text', text: 'quota exceeded secret_marker' }] }, /额度/],
    [{ isError: true, content: [{ type: 'text', text: '429 secret_marker' }] }, /频繁/],
    [{ structuredContent: { success: false, message: 'authorization secret_marker' } }, /授权/],
    [{ content: [{ type: 'text', text: 'not found secret_marker' }] }, /配置/],
    [{ content: [] }, /没有返回/],
    [{ structuredContent: { products: [] } }, /未返回/],
  ]) {
    const wb = mock(result)
    await assert.rejects(
      querySorftime(wb, params),
      (err) => pattern.test(err.message) && !err.message.includes('secret_marker'),
    )
    assert.equal(wb.calls.length, 1)
  }
})

test('Inconsistent results do not create a record. Invalid inputs never trigger a call', async () => {
  const wb = mock({ structuredContent: { products: [item] } })
  await assert.rejects(querySorftime(wb, { site: 'US', asin: 'B000000999' }), /未返回/)
  await assert.rejects(
    querySorftime(mock({ structuredContent: { site: 'DE', products: [item] } }), params),
    /未返回/,
  )
  assert.equal(wb.calls.length, 1)
  await assert.rejects(querySorftime(undefined, params), /未连接/)
  for (const invalid of [
    { site: 'US', asin: 'BAD' },
    { site: 'US', query: '' },
    { site: 'XX', query: 'mug' },
  ])
    await assert.rejects(querySorftime(wb, invalid), /请/)
  assert.equal(wb.calls.length, 1)
})

test('Refresh calls the server again. The data date never comes from listing or query time', async () => {
  const first = { ...item, 上架时间: '2023-01-25', 查询日期: '2025-07-01', collectedAt: '2025-07-01' }
  const result = { structuredContent: { products: [first], queriedAt: '2025-07-01T00:00:00Z' } }
  const wb = mock(result)
  const start = Date.now()
  const old = await querySorftime(wb, params)
  assert.ok(Date.parse(old.queriedAt) >= start && Date.parse(old.queriedAt) <= Date.now())
  assert.equal(old.date, '')
  assert.match(old.warnings.join(' '), /统计日期/)
  result.structuredContent = { metadata: { asOf: '2025-06-30' }, products: [{ ...item, 月销量: 0 }] }
  const fresh = await querySorftime(wb, params)
  assert.equal(wb.calls.length, 2)
  assert.equal(fresh.products[0].sales, 0)
  assert.equal(old.products[0].sales, item.月销量)
  assert.equal(fresh.date, '2025-06-30')
  assert.equal(fresh.source, 'Sorftime · product_search')
})

test('Responses from different sites, dates or currencies cannot silently mix', async () => {
  for (const [result, expected] of [
    [{ products: [{ ...item, amzSite: 'JP' }] }, /未返回/],
    [{ metadata: { amzSite: 'DE' }, data: [item] }, /未返回/],
    [{ data: { currency: 'EUR', products: [item] } }, /未返回/],
    [
      {
        products: [
          { ...item, date: '2025-01-10' },
          { ...item, date: '2025-02-10' },
        ],
      },
      /多个统计日期/,
    ],
  ]) {
    const wb = mock({
      structuredContent: result,
      content: [{ type: 'text', text: JSON.stringify([item]) }],
    })
    await assert.rejects(querySorftime(wb, params), expected)
    assert.equal(wb.calls.length, 1)
  }
})

test('All text blocks count, and differently dated coverage remains unknown', async () => {
  const wb = mock({
    content: [
      { type: 'text', text: '说明' },
      { type: 'text', text: '[商品] ' + JSON.stringify([{ ...item, dataDate: '2025-01-10' }]) },
      { type: 'text', text: JSON.stringify([{ ...item, 产品ASIN码: 'B000000002' }]) },
    ],
  })
  const data = await querySorftime(wb, params)
  assert.equal(data.date, '')
  assert.deepEqual(
    data.products.map((row) => row.asin),
    ['B000000001', 'B000000002'],
  )
})

test('Provider failures never become product data, even if the response echoes the requested ASIN', async () => {
  for (const [result, expected] of [
    [{ data: { success: false, msg: '积分不足 secret_marker', products: [item] } }, /额度/],
    [{ result: { status: 403, msg: 'secret_marker', product: item } }, /授权/],
    [{ error: { code: -32602, message: 'secret_marker' } }, /参数/],
    [{ asin: 'B000000001', title: 'secret_marker' }, /未返回/],
    [{ title: 'not found secret_marker' }, /未返回/],
    [{ products: [{ ...item, error: 'invalid key secret_marker' }] }, /授权/],
  ]) {
    const wb = mock({ structuredContent: result })
    await assert.rejects(
      querySorftime(wb, { site: 'US', query: 'B000000001' }),
      (err) => expected.test(err.message) && !err.message.includes('secret_marker'),
    )
    assert.equal(wb.calls.length, 1)
    assert.equal(wb.calls[0].name, 'product_detail')
  }
})

test('The reported day must agree with rows and cannot be in the future', async () => {
  await assert.rejects(
    querySorftime(
      mock({
        structuredContent: { asOf: '2025-01-01', products: [{ ...item, 统计日期: '2025-02-01' }] },
      }),
      params,
    ),
    /多个统计日期/,
  )
  await assert.rejects(
    querySorftime(
      mock({
        structuredContent: { metadata: { dataDate: '2999-01-01' }, products: [item] },
      }),
      params,
    ),
    /晚于当前日期/,
  )
  const data = await querySorftime(
    mock({
      structuredContent: {
        result: JSON.stringify({ products: [{ ...item, 统计日期: '2025年1月1日' }] }),
        asOf: '2025-01-01',
      },
    }),
    params,
  )
  assert.equal(data.date, '2025-01-01')
})
