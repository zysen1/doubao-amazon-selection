import test from 'node:test'
import assert from 'node:assert/strict'
import { fromEvidence, estimateText, initialReport, providerLabel, studyPrompt } from './pipeline.js'

const filename = 'selection-00000000-0000-4000-8000-000000000000.json'
const task = { site: 'US', query: 'packing cubes', memo: 'private-marker', plan: { cost: 'private-cost' } }
const asin = 'B0CASE0001'
const url = 'https://www.amazon.com/dp/' + asin
const checkedAt = '2025-03-20T04:00:00.000Z'
const shelf = {
  source: 'shelf',
  tool: 'asin_badge',
  asin,
  url,
  checkedAt,
  observedDate: '2025-03-18',
  price: 15,
  sales: 3456,
  salesScope: 'bsr',
  period: '月销估算',
}
const amazon = {
  source: 'amazon',
  tool: 'public',
  asin,
  url,
  checkedAt: '2025-03-20T15:10:00+08:00',
  price: 16,
  purchaseHint: '200+',
}
const paid = { source: 'seller', tool: 'asin_list', asin, checkedAt, ratingCount: 777 }
const xy = { source: 'xydc', tool: 'public', asin, url, checkedAt, rating: 4.5 }
const raw = (...observations) => ({ site: task.site, query: task.query, currency: 'USD', observations })
const pending = (provider) => ({
  ...task,
  request: { provider },
  observations: [shelf],
  id: 'keep-my-id',
  pinned: true,
})
const prompt = (provider, options = {}) => studyPrompt(task, { filename, provider, ...options })

test('A default request is web-only and ties the report to a single safe artifact name', () => {
  const text = studyPrompt(task, { filename })
  for (const fragment of [
    '不调用计费',
    'Amazon',
    '西柚洞察公开页',
    '同站同 ASIN',
    '不执行',
    'observations',
    'checkedAt',
    '不要填写销量',
    '200+',
    'USD',
    filename,
  ])
    assert.ok(text.includes(fragment), fragment)
  assert.doesNotMatch(text, /private-|get_account_credit_quota|asin_list|product_search/)
  assert.throws(() => prompt('unknown'), /来源/)
  assert.throws(() => prompt('free', { filename: '../' + filename }), /标识/)
  assert.throws(() => prompt('free', { extra: 'api_key=fixture' }), /密钥/)
})

test('Account prompts enforce the selected provider, free-credit ceiling and public fallback', () => {
  const text = prompt('xydc')
  for (const fragment of [
    '先用 get_account_credit_quota',
    '赠送余额',
    '不超过 15',
    '上限不可控时跳过',
    '最多一次',
    '无结果不重试',
  ])
    assert.ok(text.includes(fragment), fragment)
  assert.doesNotMatch(text, /asin_list|product_detail/)
  for (const provider of ['seller', 'sorftime']) {
    const p = prompt(provider)
    assert.match(p, /只读工具，限一次/)
    assert.match(p, /未授权或无法查到时仅使用公开页/)
    assert.doesNotMatch(p, /get_account_credit_quota/)
    if (provider === 'seller') {
      assert.match(p, /asin_list/)
      assert.doesNotMatch(p, /product_detail/)
    } else {
      assert.match(p, /product_search 或 product_detail/)
      assert.doesNotMatch(p, /asin_list/)
    }
  }
})

test('Portable handoff carries bounded public evidence, never the cost sheet or arbitrary fields', () => {
  const prior = Array.from({ length: 24 }, (_, i) => ({
    ...shelf,
    asin: 'B0CASE' + String(i).padStart(4, '0'),
    diagnostic: 'private-marker',
    memo: 'private-note',
  }))
  const portable = studyPrompt(task, { portable: true, prior })
  assert.equal(portable.match(/"observedDate"/g)?.length, 20)
  assert.match(portable, /pick-result.*render\.py.*选品\.html/)
  assert.match(portable, /缺项不出结果/)
  assert.match(portable, /salesScope=bsr/)
  const related = studyPrompt(task, {
    portable: true,
    prior: [
      {
        ...paid,
        title: 'Travel cubes',
        brand: 'Test',
        salesScope: 'parent',
        parentAsin: 'B0CASE9911',
        available: false,
      },
    ],
  })
  for (const s of ['Travel cubes', '"brand":"Test"', '"parentAsin":"B0CASE9911"', '"available":false'])
    assert.ok(related.includes(s))
  assert.doesNotMatch(portable, /private-|B0CASE0020|selection-.*\.json/)
  const hosted = prompt('free', { prior: [shelf, shelf] })
  assert.equal(hosted.split(asin).length, 2)
  assert.doesNotMatch(hosted, /3456|2025-03-18/)
})

test('Free studies combine trusted shelf observations with web evidence and ignore injected account data', () => {
  const out = fromEvidence(
    raw(
      amazon,
      xy,
      paid,
      { ...paid, source: 'sorftime', tool: 'product_detail' },
      { ...xy, tool: 'get_asin_info', brand: 'not-authorized' },
    ),
    pending('free'),
  )
  assert.deepEqual(new Set(out.observations.map((r) => r.source)), new Set(['amazon', 'shelf', 'xydc']))
  assert.equal(out.products[0].price, 16)
  assert.equal(out.products[0].rating, 4.5)
  assert.equal(out.products[0].ratingCount, null)
  assert.equal(out.products[0].sales, null)
  assert.equal(out.date, '')
  assert.equal(out.queriedAt, '2025-03-20T07:10:00.000Z')
  assert.equal(out.channel, 'evidence')
  assert.equal(out.id, 'keep-my-id')
  assert.equal(out.memo, task.memo)
  assert.deepEqual(out.plan, task.plan)
  assert.equal(out.pinned, true)
  assert.doesNotMatch(JSON.stringify(out), /not-authorized|777/)
  assert.match(estimateText(out.evidence[asin].estimates[0]), /ParseShelf.*模型.*3,456/)
})

test('Shelf-only results preserve the snapshot day. Public-only retrieval never borrows one', () => {
  const single = fromEvidence(raw(shelf))
  assert.equal(single.date, shelf.observedDate)
  assert.equal(single.queriedAt, checkedAt)
  const alternate = {
    ...shelf,
    observedDate: '2025-03-17',
    asin: 'B0CASE0002',
    url: url.replace(asin, 'B0CASE0002'),
  }
  assert.equal(fromEvidence(raw(shelf, alternate)).date, '')
  assert.equal(fromEvidence(raw(amazon)).date, '')
  assert.equal(fromEvidence(raw({ ...amazon, checkedAt: undefined })).queriedAt, '')
})

test('Provider fallback is explicit and is never satisfied by another paid tool or the same public brand', () => {
  const fallback = fromEvidence(raw(xy, paid), pending('xydc'))
  assert.match(fallback.warnings.join(' '), /西柚洞察.*未提供.*公开资料/)
  assert.equal(fallback.products[0].ratingCount, null)
  const authorized = fromEvidence(raw(xy, paid), pending('seller'))
  assert.equal(authorized.products[0].ratingCount, 777)
  assert.doesNotMatch(authorized.warnings.join(' '), /未提供可核验/)
  assert.throws(() => fromEvidence(raw(paid), { ...task, request: { provider: 'free' } }), /没有可核对/)
  assert.throws(() => fromEvidence({ ...raw(amazon), currency: '' }, pending('seller')), /缺少/)
  assert.equal(providerLabel('constructor'), '')
  assert.match(
    estimateText({ scope: 'parent', source: 'seller', asin, period: '2025-02', sales: 132 }),
    /卖家精灵.*2025-02.*父体.*B0CASE0001.*132/,
  )
})

test('Embedded reports validate base64, UTF-8, size, sensitive content and schema before opening', () => {
  const doc = (textContent) => ({
    getElementById(key) {
      assert.equal(key, 'selection-data')
      return { textContent }
    },
  })
  const encode = (v) => Buffer.from(v).toString('base64')
  assert.equal(initialReport({ getElementById: () => null }), null)
  const ok = initialReport(doc(encode(JSON.stringify(raw({ ...amazon, title: '合成样本' })))))
  assert.equal(ok.products[0].title, '合成样本')
  for (const body of [
    '%%%',
    encode([0xff]),
    encode('not JSON'),
    encode('{}'),
    encode(JSON.stringify({ ...raw(amazon), extra: 'api_key=private-marker' })),
    encode(' '.repeat(2097153) + JSON.stringify(raw(amazon))),
  ]) {
    const result = initialReport(doc(body))
    assert.deepEqual(Object.keys(result), ['error'])
    assert.doesNotMatch(result.error, /private-marker|api_key/)
  }
})
