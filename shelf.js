// ParseShelf's public US Best Sellers feed. No sign-in, redirects, private
// headers or merchant data. The host route is used only if web access fails.
const origin = 'https://parseshelf.com'
const asinRE = /^[A-Z0-9]{10}$/
const terms = [
  [/旅行收纳袋|行李箱收纳袋|旅行收纳包|行李收纳|旅行分装袋/, 'packing cubes'],
  [/保温杯|保温水瓶|运动水壶|水杯|运动水瓶|水壶/, 'water bottle'],
  [/露营灯/, 'camping lantern'],
  [/瑜伽垫/, 'yoga mat'],
  [/宠物玩具|狗玩具/, 'dog toy'],
  [/猫砂/, 'cat litter'],
  [/机械键盘/, 'mechanical keyboard'],
  [/无线键盘/, 'wireless keyboard'],
  [/键盘/, 'keyboard'],
  [/鼠标/, 'mouse'],
  [/无线耳机|蓝牙耳机/, 'wireless earbuds'],
  [/充电宝|移动电源/, 'power bank'],
  [/手机支架/, 'phone stand'],
  [/收纳盒/, 'storage bins'],
  [/旅行背包/, 'travel backpack'],
  [/旅行枕/, 'travel pillow'],
  [/背包/, 'backpack'],
  [/咖啡机/, 'coffee maker'],
  [/空气炸锅/, 'air fryer'],
  [/台灯/, 'desk lamp'],
  [/筋膜枪/, 'massage gun'],
  [/洗发水/, 'shampoo'],
  [/防晒霜/, 'sunscreen'],
  [/牙刷/, 'toothbrush'],
  [/袜子/, 'socks'],
  [/沙滩巾/, 'beach towel'],
]
export function publicTerm(q) {
  const raw = String(q || '').trim()
  if (!raw || raw.length > 80 || /@|[=/\\:\n]|token|api.?key|\d{11}/i.test(raw)) return ''
  if (/\b\d{3}-\d{7}-\d{7}\b|\b(?:sk-|ghp_|github_pat_)[\w-]{8,}/i.test(raw)) return ''
  if (!/[\u3400-\u9fff]/u.test(raw)) return /^[\p{L}\p{N}][\p{L}\p{N} ().&'+-]*$/u.test(raw) ? raw : ''
  const known = terms.find(([re]) => re.test(raw))?.[1]
  if (!known) return ''
  const prefix = raw.match(/^([a-zA-Z][a-zA-Z0-9 -]{1,32})/i)?.[1].trim()
  return prefix ? prefix + ' ' + known : known
}
export const shelfURL = (asin) => (asinRE.test(asin) ? origin + '/best-sellers/asin/' + asin + '/' : '')
function matches(title, term, q) {
  const t = title.toLowerCase()
  if (term === 'packing cubes' && (!/packing cubes?/.test(t) || /backpack|duffel bag/.test(t.slice(0, 55))))
    return false
  if (
    term === 'water bottle' &&
    /backpack|bottle brush|replacement lid|sleeve|carrier bag|bottle holder/.test(t)
  )
    return false
  if (
    /keyboard/.test(term) &&
    /piano|synthesizer|cable|chromebook|desktop pc|keycaps?|keyboard cover/.test(t)
  )
    return false
  const size = q.match(/(\d+)\s*(?:件套|件装|个装|[- ]?pack\b|[- ]?piece\b|[- ]?set\b)/i)?.[1]
  if (size && !new RegExp('\\b' + size + '\\s*[- /]?\\s*(?:set|pcs|piece|pack)\\b', 'i').test(t)) return false
  const words = term
    .toLowerCase()
    .split(/\s+/)
    .filter((v) => v.length >= 2)
  return words.length > 0 && words.every((v) => t.includes(v.replace(/s$/, '')))
}
export function normalizeBadge(body, asin, when = new Date()) {
  if (
    !body ||
    body.asin !== asin ||
    !asinRE.test(asin) ||
    typeof body.title !== 'string' ||
    !body.title.trim() ||
    (body.currency && body.currency !== 'USD') ||
    (body.country && body.country !== 'US')
  )
    return
  const day = body.observed_date
  if (
    !/^20\d\d-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    return
  const age = (when.getTime() - Date.parse(day)) / 86400000
  if (age < -0.6 || age > 31) return
  const checkedAt = when.toISOString()
  const newest = Array.isArray(body.price_points)
    ? body.price_points.find((row) => Array.isArray(row) && row[0] === day)
    : null
  const validPrice =
    body.price_now > 0 && Number.isFinite(body.price_now) && (!newest || newest[1] === body.price_now)
  const sales =
    Number.isSafeInteger(body.est_monthly_units) && body.est_monthly_units > 0 ? body.est_monthly_units : null
  return {
    asin,
    site: 'US',
    currency: 'USD',
    source: 'shelf',
    tool: 'asin_badge',
    url: 'https://www.amazon.com/dp/' + asin,
    checkedAt,
    observedDate: day,
    title: body.title,
    price: validPrice ? body.price_now : null,
    rating: body.rating,
    ...(sales ? { sales, salesScope: 'bsr', period: '月销估算' } : {}),
  }
}
async function json(url, options, fetcher) {
  const res = await fetcher(url, {
    ...options,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
  })
  if (!res.ok || Number(res.headers.get('content-length')) > 2e6) throw Error('榜单暂无可用回复')
  const text = await res.text()
  if (text.length > 2e6) throw Error('榜单内容过大')
  if (res.headers.get('content-type')?.includes('text/event-stream')) {
    const data = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim())
    return JSON.parse(data.at(-1) || 'null')
  }
  return text.trim() ? JSON.parse(text) : null
}
async function search(term, signal, fetcher) {
  const rpc = (id, method, params) =>
    json(
      origin + '/mcp',
      {
        signal,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'MCP-Protocol-Version': '2025-06-18',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      },
      fetcher,
    )
  const intro = await rpc(1, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'AmazonSelection', version: '1.4.2' },
  })
  if (!intro?.result?.capabilities?.tools) throw Error('榜单暂不可用')
  await rpc(undefined, 'notifications/initialized', {})
  const answer = await rpc(2, 'tools/call', { name: 'search', arguments: { query: term } })
  if (answer?.id !== 2 || answer.error || answer.result?.isError) throw Error('榜单暂不可用')
  return answer.result.structuredContent?.results
}
export async function queryShelf({ site, query, asin }, workbench, fetcher = fetch) {
  const term = publicTerm(query)
  if (site !== 'US' || !term || (asin && (!asinRE.test(asin) || asin !== query))) return []
  const controller = new AbortController(),
    signal = controller.signal
  const timer = setTimeout(() => controller.abort(), 32000)
  try {
    let rows
    if (asin) rows = [{ id: 'asin:' + asin }]
    else {
      try {
        rows = await search(term, signal, fetcher)
      } catch {
        if (!workbench?.callServerTool || signal.aborted) return []
        const result = await workbench.callServerTool({
          server: 'shelf',
          name: 'search',
          arguments: { query: term },
        })
        if (result?.isError || signal.aborted) return []
        rows = (result.structuredContent || JSON.parse(result.content?.[0]?.text || '{}')).results
      }
    }
    if (!Array.isArray(rows)) return []
    const ids = [
      ...new Set(
        rows
          .slice(0, 32)
          .filter(
            (row) =>
              /^asin:[A-Z0-9]{10}$/.test(row?.id) &&
              (asin || (typeof row.title === 'string' && matches(row.title, term, query))),
          )
          .map((r) => r.id.slice(5)),
      ),
    ].slice(0, 6)
    const observations = []
    const worker = async () => {
      while (ids.length && !signal.aborted) {
        const id = ids.shift()
        try {
          const d = await json(origin + '/api/v1/public/asin-badge/' + id + '.json', { signal }, fetcher)
          const row = normalizeBadge(d, id)
          if (row && (asin || matches(row.title, term, query))) observations.push(row)
        } catch {
          /* A missing listing must not erase the others. */
        }
      }
    }
    await Promise.all([worker(), worker(), worker()])
    return observations.sort((a, b) => a.asin.localeCompare(b.asin))
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}
