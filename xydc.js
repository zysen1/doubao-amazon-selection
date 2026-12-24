import { sites, target } from './engine.js'
import { mergeEvidence } from './evidence.js'

// Tool contracts and prices: https://platform.xydc.com/docs/billing
// No stored credentials, cached quota checks or retries on metered calls.
const maxCredits = 15
const object = (v) => v != null && typeof v === 'object' && !Array.isArray(v)
const code = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : '')
const id = (v) => (/^[A-Z0-9]{10}$/.test(code(v)) && /\d/.test(v) ? code(v) : '')
const unknown = '西柚额度格式未识别，已停止直查。'
const unavailable = '西柚暂时不可用，请核对豆包中的连接和授权。'
const malformed = '未能核对西柚返回的记录，已停止直查。'
const empty = '西柚没有返回可核实的同站商品。'

// Only parse standalone JSON. A diagnostic may contain a token or account ID.
function unwrap(v, depth = 0) {
  if (depth > 6) throw Error()
  if (typeof v === 'string') {
    if (v.length > 2 * 1024 * 1024) throw Error()
    return unwrap(JSON.parse(v.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]+?)\s*\x60{3}$/i, '$1')), depth + 1)
  }
  if (
    !object(v) ||
    v.isError ||
    v.error ||
    v.ok === false ||
    v.success === false ||
    (v.code != null && !['0', '200', 'OK', 'SUCCESS'].includes(String(v.code)))
  )
    throw Error()
  if (object(v.structuredContent) && Object.keys(v.structuredContent).length)
    return unwrap(v.structuredContent, depth + 1)
  if (Array.isArray(v.content)) {
    const blocks = v.content.filter((b) => b?.type === 'text')
    if (blocks.length !== 1) throw Error()
    return unwrap(blocks[0].text, depth + 1)
  }
  if ('result' in v) return unwrap(v.result, depth + 1)
  if ('data' in v) return unwrap(v.data, depth + 1)
  return v
}
async function call(workbench, name, args) {
  let result
  try {
    result = await workbench.callServerTool({ server: 'xydc', name, arguments: args })
  } catch {
    throw Error(unavailable)
  }
  try {
    return unwrap(result)
  } catch {
    throw Error(name === 'get_account_credit_quota' && !result?.isError ? unknown : unavailable)
  }
}

const credit = (v) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v)
function validCycle(c) {
  const left = credit(c?.remaining),
    limit = credit(c?.limit),
    used = credit(c?.used)
  return (
    c?.status === 'ACTIVE' &&
    Number.isSafeInteger(left) &&
    left >= 0 &&
    (limit == null || (Number.isSafeInteger(limit) && limit >= left)) &&
    (used == null ||
      (Number.isSafeInteger(used) && used >= 0 && Number.isSafeInteger(limit) && limit - used === left))
  )
}
async function freeQuota(workbench) {
  const q = await call(workbench, 'get_account_credit_quota', {})
  const { weekly, monthly, creditPacks } = q
  if (
    q.accountStatus !== 'ACTIVE' ||
    q.callable === false ||
    q.restrictions?.length ||
    [weekly?.status, monthly?.status].some((v) => v === 'EXHAUSTED' || v === 'DISABLED')
  )
    throw Error('西柚账号或赠送额度暂不可用，已停止直查。')
  if (
    q.callable !== true ||
    !Array.isArray(q.restrictions) ||
    !validCycle(weekly) ||
    !validCycle(monthly) ||
    !object(creditPacks) ||
    creditPacks.remaining == null ||
    creditPacks.count == null
  )
    throw Error(unknown)
  // An active pack might be charged automatically when a grant expires.
  if (
    credit(creditPacks.remaining) !== 0 ||
    credit(creditPacks.count) !== 0 ||
    creditPacks.earliestExpiring != null
  )
    throw Error('西柚可能扣除积分包，已停止直查。')
  const names = [q.planId, q.planName].map((v) => code(v).replace(/[\s_-]/g, ''))
  const free = names.some((n) => /^(?:FREE|免费)(?:套餐|计划|版)?$/.test(n))
  const vip = names.some((n) => /^(?:西柚洞察)?VIP(?:公测|专享)?(?:套餐|版)?$/.test(n))
  if (free === vip || names.some((n) => /PAID|PREMIUM|付费|充值/.test(n)))
    throw Error('无法确认西柚赠送套餐，已停止直查。')
  const available = Math.min(credit(weekly.remaining), credit(monthly.remaining))
  if (
    credit(q.totalAvailable) !== available ||
    credit(q.maxSingleCall) !== available ||
    credit(weekly.remaining) > (free ? 10000 : 20000) ||
    credit(monthly.remaining) > (free ? 30000 : 60000)
  )
    throw Error(unknown)
  if (available < maxCredits) throw Error('西柚本周或本月赠送积分不足 15，已停止直查。')
}
export async function checkXY(workbench) {
  try {
    await freeQuota(workbench)
    return { usable: true, message: '西柚已连接，周、月赠送额度均足够。查询最多使用 15 个赠送积分。' }
  } catch (e) {
    return { usable: false, message: e.message }
  }
}

function records(result, key, site, limit) {
  if (
    !Array.isArray(result[key]) ||
    result[key].length > limit ||
    (result.country != null && code(result.country) !== site)
  )
    throw Error(malformed)
  return result[key].filter((v) => object(v) && !v.error && !v.isError && v.success !== false)
}
function item(row, tool, site, currency, checkedAt) {
  const info = row.asinInfo ?? row
  if (!object(info)) return
  const asin = id(row.asin ?? info.asin)
  if (
    !asin ||
    (info.asin != null && id(info.asin) !== asin) ||
    [row.country, info.country].some((v) => v != null && code(v) !== site) ||
    [row.currency, info.currency].some((v) => v && code(v) !== currency)
  )
    return
  const url = info.amazonUrl || undefined
  if (url) {
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return
    try {
      const t = target(url, site)
      if (t.asin !== asin || t.site !== site) return
    } catch {
      return
    }
  }
  return {
    site,
    asin,
    source: 'xydc',
    tool,
    currency,
    checkedAt,
    url,
    title: info.title,
    brand: info.brand,
    price: code(info.currency) === currency ? info.price : null,
    rating: info.stars,
    ratingCount: info.ratings,
    // For this tool "sales" refers to order thresholds. A zero can mean unknown.
    purchaseHint: tool === 'get_keyword_asin_analysis' ? row.sales : '',
  }
}

// Invoked only for a merchant-triggered lookup. Keyword: 1+10 credits max.
// ASIN: 2+1+1. Each tool may run at most once per lookup.
export async function queryXY(workbench, { site, query, asin } = {}) {
  if (
    typeof site !== 'string' ||
    !Object.hasOwn(sites, site) ||
    typeof query !== 'string' ||
    !query.trim() ||
    /[\r\n@]|https?:\/\/|www\.|secret[-_ ]?key|bearer\s|token\s*[:=]|[\w-]{40,}/i.test(query)
  )
    throw Error('请只输入查询站点、商品关键词或 ASIN。')
  const parsed = target(query, site)
  if (parsed.site !== site || (asin && (!id(asin) || parsed.asin !== id(asin))))
    throw Error('西柚查询商品与站点不符。')
  asin = parsed.asin
  query = parsed.query
  const currency = sites[site][2],
    observations = [],
    warnings = []
  await freeQuota(workbench)
  let remaining = maxCredits
  async function run(name, args, cost) {
    if (cost > remaining) throw Error('本次西柚查询已达到赠送积分上限。')
    remaining -= cost
    return call(workbench, name, args)
  }
  const tool = asin ? 'get_asin_info' : 'get_keyword_asin_analysis'
  const first = asin
    ? await run(tool, { country: site, asins: [asin] }, 2)
    : await run(tool, { country: site, keyword: query, page: 1, page_size: 20 }, 1)
  const checkedAt = new Date().toISOString()
  for (const row of records(first, asin ? 'entities' : 'list', site, asin ? 1 : 20)) {
    const v = item(row, tool, site, currency, checkedAt)
    if (v && (!asin || v.asin === asin)) observations.push(v)
  }
  if (!observations.length) throw Error(empty)
  const matched = new Set(observations.map((v) => v.asin))
  try {
    if (asin) {
      const name = 'get_asin_orders_last_30_days'
      const orders = await run(name, { country: site, asins: [asin] }, 1)
      for (const row of records(orders, 'entities', site, 1)) {
        if (
          id(row.asin) === asin &&
          (!row.country || code(row.country) === site) &&
          typeof row.orders === 'string'
        )
          observations.push({
            asin,
            site,
            currency,
            source: 'xydc',
            tool: name,
            checkedAt: new Date().toISOString(),
            purchaseHint: row.orders,
          })
      }
    }
    const pageSize = asin ? 1 : 10
    const result = await run(
      'search_products',
      { country: site, query: asin || query, page: 1, pageSize, cycleFilter: { period: 'last30days' } },
      pageSize,
    )
    if (
      (result.pageSize != null && Number(result.pageSize) !== pageSize) ||
      (result.cycleFilter != null && result.cycleFilter.period !== 'last30days')
    )
      throw Error(malformed)
    for (const row of records(result, 'list', site, pageSize)) {
      const primary = id(row.primaryAsin)
      if (
        !matched.has(primary) ||
        code(row.country) !== site ||
        (row.asin != null && id(row.asin) !== primary) ||
        (row.currency && code(row.currency) !== currency) ||
        (row.cycleFilter != null && row.cycleFilter.period !== 'last30days')
      )
        continue
      // priceDistribution is a weighted group average, not a variant quote.
      observations.push({
        asin: primary,
        source: 'xydc',
        tool: 'search_products',
        site,
        currency,
        title: row.title,
        brand: row.brand,
        rating: row.stars,
        ratingCount: row.ratings,
        checkedAt: new Date().toISOString(),
        sales: row.sales?.value,
        period: '近30天',
        salesScope: 'representative',
        representativeAsin: primary,
      })
    }
  } catch {
    warnings.push('西柚补充查询未完成，已保留可核实的数据。')
  }
  const clean = mergeEvidence({ site, currency, query, observations }, site, query)
  if (!clean.observations.some((row) => row.salesScope === 'representative'))
    warnings.push('未获得同一代表商品的销量预估，未用订单提示推算件数。')
  return { site, query, currency, observations: clean.observations, warnings }
}
