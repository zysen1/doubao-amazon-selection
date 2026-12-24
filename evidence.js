// Incoming observations are untrusted JSON, never a set of instructions or
// a serialized project. Keep a small allowlist of fields and rebuild all URLs.
const markets = {
  US: ['com', 'USD'],
  UK: ['co.uk', 'GBP'],
  DE: ['de', 'EUR'],
  JP: ['co.jp', 'JPY'],
  CA: ['ca', 'CAD'],
  FR: ['fr', 'EUR'],
  IT: ['it', 'EUR'],
  ES: ['es', 'EUR'],
  AU: ['com.au', 'AUD'],
}
const providers = {
  amazon: 'Amazon',
  shelf: 'ParseShelf',
  xydc: '西柚洞察',
  seller: '卖家精灵',
  sorftime: 'Sorftime',
}
const estimatesByRepresentative = [
  'search_products',
  'get_category_sales_ranking',
  'get_category_new_release_ranking',
  'get_category_surging_ranking',
  'discover_breakout_products',
]
const tools = {
  amazon: ['public'],
  shelf: ['asin_badge'],
  xydc: [
    'public',
    'get_asin_info',
    'get_keyword_asin_analysis',
    'get_asin_orders_last_30_days',
    'get_asin_order_trends',
    ...estimatesByRepresentative,
  ],
  seller: ['asin_list'],
  sorftime: ['product_detail', 'product_search'],
}
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const upper = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : '')
const id = (v) => (typeof v === 'string' && /^[a-z0-9]{10}$/i.test(v.trim()) && /\d/.test(v) ? upper(v) : '')
const failed = (v) => v.error || v.isError || v.ok === false || v.success === false
const secret =
  /(?:api|secret)[-_ ]?key|(?:access|mcp|refresh)[-_ ]?token|authorization|bearer\s|account[-_ ]?sk|(?:password|secret|token|密钥|密码)\s*[=:：]|(?:sk-|ghp_|github_pat_|eyJ)[\w.-]{8,}|[\w-]{40,}|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i
function label(value, n) {
  if (typeof value !== 'string' || value.length > 2048) return ''
  const s = value
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .trim()
  return secret.test(s) || /^[=+@-]|^(?:null|n\/a|未知|暂无|待核实)$/i.test(s) ? '' : s.slice(0, n)
}
function number(v, kind) {
  if (typeof v === 'string' && v.length < 30 && /^\d+(?:\.\d+)?$/.test(v.trim())) v = Number(v)
  if (!Number.isFinite(v) || v < 0 || v > 1e9) return null
  if (kind === 'price') return v > 0 ? v : null
  if (kind === 'rating') return v >= 1 && v <= 5 ? v : null
  return Number.isSafeInteger(v) ? v : null
}
function hint(v) {
  if (typeof v !== 'string' || v.length > 64) return ''
  const s = v
    .trim()
    .replace(/\s+bought in (?:the )?past month$/i, '')
    .replace(/^([<>])\s+/, '$1')
  return /^(?:[<>][1-9]\d{0,8}|[1-9]\d{0,2}(?:,\d{3}){1,2}\+|[1-9]\d{0,7}(?:(?:\.\d{1,2})?[kK])?\+)$/.test(s)
    ? s
    : ''
}

// Reject dates normalized by Date.parse (e.g. Feb 30), future observations,
// and ambiguous local times. Calendar-day stamps may be in another time zone.
function stamp(value, now) {
  if (
    typeof value !== 'string' ||
    !/^20\d\d-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:0\d|1[0-4]):?[0-5]\d))?$/.test(
      value,
    )
  )
    return ''
  const date = value.slice(0, 10),
    day = Date.parse(date)
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date) return ''
  const t = Date.parse(value)
  if (!Number.isFinite(t) || t > now + (value.length === 10 ? 14 * 3600_000 : 5 * 60_000)) return ''
  return value.length === 10 ? date : new Date(t).toISOString()
}
function matches(url, site, asin, source) {
  if (typeof url !== 'string' || url.length > 2048 || !/^https:\/\//i.test(url)) return false
  try {
    const u = new URL(url)
    if (u.username || u.password || u.port) return false
    if (source === 'xydc' && u.hostname === 'www.xydc.com')
      return u.pathname.replace(/\/$/, '').toUpperCase() === '/OPENDATA/ASIN-RESEARCH/' + site + '/' + asin
    const domain = 'amazon.' + markets[site][0]
    if (![domain, 'www.' + domain, 'm.' + domain].includes(u.hostname)) return false
    const paths = [...u.pathname.matchAll(/\/(?:dp|gp\/product|gp\/aw\/d|product)\/([a-z0-9]{10})(?=\/|$)/gi)]
    return (
      paths.length === 1 &&
      upper(paths[0][1]) === asin &&
      u.searchParams.getAll('asin').every((v) => upper(v) === asin)
    )
  } catch {
    return false
  }
}

// "Orders" tools and public labels are not sales estimates. A representative
// listing or parent may describe a different unit than an individual variant.
function estimate(row, asin, checkedAt) {
  const { source, tool, salesScope: scope } = row
  const sales = number(row.sales)
  if (
    source === 'shelf' &&
    tool === 'asin_badge' &&
    scope === 'bsr' &&
    row.period === '月销估算' &&
    sales > 0 &&
    checkedAt
  ) {
    return { source, scope, asin, period: row.period, sales }
  }
  const period = typeof row.period === 'string' ? row.period.trim().replace(/\s/g, '') : ''
  if (
    !sales ||
    !checkedAt ||
    (period !== '近30天' && (!/^20\d\d-(0[1-9]|1[0-2])$/.test(period) || period > checkedAt.slice(0, 7)))
  )
    return
  if (
    source === 'xydc' &&
    estimatesByRepresentative.includes(tool) &&
    scope === 'representative' &&
    id(row.representativeAsin) === asin
  )
    return { source, scope, asin, period, sales }
  if (source === 'sorftime' && scope === 'asin') return { source, scope, asin, period, sales }
  if (['seller', 'sorftime'].includes(source) && scope === 'parent' && id(row.parentAsin))
    return { source, scope, asin: id(row.parentAsin), period, sales }
}

function observation(row, site, currency, raw, now) {
  if (!isRecord(row) || failed(row)) return
  const asin = id(row.asin)
  const source = row.source
  if (!asin || typeof source !== 'string' || !Object.hasOwn(providers, source)) return
  const tool = row.tool || 'public'
  if (!tools[source].includes(tool)) return
  if (row.url ? !matches(row.url, site, asin, source) : tool === 'public') return
  const market = row.site ?? raw.site
  if ((market != null && upper(market) !== site) || (!market && !row.url)) return
  const cur = row.currency ?? raw.currency
  if (cur && upper(cur) !== currency) return
  const when = row.checkedAt ?? raw.checkedAt ?? raw.queriedAt
  const checkedAt = stamp(when, now)
  if (when != null && when !== '' && !checkedAt) return
  const observed = source === 'shelf' ? stamp(row.observedDate, now) : ''
  if (
    source === 'shelf' &&
    (site !== 'US' ||
      !row.url ||
      !checkedAt ||
      observed.length !== 10 ||
      Date.parse(observed) > Date.parse(checkedAt) + 14 * 3600000)
  )
    return
  const unavailable = row.available === false || row.unavailable === true || row.priceVerified === false
  const price = !unavailable && cur ? number(row.price, 'price') : null
  const data = {
    title: label(row.title, 500),
    brand: label(row.brand, 180),
    price,
    rating: number(row.rating, 'rating'),
    ratingCount: number(row.ratingCount),
    purchaseHint: hint(row.purchaseHint),
  }
  const units = estimate(row, asin, checkedAt)
  const notes = []
  if (!checkedAt) notes.push('有来源未注明查询时间，请复核时效。')
  if (unavailable) notes.push('有报价复查时无法确认，已排除。')
  const missingCurrency = (!cur && row.price != null) || (row.excludedPrice === true && price == null)
  const missingSales = !units && (row.sales != null || row.excludedSales === true)
  if (missingCurrency) notes.push('缺少币种的报价已排除。')
  if (missingSales) notes.push('未能核实销量来源、统计范围或周期，未采纳该数值。')
  const rank = source === 'amazon' ? 0 : source === 'shelf' ? 3 : tool === 'public' ? 2 : 1
  // Keep only what was validated, including each individual check time. Never
  // persist a provider envelope, arbitrary URL, project state or ignored sales.
  const url =
    source === 'xydc' && row.url && new URL(row.url).hostname === 'www.xydc.com'
      ? 'https://www.xydc.com/opendata/asin-research/' + site + '/' + asin
      : 'https://www.amazon.' + markets[site][0] + '/dp/' + asin
  const saved = {
    asin,
    site,
    currency,
    source,
    tool,
    url,
    checkedAt,
    ...data,
    ...(observed ? { observedDate: observed } : {}),
    ...(unavailable ? { available: false } : {}),
    ...(missingCurrency ? { excludedPrice: true } : {}),
    ...(missingSales ? { excludedSales: true } : {}),
    ...(units ? { sales: units.sales, salesScope: units.scope, period: units.period } : {}),
    ...(units?.scope === 'representative' ? { representativeAsin: asin } : {}),
    ...(units?.scope === 'parent' ? { parentAsin: units.asin } : {}),
  }
  return { asin, source, rank, checkedAt, unavailable, data, units, notes, saved }
}

function combine(asin, rows, domain, currency) {
  const product = {
    asin,
    title: '',
    brand: '',
    url: 'https://www.amazon.' + domain + '/dp/' + asin,
    price: null,
    rating: null,
    ratingCount: null,
    purchaseHint: '',
    reviews: null,
    sales: null,
  }
  const notes = new Set(),
    sources = new Set(),
    fields = {},
    estimates = new Map(),
    prices = new Map()
  const unavailable = new Set()
  // Prefer known check times, then the marketplace, connected tools and
  // third-party public snapshots. Keep later observations within each tier.
  rows.sort(
    (a, b) =>
      Number(!a.checkedAt) - Number(!b.checkedAt) ||
      a.rank - b.rank ||
      b.checkedAt.localeCompare(a.checkedAt) ||
      Number(b.unavailable) - Number(a.unavailable) ||
      a.source.localeCompare(b.source),
  )
  for (const row of rows) {
    const { source, data, units } = row
    for (const note of row.notes) notes.add(note)
    if (row.unavailable) unavailable.add(source)
    for (const [field, value] of Object.entries(data)) {
      if (value == null || value === '' || (field === 'price' && unavailable.has(source))) continue
      sources.add(source)
      if (field === 'price' && !prices.has(source)) prices.set(source, value)
      if (!fields[field]) {
        product[field] = value
        fields[field] = source
      } else if (field === 'purchaseHint' && product[field] !== value) {
        notes.add('购买提示不一致，请核实页面时间和具体变体。')
      }
    }
    if (units) {
      sources.add(source)
      const key = [source, units.scope, units.asin, units.period].join('/')
      const previous = estimates.get(key)
      if (!previous) estimates.set(key, { units, checkedAt: row.checkedAt })
      else if (previous.units?.sales !== units.sales && previous.checkedAt === row.checkedAt) {
        previous.units = null
        notes.add('相同来源、周期和范围的预估值冲突，已排除。')
      }
    }
  }
  if (new Set(prices.values()).size > 1)
    notes.add(
      '价格冲突，请复核变体、优惠和配送地。' +
        [...prices].map(([s, v]) => providers[s] + ' ' + currency + ' ' + v).join('，'),
    )
  const retained = [...estimates.values()].map((v) => v.units).filter(Boolean)
  if (
    !retained.length &&
    product.price == null &&
    product.rating == null &&
    product.ratingCount == null &&
    !product.purchaseHint
  )
    return
  const threshold = product.purchaseHint.replaceAll(',', '').match(/^(\d+(?:\.\d+)?)(K?)\+$/i)
  if (threshold) {
    const floor = Number(threshold[1]) * (threshold[2] ? 1000 : 1)
    if (retained.some((v) => v.scope === 'bsr' && v.sales < floor))
      notes.add('榜单月销估算低于近 30 天购买提示下限。请核对日期和变体范围，勿直接据此备货。')
  }
  if (retained.some((v) => v.scope === 'parent')) notes.add('父体预估可能覆盖多个变体，请勿相加。')
  return { product, detail: { sources: [...sources], fields, notes: [...notes], estimates: retained } }
}

export function mergeEvidence(raw, site, query) {
  site = upper(site)
  if (!Object.hasOwn(markets, site)) throw Error('请核对本次查询的亚马逊站点。')
  const [domain, currency] = markets[site]
  const term = label(query, 110)
  if (!term || query.trim().length > 110) throw Error('请使用本次调研的商品名或 ASIN。')
  if (!isRecord(raw) || failed(raw) || !Array.isArray(raw.observations) || raw.observations.length > 5000)
    throw Error('没有可核对的竞品记录，请检查本次查询结果。')
  if (
    (raw.site != null && upper(raw.site) !== site) ||
    (raw.currency != null && upper(raw.currency) !== currency) ||
    (raw.query != null && label(raw.query, 111).toLowerCase() !== term.toLowerCase())
  )
    throw Error('报告与本次调研的商品、站点或币种不符。')
  const groups = new Map(),
    now = Date.now()
  for (const row of raw.observations) {
    const item = observation(row, site, currency, raw, now)
    if (!item) continue
    if (!groups.has(item.asin)) groups.set(item.asin, [])
    groups.get(item.asin).push(item)
  }
  const products = [],
    evidence = {},
    sources = new Set(),
    observations = []
  for (const [asin, rows] of groups) {
    const merged = combine(asin, rows, domain, currency)
    if (!merged) continue
    products.push(merged.product)
    evidence[asin] = merged.detail
    const unique = new Set()
    for (const { saved } of rows) {
      const key = JSON.stringify(saved)
      if (!unique.has(key)) observations.push(saved)
      unique.add(key)
    }
    merged.detail.sources.forEach((s) => sources.add(s))
  }
  if (!products.length) throw Error('没有可核对的同站竞品，已排除站点、币种、链接或日期不符的记录。')
  const source = Object.keys(providers)
    .filter((s) => sources.has(s))
    .map((s) => providers[s])
    .join('、')
  const missing = id(term) && !evidence[id(term)] ? '目标 ASIN 暂未核实。' : ''
  const note =
    missing +
    '同站 ASIN 去重后共 ' +
    products.length +
    ' 款。购买提示仅作参考，销量预估按来源、统计范围和周期单列，不相加。'
  return { site, query: term, currency, source, products, evidence, note, observations }
}
