import test from 'node:test'
import assert from 'node:assert/strict'
import { intake, completeStudy } from './intake.js'
import { record, totals } from './engine.js'

// All studies are synthetic and exercise the file boundary without using a data service.
const asin = 'B0TEST0001'
const product = {
  asin,
  title: 'Example tray',
  url: 'https://www.amazon.com/dp/' + asin,
  price: 19,
  sales: 100,
  rating: 4.2,
  reviews: 42,
}
const rawPage = {
  dataMode: 'NEAR_30_DAYS',
  dataMonth: null,
  items: [{ asin, title: product.title, price: 19, currency: 'USD', monthlySales: 100, reviewCount: 42 }],
}
const json = JSON.stringify
const report = (fields = {}) =>
  json({
    site: 'US',
    currency: 'USD',
    query: 'desk tray',
    source: '卖家精灵 · asin_list',
    period: '近30天',
    products: [product],
    ...fields,
  })
const pending = (provider = 'seller', action = 'market') =>
  record({
    query: 'Desk Tray',
    site: 'US',
    phase: '待回填',
    request: { provider, action, submitted: true, filename: 'selection-abc.json' },
    memo: 'Sample before ordering',
    plan: { cost: '7.1' },
    pinned: true,
  })

test('intake marks raw SellerSprite results as imported and never infers a market from USD', () => {
  const body = json({ structuredContent: rawPage })
  assert.throws(() => intake(body), /站点/)
  assert.throws(() => intake(body, 'JP'), /站点|币种/)
  const { data } = intake(body, 'US')
  assert.equal(data.site, 'US')
  assert.equal(data.restored, true)
  assert.equal(data.channel, undefined)
  assert.equal(data.queriedAt, '')
  assert.equal(data.period, '近30天')
  assert.equal(data.products[0].url, product.url)
  assert.equal(data.products[0].sales, product.sales)
  assert.equal(totals(data).totalSales, null)
  assert.throws(() => intake(json({ ...rawPage, items: [] }), 'US'), /未返回/)
})

test('intake keeps normal reports, spreadsheets, ideas and project archives on their own import paths', () => {
  const { data } = intake(report(), 'JP')
  assert.equal(data.site, 'US')
  assert.equal(data.period, '近30天')
  assert.equal(data.channel, undefined)
  const csv = 'ASIN,Title,Price,Sales\n' + asin + ',Tray,19,100'
  assert.equal(intake(csv, 'JP').data.products[0].price, 19)
  const ideas = [{ query: 'desk tray', note: 'Test packaging' }]
  assert.deepEqual(intake(json({ ideas })), { ideas })
  const archive = json({ format: 'amazon-selection-v1', list: [pending()] })
  const result = intake(archive)
  assert.equal(result.archive[0].restored, true)
  assert.equal(result.archive[0].request, undefined)
  assert.throws(() => completeStudy(archive, pending()), /调研报告|项目/)
})

test('both entry points reject secrets even when the sensitive field would otherwise be ignored', () => {
  for (const key of ['apiKey', 'secret-key']) {
    const sensitive = report({ [key]: 'synthetic_private_marker' })
    for (const load of [() => intake(sensitive, 'US'), () => completeStudy(sensitive, pending())])
      assert.throws(
        load,
        (err) => /密钥/.test(err.message) && !err.message.includes('synthetic_private_marker'),
      )
  }
})

test('matching seller study preserves merchant choices, ignores forged routing and consumes the request', () => {
  const current = Object.freeze(pending('seller', 'rivals'))
  const { item } = completeStudy(
    report({
      query: ' desk tray  ',
      channel: 'seller',
      id: 'forged',
      request: { action: 'market' },
      plan: { cost: '0' },
      pinned: false,
      memo: 'replaced',
      phase: 'done',
    }),
    current,
  )
  assert.equal(item.id, current.id)
  assert.equal(item.query, current.query)
  assert.equal(item.memo, current.memo)
  assert.equal(item.pinned, current.pinned)
  assert.deepEqual(item.plan, current.plan)
  assert.equal(item.request, undefined)
  assert.equal(item.phase, '待核价')
  assert.equal(item.channel, 'sellerChat')
  assert.equal(item.period, '近30天')
  assert.equal(item.products[0].sales, 100)
  assert.equal(totals(item).totalSales, null)
  assert.equal(current.phase, '待回填')
  assert.equal(current.products.length, 0)
})

test('reject non-reports, raw provider pages and incorrectly scoped files before auto-completion', () => {
  const current = pending()
  const previous = json(current)
  for (const body of [
    'not JSON',
    'ASIN,Price\n' + asin + ',19',
    'null',
    '[]',
    json([product]),
    json(rawPage),
    json({ ideas: [{ query: 'desk tray' }] }),
    report({ query: 'stand' }),
    report({ site: 'DE' }),
    report({ currency: 'JPY' }),
    report({ source: '' }),
    report({ source: 'Amazon US' }),
    report({ products: [], keywords: [{ word: 'tray', volume: 102 }] }),
    report({ products: [{ ...product, asin: 'B0TEST0002' }] }),
    report({ products: [{ ...product, url: '' }] }),
    report({ products: [{ ...product, url: 'https://www.amazon.com.example.org/dp/' + asin }] }),
    report({ products: [{ ...product, url: 'https://www.amazon.ca/dp/' + asin }] }),
  ])
    assert.throws(() => completeStudy(body, current))
  assert.equal(json(current), previous)
})

test('public web studies never auto-fill unit sales, including zero, but accept a null estimate', () => {
  const current = pending('free')
  const web = (sales) =>
    report({ source: 'Amazon.com', channel: 'seller', products: [{ ...product, sales }] })
  for (const count of [0, 100]) assert.throws(() => completeStudy(web(count), current), /月销/)
  const { item } = completeStudy(web(null), current)
  assert.equal(item.channel, '')
  assert.equal(item.products[0].sales, null)
})

test('idea tasks return only candidates. Photo tasks can rename the product but must match its site', () => {
  const current = pending('free', 'find')
  const ideas = [{ query: 'desk tray', note: 'Check width' }]
  assert.deepEqual(completeStudy(json({ ideas, request: {}, channel: 'seller' }), current), { ideas })
  assert.throws(() => completeStudy(report(), current), /方向/)
  const photo = { ...pending('free', 'photo'), query: '商品图片', phase: '观察中' }
  const fields = { source: 'Amazon US', products: [{ ...product, sales: null }] }
  const { item } = completeStudy(report(fields), photo)
  assert.equal(item.query, 'desk tray')
  assert.equal(item.phase, '观察中')
  assert.throws(() => completeStudy(report({ ...fields, site: 'UK' }), photo), /站点/)
})

test('an already completed study cannot silently accept another report', () => {
  const { item } = completeStudy(report(), pending())
  assert.throws(() => completeStudy(report({ products: [{ ...product, price: 999 }] }), item))
})

test('Public and Xiyou studies preserve purchase hints and rating counts without inferring reviews or sales', () => {
  const visible = { asin, url: product.url, ratingCount: 204, purchaseHint: '1K+' }
  for (const provider of ['xydc', 'free']) {
    for (const source of ['西柚洞察', 'XYDC', 'https://www.xydc.com/opendata/asin-research/US/' + asin]) {
      const { item } = completeStudy(report({ source, products: [visible] }), pending(provider))
      assert.equal(item.source, source)
      assert.equal(item.products[0].ratingCount, 204)
      assert.equal(item.products[0].reviews, null)
      assert.equal(item.products[0].purchaseHint, '1K+')
      assert.equal(item.products[0].sales, null)
      assert.equal(totals(item).reviewCount, 0)
      assert.equal(totals(item).totalSales, null)
      const saved = intake(json({ format: 'amazon-selection-v1', list: [item] })).archive[0]
      assert.equal(saved.products[0].ratingCount, 204)
      assert.equal(saved.products[0].reviews, null)
    }
  }
})

test('Xiyou report completion requires matching source, valid products and no unit estimate', () => {
  const source = '西柚洞察'
  const id = { asin, url: product.url }
  for (const automatic of [true, false]) {
    const current = pending('xydc', 'rivals')
    for (const invalid of [
      { source: 'Amazon.com', products: [{ ...id, price: 15 }] },
      { source: 'notxydc', products: [{ ...id, price: 15 }] },
      { source, products: [id] },
      { source, products: [{ ...id, purchaseHint: 100 }] },
      { source, products: [{ ...id, url: 'https://www.amazon.de/dp/' + asin, price: 13 }] },
      { source, products: [], keywords: [{ word: 'tray' }] },
      { source, products: [{ ...id, price: 10, sales: 0 }] },
      { source, products: [{ ...id, price: 10, sales: 100, purchaseHint: '100+' }] },
    ])
      assert.throws(() => completeStudy(report(invalid), current, automatic))
    assert.deepEqual(current.products, [])
    const { item } = completeStudy(
      report({ source, products: [{ ...id, purchaseHint: '<50' }] }),
      current,
      automatic,
    )
    assert.equal(item.products[0].purchaseHint, '<50')
    assert.equal(item.products[0].sales, null)
  }
})

test('a fresh study never inherits a prior report’s dates or measurement period', () => {
  const previous = {
    ...pending(),
    date: '2024-04-20',
    queriedAt: '2024-04-22T12:00:00.000Z',
    period: '2024-04',
  }
  const { item } = completeStudy(report({ period: '' }), previous)
  assert.ok(!item.queriedAt && !item.period && !item.date)
  assert.match(item.warnings.join(' '), /周期/)
})

test('manual task completion follows the same data checks and cannot claim an automatic connection', () => {
  const seller = pending()
  assert.throws(() => completeStudy(json(rawPage), seller, false), /顶部.*导入/)
  assert.throws(() => completeStudy(report({ query: 'other' }), seller, false), /商品/)
  assert.throws(() => completeStudy(report({ source: 'Amazon' }), pending('free'), false), /月销/)
  const { item } = completeStudy(report({ channel: 'seller' }), seller, false)
  assert.equal(item.channel, '')
  assert.equal(totals(item).totalSales, null)
  assert.equal(item.id, seller.id)
})

test('an ASIN can identify the task while its report covers only other competing items', () => {
  const target = 'B0TEST0002'
  const current = { ...pending('seller', 'rivals'), asin: target, query: target }
  const { item } = completeStudy(report({ query: target }), current)
  assert.equal(item.asin, target)
  assert.equal(item.products[0].asin, asin)
  assert.throws(() => completeStudy(report({ query: asin }), current), /商品/)
})

test('a failed tool call cannot import echoed records or display private diagnostics', () => {
  const error = { message: 'private_marker' }
  for (const body of [
    report({ error }),
    json({ result: { isError: true, error, structuredContent: rawPage } }),
  ]) {
    for (const load of [() => intake(body, 'US'), () => completeStudy(body, pending())])
      assert.throws(load, (err) => /查询未成功/.test(err.message) && !err.message.includes('private_marker'))
  }
  const identityOnly = { asin, url: product.url, title: product.title }
  assert.throws(() => completeStudy(report({ products: [identityOnly] }), pending()), /商品数据/)
  assert.throws(
    () => completeStudy(json({ site: 'JP', ideas: [{ query: 'tray' }] }), pending('free', 'find')),
    /站点/,
  )
})
