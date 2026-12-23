import { day, parseResearch } from './research.js'

const sites = new Set(['US', 'UK', 'CA', 'AU', 'DE', 'FR', 'ES', 'IT', 'JP'])
const isObject = (o) => o && typeof o === 'object' && !Array.isArray(o)

// Only a fixed, merchant-readable message can leave a failure path. Host or provider
// diagnostics may contain identifiers and authentication metadata.
function failure(error) {
  const message = [
    error?.code,
    error?.status,
    error?.message,
    error?.msg,
    error?.error?.code,
    error?.error?.message,
    error?.error,
    error?.content?.[0]?.text,
    typeof error === 'string' ? error : '',
  ]
    .filter((v) => typeof v === 'string' || typeof v === 'number')
    .join(' ')
    .slice(0, 1800)
  if (/429|rate.?limit|too many requests|限流|频繁/i.test(message)) return 'Sorftime 查询过于频繁，请稍后再试。'
  if (/402|quota|credit|insufficient|balance|额度|余额|次数用完|欠费|积分不足/i.test(message))
    return 'Sorftime 可用额度不足，请联系企业管理员，或改为导入竞品表。'
  if (/401|403|forbidden|auth|access.denied|permission|invalid.?key|未登录|权限|授权|鉴权|密钥/i.test(message))
    return '当前账号没有 Sorftime 查询权限，请联系企业管理员核对授权。'
  if (/-32602|invalid param|参数错误|参数不合法/i.test(message))
    return 'Sorftime 未接受这次查询参数，请核对站点与商品词，或请管理员检查工具版本。'
  if (/-32601|404|not.?found|unknown (?:tool|server)|unsupported|未配置|未连接|未注册|找不到服务/i.test(message))
    return '工作台没有连接可用的 Sorftime 工具，请联系企业管理员核对服务配置。'
  if (/timeout|timed out|network|abort|超时|网络/i.test(message))
    return '未收到完整的 Sorftime 响应。请检查网络，并先核对本次查询记录。'
  return '这次 Sorftime 查询未完成。请核对企业服务连接和本次查询记录，或改为导入竞品表。'
}

// The published product_search capture has a prose preamble followed by an array.
// Some historical captures were saved as Latin-1 characters representing UTF-8 bytes.
function decodeText(value) {
  if (typeof value !== 'string') return null
  let text = value.trim()
  if (/[\x80-\x9f]/.test(text) && !/[^\x00-\xff]/.test(text)) {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(text, (c) => c.charCodeAt(0)))
    } catch {
      return null
    }
  }
  const start = text.search(/\[\s*[\]{"\[]|\{\s*["}]/)
  const end = Math.max(text.lastIndexOf(']'), text.lastIndexOf('}'))
  if (start < 0 || end <= start) return null
  const raw = text.slice(start, end + 1)
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function checkResult(value) {
  if (!isObject(value)) return
  const code = Number(value.code ?? value.status)
  if (
    value.isError ||
    value.error ||
    value.success === false ||
    value.ok === false ||
    (code >= 400 && code <= 599) ||
    code < 0 ||
    /^(?:error|failed|failure|denied)$/i.test(value.status)
  ) {
    throw Error(failure(value))
  }
}

// Never substitute the listing date, HTTP timestamp, refresh time or last review date.
function snapshot(row) {
  return day(
    row.asOf ||
      row.as_of ||
      row.dataDate ||
      row.data_date ||
      row.snapshotDate ||
      row.snapshot_date ||
      row.reportDate ||
      row.report_date ||
      row.snapshot ||
      row.统计日 ||
      row.统计日期 ||
      row.数据日期 ||
      row.date,
  )
}

const mixedDates = 'Sorftime 返回了多个统计日期，请分期核对商品，或按统计日分别导入。'
const wrongResult = 'Sorftime 未返回符合当前站点和调研对象的商品，请核对站点、关键词或 ASIN。'

function productsFrom(payload, site, asin) {
  checkResult(payload)
  const content = payload?.data ?? payload?.result ?? payload
  const core = typeof content === 'string' ? decodeText(content) : content
  checkResult(core)
  if (!isObject(core) && !Array.isArray(core)) return []
  const meta = [core, core.metadata, payload, payload.metadata].filter(isObject)
  for (const entry of meta) {
    for (const value of [entry.site, entry.amzSite]) {
      if (value && String(value).trim().toUpperCase().replace(/^GB$/, 'UK') !== site) throw Error(wrongResult)
    }
  }
  const dates = new Set(meta.map(snapshot).filter(Boolean))
  if (dates.size > 1) throw Error(mixedDates)
  const [date] = dates
  const currency = meta.map((entry) => entry.currency || entry.currencyCode).find(Boolean)
  const list =
    core.products ??
    core.items ??
    core.list ??
    core.records ??
    core.entities ??
    core['Top100产品'] ??
    core.产品列表 ??
    core.商品列表 ??
    core.搜索结果 ??
    core.product ??
    core.产品详情 ??
    core.商品详情 ??
    core
  const rows = []
  for (const row of Array.isArray(list) ? list : [list]) {
    if (!isObject(row)) continue
    checkResult(row)
    const id = row.asin || row.ASIN || row.产品ASIN码 || row.ASIN码 || row.商品ASIN || row.产品ASIN
    if (!id && !asin) continue
    if (id && asin && String(id).trim().toUpperCase() !== asin) throw Error(wrongResult)
    const rowDate = snapshot(row)
    if (date && rowDate && rowDate !== date) throw Error(mixedDates)
    rows.push({
      ...row,
      asin: id || asin,
      site: row.amzSite || row.site,
      date: rowDate || date,
      currency: row.currency || row.currencyCode || currency,
    })
  }
  return rows
}

export async function querySorftime(workbench, { site, query, asin } = {}) {
  if (typeof workbench?.callServerTool !== 'function')
    throw Error('当前工作台未连接企业 Sorftime 服务。可用豆包调研，或直接导入竞品表。')
  site = String(site || '')
    .trim()
    .toUpperCase()
  if (site === 'GB') site = 'UK'
  if (!sites.has(site)) throw Error('请先选择支持的亚马逊站点。')
  query = String(query || '').trim()
  asin = String(asin || '')
    .trim()
    .toUpperCase()
  if (!asin && /^(?:B[A-Z0-9]{9}|\d{9}[\dX])$/i.test(query) && /\d/.test(query)) asin = query.toUpperCase()
  if (asin && !/^[A-Z0-9]{10}$/.test(asin)) throw Error('请检查 ASIN，应为 10 位字母和数字。')
  if (!asin && (!query || /https?:\/\/|[\r\n]/i.test(query))) throw Error('请输入一个商品名或有效的 ASIN。')
  const amzSite = site === 'UK' ? 'GB' : site
  const name = asin ? 'product_detail' : 'product_search'
  const args = asin ? { amzSite, asin } : { amzSite, searchName: query }
  const queriedAt = new Date().toISOString()
  let response
  try {
    response = await workbench.callServerTool({ server: 'sorftime', name, arguments: args })
  } catch (error) {
    throw Error(failure(error))
  }
  checkResult(response)
  const blocks = Array.isArray(response?.content) ? response.content : []
  const structured = response?.structuredContent
  // MCP may mirror structured records as text. Never import both copies, or use
  // a text copy to bypass a rejected structured response.
  const payloads =
    structured && Object.keys(structured).length
      ? [structured]
      : blocks
          .filter((b) => b?.type === 'text')
          .map((b) => decodeText(b.text))
          .filter(Boolean)
  if (!payloads.length) {
    if (!blocks.length) throw Error('Sorftime 没有返回商品。请核对站点，或换一个商品名。')
    throw Error(failure(response))
  }
  const products = payloads.flatMap((payload) => productsFrom(payload, site, asin))
  let data
  try {
    data = parseResearch({ query: query || asin, site, products })
  } catch {
    throw Error(wrongResult)
  }
  // An echoed ASIN or a status message alone is not a product observation.
  data.products = data.products.filter(
    (p) => p.asin && [p.price, p.sales, p.reviews, p.rating].some((n) => n != null),
  )
  if (!data.products.length || (asin && (data.products.length !== 1 || data.products[0].asin !== asin)))
    throw Error(wrongResult)
  const dates = new Set(products.map((row) => row.date).filter(Boolean))
  if (dates.size > 1) throw Error(mixedDates)
  // Allow for the easternmost civil time zone when the host and marketplace differ.
  const latestDay = new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10)
  const [snapshotDate] = dates
  if (snapshotDate > latestDay) throw Error('Sorftime 返回的统计日期晚于当前日期，请核对来源。')
  data.date = products.every((row) => row.date) ? snapshotDate : ''
  if (!data.date) data.warnings.push('Sorftime 未提供完整统计日期，查询时间仅表示本次取数时间。')
  return { ...data, query: query || asin, source: 'Sorftime · ' + name, queriedAt }
}
