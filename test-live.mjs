// Opt in with `node test-live.mjs`. No credentials or customer inputs are used.
import assert from 'node:assert/strict'
import { shops, queryShop } from './shops.js'

const origin = 'null'

function checkCors(response, header, expected) {
  const values =
    response.headers
      .get('access-control-allow-' + header)
      ?.toLowerCase()
      .split(/,\s*/) ?? []
  assert.ok(values.includes('*') || values.includes(expected), '跨域响应缺少 ' + header)
}

// Node does not perform the browser's preflight. Verify both responses explicitly.
async function checkedFetch(url, options) {
  const preflight = await fetch(url, {
    method: 'OPTIONS',
    redirect: 'error',
    signal: options.signal,
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  })
  assert.ok(preflight.ok, '预检失败 HTTP ' + preflight.status)
  checkCors(preflight, 'origin', origin)
  checkCors(preflight, 'methods', 'post')
  checkCors(preflight, 'headers', 'content-type')
  const response = await fetch(url, { ...options, headers: { ...options.headers, Origin: origin } })
  checkCors(response, 'origin', origin)
  return response
}

let passed = 0
const rows = await Promise.all(
  shops.map(async ({ host, term }) => {
    try {
      const result = await queryShop({ host, site: 'US', query: term }, checkedFetch)
      assert.ok(result.products.length)
      const prices = result.products.map(({ url, price }) => {
        assert.match(new URL(url).searchParams.get('variant'), /^\d+$/)
        assert.ok(price > 0 && Number.isFinite(price))
        return price
      })
      passed++
      return {
        host,
        term,
        count: prices.length,
        minUSD: Math.min(...prices),
        maxUSD: Math.max(...prices),
        queriedAt: result.queriedAt,
      }
    } catch (error) {
      process.exitCode = 1
      return { host, term, error: error.message }
    }
  }),
)
console.table(rows)
console.log(`美国市场品牌店实测 ${passed}/${shops.length} 家返回可核实的在售报价。`)
