// Labels from the published Sorftime examples (raw/top100.json, raw/keywords.json,
// top_products.json and product-research data.json) and common seller exports.
// This parser reads local data only. Never follow a link or execute imported content.
const labels = {
  site: 'site marketplace country market 站点 亚马逊站点 国家 国家地区 市场',
  currency: 'currency currencycode pricecurrency 币种 货币 货币代码',
  query: 'query 选品方向 调研对象 调研词 研究对象 搜索主题',
  date: 'date asof snapshotdate reportdate snapshot 数据日期 日期 统计日期 统计日',
  queriedAt: 'queriedat collectedat fetchedat 采集日期 查询日期 查询时间 采集时间',
  updatedAt: 'updatedat 商品更新时间',
  variant: 'variant 变体 商品规格',
  evidence: 'evidence evidencequotes 买家原话',
  source: 'source datasource sourceurl sources 来源 数据来源 来源链接 数据源',
  note: 'note notes 备注 说明',
  asin: 'asin 子asin 产品asin 商品asin',
  title:
    'title producttitle name productname 标题 品名 商品名称 商品名 商品标题 产品名称 产品名 产品标题 产品',
  brand: 'brand brandname 品牌 品牌名 品牌名称',
  url: 'url link producturl listingurl detailurl amazonurl 商品页 产品链接 商品链接 链接 商品网址 详情页',
  purchaseHint: 'purchasehint 购买提示 近30天购买提示',
  period: 'period 销量周期',
  sales:
    'sales monthlysales monthlysalesvolume salessum30 monthlyunits monthlyunitssold sales30d sales30days units30d last30dayssales monthlysold 父体预估月销 月销量 月销 月销件数 月销售量 预估月销量 月销量估计 月销量估算 近30天销量 近30日销量 最近30天销量 30天销量 月销量预估',
  price:
    'price currentprice productprice listprice saleprice 售价 价格 单价 现价 产品价格 商品价格 到手价 当前价格',
  // Existing SellerSprite exports label the legacy reviews field "评分人数".
  // Keep that CSV compatible, but do not turn public rating counts into written reviews.
  reviews:
    'reviews reviewcount reviewscount numberofreviews 评分人数 评论数 评论数量 评价数 评价数量 reviews数',
  ratingCount: 'ratingcount ratings ratingscount numberofratings 公开评分人数 评分数 评分数量',
  rating: 'rating starrating stars ratingvalue score 平均星级 评分 星级 星数 星级评分 产品评分',
  word: 'word keyword searchterm term 关键词 搜索词 关键字 词',
  volume:
    'volume monthlysearch monthlysearches monthlysearchvolume searchvolume 月搜索量 月搜索次数 月搜 搜索量月 近30天搜索量 近30日搜索量',
  issue: 'issue painpoint painpointname problem complaint 痛点 差评痛点 问题 用户痛点',
  count: 'count frequency mentions mentioncount 提及次数 提及数 提及条数 出现次数 频次',
  action:
    'action productsolution solution suggestion improvement 改进动作 建议 对策 改进建议 改进方案 解决方案',
}

const clean = (value, max = 500) =>
  ['string', 'number'].includes(typeof value)
    ? String(value)
        .replace(/[\0-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g, ' ')
        .trim()
        .slice(0, max)
    : ''
const keyOf = (value) =>
  clean(value, 160)
    .toLowerCase()
    .replace(/[\s./_\-:：()（）【】[\]]/g, '')
const keys = new Map(
  Object.entries(labels).flatMap(([field, names]) => names.split(' ').map((name) => [name, field])),
)
function fieldName(name) {
  const key = keyOf(name)
  if (keys.has(key)) return keys.get(key)
  const withoutUnits = key.replace(
    /(?:usd|cad|eur|jpy|gbp|aud|units|美元|美金|英镑|日元|欧元|件|个|条|[$¥￥€£])$/,
    '',
  )
  return keys.get(withoutUnits)
}

const isRecord = (item) => item != null && typeof item === 'object' && !Array.isArray(item)
function fields(record) {
  const row = Object.create(null)
  if (isRecord(record))
    for (const [name, value] of Object.entries(record)) {
      const field = fieldName(name)
      if (field && value != null && value !== '' && row[field] == null) row[field] = value
    }
  return row
}

const sites = {
  US: 'US USA 美国 美 美国站 美站 美国亚马逊 COM',
  UK: 'UK GB 英国 英 英国站 英站 CO.UK',
  JP: 'JP 日本 日 日本站 日站 CO.JP',
  FR: 'FR 法国 法 法国站 法站',
  IT: 'IT 意大利 意 意大利站 意站',
  DE: 'DE 德国 德 德国站 德站',
  ES: 'ES 西班牙 西班牙站 西站',
  CA: 'CA 加拿大 加拿大站 加站',
  AU: 'AU 澳大利亚 澳大利亚站 澳洲 澳洲站 澳站 COM.AU',
}
const countryLabels = new Map(
  Object.entries(sites).flatMap(([code, names]) => names.split(' ').map((key) => [key, code])),
)
const currencyCodes = {
  US: 'USD',
  UK: 'GBP',
  JP: 'JPY',
  AU: 'AUD',
  CA: 'CAD',
  DE: 'EUR',
  FR: 'EUR',
  ES: 'EUR',
  IT: 'EUR',
}
function currency(value) {
  const label = clean(value).toUpperCase()
  if (/US\$|USD|美元/.test(label)) return 'USD'
  if (/CA?\$|CAD|加元/.test(label)) return 'CAD'
  if (/AU?\$|AUD|澳元/.test(label)) return 'AUD'
  if (/EUR|€|欧元/.test(label)) return 'EUR'
  if (/GBP|£|英镑/.test(label)) return 'GBP'
  if (/JPY|日元/.test(label)) return 'JPY'
  if (/CNY|RMB|人民币/.test(label)) return 'CNY'
  return label.includes('$') ? '$' : ''
}
function country(value) {
  const code = clean(value)
    .toUpperCase()
    .replace(/^(?:(?:WWW\.)?AMAZON[ .-]*|亚马逊)/, '')
    .trim()
  return countryLabels.get(code) || ''
}

export function day(value) {
  const match = clean(value).match(/^(\d{4})[-/.年]?(\d{1,2})[-/.月]?(\d{1,2})(?:日|[ T].*)?$/)
  if (!match) return ''
  const iso = match[1] + '-' + match[2].padStart(2, '0') + '-' + match[3].padStart(2, '0')
  const parsed = new Date(iso + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(iso) ? iso : ''
}

export function timestamp(value) {
  const v = clean(value, 60),
    d = day(v)
  if (!d) return ''
  if (!v.includes('T') && !v.includes(' ')) return d
  if (!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/.test(v)) return ''
  const time = Date.parse(v.replace(' ', 'T'))
  return Number.isFinite(time) ? new Date(time).toISOString() : ''
}
function productLink(value) {
  const raw = clean(value, 2000).replace(/^(?=(?:www\.)?amazon\.[a-z.]+\/)/i, 'https://')
  try {
    if (!/^https?:\/\//i.test(raw)) return {}
    const url = new URL(raw)
    if (url.username || url.password) return {}
    const domain = url.hostname.match(/^(?:[\w-]+\.)*amazon\.(com|ca|co\.uk|de|fr|it|es|co\.jp|com\.au)$/i)
    if (!domain) return { url: url.href }
    const asin = url.pathname
      .match(/\/(?:dp|gp\/product|gp\/aw\/d|product)\/([a-z0-9]{10})(?:\/|$)/i)?.[1]
      ?.toUpperCase()
    return {
      asin,
      site: country(domain[1]),
      url: asin ? `https://www.amazon.${domain[1]}/dp/${asin}` : url.href,
    }
  } catch {
    return {}
  }
}

const isMissing = (v) =>
  v == null ||
  (typeof v === 'string' &&
    /^(?:[-–—/]+|n\/?a|null|unknown|无|未知|暂无|待核实|未披露|缺失)?$/i.test(v.trim()))
const multipliers = { k: 1e3, m: 1e6, 千: 1e3, 万: 1e4, 亿: 1e8 }
function metric(value, kind) {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  let token = String(value)
    .trim()
    .replace(/\u00a0|\u202f/g, ' ')
  if (kind === 'price')
    token = token
      .replace(/^(?:US\$|CA?\$|AU?\$|USD|CAD|EUR|GBP|JPY|AUD|[$¥￥€£])\s*/i, '')
      .replace(/\s*(?:USD|CAD|EUR|GBP|JPY|AUD|美元|英镑|日元|欧元|[$¥￥€£])$/i, '')
  if (kind === 'sales')
    token = token.replace(/^本产品月销量[：:]\s*([\d,. ]+)[（(]占比[：:][\d.]+%[)）]$/, '$1')
  if (kind === 'rating') token = token.replace(/\s*(?:\/\s*5|out of 5 stars?|星)$/i, '')
  if (!['price', 'rating'].includes(kind)) token = token.replace(/\s*(?:条|件|次|个)$/, '')
  let multiplier = 1
  if (!['price', 'rating'].includes(kind) && /[km千万亿]$/i.test(token)) {
    multiplier = multipliers[token.slice(-1).toLowerCase()]
    token = token.slice(0, -1).trim()
  }
  // Only accept unambiguous groupings and a single decimal point.
  // Never turn ranges, a percentage, or a lower bound such as 100+ into a point estimate.
  if (/^\d{1,3}(?:[ ]\d{3})+(?:[,.]\d+)?$/.test(token)) token = token.replaceAll(' ', '')
  if (kind !== 'rating' && /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(token))
    token = token.replaceAll(',', '')
  else if (
    typeof value === 'string' &&
    kind !== 'rating' &&
    /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(token) &&
    (kind !== 'price' || token.includes(',') || token.split('.').length > 2)
  )
    token = token.replaceAll('.', '')
  if (!/^\d+(?:[.,]\d+)?$/.test(token)) return null
  const number = Number(token.replace(',', '.')) * multiplier
  if (!Number.isFinite(number) || number > 1e11) return null
  if (kind === 'price') return number > 0 ? number : null
  if (kind === 'rating') return number >= 1 && number <= 5 ? number : null
  return Number.isSafeInteger(Math.round(number)) && Math.abs(number - Math.round(number)) < 1e-6
    ? Math.round(number)
    : null
}

// Keep the displayed bound as a label. It cannot be used as a unit count.
function purchaseLabel(value) {
  const label = clean(value)
    .replace(/\s+bought in (?:the )?past month$/i, '')
    .replace(/^([<>])\s+/, '$1')
  return /^(?:[<>][1-9]\d{0,8}|[1-9]\d{0,2}(?:,\d{3}){1,2}\+|[1-9]\d{0,7}(?:(?:\.\d{1,2})?[kK])?\+)$/.test(
    label,
  )
    ? label
    : ''
}

// Spreadsheet paste, including quoted commas, doubled quotes and line breaks.
function sheet(text) {
  const separator = text.match(/^sep=([,;\t])\r?\n/i)
  const body = separator ? text.slice(separator[0].length) : text
  const header = body.split(/[\r\n]/, 1)[0]
  const delimiter =
    separator?.[1] || ['\t', ',', ';'].sort((a, b) => header.split(b).length - header.split(a).length)[0]
  const rows = []
  let quoted = false,
    cell = '',
    row = [],
    headers
  for (let i = 0; i <= body.length; i++) {
    const ch = i === body.length ? '\n' : body[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (body[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (ch === '"' && !cell) quoted = true
    else if (ch === delimiter || ch === '\n' || ch === '\r') {
      row.push(cell.trim())
      cell = ''
      if (row.length > 512) throw Error('表格列数过多，请只保留调研相关的列。')
      if (ch === delimiter) continue
      if (ch === '\r' && body[i + 1] === '\n') i++
      if (row.some(Boolean)) {
        if (!headers) {
          headers = row
          if (!headers.some((h) => fieldName(h)))
            throw Error(
              '第一行需要列名，例如 ASIN、标题、价格、月销量、评论数。也可以直接粘贴豆包返回的 JSON。',
            )
        } else {
          if (row.length > headers.length && row.slice(headers.length).some(Boolean))
            throw Error(
              `第 ${rows.length + 2} 行超出表头列数。请用引号包住含逗号的内容，或从表格重新复制整行。`,
            )
          rows.push(Object.fromEntries(row.map((value, i) => [headers[i], value])))
          if (rows.length > 20000) throw Error('单次最多导入 20,000 行，请按站点或类目分批导入。')
        }
      }
      row = []
    } else cell += ch
  }
  if (quoted) throw Error('表格有未闭合的双引号，请复制完整的行。')
  return rows
}

function read(text) {
  if (isRecord(text) || Array.isArray(text)) return text
  const input = String(text ?? '').trim()
  if (!input) throw Error('请粘贴豆包调研结果，或导入带列名的竞品表。')
  if (input.length > 10 * 1024 * 1024) throw Error('内容较大，请按站点、类目拆分后导入。')
  const block = input.match(/```(?:json|csv|tsv|text)?[\t ]*\r?\n([\s\S]*?)```/i)
  const raw = (block?.[1] ?? input).trim()
  if (/^(?:event|data|id|retry):/i.test(raw)) {
    // Sorftime's sample SSE transport is one JSON-RPC response per data line.
    for (const line of raw.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue
      let packet
      try {
        packet = JSON.parse(line.slice(5))
      } catch {
        continue
      }
      if (packet?.result?.content || packet?.result?.structuredContent) return packet
    }
    throw Error('未找到完整的调研数据，请导入服务返回的 JSON 或 Top100 商品表。')
  }
  if (!/^[{[]/.test(raw)) {
    // Some clients copy the conversational preamble but strip the code fence.
    const object = raw.match(/(?:^|\n)\s*(\{[\s\S]*\})\s*(?:$|\n)/)
    if (object) {
      try {
        return JSON.parse(object[1])
      } catch {
        /* Try the original spreadsheet text below. */
      }
    }
    return sheet(raw)
  }
  try {
    return JSON.parse(raw)
  } catch {
    throw Error('JSON 格式不完整。请复制从开头到结尾的整个数据块，保留括号和双引号。')
  }
}

function unpack(packet) {
  // Unwrap only a single MCP result. Never scan aggregate tables or remote URLs.
  const result = packet?.result ?? packet
  if (result?.structuredContent && Object.keys(result.structuredContent).length)
    return result.structuredContent
  if (!Array.isArray(result?.content)) return packet
  for (const block of result.content) {
    if (typeof block?.text !== 'string') continue
    const raw = block.text.trim()
    if (!/^[{[]/.test(raw)) continue
    try {
      return JSON.parse(raw)
    } catch {
      // Some saved responses contain escaped field delimiters even after RPC decoding.
      if (!/\\u0022/.test(raw)) continue
      const decoded = raw.replace(/\\u([\da-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      try {
        return JSON.parse(decoded)
      } catch {
        continue
      }
    }
  }
  return packet
}

export function parseResearch(text) {
  const obj = unpack(read(text))
  const report = isRecord(obj) ? obj : {}
  const metadata = { ...fields(report.metadata), ...fields(report) }
  const siteSet = new Set()
  const currencies = new Set()
  const sources = new Set(),
    periods = new Set()
  const dates = new Set(),
    checks = new Set()
  const queries = new Set()
  const problems = new Map()
  const warnings = []
  const flag = (message) => problems.set(message, (problems.get(message) ?? 0) + 1)
  const products = [],
    keywords = [],
    painPoints = []
  const ids = new Map(),
    terms = new Map(),
    issues = new Map()
  function collect(row) {
    if (/^(?:近30天|[12]\d{3}-(?:0[1-9]|1[0-2]))$/.test(clean(row.period))) periods.add(clean(row.period))
    for (const val of [row.currency, row.price]) {
      const code = currency(val)
      if (code) currencies.add(code)
    }
    if (clean(row.site) && !isMissing(row.site)) {
      const code = country(row.site)
      if (!code) throw Error('无法识别站点，请使用 US、CA、UK、DE、JP、FR、IT、ES 或 AU。')
      siteSet.add(code)
      if (siteSet.size > 1) throw Error('这份数据包含多个站点。请分站点导入，避免混合币种和销量。')
    }
    if (clean(row.date) && !isMissing(row.date)) {
      const parsed = day(row.date)
      if (parsed) dates.add(parsed)
      else flag('日期无法识别，已略过')
    }
    if (!isMissing(row.queriedAt)) {
      const stamp = timestamp(row.queriedAt)
      if (stamp) checks.add(stamp)
      else flag('查询时间无法识别，已略过')
    }
    for (const src of Array.isArray(row.source) ? row.source : [row.source]) {
      const data = clean(src)
      if (data && !isMissing(data)) sources.add(data)
    }
    if (clean(row.query)) queries.add(clean(row.query, 200))
  }
  collect(metadata)
  function num(row, key) {
    if (isMissing(row[key])) return null
    const value = metric(row[key], key)
    if (value === null) flag('数值不明确或超出范围，已留空')
    return value
  }
  function merge(list, cache, id, item) {
    if (!id || !cache.has(id)) {
      list.push(item)
      if (id) cache.set(id, item)
      return
    }
    const prior = cache.get(id)
    let mismatch = false
    for (const key of Object.keys(item)) {
      if (item[key] === '' || item[key] == null) continue
      if (prior[key] === '' || prior[key] == null) prior[key] = item[key]
      else if (prior[key] !== item[key]) mismatch = true
    }
    flag(mismatch ? '重复记录有差异，保留各列首个有效值' : '重复记录已合并')
  }
  function addProduct(row) {
    const asinLink = !row.url && /amazon\./i.test(clean(row.asin)) ? productLink(row.asin) : null
    const link = asinLink?.asin ? asinLink : productLink(row.url)
    if (link.site) collect({ site: link.site })
    if (!isMissing(row.url) && !link.url) flag('无效链接已移除')
    const code = clean(row.asin, 64).toUpperCase()
    let asin = /^[A-Z0-9]{10}$/.test(code) ? code : ''
    if (!asin && !isMissing(code) && !asinLink?.asin) flag('无效 ASIN 已移除')
    if (asin && link.asin && asin !== link.asin) {
      flag('商品链接与 ASIN 不一致，已保留 ASIN 并移除链接')
      link.url = ''
    }
    asin ||= link.asin || ''
    const title = isMissing(row.title) ? '' : clean(row.title)
    const brand = isMissing(row.brand) ? '' : clean(row.brand, 180)
    if (!asin && !title && !link.url) return false
    // Common spreadsheet footer rows must not inflate monthly unit counts.
    if (
      !asin &&
      !link.url &&
      /^(?:合计|总计|平均值?|汇总|总和|中位数|total|grand total|average|median)$/i.test(title)
    )
      return false
    const purchaseHint = purchaseLabel(row.purchaseHint)
    const ratingCount = num(row, 'ratingCount')
    const item = {
      asin,
      title,
      brand,
      price: num(row, 'price'),
      sales: num(row, 'sales'),
      ...(purchaseHint ? { purchaseHint } : {}),
      rating: num(row, 'rating'),
      ...(ratingCount != null ? { ratingCount } : {}),
      reviews: num(row, 'reviews'),
      url: link.url ?? '',
      ...(timestamp(row.updatedAt) ? { updatedAt: timestamp(row.updatedAt) } : {}),
      ...(clean(row.variant) ? { variant: clean(row.variant, 180) } : {}),
    }
    merge(products, ids, asin || item.url, item)
    return true
  }
  function addTerm(row) {
    const word = clean(row.word, 240)
    if (isMissing(word)) return false
    merge(keywords, terms, word.toLowerCase(), { word, volume: num(row, 'volume') })
    return true
  }
  const redact = (v, n = 500) =>
    clean(v, 2000)
      .replace(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/gi, '[邮箱已隐藏]')
      .replace(/\b\d{3}-\d{7}-\d{7}\b/g, '[订单号已隐藏]')
      .slice(0, n)
  function addPain(row) {
    const issue = redact(row.issue)
    if (isMissing(issue)) return false
    const evidence = Array.isArray(row.evidence)
      ? [...new Set(row.evidence.map((v) => redact(v, 175)).filter(Boolean))].slice(0, 3)
      : []
    merge(painPoints, issues, issue.toLowerCase(), {
      issue,
      count: num(row, 'count'),
      action: redact(row.action),
      ...(evidence.length ? { evidence } : {}),
    })
    return true
  }
  function reviewExcerpts(group, asin = '') {
    // The repository contains selected review snippets, not the entire review corpus.
    // Do not assign counts based on review_count, or derive frequency from a sample.
    let found = false
    for (const raw of group) {
      if (!isRecord(raw)) continue
      const stars = metric(raw.评星 ?? raw.rating ?? raw.stars, 'rating')
      const excerpt = redact(raw.评论 ?? raw.body ?? raw.content ?? raw.reviewText, 300)
      if (stars == null || stars > 2 || !excerpt) continue
      const code = /^[A-Z0-9]{10}$/.test(asin) ? asin + ' · ' : ''
      found = addPain({ issue: `${code}${stars} 星 · ${excerpt}` }) || found
    }
    if (found && !warnings.length) warnings.push('已摘录 1 至 2 星评论，未推断提及次数。请逐条复核产品问题。')
    return found
  }
  function addRow(raw, kind = 'auto') {
    if (kind === 'keyword' && typeof raw === 'string') return addTerm({ word: raw })
    if (kind === 'pain' && typeof raw === 'string') return addPain({ issue: raw })
    const row = fields(raw)
    collect(row)
    if (kind === 'keyword') return addTerm(row)
    if (kind === 'pain') return addPain(row)
    if (kind === 'product') return addProduct(row)
    if (Array.isArray(row.reviews)) return reviewExcerpts(row.reviews, clean(row.asin))
    let found = false
    if (row.issue) found = addPain(row)
    if (row.word) found = addTerm(row) || found
    if ((!row.issue && !row.word) || row.price != null || row.sales != null || (row.asin && !row.issue))
      found = addProduct(row) || found
    return found
  }
  function rows(list, kind) {
    if (!Array.isArray(list)) return
    if (list.length > 20000) throw Error('单次最多导入 20,000 行，请按站点或类目分批导入。')
    for (const item of list) if (!addRow(item, kind)) flag('缺少商品、关键词或痛点，已跳过')
  }
  function wordMap(map, explicit) {
    if (explicit && clean(fields(map).word)) return addTerm(fields(map))
    for (const [word, record] of Object.entries(map)) {
      const row = fields(record)
      if (Array.isArray(record)) continue
      if (explicit && !isRecord(record)) addTerm({ word, volume: record })
      else if (explicit || (clean(row.word) && (row.volume != null || clean(row.word) === word)))
        addTerm({ ...row, word: row.word || word })
    }
  }
  if (Array.isArray(obj)) rows(obj, 'auto')
  else {
    const list =
      report.products ??
      report.competitors ??
      report['Top100产品'] ??
      report.top100?.['Top100产品'] ??
      report.top100 ??
      report.top_products ??
      report.竞品 ??
      report.竞品列表
    const kw = report.keywords ?? report.关键词列表 ?? (Array.isArray(report.关键词) ? report.关键词 : null)
    const pain =
      report.painPoints ??
      report.pain_points ??
      report.voc_analysis?.dimensions ??
      report.痛点列表 ??
      (Array.isArray(report.痛点) ? report.痛点 : null)
    if (list || kw || pain) {
      rows(list, 'product')
      if (isRecord(kw)) wordMap(kw, true)
      else rows(kw, 'keyword')
      rows(pain, 'pain')
    } else if (Array.isArray(report.data)) {
      rows(report.data, 'auto')
    } else {
      // Only whitelisted structures are traversed. Keep aggregate statistics,
      // nested product lists in keyword reports and example price bands separate.
      const byAsin = Object.entries(report).filter(
        ([id, group]) => /^[A-Z0-9]{10}$/.test(id) && Array.isArray(group?.reviews),
      )
      if (byAsin.length) for (const [id, group] of byAsin) reviewExcerpts(group.reviews, id)
      else if (
        clean(report.word) ||
        ((report.keyword || report.关键词) && metadata.volume != null) ||
        clean(metadata.asin) ||
        clean(metadata.issue) ||
        clean(metadata.title) ||
        clean(metadata.url) ||
        Array.isArray(metadata.reviews)
      )
        addRow(report)
      else wordMap(report, false)
    }
  }
  if (!products.length && !keywords.length && !painPoints.length)
    throw Error('没有找到可用的商品、关键词或痛点。请粘贴完整结果，或导入带 ASIN 或标题列的竞品表。')
  const site = [...siteSet][0] ?? ''
  const expectedCurrency = currencyCodes[site]
  const explicit = [...currencies].filter((code) => code !== '$')
  const incompatibleDollar =
    currencies.has('$') &&
    [expectedCurrency, ...explicit].some((code) => code && !['CAD', 'AUD', 'USD'].includes(code))
  if (
    explicit.length > 1 ||
    (expectedCurrency && explicit.some((code) => code !== expectedCurrency)) ||
    incompatibleDollar
  )
    throw Error('价格币种与站点不符或含有多种币种。请按站点币种统一售价后导入。')
  for (const [message, count] of problems) warnings.push(`${message}（${count} 处）`)
  if (dates.size > 1) warnings.push('数据含多个日期，请核对统计周期。')
  if (queries.size > 1) warnings.push('这份数据包含多个调研方向，请核对样本范围。')
  if (sources.size > 6) warnings.push(`共有 ${sources.size} 个来源，摘要只列前 6 个。`)
  const query =
    queries.size === 1
      ? [...queries][0]
      : clean(report.metadata?.keyword ?? (Array.isArray(report.products) ? report.keyword : ''), 200)
  const note = clean(metadata.note, 1500)
  return {
    query,
    site,
    ...(periods.size === 1 ? { period: [...periods][0] } : {}),
    source: [...sources].slice(0, 6).join(' · '),
    ...(checks.size === 1 ? { queriedAt: [...checks][0] } : {}),
    date: dates.size === 1 ? [...dates][0] : '',
    products,
    keywords,
    painPoints,
    note,
    warnings,
  }
}

function median(sorted) {
  const middle = Math.floor(sorted.length / 2)
  if (!sorted.length) return null
  return sorted.length % 2 ? sorted[middle] : Number(((sorted[middle - 1] + sorted[middle]) / 2).toFixed(8))
}

export function summarize(products = []) {
  const records = Array.isArray(products) ? products.filter(isRecord) : []
  const values = (key) =>
    records
      .map((row) => metric(row[key], key))
      .filter((value) => value != null)
      .sort((a, b) => a - b)
  const prices = values('price'),
    reviews = values('reviews'),
    sales = values('sales')
  const totalSales = sales.length ? sales.reduce((sum, next) => sum + next, 0) : null
  const count = records.length
  return {
    count,
    medianPrice: median(prices),
    medianReviews: median(reviews),
    totalSales,
    top3Share:
      sales.length > 3 && totalSales > 0
        ? sales.slice(-3).reduce((sum, next) => sum + next, 0) / totalSales
        : null,
    salesCount: sales.length,
    priceCount: prices.length,
    reviewCount: reviews.length,
    ratingCount: values('rating').length,
    asinCount: records.filter((r) => /^[A-Z0-9]{10}$/i.test(clean(r.asin))).length,
    brandCount: new Set(records.map((r) => clean(r.brand).toLowerCase()).filter(Boolean)).size,
    minPrice: prices[0] ?? null,
    maxPrice: prices[prices.length - 1] ?? null,
    medianSales: median(sales),
    lowReviewCount: reviews.filter((n) => n < 100).length,
    coverage: count ? sales.length / count : 0,
  }
}
