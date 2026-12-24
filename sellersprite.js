import { checkText, clean, link, sites } from './engine.js'
import { day, timestamp } from './research.js'

// SellerSprite MCP v2, 商品列表. The provider changed tool names to underscores.
// https://www.sellersprite.com/v3/knowledge/feature/mcp-interface-description
// https://www.sellersprite.com/v3/knowledge/feature/mcp-changelog-202611
const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const upper = (s) => (typeof s === 'string' ? s.trim().toUpperCase() : '')
const market = (s) => (upper(s) === 'GB' ? 'UK' : upper(s))
const validId = (s) => /^[A-Z0-9]{10}$/.test(s)
const empty = '卖家精灵未返回可核实的商品，请核对站点、ASIN，或换用当地语言的关键词。'
const mixed = '卖家精灵的站点、币种或 ASIN 与当前查询不符，请核对原始数据。'
const badPeriod = '卖家精灵的统计周期不一致或日期异常，请核对数据后再比较。'

// Do not render host diagnostics. They can include authentication and billing data.
function failure(e) {
  const msg = [
    e,
    e?.status,
    e?.message,
    e?.code,
    e?.error,
    e?.error?.code,
    e?.error?.message,
    e?.billing?.reason,
    e?.content?.[0]?.text,
  ]
    .filter((v) => typeof v === 'string' || typeof v === 'number')
    .join(' ')
    .slice(0, 2000)
  if (/429|rate.?limit|频繁|限流|too many requests/i.test(msg)) return '卖家精灵查询过于频繁，请稍后再试。'
  if (/402|quota|balance|credit|insufficient|欠费|额度|余额|次数不足|次数用完/i.test(msg))
    return '卖家精灵可用额度不足，请核对剩余次数，或导入已有竞品表。'
  if (
    /401|403|permission|auth|forbidden|access.denied|secret.key|invalid.key|授权|鉴权|权限|密钥|未登录/i.test(
      msg,
    )
  )
    return '请在豆包的授权配置中连接卖家精灵，核对当前账号的查询权限。'
  if (/invalid.argument|invalid.param|-32602|参数/i.test(msg))
    return '卖家精灵未接受查询参数，请核对站点和关键词，或请管理员检查 MCP 版本。'
  if (/404|-32601|not.found|unknown.tool|unknown.server|未连接|不存在|未配置/i.test(msg))
    return '未找到卖家精灵商品列表工具，请管理员检查 MCP V2 服务配置。'
  if (/timeout|timed.out|abort|network|网络|超时/i.test(msg))
    return '卖家精灵连接超时或网络中断。重试前请核对调用记录，避免重复扣次。'
  return '卖家精灵未完成查询。请检查服务连接和调用记录，也可以导入已有竞品表。'
}

function badStatus(code) {
  if (typeof code !== 'number' && typeof code !== 'string') return false
  return (
    +code < 0 ||
    +code >= 400 ||
    /^(?:failure|error|failed|denied|unauthorized|forbidden|invalid_argument|control_plane_unavailable|invalid_api_key|quota_exceeded|rate_limit_exceeded)$/i.test(
      code,
    )
  )
}

function assertSuccess(x) {
  if (
    x.isError ||
    x.error ||
    x.ok === false ||
    x.success === false ||
    [x.status, x.code, x.resultStatus].some(badStatus)
  )
    throw Error(failure(x))
}

function decode(s) {
  if (typeof s !== 'string' || s.length > 5_000_000) return null
  const text = s
    .trim()
    .replace(/^\x60{3}(?:json)?\s*/i, '')
    .replace(/\s*\x60{3}$/, '')
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// A structured result may be mirrored in the text blocks. Never merge both copies,
// or fall back to a different representation when a structured result was rejected.
function unwrap(payload) {
  const meta = []
  let x = payload
  for (let depth = 0; depth < 8; depth++) {
    if (typeof x === 'string') x = decode(x)
    if (!object(x)) break
    assertSuccess(x)
    meta.push(x)
    if (object(x.metadata)) {
      assertSuccess(x.metadata)
      meta.push(x.metadata)
    }
    if (Array.isArray(x.items)) return { items: x.items, meta, page: x.page }
    if (object(x.structuredContent) && Object.keys(x.structuredContent).length) {
      x = x.structuredContent
    } else if (Array.isArray(x.content)) {
      const parts = x.content
        .filter((b) => b?.type === 'text')
        .map((b) => decode(b.text))
        .filter(object)
      parts.forEach(assertSuccess)
      const lists = parts.filter((b) => b.items || b.data || b.result)
      if (lists.length > 1) throw Error('检测到多次卖家精灵查询结果，请逐份导入。')
      if (!lists.length && x.content.length) throw Error(failure(x))
      x = lists[0]
    } else x = x.data ?? x.result
  }
  throw Error(empty)
}

export function isSellerSpritePayload(value) {
  try {
    const { items, meta } = unwrap(value)
    return (
      (meta.some((m) => m.dataMode === 'MONTHLY' || m.dataMode === 'NEAR_30_DAYS') &&
        (!items.length || items.some((i) => object(i) && i.asin))) ||
      items.some(
        (i) => object(i) && i.asin && Object.hasOwn(i, 'monthlySales') && Object.hasOwn(i, 'reviewCount'),
      )
    )
  } catch {
    return false
  }
}

function validateQuery(s) {
  checkText(s)
  if (s.length > 110 || /[\r\n@]|https?:\/\/|www\.|secret[-_ ]?key|bearer\s/i.test(s))
    throw Error('请只输入简短的商品关键词或 ASIN，勿附带联系方式或密钥。')
}

function periodOf(records) {
  const modes = new Set(),
    months = new Set(),
    dates = new Set()
  const today = new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10)
  for (const item of records) {
    if (item.dataMode) modes.add(item.dataMode)
    if (item.dataMonth != null && item.dataMonth !== '') {
      const m = String(item.dataMonth)
      if (!/^\d{4}(0[1-9]|1[0-2])$/.test(m) || m > today.slice(0, 7).replace('-', '')) throw Error(badPeriod)
      months.add(m.slice(0, 4) + '-' + m.slice(4))
    }
    for (const raw of [item.asOf, item.dataDate, item.snapshotDate, item.endDate]) {
      if (!raw) continue
      const date = day(raw)
      if (!date || date > today) throw Error(badPeriod)
      dates.add(date)
    }
  }
  const [mode] = modes,
    [month] = months,
    [date] = dates
  if (
    modes.size > 1 ||
    months.size > 1 ||
    dates.size > 1 ||
    (mode && mode !== 'MONTHLY' && mode !== 'NEAR_30_DAYS') ||
    (month && mode === 'NEAR_30_DAYS') ||
    (mode === 'MONTHLY' && !month)
  )
    throw Error(badPeriod)
  return { period: month || (mode === 'NEAR_30_DAYS' ? '近30天' : ''), date: date || '' }
}

function number(value, kind) {
  if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())) value = Number(value)
  if (!Number.isFinite(value) || value < 0 || value > 1e11) return null
  if (kind === 'price') return value > 0 ? value : null
  if (kind === 'rating') return value >= 1 && value <= 5 ? value : null
  return Number.isSafeInteger(value) ? value : null
}

export function normalizeSellerSprite(payload, opts = {}) {
  const { items, meta, page } = unwrap(payload)
  if (!items.length) throw Error(empty)
  if (items.length > 100) throw Error('卖家精灵一次最多读取一页 100 条，请分开导入。')
  const rows = items.filter(
    (r) => object(r) && (!r.resultStatus || /^(success|partial)$/i.test(r.resultStatus)),
  )
  const records = [...meta, ...rows]
  const site = market(opts.site || records.map((r) => r.marketplace || r.site).find(Boolean))
  if (!Object.hasOwn(sites, site)) throw Error('请选择卖家精灵返回结果对应的亚马逊站点。')
  const asin = upper(opts.asin)
  if (asin && !validId(asin)) throw Error('请检查 10 位 ASIN。')
  const currency = sites[site][2]
  for (const m of records) {
    if (
      [m.site, m.marketplace].some((v) => v && market(v) !== site) ||
      [m.currency, m.currencyCode].some((v) => v && upper(v) !== currency)
    )
      throw Error(mixed)
  }
  const { period, date } = periodOf(records)
  const products = [],
    warnings = []
  const seen = new Set()
  const pageCurrency = meta.some((r) => r.currency || r.currencyCode)
  let missingCurrency = false
  for (const row of rows) {
    assertSuccess(row)
    const id = upper(row.asin)
    if (!validId(id)) continue
    if (asin && id !== asin) throw Error(mixed)
    if (seen.has(id)) continue
    const checked = row.currency || row.currencyCode || pageCurrency
    if (!checked && row.price != null) missingCurrency = true
    const price = checked ? number(row.price, 'price') : null
    const sales = number(row.monthlySales),
      rating = number(row.rating, 'rating'),
      reviews = number(row.reviewCount)
    if ([price, sales, rating, reviews].every((v) => v === null)) continue
    const title = clean(row.title, 500),
      brand = clean(row.brand, 180)
    checkText(title + ' ' + brand)
    seen.add(id)
    products.push({ asin: id, title, brand, price, reviews, rating, sales, url: link(site, id) })
  }
  if (!products.length) throw Error(empty)
  if (!period) warnings.push('未提供销量统计周期，请在原始结果核实。')
  if (missingCurrency) warnings.push('缺少明确币种的价格已留空。')
  if (items.length > products.length) warnings.push('已跳过重复、无效或无数据的商品。')
  if (!products.some((p) => p.sales != null)) warnings.push('本次没有可用的预估销量。')
  if (page?.hasMore || page?.truncated) warnings.push('仅展示本页样本，未继续消耗额度翻页。')
  const query = clean(opts.query || asin || meta.find((r) => r.keyword)?.keyword, 110)
  validateQuery(query)
  return {
    site,
    query: query || '卖家精灵商品调研',
    source: '卖家精灵 · asin_list',
    period,
    date,
    queriedAt: timestamp(meta.find((m) => m.queriedAt)?.queriedAt),
    products,
    warnings,
    note:
      (asin ? '仅查询指定 ASIN。' : '') +
      '销量是卖家精灵对整款商品的估算，同一父体的不同规格可能重复。评分人数包含只打星的买家。',
  }
}

export async function querySellerSprite(workbench, { site, query, asin } = {}) {
  if (typeof workbench?.callServerTool !== 'function')
    throw Error('当前工作台未连接企业卖家精灵服务，可在豆包会话中选择已授权的卖家精灵插件。')
  site = market(site)
  if (!Object.hasOwn(sites, site)) throw Error('请选择支持的亚马逊站点。')
  query = typeof query === 'string' ? query.trim() : ''
  if (asin != null && typeof asin !== 'string') throw Error('请检查 10 位 ASIN。')
  asin = upper(asin)
  if (!asin && validId(upper(query)) && /\d/.test(query)) asin = upper(query)
  if (asin && !validId(asin)) throw Error('请检查 10 位 ASIN。')
  if (!asin && !query) throw Error('请输入一个商品词或 ASIN。')
  validateQuery(query)
  const args = {
    marketplace: site,
    ...(asin
      ? { asins: [asin] }
      : { keyword: query, searchType: 'TITLE', orderField: 'total_units', desc: true }),
    page: { cursor: 0, size: asin ? 1 : 12 },
    includeFields: ['asin', 'title', 'brand', 'price', 'currency', 'rating', 'reviewCount', 'monthlySales'],
  }
  const queriedAt = new Date().toISOString()
  let response
  try {
    response = await workbench.callServerTool({ server: 'sellersprite', name: 'asin_list', arguments: args })
  } catch (err) {
    throw Error(failure(err))
  }
  const result = normalizeSellerSprite(response, { site, query: asin || query, asin })
  if (result.period && result.period !== '近30天')
    throw Error('卖家精灵返回的是归档月份，请核实近 30 天数据。')
  return { ...result, queriedAt }
}
