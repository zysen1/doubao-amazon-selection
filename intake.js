import { fromEvidence } from './pipeline.js'
import { checkText, link, parseInput, record, sellerData } from './engine.js'
import { isSellerSpritePayload, normalizeSellerSprite } from './sellersprite.js'

function read(text, reportOnly = false) {
  checkText(text)
  if (/secret[-_ ]?key[\\"']*\s*[=:]/i.test(text))
    throw Error('内容疑似包含密钥，请先移除。连接服务只在豆包的授权页面操作。')
  let raw
  try {
    raw = JSON.parse(text.trim())
  } catch {
    if (reportOnly) throw Error('请选豆包生成的 JSON 报告，或通过顶部「导入」打开表格。')
    return
  }
  // A failed tool may include a partial product list or echo a previous response.
  for (const part of [raw, raw?.result, raw?.structuredContent, raw?.result?.structuredContent]) {
    if (part?.isError || part?.error || part?.success === false || part?.ok === false)
      throw Error('工具查询未成功，请先在会话中核对授权和调用结果。')
  }
  return raw
}

export function intake(text, site) {
  const raw = read(text)
  if (raw && isSellerSpritePayload(raw)) {
    const data = normalizeSellerSprite(raw, { site })
    return { data: { ...data, restored: true } }
  }
  return parseInput(text)
}

// A report may only fill the pending task. Keep the merchant's decisions and
// costing inputs, but never inherit a previous report's dates or provenance.
export function completeStudy(text, current, automatic = true) {
  const req = current?.request
  if (!req?.action || !req.provider) throw Error('这次任务已结束。如需另存一份，请从顶部「导入」打开报告。')
  const raw = read(text, true)
  if (!raw || typeof raw !== 'object' || raw.format || Array.isArray(raw))
    throw Error('需要本次调研报告，请从顶部「导入」恢复整个项目。')
  if (isSellerSpritePayload(raw)) throw Error('原始插件结果请通过顶部「导入」核对站点后打开。')
  if (raw.observations && ['market', 'rivals'].includes(req.action))
    return { item: fromEvidence(raw, current) }
  const result = parseInput(text)
  if (req.action === 'find') {
    if (!result.ideas?.length) throw Error('这份文件没有可用的候选方向。')
    if (raw.site && raw.site !== current.site) throw Error('候选方向的站点与本次任务不符，请核对后再导入。')
    return { ideas: result.ideas.slice(0, 3) }
  }
  const d = result.data
  if (!d?.site || d.site !== current.site) throw Error('报告站点缺失或不符。原任务保留，请核对后导入。')
  if (
    req.action !== 'photo' &&
    (!d.query || d.query.trim().toLowerCase() !== current.query.trim().toLowerCase())
  )
    throw Error('报告商品与本次调研不符，请检查文件，或从顶部单独导入。')
  if (!d.source) throw Error('报告未标注来源，请在会话核实数据后再导入。')
  const seller = req.provider === 'seller'
  const xydc = req.provider === 'xydc'
  if (seller && !sellerData(d))
    throw Error('这份结果没有注明卖家精灵来源。请在会话核对插件调用，或单独导入。')
  if (xydc && !/(?:西柚洞察|\bxydc\b)/i.test(d.source))
    throw Error('这份报告没有注明西柚洞察来源。请在会话核对实际查询结果。')
  if (d.products.some((p) => !p.asin || !p.url || p.url !== link(d.site, p.asin)))
    throw Error('有商品缺少匹配的 Amazon 链接或 ASIN，请核对后从顶部导入。')
  if (
    seller &&
    ['market', 'rivals'].includes(req.action) &&
    !d.products.some((p) => [p.price, p.sales, p.rating, p.reviews].some((v) => v != null))
  )
    throw Error('没有可核对的卖家精灵商品数据，请查看会话中的授权或额度提示。')
  const hasSales = d.products.some((p) => p.sales != null)
  if (xydc && hasSales) throw Error('西柚洞察的近 30 天购买提示不能填作月销量。请保留来源显示的区间或门槛。')
  if (
    xydc &&
    !d.products.some((p) => p.price != null || p.rating != null || p.ratingCount != null || p.purchaseHint)
  )
    throw Error('没有可核对的西柚洞察竞品数据，请在会话中核对查询结果。')
  if (req.provider === 'free' && hasSales)
    throw Error('公开网页不能证明准确月销量。请核对来源，将无法确认的销量留空。')
  if (seller && hasSales && !d.period) d.warnings.push('未提供销量统计周期，请在原始结果核实。')
  const { id, memo, plan, pinned, phase, asin, priced, fxDay } = current
  return {
    item: record({
      id,
      memo,
      plan,
      pinned,
      asin,
      priced,
      fxDay,
      ...d,
      query: req.action === 'photo' ? d.query || current.query : current.query,
      channel: seller && automatic ? 'sellerChat' : '',
      phase: phase === '待回填' ? '待核价' : phase,
    }),
  }
}
