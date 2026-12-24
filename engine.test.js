import test from 'node:test'
import assert from 'node:assert/strict'
import {
  target,
  record,
  sites,
  link,
  checkText,
  calc,
  currencyPlan,
  bins,
  brands,
  verdict,
  pct,
  money,
  f,
  tasks,
  services,
  promptFor,
  publicBrief,
  openDataPage,
  parseInput,
  toCSV,
  report,
} from './engine.js'
import { summarize } from './research.js'

const base = { price: 20, fx: 7, cost: 30, ship: 8, fba: 3, fee: 15, ads: 12, returns: 3, extra: 4, goal: 15 }
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, 'expected ' + expected + ', got ' + actual)
const make = (data = {}) => record({ query: '折叠水杯', site: 'US', ...data })
const archive = (list) => parseInput(JSON.stringify({ format: 'amazon-selection-v1', list })).archive
const block = (o) => '分析完成\n```json\n' + JSON.stringify(o) + '\n```'

test('A product link selects the marketplace. Plain search terms preserve the selected site', () => {
  assert.deepEqual(target('  dog toy  ', 'JP'), { query: 'dog toy', site: 'JP', asin: '' })
  assert.equal(target('waterproof').asin, '')
  assert.deepEqual(target(' b0123abcde '), { query: 'B0123ABCDE', site: 'US', asin: 'B0123ABCDE' })
  for (const site of Object.keys(sites)) {
    const asin = 'B0123ABCDE'
    assert.deepEqual(target(link(site, asin) + '?ref=mobile&psc=1'), { query: asin, site, asin })
  }
  for (const url of [
    'www.amazon.co.uk/kitchen/dp/b0123abcde/ref=abc',
    'https://amazon.co.uk/gp/product/B0123ABCDE',
    'https://www.amazon.co.uk/gp/aw/d/B0123ABCDE',
    'https://www.amazon.co.uk/product/B0123ABCDE',
    'https://www.amazon.co.uk/s?asin=B0123ABCDE',
  ])
    assert.deepEqual(target(url), { query: 'B0123ABCDE', site: 'UK', asin: 'B0123ABCDE' })
  assert.deepEqual(target('amazon.de/s?k=red+cup'), { query: 'red cup', site: 'DE', asin: '' })
})

test('Reject empty input, unrelated or misleading links and links lacking a research subject', () => {
  for (const input of [
    '',
    '   ',
    'a'.repeat(111),
    'https://amazon.com.evil.example/dp/B0123ABCDE',
    'https://notamazon.com/dp/B0123ABCDE',
    'https://person@example.com/dp/B0123ABCDE',
    'https://example.org@www.amazon.ca/dp/B0123ABCDE',
    'https://www.amazon.co.jp/dp/short',
    'https://amazon.com/s?k=%20%20',
    'https://amazon.com/s?asin=123',
  ]) {
    assert.throws(() => target(input), /[\u4e00-\u9fff]/, input)
  }
})

test('Records are independent and absent values are visually distinct from a zero value', () => {
  const one = make(),
    two = make()
  one.products.push({ title: 'A' })
  one.plan.fx = '7'
  assert.notEqual(one.id, two.id)
  assert.deepEqual(two.products, [])
  assert.deepEqual(two.plan, {})
  assert.equal(two.phase, '待调研')
  assert.equal(f(null), '—')
  assert.equal(f(0), '0')
  assert.equal(pct(null), '—')
  assert.equal(pct(0.2136), '21.4%')
  assert.equal(money(null, 'DE'), '—')
  assert.equal(money(0, 'DE'), '€0.00')
  assert.equal(money(15, 'CA'), 'C$15.00')
  assert.equal(money(15, 'UK'), '£15.00')
})

test('Single-unit economics convert only the foreign-currency price and fulfilment fee', () => {
  // Gross 140 CNY, deductions 42 CNY, procurement + shipping + fulfilment + other 63 CNY.
  const c = calc(base)
  near(c.gross, 140)
  near(c.fixed, 63)
  near(c.contribution, 35)
  near(c.rate, 0.25)
  near(c.maxCost, 44)
  near(c.maxAds, 0.37)
  near(c.stress, 25.2)
  assert.equal(c.meets, true)
  // Substitute each recommendation back into the same model.
  near(calc({ ...base, price: 18 }).contribution, c.stress)
  near(calc({ ...base, ads: c.maxAds * 100 }).contribution, 0)
  const threshold = calc({ ...base, cost: c.maxCost })
  near(threshold.rate, 0.15)
  assert.equal(threshold.meets, true)
  assert.equal(calc({ ...base, cost: c.maxCost + 0.01 }).meets, false)
})

test('Blank and explicit zero are different, with defaults only for extras and target', () => {
  const c = calc({ ...base, extra: '', goal: ' ' })
  near(c.fixed, 59)
  near(c.goal, 15)
  const zero = calc({ price: ' .5 ', fx: '1', cost: 0, ship: 0, fba: 0, fee: 0, ads: 0, returns: 0, goal: 0 })
  near(zero.rate, 1)
  near(zero.goal, 0)
  for (const [key, label] of Object.entries(currencyPlan)) {
    if (['extra', 'goal'].includes(key)) continue
    assert.deepEqual(calc({ ...base, [key]: '' }).missing, [label])
  }
})

test('Invalid prices, FX rates and percentages cannot produce a plausible contribution', () => {
  for (const [key, bad] of [
    ['price', 0],
    ['fx', 0],
    ['ship', -1],
    ['fba', '1e3'],
    ['cost', Infinity],
    ['cost', 1e10],
    ['fee', '100.1'],
    ['ads', 101],
    ['returns', '5%'],
    ['goal', -1],
    ['extra', 'not a price'],
  ]) {
    const c = calc({ ...base, [key]: bad })
    assert.ok(c.error.includes(currencyPlan[key]))
    assert.equal(c.rate, undefined)
  }
})

test('Brand shares aggregate case variants and include only known brands with known sales', () => {
  const result = brands([
    { brand: 'A', sales: 10 },
    { brand: 'a', sales: 20 },
    { brand: 'B', sales: 10 },
    { brand: 'C', sales: null },
    { brand: '', sales: 1234 },
    { brand: 'D', sales: 0 },
  ])
  assert.deepEqual(result, [
    { name: 'A', sales: 30, share: 0.75 },
    { name: 'B', sales: 10, share: 0.25 },
    { name: 'D', sales: 0, share: 0 },
  ])
  assert.equal(brands([{ brand: 'D', sales: 0 }])[0].share, null)
  assert.deepEqual(brands([]), [])
})

test('Price bins form disjoint ranges, retaining high outliers, zero sales and unknown sales', () => {
  const data = [
    { price: 10, sales: 20 },
    { price: 20, sales: null },
    { price: 20, sales: 0 },
    { price: 30, sales: 5 },
    { price: 6000, sales: 1 },
    { price: null, sales: 1e6 },
  ]
  const result = bins(data)
  const sum = (key) => result.reduce((total, b) => total + b[key], 0)
  assert.equal(sum('count'), 5)
  assert.equal(sum('known'), 4)
  assert.equal(sum('sales'), 26)
  for (const { price } of data.filter((p) => p.price != null)) {
    assert.equal(result.filter((b) => b.min <= price && price < b.max).length, 1)
  }
  assert.deepEqual(bins([]), [])
})

test('Verdicts prioritize unit losses, then missing evidence and low-review opportunities', () => {
  const products = [100, 80, 60, 40].map((sales, i) => ({ sales, reviews: i === 1 ? 99 : 100 }))
  assert.match(verdict(make({ products, plan: { ...base, cost: 100 } })), /亏/)
  assert.match(verdict(make({ products, plan: { ...base, cost: 50 } })), /采购价/)
  assert.match(verdict(make({ products, plan: { ...base, goal: 90 } })), /无法/)
  assert.match(verdict(make()), /补充/)
  assert.match(verdict(make({ keywords: [{ word: 'travel mug' }] })), /买家线索/)
  assert.match(verdict(make({ products: products.slice(0, 3) })), /有限/)
  assert.match(verdict(make({ products })), /1 款.*100/)
  assert.match(verdict(make({ products: products.map((p) => ({ ...p, reviews: 100 })) })), /85\.7%/)
  assert.match(verdict(make({ products: products.map((p) => ({ ...p, sales: 0 })) })), /正销量/)
})

test('Imported projects retain case-independent working notes, editable plans and pending records', () => {
  const item = make({
    site: 'DE',
    phase: '待核价',
    memo: '周五核实 MOQ',
    pinned: true,
    source: 'Seller quote',
    plan: { ...base, unwanted: 'drop me' },
    products: [{ asin: 'B000000001', price: 19.95, sales: 0 }],
    keywords: [{ word: 'travel mug', volume: 123 }],
    painPoints: [{ issue: '滑落', count: 4, action: '跌落测试' }],
  })
  const [a, b] = archive([item, make()])
  assert.notEqual(a.id, item.id)
  assert.equal(a.query, item.query)
  assert.equal(a.pinned, true)
  assert.equal(a.memo, item.memo)
  assert.equal(a.phase, item.phase)
  assert.equal(a.site, 'DE')
  assert.equal(a.products[0].sales, 0)
  assert.equal(a.keywords[0].volume, 123)
  assert.equal(a.painPoints[0].action, '跌落测试')
  assert.equal(a.plan.unwanted, undefined)
  assert.equal(a.plan.price, '20')
  near(calc(a.plan).contribution, 35)
  assert.equal(b.phase, '待调研')
  assert.deepEqual(b.products, [])
})

test('Invalid archives are rejected as a whole rather than restoring a partial list', () => {
  for (const list of [
    [],
    Array(101).fill(make()),
    [null],
    [make(), make({ query: '  ' })],
    [make({ site: '__proto__' })],
    [make({ site: 'unknown' })],
    [make({ site: ['US'] })],
    [make({ keywords: null })],
    [make({ products: {} })],
    [make({ painPoints: 'abc' })],
  ]) {
    assert.throws(() => archive(list), /[\u4e00-\u9fff]/)
  }
})

test('Idea generation and evidence import produce different record types', () => {
  const { ideas } = parseInput(
    block({ ideas: [{ query: '  一杯 ', note: '估算运费' }, { query: '' }, null] }),
  )
  assert.deepEqual(ideas, [{ query: '一杯', note: '估算运费' }])
  assert.throws(() => parseInput('{"ideas":[]}'), /候选/)
  const { data } = parseInput(
    block({ query: 'cup', site: 'CA', products: [{ asin: 'B000000012', price: 16, sales: null }] }),
  )
  assert.equal(data.site, 'CA')
  assert.equal(data.query, 'cup')
  assert.equal(data.products[0].sales, null)
})

test('CSV is Excel-compatible, quotes embedded text and prevents imported text from becoming formulas', () => {
  const csv = toCSV([
    ['a,b', 'first\r\nsecond', '"quoted"', null, 0, -2],
    ['=1+1', '+SUM(2,3)', '-4/2', '@x', '  =1', '\t+1'],
  ])
  assert.equal(
    csv,
    '\ufeff"a,b","first second","""quoted""","","0","-2"\r\n' +
      '"\'=1+1","\'+SUM(2,3)","\'-4/2","\'@x","\'  =1","\'\t+1"',
  )
  const copied = toCSV([
    ['站点', '标题', '月销量'],
    ['US', 'Cup, "red"', 300],
  ])
  assert.equal(parseInput(copied).data.products[0].title, 'Cup, "red"')
})

test('Report output labels assumptions, escapes imported Markdown links and displays actual currency', () => {
  const md = report(
    make({
      site: 'UK',
      query: '<test>',
      source: '[click](https://example.org)',
      products: [{ asin: 'B000000001', price: 10 }],
      example: true,
      plan: base,
      memo: '核实运费',
    }),
  )
  assert.ok(!md.includes('<test>') && !md.includes('[click]'))
  assert.match(md, /£10\.00/)
  assert.match(md, /GBP.*CNY/)
  assert.match(md, /演示成本/)
  assert.match(md, /25\.0%/)
  assert.match(md, /核实运费/)
})

test('Research requests minimize disclosure and require attributable, period-correct data', () => {
  const r = make({
    site: 'JP',
    query: 'cup "cold"',
    plan: base,
    memo: '仅内部采购使用',
    source: '私有报价',
    products: [{ title: '内部型号' }],
  })
  for (const action of Object.keys(tasks)) {
    const prompt = promptFor(r, action, 'free', '优先轻小件')
    assert.match(prompt, /日本站.*JPY/)
    assert.match(prompt, /优先轻小件/)
    assert.match(prompt, /不调用计费/)
    assert.match(prompt, /不联系第三方/)
    assert.doesNotMatch(prompt, /仅内部采购使用|私有报价|内部型号/)
    if (action === 'photo') {
      assert.match(prompt, /没有图/)
    } else if (action === 'sample') {
      assert.match(prompt, /验收动作/)
    } else if (action === 'find') {
      assert.match(prompt, /"ideas"/)
      assert.ok(!prompt.includes(JSON.stringify(r.query)))
    } else {
      assert.ok(prompt.includes(JSON.stringify(r.query)))
      if (action === 'sourcing') assert.match(prompt, /不要发送给供应商/)
      else {
        assert.match(prompt, /月销量.*月搜索量.*null/)
        assert.match(prompt, /下限/)
        assert.match(prompt, /"painPoints"/)
      }
    }
  }
  for (const provider of ['seller', 'fusion', 'sorftime']) {
    const prompt = promptFor(r, 'market', provider)
    assert.ok(prompt.includes(services[provider]))
    assert.match(prompt, /只读/)
    assert.match(prompt, /未授权/)
  }
})

test('Accidental credential-like text is blocked before prompt creation or data import', () => {
  for (const sample of [
    'api_key=mock-value',
    '?access_token=mock',
    'Authorization: Bearer mock',
    'account-sk=mock',
  ]) {
    assert.throws(() => checkText(sample), /密钥/)
    assert.throws(() => promptFor(make(), 'rivals', 'free', sample), /密钥/)
    assert.throws(() => parseInput(JSON.stringify({ products: [{ title: 'A' }], note: sample })), /密钥/)
  }
})

test('Pasted conversation with bare JSON and a removed code fence can still populate the shortlist', () => {
  const { ideas } = parseInput('优先测试这类小件。\n{"ideas":[{"query":"旅行收纳袋","note":"核对尺寸"}]}\n')
  assert.equal(ideas[0].query, '旅行收纳袋')
  for (const value of ['{"api_key":"mock"}', 'access_token=mock'])
    assert.throws(() => checkText(value), /密钥/)
})

test('Public lookup only uses site and a clean product or term, and no file in chat-only mode', () => {
  const r = target('https://www.amazon.com/dp/B0TEST9876?tag=unrelated')
  assert.equal(openDataPage(r), 'https://www.xydc.com/opendata/asin-research/US/B0TEST9876')
  assert.equal(
    openDataPage(target('Desk Lamp', 'UK')),
    'https://www.xydc.com/opendata/search-term-analysis/UK/desk%20lamp',
  )
  assert.equal(openDataPage({ query: '../upload', site: 'US' }), '')
  assert.equal(openDataPage(target('旅行收纳包', 'US')), '')
  assert.equal(openDataPage({ query: 'desk', site: 'XX' }), '')
  const { message, context } = publicBrief({ ...r, memo: 'my private quote', plan: { cost: 35 } })
  assert.match(message, /不调用计费/)
  assert.match(context, /近30天购买提示/)
  const automatic = promptFor(record(r), 'rivals', 'free', '', 'selection-abc.json', true)
  for (const brief of [message, automatic]) {
    assert.match(brief, /只搜一轮/)
    assert.match(brief, /最多打开 3 个公开页/)
    assert.match(brief, /不重试/)
    assert.doesNotMatch(brief, /3 至 6 款|2 到 4 款|3 至 5 款/)
  }
  assert.doesNotMatch(promptFor(record(r), 'rivals', 'free'), /只搜一轮/)
  assert.doesNotMatch(message + context, /unrelated|my private quote|JSON|selection-/)
})
test('Explicit Xiyou requests scope tool choice and keep purchase hints separate from sales', () => {
  for (const q of ['desk lamp', 'B0TEST9876']) {
    const x = record(target(q))
    const prompt = promptFor(x, x.asin ? 'rivals' : 'market', 'xydc')
    assert.match(prompt, /西柚洞察/)
    assert.match(prompt, x.asin ? /get_asin_info/ : /get_keyword_asin_analysis/)
    assert.match(prompt, /sales 必须为 null/)
    assert.match(prompt, /ratingCount/)
  }
})
