import { checkText, clean, sites } from './engine.js'

// These are also the only storefronts listed in the workbench's connect policy.
export const shops = Object.freeze(
  [
    { host: 'www.keychron.com', name: 'Keychron', category: '键盘', term: 'keyboard' },
    { host: 'www.westpaw.com', name: 'West Paw', category: '狗玩具', term: 'dog toy' },
    { host: 'www.plusplususa.com', name: 'Plus-Plus', category: '拼搭积木', term: 'building blocks' },
    { host: 'www.ugmonk.com', name: 'Ugmonk', category: '桌面收纳', term: 'desk' },
    { host: 'www.thermos.com', name: 'Thermos', category: '保温杯', term: 'travel mug' },
    { host: 'ericjavits.com', name: 'Eric Javits', category: '遮阳帽', term: 'straw hat' },
    { host: 'www.loveyourmelon.com', name: 'Love Your Melon', category: '针织帽', term: 'beanie' },
    { host: 'www.allbirds.com', name: 'Allbirds', category: '跑鞋', term: 'running shoes' },
  ].map(Object.freeze),
)

// Public Storefront API, one read-only query per merchant action. A product can be
// available when its default variant is sold out. Inspect each quoted SKU itself.
const search = `query Offers($q: String!, $country: CountryCode!) @inContext(country: $country) {
  localization { country { isoCode } }
  search(query: $q, first: 8, types: [PRODUCT], unavailableProducts: HIDE) {
    nodes {
      ... on Product {
        title vendor onlineStoreUrl availableForSale updatedAt
        variants(first: 12) {
          nodes { id title availableForSale price { amount currencyCode } }
        }
      }
    }
  }
}`

function productPage(value, host) {
  if (typeof value !== 'string' || !URL.canParse(value)) return
  const page = new URL(value)
  const domain = host.replace(/^www\./, '')
  if (
    page.protocol !== 'https:' ||
    page.username ||
    page.password ||
    page.port ||
    ![domain, 'www.' + domain].includes(page.hostname) ||
    !/^\/products\/[a-z0-9_-]+\/?$/i.test(page.pathname)
  )
    return
  return new URL(page.pathname.replace(/\/$/, ''), page.origin)
}

function validUpdate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) return false
  const time = Date.parse(value)
  return time <= Date.now() + 300000 && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19)
}

function offers(nodes, host, country, currency) {
  const products = []
  const seen = new Set()
  for (const row of nodes) {
    if (row?.availableForSale !== true || !validUpdate(row.updatedAt) || !Array.isArray(row.variants?.nodes))
      continue
    const page = productPage(row.onlineStoreUrl, host)
    const title = clean(row.title, 200)
    if (!title || !page || seen.has(page.pathname)) continue
    for (const item of row.variants.nodes) {
      if (item?.availableForSale !== true || item.price?.currencyCode !== currency) continue
      const { amount } = item.price
      if (typeof amount !== 'string' || !/^\d+(?:\.\d+)?$/.test(amount) || !(+amount > 0 && +amount <= 1e9))
        continue
      const id = /^gid:\/\/shopify\/ProductVariant\/([1-9]\d{0,19})$/.exec(item.id)?.[1]
      const variant = clean(item.title, 180)
      if (!id || !variant) continue
      page.searchParams.set('variant', id)
      page.searchParams.set('country', country)
      products.push({
        url: page.href,
        title,
        brand: clean(row.vendor),
        price: +amount,
        variant: variant === 'Default Title' ? '默认款' : variant,
        updatedAt: row.updatedAt,
      })
      seen.add(page.pathname)
      break
    }
  }
  return products
}

export async function queryShop({ host, site, query, signal } = {}, fetcher = fetch) {
  const shop = shops.find((s) => s.host === host)
  if (!shop) throw Error('请从列表中选择一家品牌店。')
  if (typeof site !== 'string' || !Object.hasOwn(sites, site)) throw Error('请先选择目标市场。')
  const [market, , currency] = sites[site]
  const country = site === 'UK' ? 'GB' : site
  query = typeof query === 'string' ? query.trim() : ''
  checkText(query)
  if (!query || query.length > 110 || /[\u0000-\u001f@]|https?:\/\/|www\./i.test(query))
    throw Error(`请输入一个简短品名，如「${shop.term}」，请勿粘贴链接或联系方式。`)

  const timeout = AbortSignal.timeout(15000)
  const request = signal ? AbortSignal.any([signal, timeout]) : timeout
  let response, body
  try {
    request.throwIfAborted()
    response = await fetcher(`https://${host}/api/2026-10/graphql.json`, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: search, variables: { q: query, country } }),
      signal: request,
    })
    if (response.ok) body = await response.json()
    request.throwIfAborted()
  } catch {
    if (signal?.aborted) throw new DOMException('已取消查价。', 'AbortError')
    if (timeout.aborted) throw Error('品牌店响应超时，请稍后重试或换一家店。')
    throw Error(`暂时无法读取 ${shop.name} 的报价，请检查网络或换一家店。`)
  }
  const errors = body?.errors
  if (
    response.status === 429 ||
    (Array.isArray(errors) && errors.some((e) => e?.extensions?.code === 'THROTTLED'))
  )
    throw Error('品牌店暂时限制了查询频率，请稍后再试。')
  const nodes = body?.data?.search?.nodes
  if (!response.ok || (errors && (!Array.isArray(errors) || errors.length)) || !Array.isArray(nodes))
    throw Error(`${shop.name} 未返回完整报价，请稍后重试或换一家店。`)
  if (body.data.localization?.country?.isoCode !== country)
    throw Error(`${shop.name} 未提供${market}市场报价，请换一家店或切换市场。`)
  if (!nodes.length) throw Error(`这家店没有匹配的在售商品。试试「${shop.term}」，或换一家店。`)
  const products = offers(nodes, host, country, currency)
  if (!products.length) throw Error(`未找到可核实的${market}市场在售款式（${currency}），请换个商品词或品牌店。`)
  return {
    site,
    query,
    source: shop.name,
    products,
    queriedAt: new Date().toISOString(),
    note: '每件商品展示一个可售款式的官网标价。价格和库存以所选地区的结账页为准，不代表亚马逊售价或销量。',
  }
}
