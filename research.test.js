import test from 'node:test'
import assert from 'node:assert/strict'
import { parseResearch, summarize } from './research.js'

const record = {
  query: 'cup sleeve',
  site: 'UK',
  source: '商品页抽样',
  date: '2026-01-31',
  products: [
    {
      asin: 'B012345678',
      title: 'Silicone Sleeve',
      brand: 'Oak',
      price: 17,
      sales: 42,
      rating: 4.3,
      reviews: 8,
      url: 'https://www.amazon.co.uk/dp/B012345678',
    },
  ],
  keywords: [{ word: 'cup sleeve', volume: 160 }],
  painPoints: [{ issue: '易滑落', count: 3, action: '检查杯底尺寸公差' }],
  note: '仅供整理样本',
}

test('Doubao JSON survives code blocks, preambles, UK alias and a second import', () => {
  const block =
    '豆包返回的内容\n```json\n' + JSON.stringify({ ...record, site: 'GB' }) + '\n```\n资料仅供参考'
  const parsed = parseResearch(block)
  assert.deepEqual(parsed, { ...record, warnings: [] })
  assert.deepEqual(parseResearch(JSON.stringify(parsed)), parsed)
  assert.deepEqual(parseResearch('结果如下\n' + JSON.stringify(record) + '\n请复核'), parsed)
})

test('Sorftime nested top100 rows exclude category totals and product details in other arrays', () => {
  const products = [
    {
      ASIN: 'B000000001',
      标题: '套装',
      品牌: 'A',
      价格: 12.39,
      月销量: '520',
      月销额: '10000',
      评论数: 45,
      星级: 4.5,
    },
    { ASIN: 'B000000002', 标题: '单品', 品牌: 'B', 价格: 9.99, 月销量: '135', 评论数: 0, 星级: 0 },
  ]
  const data = {
    Top100产品: products,
    类目统计报告: { 月销量: 20000, 价格: 15, 标题: '类别' },
    hot: [{ asin: 'B000000003', price: 200 }],
  }
  const output = parseResearch(JSON.stringify(data))
  assert.deepEqual(output, parseResearch(products))
  assert.equal(output.products.length, 2)
  assert.equal(output.products[1].rating, null)
  assert.equal(output.products[1].reviews, 0)
  assert.equal(summarize(output.products).totalSales, 655)
})

test('Sorftime consolidated data.json keeps only competitors, monthly searches and VOC evidence', () => {
  const output = parseResearch({
    metadata: { keyword: 'cup', site: 'US', date: '20260130' },
    market_overview: { top100_monthly_sales: 600 },
    competitors: [
      { asin: 'B000000009', title: 'Cup', price: 12, monthly_sales: 120, reviews: 540, rating: 4.6 },
    ],
    keywords: { cup: { monthly_search: 600, weekly_search: 150 }, lid: { monthly_search: 0 } },
    voc_analysis: { dimensions: [{ pain_point: '磨损', frequency: 5, product_solution: '测耐磨性能' }] },
    decision: { overall_score: 9 },
    product_matrix: { tier_1: { title: '开发建议', price: 30 } },
  })
  assert.equal(output.site, 'US')
  assert.equal(output.date, '2026-01-30')
  assert.equal(output.query, 'cup')
  assert.equal(output.products.length, 1)
  assert.equal(output.products[0].sales, 120)
  assert.deepEqual(output.keywords, [
    { word: 'cup', volume: 600 },
    { word: 'lid', volume: 0 },
  ])
  assert.deepEqual(output.painPoints, [{ issue: '磨损', count: 5, action: '测耐磨性能' }])
})

test('Raw keyword map never promotes nested mentions or weekly values to monthly figures', () => {
  const output = parseResearch({
    cup: {
      关键词: 'cup',
      周搜索量: 600,
      月搜索量: '1,520',
      近15日前3页自然位销量Top100产品统计: { top5_product: [{ title: 'Cup', price: 13 }] },
    },
    mug: { 关键词: 'mug', 周搜索量: 300, 月搜索量: '—' },
  })
  assert.deepEqual(output.products, [])
  assert.deepEqual(output.keywords, [
    { word: 'cup', volume: 1520 },
    { word: 'mug', volume: null },
  ])
})

test('Raw low-star reviews are labeled excerpts without inferred counts', () => {
  const output = parseResearch({
    B000000012: {
      review_count: 100,
      reviews: [
        { 标题: '难用', 评星: 1, 评论: '边缘过厚' },
        { 标题: '好用', 评星: 5, 评论: '手感不错' },
      ],
    },
  })
  assert.equal(output.products.length, 0)
  assert.deepEqual(output.painPoints, [{ issue: 'B000000012 · 1 星 · 边缘过厚', count: null, action: '' }])
  assert.match(output.warnings.join(' '), /未推断提及次数/)
})

test('Excel CSV supports BOM, multiline quoted titles, commas, a blank row and correct units', () => {
  const csv =
    '\uFEFFsep=,\r\nASIN,商品标题,品牌,价格（美元）,月销量(件),评分,评论数,数据来源,数据日期,站点\r\n' +
    'b000000000,"Cup, ""Blue""\r\nversion 2",ABC,$12.99,"2,400",4.2/5,"1,200",抽样,2026/3/1,美国站\r\n\r\n' +
    'B000000001,第二款,DEF,8,0,4.8,0,抽样,2026/3/1,US\r\n'
  const data = parseResearch(csv)
  assert.equal(data.products.length, 2)
  assert.equal(data.products[0].asin, 'B000000000')
  assert.equal(data.products[0].title, 'Cup, "Blue" version 2')
  assert.equal(data.products[0].price, 12.99)
  assert.equal(data.products[0].rating, 4.2)
  assert.equal(data.products[0].sales, 2400)
  assert.equal(data.products[0].reviews, 1200)
  assert.equal(data.source, '抽样')
  assert.equal(data.date, '2026-03-01')
  assert.equal(data.site, 'US')
})

test('Spreadsheet paste reads common English TSV headings and locale-specific number separators', () => {
  const tsv =
    'Marketplace\tProduct title\tPrice\tMonthly Sales\tReview Count\tStar Rating\tProduct URL\n' +
    'DE\tHülle\t1.299,95 €\t1.231\t2 000\t4,5\thttps://amazon.de/xyz/dp/B012345678?ref=tag'
  const data = parseResearch(tsv)
  assert.deepEqual(data.products[0], {
    asin: 'B012345678',
    title: 'Hülle',
    brand: '',
    price: 1299.95,
    sales: 1231,
    rating: 4.5,
    reviews: 2000,
    url: 'https://www.amazon.de/dp/B012345678',
  })
  assert.equal(data.site, 'DE')
  assert.equal(parseResearch('Name;Price;Sales\nCup;4,75;2').products[0].price, 4.75)
})

test('Uncertain figures, ranges, amounts, rankings and unsafe links do not become sales or ratings', () => {
  const rows = parseResearch([
    { title: 'A', price: '$10 - $30', sales: '100+', rating: 6, reviews: -30, url: 'javascript:alert(1)' },
    {
      title: 'B',
      price: 0,
      月销额: 1000,
      月排名: 40,
      周销量: 22,
      评分: 0,
      评论数: '—',
      url: 'https://user:password@example.org',
    },
    { title: 'C', price: 'N/A', monthlySales: '10%', rating: '-', reviews: 0 },
    { title: 'D', price: '9.50', monthlySales: '1.2万', rating: 4.5, reviews: '1.23k' },
    { title: 'E', monthly_sales: '本产品月销量：520（占比：23.2%）' },
  ])
  const { products, warnings } = rows
  assert.deepEqual(
    products.map((p) => p.price),
    [null, null, null, 9.5, null],
  )
  assert.deepEqual(
    products.map((p) => p.sales),
    [null, null, null, 12000, 520],
  )
  assert.deepEqual(
    products.map((p) => p.reviews),
    [null, null, 0, 1230, null],
  )
  assert.deepEqual(
    products.map((p) => p.rating),
    [null, null, null, 4.5, null],
  )
  assert.ok(products.every((p) => !p.url))
  assert.ok(warnings.length > 0)
})

test('Products sharing an ASIN merge without double counting or overwriting the first known price', () => {
  const output = parseResearch([
    { ASIN: 'B000000001', price: 10, sales: 55 },
    { asin: 'b000000001', title: 'cup', price: 12, reviews: 3, sales: 55 },
    { url: 'https://www.amazon.com/gp/product/B000000001', brand: 'Blue' },
    { asin: 'B000000002', url: 'https://www.amazon.com/dp/B000000001', sales: 35 },
    { title: '合计', sales: 90 },
  ])
  assert.equal(output.products.length, 2)
  assert.equal(output.products[0].brand, 'Blue')
  assert.equal(output.products[0].price, 10)
  assert.equal(output.products[0].reviews, 3)
  assert.equal(output.products[1].url, '')
  assert.equal(summarize(output.products).totalSales, 90)
  assert.match(output.warnings.join(' '), /首个有效值/)
})

test('Reject mixed sites or currencies. Flag invalid dates without silently normalizing them', () => {
  assert.throws(
    () =>
      parseResearch([
        { title: 'A', site: 'US' },
        { title: 'B', site: 'CA' },
      ]),
    /多个站点/,
  )
  assert.throws(() => parseResearch({ site: 'DE', products: [{ price: '$20', title: 'A' }] }), /币种/)
  assert.throws(() => parseResearch('标题,价格\nA,£30\nB,€40'), /币种/)
  assert.throws(() => parseResearch({ site: 'XX', products: [{ title: 'A' }] }), /站点/)
  const data = parseResearch({ date: '2026-02-29', products: [{ title: 'A' }] })
  assert.equal(data.date, '')
  assert.match(data.warnings.join(' '), /日期/)
})

test('Non-data and broken tables are actionable errors, never silent empty imports', () => {
  for (const input of [
    '',
    'not a report',
    '{}',
    '[]',
    '{"query":"cup","note":"pending"}',
    '{"products":[{}]}',
    '{"products":[',
    '标题,价格\n"a,99',
    '标题,价格\ncup,1,000',
  ]) {
    assert.throws(() => parseResearch(input), /[\u4e00-\u9fff]/)
  }
})

test('A sample is distinct from the whole market. Zero sales stay distinct from missing sales', () => {
  const data = [
    { sales: 0, price: 30, reviews: 89, asin: 'B000000001', brand: 'A' },
    { sales: 500, price: 10, reviews: 180 },
    { sales: 300, price: 15, reviews: 20, brand: 'a' },
    { sales: 200, price: 20, reviews: 90 },
    { sales: 100, price: null, reviews: null },
    { sales: null },
  ]
  const s = summarize(data)
  assert.equal(s.count, 6)
  assert.equal(s.totalSales, 1100)
  assert.equal(s.priceCount, 4)
  assert.equal(s.salesCount, 5)
  assert.equal(s.reviewCount, 4)
  assert.equal(s.medianPrice, 17.5)
  assert.equal(s.medianSales, 200)
  assert.equal(s.medianReviews, 89.5)
  assert.equal(s.coverage, 5 / 6)
  assert.equal(s.brandCount, 1)
  assert.equal(s.top3Share, 1000 / 1100)
  assert.equal(s.lowReviewCount, 3)
  assert.equal(summarize([{ sales: null }]).totalSales, null)
  assert.equal(summarize([{ sales: 0 }]).totalSales, 0)
  assert.equal(summarize([{ sales: 1 }, { sales: 1 }, { sales: 1 }, {}]).top3Share, null)
  assert.equal(summarize(Array(4).fill({ sales: 0 })).top3Share, null)
  assert.equal(summarize([]).medianPrice, null)
})

test('MCP JSON-RPC and SSE envelopes decode only the returned data, including escaped delimiters', () => {
  const data = { Top100产品: [{ ASIN: 'B000000001', 月销量: '460' }] }
  const packet = (text) => ({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text }] } })
  const normal = JSON.stringify(packet(JSON.stringify(data)))
  const encoded = JSON.stringify(packet(JSON.stringify(data).replaceAll('"', '\\u0022')))
  const expected = parseResearch(data)
  assert.deepEqual(parseResearch(normal), expected)
  assert.deepEqual(parseResearch('event: message\ndata: ' + encoded + '\n\ndata: [DONE]'), expected)
  assert.deepEqual(
    parseResearch({ result: { structuredContent: data, content: [{ text: 'other' }] } }),
    expected,
  )
  assert.throws(() => parseResearch('data: [DONE]'), /完整/)
})

test('ASIN column also accepts Amazon product links pasted directly from a browser', () => {
  const product = parseResearch('ASIN\t销量\nwww.amazon.co.jp/dp/B000000001?tag=x\t40')
  assert.equal(product.site, 'JP')
  assert.equal(product.products[0].asin, 'B000000001')
  assert.equal(product.products[0].url, 'https://www.amazon.co.jp/dp/B000000001')
  // A generic sales column lacking a period cannot be assumed to contain monthly units.
  assert.equal(product.products[0].sales, null)
})

test('Public purchase hints stay separate from sales and survive file import', () => {
  const r = parseResearch(
    'ASIN,近30天购买提示,销量周期,价格\nB0TEST0001,200+,近30天,89\nB0TEST0002,<50,近30天,81\nB0TEST0003,90,近30天,74',
  )
  assert.deepEqual(
    r.products.map((p) => p.purchaseHint),
    ['200+', '<50', undefined],
  )
  assert.ok(r.products.every((p) => p.sales === null))
  assert.equal(r.period, '近30天')
  assert.equal(parseResearch(JSON.stringify(r)).products[1].purchaseHint, '<50')
})

test('Public ratings stay distinct from written reviews in JSON, CSV and restored reports', () => {
  const data = parseResearch({
    products: [
      { title: 'A', rating: 4.5, ratingCount: '1,245', reviews: 16 },
      { title: 'B', ratingCount: 0 },
      { title: 'C', rating_count: '45+' },
    ],
  })
  const [a, b, c] = data.products
  assert.equal(a.ratingCount, 1245)
  assert.equal(a.reviews, 16)
  assert.equal(b.ratingCount, 0)
  assert.equal(b.reviews, null)
  assert.equal(c.ratingCount, undefined)
  assert.equal(c.reviews, null)
  assert.equal(summarize(data.products).reviewCount, 1)
  assert.equal(summarize(data.products).medianReviews, 16)
  assert.deepEqual(parseResearch(JSON.stringify(data)).products, data.products)
  const csv = parseResearch('ASIN,公开评分人数,评论数\nB0TEST0001,1800,21')
  assert.equal(csv.products[0].ratingCount, 1800)
  assert.equal(csv.products[0].reviews, 21)
  const seller = parseResearch('ASIN,评分人数,来源\nB0TEST0001,490,卖家精灵')
  assert.equal(seller.products[0].reviews, 490)
  assert.equal(seller.products[0].ratingCount, undefined)
})

test('Purchase hint parsing preserves only explicit bounds, never raw counts or injected text', () => {
  const raw = [
    '<50',
    '> 100',
    '1K+',
    '1.5K+ bought in past month',
    '45',
    '20.5+',
    '2+ units',
    '<script>',
    null,
  ]
  const { products } = parseResearch(raw.map((purchaseHint, i) => ({ title: 'Item ' + i, purchaseHint })))
  assert.deepEqual(
    products.map((p) => p.purchaseHint),
    ['<50', '>100', '1K+', '1.5K+', undefined, undefined, undefined, undefined, undefined],
  )
  assert.ok(products.every((p) => p.sales === null))
})
