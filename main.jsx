import React, { useState as state, useEffect, useRef, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Search,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Check,
  Info,
  X,
  Upload,
  Download,
  Copy,
  ClipboardPaste,
  Calculator,
  Compass,
  GitCompareArrows,
  Bookmark,
  BookOpen,
  Database,
  FileSpreadsheet,
  FolderOpen,
  Lightbulb,
  Sparkles,
  RefreshCw,
  CircleHelp,
  ExternalLink,
  ShoppingBag,
  PackageOpen,
  ArrowDownUp,
  MessageSquareText,
  FileDown,
  Send,
  FileText,
  FlaskConical,
  Filter,
  Coins,
  SlidersHorizontal,
} from 'lucide-react'
import readXlsxFile from 'read-excel-file'
import { summarize } from './research'
import {
  target,
  freshness,
  origin,
  rateFor,
  record,
  sites,
  f,
  pct,
  money,
  link,
  checkText,
  calc,
  brands,
  bins,
  currencyPlan,
  verdict,
  promptFor,
  publicBrief,
  openDataPage,
  sellerData,
  totals,
  toCSV,
  report,
  tasks,
  services,
  shop,
} from './engine'
import { shops, queryShop } from './shops'
import { querySellerSprite } from './sellersprite'
import { readReport, canReadReport, supportsReport } from './artifacts'
import { intake, completeStudy } from './intake'
import { querySorftime } from './connector'
import { studyPrompt, initialReport, providerLabel, estimateText, fromEvidence } from './pipeline.js'
import { queryShelf, publicTerm, shelfURL } from './shelf.js'
import { checkXY, queryXY } from './xydc.js'
import { version } from './package.json'
import {
  portable,
  host,
  send,
  save,
  openLink,
  embedded,
  copy,
  enterprise,
  sellerEdition,
  xyEdition,
  openStudy,
} from './host'
import logo from './icon.svg'
import './style.css'
const root = document.getElementById('root')
const boot = portable ? initialReport(document) : null
const seeded = boot && !boot.error ? boot : null
if (embedded) document.body.classList.add('embedded')
const cover = document.getElementById('covers').src
const A = ({ i }) => (
  <span className={'photo photo' + i} style={{ backgroundImage: 'url("' + cover + '")' }} />
)
const siteName = (s) => sites[s][0] + '站'
const choices = ['待调研', '待核价', '准备打样', '暂缓', '放弃']
const options = ['市场概况', '竞品明细', '关键词与差评', '算利润']
function Site({ value, change, disabled = false }) {
  return (
    <label className="site">
      <span>{sites[value][4]}</span>
      {siteName(value)}
      <ChevronDown />
      <select
        disabled={disabled}
        aria-label="亚马逊站点"
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {Object.keys(sites).map((s) => (
          <option key={s} value={s}>
            {siteName(s)} · {sites[s][2]}
          </option>
        ))}
      </select>
    </label>
  )
}
function Panel({ title, close, children }) {
  const box = useRef()
  useEffect(() => {
    let d = box.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={box}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === box.current) close()
      }}
    >
      <article>
        <header>
          <h2>{title}</h2>
          <button aria-label="关闭" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </article>
    </dialog>
  )
}
const TaskContext = React.createContext()
const useDesk = () => React.useContext(TaskContext)
function App() {
  const [list, L] = state(seeded ? [seeded] : []),
    [page, P] = state(seeded ? 'report' : 'home'),
    [current, C] = state(seeded?.id || ''),
    [tab, T] = state(seeded ? 1 : 0),
    [modal, M] = state(null),
    [site, S] = state('US'),
    [q, Q] = state(''),
    [notice, N] = state(''),
    timer = useRef(),
    [linked, H] = state(!embedded ? 'preview' : 'starting')
  const [draft, D] = state(() => record({ query: '我的产品' }))
  const draftOpen = page === 'calc',
    r = draftOpen ? draft : list.find((d) => d.id === current),
    pins = list.filter((d) => d.pinned)
  const tip = (s) => {
    clearTimeout(timer.current)
    N(s)
    timer.current = setTimeout(() => N(''), 3700)
  }
  useEffect(() => {
    if (embedded)
      host()
        .then((h) => H(h?.app ? 'ready' : 'copy'))
        .catch(() => H('copy'))
  }, [])
  const close = () => M(null)
  const nav = (p, t = 0) => {
    P(p)
    T(t)
    close()
    root.scrollTop = 0
  }
  const put = (item) =>
    L((a) => (a.some((x) => x.id === item.id) ? a.map((x) => (x.id === item.id ? item : x)) : [item, ...a]))
  const update = (patch, obj = r) => {
    let next = { ...obj, ...patch }
    if (obj === draft) D(next)
    else put(next)
  }
  const view = (item, t = 0) => {
    put(item)
    C(item.id)
    nav('report', t)
  }
  const live = (i = 0, auto = false, prior) =>
    M({ type: 'live', initial: prior?.store || shops[i].host, auto, prior })
  const pin = (d) => {
    update({ pinned: !d.pinned }, d)
    tip(d.pinned ? '已移出对比，原调研仍保留' : '已加入候选对比')
  }
  const goUrl = (url) => openLink(url).catch(() => tip('打开失败，可在来源信息中复制链接。'))
  const write = async (...args) => {
    try {
      await save(...args)
      tip('已请求下载，请查看下载目录')
    } catch (e) {
      tip(e.message)
    }
  }
  const backup = () => {
    const data = Object.keys(draft.plan).length
      ? [...list, { ...draft, query: draft.query.trim() || '我的产品' }]
      : list
    if (!data.length) return tip('还没有调研。查询官网报价或输入商品开始。')
    const batches = [[]]
    let size = 0
    for (const entry of data) {
      const { request, ...item } = entry
      const text = JSON.stringify(item)
      try {
        checkText(text)
      } catch {
        return tip('请检查「' + item.query.slice(0, 22) + '」的笔记或输入，移除密钥后再保存。')
      }
      const bytes = new Blob([text]).size
      if (size + bytes > 19 * 1024 * 1024 || batches.at(-1).length === 100) {
        batches.push([])
        size = 0
      }
      batches.at(-1).push(item)
      size += bytes + 1
    }
    const files = batches.map((part, i) => [
      '选品项目-' +
        new Date().toISOString().slice(0, 10) +
        (batches.length > 1 ? '-' + (i + 1) : '') +
        '.json',
      JSON.stringify({ format: 'amazon-selection-v1', list: part }),
      'application/json',
    ])
    if (files.length === 1) write(...files[0])
    else M({ type: 'batches', files })
  }
  const run = (source, action, more = {}) => {
    try {
      let x = typeof source === 'string' ? record(target(source, site)) : source
      if (action === 'photo') x = record({ site, query: '商品图片' })
      if (action === 'find') x = record({ site, query: '选品方向' })
      if (x.caseNo != null) x = record({ query: x.query, site: x.site })
      checkText(x.query)
      M({ type: 'task', x, action: action || (x.asin ? 'rivals' : 'market'), ...more })
    } catch (e) {
      tip(e.message)
    }
  }
  const imp = (x) => M({ type: 'import', x })
  if (boot?.error)
    return (
      <main className="room">
        <h1>跨境电商选品</h1>
        <p role="alert">{boot.error}</p>
      </main>
    )
  const api = {
    list,
    L,
    page,
    nav,
    site,
    S,
    tip,
    r,
    tab,
    update,
    pin,
    pins,
    view,
    run,
    goUrl,
    write,
    M,
    close,
    imp,
    live,
    linked,
    backup,
  }
  return (
    <TaskContext.Provider value={api}>
      <div className="shell">
        <div className="topbar">
          <button className="brand" onClick={() => (portable ? nav('report', 1) : nav('home'))}>
            <img src={logo} width="32" height="32" alt="" />
            <b>跨境电商选品</b>
          </button>
          <nav>
            {[
              ['home', '选品调研', Compass],
              ['compare', '候选对比', GitCompareArrows],
              ['calc', '利润试算', Calculator],
            ].map(([p, name, I]) => (
              <button
                key={p}
                className={p === page || (p === 'home' && page === 'report') ? 'on' : ''}
                onClick={() =>
                  portable && p === 'home'
                    ? nav('report', 1)
                    : p === 'calc' && (page === 'report' || portable)
                      ? nav('report', 3)
                      : nav(p)
                }
              >
                <I />
                {portable && p === 'home' ? '商品对比' : name}
                {p === 'compare' && pins.length > 0 && <i>{pins.length}</i>}
              </button>
            ))}
          </nav>
          <div className="tools">
            {!portable && (
              <button
                title="打开项目或导入数据"
                onClick={() => imp(page === 'report' && r.phase === '待回填' ? r : undefined)}
              >
                <FolderOpen />
                <span>导入</span>
              </button>
            )}
            <button onClick={backup} title="保存全部调研和试算">
              <Download />
              <span>保存项目</span>
            </button>
            <button aria-label="数据来源与帮助" onClick={() => M({ type: 'help' })}>
              <CircleHelp />
            </button>
          </div>
        </div>
        {page === 'home' && <Home q={q} Q={Q} />}
        {page === 'report' && r && <Detail key={r.id} />}
        {page === 'compare' && <Compare />}
        {draftOpen && (
          <div className="room">
            <div className="heading">
              <h1>利润试算</h1>
              <Site
                value={r.site}
                change={(site) => update({ site, plan: {}, example: false, fxDay: '', priced: '' })}
              />
            </div>
            <div className="inputline">
              <input
                aria-label="产品名称"
                placeholder="商品名称"
                maxLength={90}
                value={r.query}
                onChange={(e) => update({ query: e.target.value })}
              />
              <button
                className="outline"
                onClick={() => {
                  if (!r.query.trim()) return tip('请填入候选名称')
                  view({ ...r, pinned: true, phase: '待核价' }, 3)
                  D(record({ site: r.site, query: '我的产品' }))
                  tip('已保存到候选对比')
                }}
              >
                <Plus />
                加入对比
              </button>
            </div>
            <Profit />
          </div>
        )}
      </div>
      {modal?.type === 'live' && <LiveSearch {...modal} />}
      {modal?.type === 'task' && <Task {...modal} />}
      {modal?.type === 'import' && <Import {...modal} />}
      {modal?.type === 'help' && <Help />}
      {modal?.type === 'batches' && (
        <Panel title="分批保存项目" close={close}>
          <div className="body stack">
            <p>项目较大，已分为 {modal.files.length} 份。逐份下载后，可分别导入。</p>
            {modal.files.map((args) => (
              <button
                key={args[0]}
                onClick={() => save(...args).catch((e) => M({ ...modal, error: e.message }))}
              >
                <Download />
                {args[0]}
              </button>
            ))}
            {modal.error && <p className="warn">{modal.error}</p>}
          </div>
        </Panel>
      )}
      {notice && !modal && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </TaskContext.Provider>
  )
}
function Home({ q, Q }) {
  const { list, site, S, imp, run, live, view, M, linked, nav, tip, goUrl } = useDesk()
  const [useXY, UseXY] = state(false)
  const [checking, Checking] = state(false),
    [xyStatus, setStatus] = state('')
  async function inspectXY() {
    if (checking || sending) return
    Checking(true)
    try {
      const h = await host()
      const status = await checkXY(h?.sdk?.workbench)
      setStatus(status.message)
    } catch {
      setStatus('暂未连接，请在豆包完成西柚授权。仍可用公开资料。')
    } finally {
      Checking(false)
    }
  }
  const [sending, Busy] = state(false),
    [failure, ErrorText] = state(''),
    submitting = useRef(false),
    search = useRef()
  let parsed
  try {
    parsed = target(q, site)
  } catch {}
  const xyPage = parsed && openDataPage(parsed)
  const more = () => run(q.trim() || '输入商品', undefined, { editable: !q.trim() })
  async function quick(event) {
    event.preventDefault()
    if (submitting.current) return
    if (!q.trim()) {
      search.current?.focus()
      ErrorText('输入想卖的商品，例如「旅行收纳袋」，或点下方「还没想好卖什么」。')
      return
    }
    if (!parsed) return more()
    if ((!embedded || linked === 'copy') && (parsed.site !== 'US' || !publicTerm(parsed.query))) return more()
    submitting.current = true
    Busy(true)
    ErrorText('')
    try {
      const x = record(parsed),
        action = x.asin ? 'rivals' : 'market'
      const h = linked === 'copy' ? null : await host()
      const canImport = !!h?.caps?.message && supportsReport(h)
      const filename = 'selection-' + crypto.randomUUID() + '.json'
      const qTerm = parsed.site === 'US' ? publicTerm(parsed.query) : ''
      const [shelf, xy] = await Promise.allSettled([
        queryShelf(parsed, h?.sdk.workbench),
        useXY
          ? queryXY(h?.sdk.workbench, { ...parsed, query: qTerm || parsed.query })
          : Promise.resolve(null),
      ])
      let why = '',
        ready = null
      if (useXY && xy.status === 'rejected')
        why = (xy.reason?.message || '西柚暂时没有可用数据。') + ' 已保留公开查询。'
      const observations = [...(xy.value?.observations || []), ...(shelf.value || [])]
      if (observations.length) {
        const current = fromEvidence({
          site: x.site,
          query: x.query,
          currency: sites[x.site][2],
          observations,
        })
        ready = { ...current, id: x.id, asin: x.asin }
        if (why) ready.warnings.push(why)
        if (xy.value?.warnings?.length) ready.warnings.push(...xy.value.warnings)
        if (!canImport) {
          view(ready, 1)
          return
        }
      }
      if (!h) {
        ErrorText('本次没有匹配的美国站公开榜单商品。请在豆包内查更多公开资料，或更换商品词。')
        return
      }
      const provider = 'free'
      const message = studyPrompt(x, { filename, provider, portable: !canImport, prior: ready?.observations })
      const brief = publicBrief(x)
      let receipt
      try {
        receipt = await (h.caps.message
          ? send(message, false, brief.context)
          : send(brief.message, false, message + '\n' + brief.context))
      } catch (e) {
        if (ready) {
          view(
            {
              ...ready,
              warnings: [...ready.warnings, '已保留查到的商品。未能确认补查任务是否提交，请查看最近对话。'],
            },
            1,
          )
          return
        }
        throw e
      }
      const submitted = receipt?.status === 'submitted'
      const note = submitted
        ? '已发送，直接在豆包会话里看对比表。'
        : receipt?.status === 'drafted'
          ? '请在豆包会话确认发送。'
          : '请先查看豆包最近对话，避免重复发送。'
      view({
        ...(ready || x),
        note: why || note,
        phase: canImport ? '待回填' : submitted ? '会话调研' : '待确认',
        request: {
          action,
          filename,
          provider,
          portable: !canImport,
          conversationId: receipt?.conversationId || '',
          submitted,
          quick: true,
          canImport,
        },
      })
    } catch (e) {
      ErrorText(e.message)
    } finally {
      submitting.current = false
      Busy(false)
    }
  }
  return (
    <main>
      <section className="hero">
        <h1>
          这个产品<span>值得做吗？</span>
        </h1>
        <p className="fastNote">查竞品、对比售价和月销预估，再按你的成本算利润。</p>
        <form className="search" onSubmit={quick} aria-busy={sending}>
          <Site
            value={site}
            disabled={sending}
            change={(v) => {
              S(v)
              ErrorText('')
            }}
          />
          <input
            ref={search}
            disabled={sending}
            aria-label="选品搜索"
            autoComplete="off"
            maxLength={2000}
            placeholder="输入品名、ASIN 或亚马逊商品链接"
            value={q}
            onChange={(e) => {
              Q(e.target.value)
              ErrorText('')
            }}
          />
          {q && (
            <button
              type="button"
              aria-label="清空搜索"
              disabled={sending}
              onClick={() => {
                Q('')
                ErrorText('')
                search.current?.focus()
              }}
            >
              <X />
            </button>
          )}
          <button disabled={sending || checking} className="primary launch">
            <Search />
            {sending ? '查询中…' : '豆包查竞品'}
          </button>
        </form>
        {embedded && xyEdition && !enterprise && (
          <div className="sourceChoice">
            <label>
              <input
                type="checkbox"
                checked={useXY}
                disabled={sending}
                onChange={(e) => UseXY(e.target.checked)}
              />{' '}
              同时查西柚洞察
            </label>
            <span>
              {useXY
                ? '仅用已授权的赠送额度，最多 15 积分。未连接时查公开页。'
                : '美国站先查 ParseShelf 公开榜单，没有匹配时由豆包联网补查'}
            </span>
            <button type="button" className="link" onClick={inspectXY} disabled={sending || checking}>
              {checking ? '正在检查…' : '检查西柚连接'}
            </button>
            {xyStatus && <small role="status">{xyStatus}</small>}
          </div>
        )}
        {failure && (
          <p className="fastError" role="alert">
            {failure}
          </p>
        )}
        {parsed && (
          <div className="quickLinks">
            {parsed.site !== site && <span>已按链接切到{siteName(parsed.site)}</span>}
            <button className="link" disabled={sending} onClick={() => goUrl(amazonPage(parsed))}>
              Amazon 原页
              <ArrowUpRight />
            </button>
            {xyPage && (
              <button className="link" disabled={sending} onClick={() => goUrl(xyPage)}>
                西柚公开页
                <ArrowUpRight />
              </button>
            )}
          </div>
        )}
        <div className="shortcuts" inert={sending ? true : undefined}>
          <button
            onClick={() => {
              S('US')
              Q('旅行收纳袋')
              search.current?.focus()
            }}
          >
            试试旅行收纳袋
          </button>
          <em />
          <button onClick={() => run(null, 'find')}>
            <Lightbulb />
            还没想好卖什么
          </button>
          <em />
          <button onClick={() => run(null, 'photo')}>
            <ShoppingBag />
            看图找同款
          </button>
          <em />
          <button onClick={() => imp()}>
            <FileSpreadsheet />
            导入竞品表
          </button>
          <em />
          <button onClick={more} title="补充选品条件，或选择西柚洞察、卖家精灵等数据源">
            <SlidersHorizontal />
            更多选项
          </button>
        </div>
      </section>
      {list.length > 0 && (
        <section className="recent">
          <div className="heading">
            <h2>继续上次调研</h2>
            <button onClick={() => nav('compare')}>
              全部 {list.length} 份<ChevronRight />
            </button>
          </div>
          <div className="strip">
            {list.slice(0, 3).map((r) => (
              <button className="outline" key={r.id} onClick={() => view(r)}>
                <span>{r.query}</span>
                <small>
                  {r.caseNo != null ? '案例' : r.site} · {r.phase}
                </small>
                <ChevronRight />
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="examples">
        <div className="heading">
          <h2>查品牌官网现价</h2>
          <button className="link" onClick={() => live()}>
            全部 {shops.length} 家品牌店
            <ChevronRight />
          </button>
        </div>
        <div className="cards">
          {shops.slice(0, 3).map((c, i) => (
            <button key={c.host} className="case" onClick={() => live(i, true)}>
              <A i={i} />
              <div>
                <h3>
                  {c.category}
                  <span>
                    <ArrowUpRight />
                  </span>
                </h3>
                <p>
                  {c.name} · {sites[site][0]} · 查在售款
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
      <footer className="bottom">
        <button onClick={() => M({ type: 'help' })}>
          <Database />
          选品数据从哪里来？
        </button>
        <small>
          {linked === 'preview'
            ? '浏览器预览 · 安装到豆包后可直接调研'
            : linked === 'copy'
              ? '当前请复制任务到会话'
              : linked === 'ready'
                ? '已连接豆包工作 · ' + version
                : '正在连接豆包工作'}
        </small>
      </footer>
    </main>
  )
}
function Help() {
  const { close } = useDesk()
  const [err, E] = state('')
  return (
    <Panel title="调研数据从哪里来？" close={close}>
      <div className="body stack">
        <p>
          直接输入品名即可。首页只让豆包查公开资料，不需要第三方账号。购买提示反映大致人数，不能当作精确销量。品牌卡片查的是官网价格。
        </p>
        <p>
          美国站公开直查会把商品检索词或 ASIN 发送给
          ParseShelf，查询其收录的畅销品。榜单覆盖有限，月销来自其排名模型。只传商品词，不传你的成本、笔记或店铺凭据。
        </p>
        <p>
          {xyEdition
            ? '勾选「同时查西柚洞察」后，工作台先检查赠送额度。已授权的查询结果会直接进表。'
            : '输入 ASIN 或商品链接可查西柚公开页。在「更多选项」中可选择已授权的插件。'}
          遇到访问受限时，豆包会按可用的公开资料继续核对。不同客户端可能会在会话中生成可直接试算的交互页。
        </p>
        <button
          className="resource"
          onClick={() =>
            openLink('https://sell.amazon.com/tools/product-opportunity-explorer').catch((e) => E(e.message))
          }
        >
          <div>
            <b>亚马逊商机探测器</b>
            <small>在卖家平台查看细分市场、搜索词和退货原因</small>
          </div>
          <ExternalLink />
        </button>
        <p>可选技能与数据服务</p>
        {Object.entries(shop).map(([id, url], i) => (
          <button className="resource" key={id} onClick={() => openLink(url).catch((e) => E(e.message))}>
            <div>
              <b>{services[id]}</b>
              <small>
                {
                  [
                    '按首批预算和已有货源找方向',
                    '公测有免费额度，需添加连接器并登录授权',
                    '看亚马逊竞品、流量词和差评',
                    '用 TikTok Shop 数据验证亚马逊商品',
                    '导入历史报表，或使用已授权的 MCP 服务',
                  ][i]
                }
              </small>
            </div>
            <ExternalLink />
          </button>
        ))}
        <small>
          点击打开官方页面。连接由你决定，部分数据服务消耗额度。链接不可用时，可在「插件 ·
          技能」搜索上方名称。无需在工作台填写密钥。
        </small>
        <p>关闭前点「保存项目」。下次通过「导入」打开 JSON 文件。项目包含成本和笔记，只分享给有权限的人。</p>
        {err && <p className="warn">{err}</p>}
      </div>
    </Panel>
  )
}
function Task({ x: initial, action: initialAction, extraText = '', editable = false }) {
  const [input, Input] = state(editable ? '' : initial.query)
  let x = initial,
    inputError = ''
  if (editable)
    try {
      x = { ...initial, ...target(input, initial.site) }
    } catch (e) {
      inputError = e.message
    }
  const [canFetchReport, SetCanFetchReport] = state(false)
  useEffect(() => {
    if (embedded)
      host()
        .then((h) => SetCanFetchReport(supportsReport(h)))
        .catch(() => {})
  }, [])
  const action = editable && x.asin ? 'rivals' : initialAction
  const [filename] = state(() => 'selection-' + crypto.randomUUID() + '.json')
  const { close, view, linked, imp } = useDesk()
  const [done, Done] = state(false),
    [svc, V] = state(action === 'find' ? 'skill' : action === 'sample' ? 'local' : 'free'),
    [busy, B] = state(false),
    [extra, E] = state(extraText),
    [status, Z] = state(''),
    [details, U] = state(false)
  const direction = action === 'find',
    photo = action === 'photo',
    sample = action === 'sample',
    direct = svc === 'direct' || svc === 'sellerDirect',
    manual = linked !== 'ready'
  const evidenceTask =
    embedded && ['market', 'rivals'].includes(action) && ['free', 'seller', 'xydc', 'sorftime'].includes(svc)
  const interactive = evidenceTask && !canFetchReport
  const supplement = evidenceTask && !!x.observations?.length
  let message = '',
    invalid = ''
  try {
    message =
      interactive || supplement
        ? studyPrompt(x, {
            filename,
            portable: interactive,
            provider: svc,
            extra,
            prior: x.observations || [],
          })
        : promptFor(x, action, direct ? (sellerEdition ? 'seller' : 'sorftime') : svc, extra, filename)
  } catch (e) {
    invalid = e.message
  }
  async function proceed(onlyCopy = false) {
    if (busy || invalid || inputError) return
    B(true)
    Z('')
    try {
      if (onlyCopy) {
        await copy(message)
        if (direction) Done(true)
        Z('任务已复制，可粘贴到豆包会话。')
        return
      }
      if (direct) {
        const h = await host(),
          d = await (sellerEdition ? querySellerSprite : querySorftime)(h?.sdk.workbench, {
            site: x.site,
            query: x.query,
            asin: x.asin || target(x.query, x.site).asin,
          })
        view(
          record({
            ...d,
            channel: sellerEdition ? 'seller' : 'mcp',
            asin: x.asin,
            query: x.query,
            site: x.site,
            phase: '待核价',
          }),
          sellerEdition ? 1 : 0,
        )
        return
      }
      const receipt = manual ? await copy(message) : await send(message, photo)
      const status = receipt?.status
      let how = manual
        ? '已复制，请粘贴到豆包会话。'
        : status === 'drafted'
          ? '任务已填入豆包，请确认发送。'
          : status === 'submitted'
            ? '任务已发到豆包。'
            : '请先查看豆包会话，确认是否收到，避免重复提交。'
      if (sample) {
        Z(how + ' 清单将在豆包会话里显示。')
        return
      }
      if (photo) how += ' 请在豆包会话附上商品图后发送。'
      if (action === 'sourcing') {
        Z(how + ' 货源表将在会话里显示。')
        return
      }
      if (supplement) {
        view(
          {
            ...x,
            request: {
              filename,
              action,
              provider: svc,
              portable: interactive,
              supplement: true,
              conversationId: receipt?.conversationId || '',
              submitted: status === 'submitted',
              note: how,
            },
          },
          1,
        )
        return
      }
      const fresh =
        x.products.length || x.keywords.length || x.painPoints.length
          ? record({ site: x.site, query: x.query, asin: x.asin })
          : x
      view({
        ...fresh,
        phase: '待回填',
        note: how,
        request: {
          filename,
          action,
          provider: svc,
          portable: interactive,
          conversationId: receipt?.conversationId || '',
          submitted: status === 'submitted',
        },
      })
    } catch (e) {
      Z(e.message)
      U(true)
    } finally {
      B(false)
    }
  }
  return (
    <Panel title={tasks[action]} close={() => !busy && close()}>
      <div className="body stack">
        <div>
          <div className="sub">{siteName(x.site)} · Amazon</div>
          {editable ? (
            <label className="field">
              查哪个商品？
              <input
                autoFocus
                aria-label="商品名称或链接"
                placeholder="输入品名、ASIN 或 Amazon 链接"
                maxLength={2000}
                value={input}
                onChange={(e) => Input(e.target.value)}
              />
            </label>
          ) : (
            <h2 className="wrap">
              {direction ? '想从什么条件开始？' : photo ? '拍了照片，想找同款？' : x.query}
            </h2>
          )}
        </div>
        {!inputError && ['market', 'rivals'].includes(action) && <AmazonCheck x={x} />}
        {photo && (
          <p>
            下一步在豆包会话里添加照片或商品截图。豆包先识别规格和关键词，再找同款。请遮住订单和个人信息。
          </p>
        )}
        {sample && <p>只把以下反馈和改进建议交给豆包。发送前可展开核对原文。</p>}
        {!direct && (
          <label className="field">
            {direction ? '首批预算和现有货源（可选）' : '补充要求（可选）'}
            <input
              value={extra}
              maxLength={380}
              placeholder={
                direction ? '例如，首批 1 万元，家里有五金厂，只做小件' : '例如，售价 20–40 美元，不带电'
              }
              onChange={(e) => E(e.target.value)}
            />
          </label>
        )}
        {!sample && (
          <label className="field">
            数据来源
            <select
              value={svc}
              onChange={(e) => {
                V(e.target.value)
                Z('')
                Done(false)
              }}
            >
              {direction && <option value="skill">电商选品 · 优先使用已安装技能</option>}
              <option value="free">豆包联网搜索 · 查公开原页</option>
              {!photo && !direction && action !== 'sourcing' && (
                <>
                  {['market', 'rivals'].includes(action) && (
                    <option value="xydc">西柚洞察 · 公测有免费额度，需连接</option>
                  )}
                  <option value="seller">卖家精灵 · 预估月销与竞品</option>
                  <option value="fusion">卖家精灵融合版 · 跨平台对照</option>
                  <option value="sorftime">Sorftime · 需先连接</option>
                </>
              )}
              {enterprise &&
                ['market', 'rivals'].includes(action) &&
                (sellerEdition ? (
                  <option value="sellerDirect">卖家精灵企业直查 · 单次请求</option>
                ) : (
                  <option value="direct">Sorftime 企业直查 · 1 次请求</option>
                ))}
            </select>
          </label>
        )}
        {!sample && svc !== 'free' && svc !== 'skill' && (
          <p className="warn">
            {direct
              ? sellerEdition
                ? x.asin
                  ? '本次只查该 ASIN。查同类请用当地品类词。'
                  : '按当地语言关键词查询一页，直接载入竞品。'
                : '只提交站点和查询词，直接读取商品。'
              : svc === 'xydc'
                ? '需要先登录授权，仅使用赠送额度，要求最多 15 积分。连接或额度不可用时改为公开核对。'
                : svc === 'seller'
                  ? '请先连接橙色 S「卖家精灵」。本次最多查询两次，父体销量为估算。'
                  : '只查已连接的市场数据，最多 2 次查询。'}
            可能消耗服务额度。
            {shop[svc] && (
              <button className="link" onClick={() => openLink(shop[svc]).catch((e) => Z(e.message))}>
                {svc === 'xydc' ? '查看豆包接入教程' : '查看服务'}
                <ArrowUpRight />
              </button>
            )}
          </p>
        )}
        {svc === 'skill' && (
          <button className="link" onClick={() => openLink(shop.skill).catch((e) => Z(e.message))}>
            查看「电商选品」技能
            <ExternalLink />
          </button>
        )}
        {!direct && (
          <>
            <small>
              {sample
                ? '清单会留在豆包会话中。'
                : action === 'sourcing'
                  ? '生成货源对照表和询价草稿，不联系供应商。'
                  : direction
                    ? '先选出三个品类，再逐个调研。没有安装技能时，豆包可以按你的条件查公开资料。'
                    : '豆包会话会展示对比表。支持读取报告时自动带回竞品，否则请在会话打开交互页。'}
            </small>
            <details open={details} onToggle={(e) => U(e.currentTarget.open)}>
              <summary>查看发给豆包的内容</summary>
              <textarea readOnly value={message} rows={6} onFocus={(e) => e.target.select()} />
            </details>
          </>
        )}
        {(status || invalid || (input && inputError)) && (
          <p role="status" className="accent">
            {inputError || invalid || status}
          </p>
        )}
      </div>
      <footer>
        {direction && done ? (
          <button className="primary" onClick={() => imp(x)}>
            <ClipboardPaste />
            粘贴候选方向
          </button>
        ) : (
          <>
            {!manual && !direct && (
              <button disabled={busy || !!inputError} onClick={() => proceed(true)}>
                <Copy />
                复制任务
              </button>
            )}
            <button
              className="primary"
              disabled={busy || !!invalid || !!inputError}
              onClick={() => proceed()}
            >
              <Send />
              {busy
                ? '处理中…'
                : direct
                  ? '确认查询一次'
                  : manual
                    ? '复制到豆包使用'
                    : photo
                      ? '去豆包添加图片'
                      : '发送给豆包'}
            </button>
          </>
        )}
      </footer>
    </Panel>
  )
}
function Import({ x }) {
  const { close, site, view, write, L, list, nav, tip } = useDesk()
  const [raw, R] = state(''),
    [obj, O] = state(null),
    [err, Z] = state(''),
    [name, Y] = state(x?.query || ''),
    [s, S] = state(x?.site || site),
    [file, F] = state(''),
    [busy, B] = state(false)
  function load(text, filename = '') {
    R(text.length > 75000 ? '' : text)
    F(filename)
    Z('')
    O(null)
    if (!text.trim()) return
    try {
      const a = intake(text, s)
      O(a)
      const d = a.data
      if (d) {
        Y(
          (['选品方向', '商品图片'].includes(x?.query) ? '' : x?.query) ||
            d.query ||
            filename.replace(/\.\w+$/, '') ||
            d.products[0]?.title?.slice(0, 40) ||
            d.keywords[0]?.word ||
            '竞品调研',
        )
        S(d.site || x?.site || site)
      }
    } catch (e) {
      Z(e.message)
    }
  }
  async function fromFile(file) {
    if (!file) return
    B(true)
    O(null)
    Z('')
    try {
      if (file.size > 20 * 1024 * 1024) throw Error('请先拆分为 20 MB 以内的文件。')
      let text
      if (/\.xlsx$/i.test(file.name)) {
        const rows = await readXlsxFile(file)
        text = toCSV(
          rows.map((row) => row.map((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v))),
        )
      } else {
        let b = await file.arrayBuffer()
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(b)
        } catch {
          text = new TextDecoder('gb18030').decode(b)
        }
      }
      load(text, file.name)
    } catch (e) {
      Z('无法读取文件，请确认文件格式，或从表格复制带列名的数据。')
    } finally {
      B(false)
    }
  }
  function commit() {
    if (!obj) return
    if (obj.archive || obj.ideas) {
      const next =
        obj.archive || obj.ideas.map((d) => record({ ...d, site: s, pinned: true, phase: '待调研' }))
      L((a) => [...next, ...a])
      nav('compare')
      tip('已添加 ' + next.length + ' 份，原有记录保留。')
      return
    }
    if (!name.trim()) return Z('给这份调研起一个名字。')
    try {
      checkText(name)
    } catch (e) {
      return Z(e.message)
    }
    const same =
      x &&
      x.site === s &&
      x.query === name.trim() &&
      !x.products.length &&
      !x.painPoints.length &&
      !x.keywords.length &&
      x.query !== '选品方向'
    const d = obj.data
    view(
      record({
        ...(same ? x : {}),
        request: undefined,
        ...d,
        site: s,
        query: name.trim(),
        source: d.source || file || '粘贴数据',
        phase: '待核价',
      }),
      d.products.length ? 0 : 2,
    )
  }
  const d = obj?.data
  return (
    <Panel title="导入数据" close={close}>
      <div className="body stack">
        <label className="upload">
          <Upload />
          <span>
            {busy ? '读取中…' : file || '选择表格或项目文件'}
            <small>Excel 首张表、CSV、TSV、JSON</small>
          </span>
          <input
            aria-label="选择文件"
            type="file"
            accept=".xlsx,.csv,.tsv,.txt,.json"
            onChange={(e) => {
              fromFile(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
        <label className="field">
          或粘贴豆包结果 / 表格数据
          <textarea
            rows={4}
            aria-label="粘贴数据"
            value={raw}
            maxLength={5000000}
            onChange={(e) => load(e.target.value)}
            placeholder={'也可粘贴带标题的表格或 JSON。\\nASIN、品牌、价格、月销量、评分、评论数…'.replace(
              '\\n',
              '\n',
            )}
          />
        </label>
        {d && (
          <>
            <div className="inputline">
              <Site value={s} change={S} />
              <input value={name} aria-label="调研名称" maxLength={110} onChange={(e) => Y(e.target.value)} />
            </div>
            <div className="accent">
              {d.products.length} 款竞品 · {d.keywords.length} 个词 · {d.painPoints.length} 条买家反馈
            </div>
            {d.site && s !== d.site && (
              <small className="warn">来源站点为 {d.site}，请切回来源站点，金额不会自动换算。</small>
            )}
            <small>{freshness(d)} · 导入信息请复核原页</small>
            {d.warnings?.slice(0, 3).map((w, i) => (
              <small key={i}>{w}</small>
            ))}
          </>
        )}
        {obj?.archive && <p>恢复 {obj.archive.length} 份调研，原有记录保留。</p>}
        {obj?.ideas && (
          <div>
            <Site value={s} change={S} />
            <p>{obj.ideas.map((x) => x.query).join(' · ')}</p>
          </div>
        )}
        {err && <p className="warn">{err}</p>}
      </div>
      <footer>
        <button
          onClick={() =>
            save(
              '竞品表模板.csv',
              toCSV([['站点', 'ASIN', '标题', '品牌', '价格', '月销量', '评分', '评论数', '来源', '日期']]),
              'text/csv',
            ).catch((e) => Z(e.message))
          }
        >
          <Download />
          空白模板
        </button>
        <button className="primary" disabled={!obj || busy || !!(d?.site && d.site !== s)} onClick={commit}>
          {obj?.archive ? '恢复项目' : obj?.ideas ? '加入候选对比' : '生成报告'}
          <ArrowRight />
        </button>
      </footer>
    </Panel>
  )
}
function Detail() {
  const { r, view, nav, pin, tab, run, imp, write, update, goUrl, live } = useDesk()
  const s = useMemo(() => totals(r), [r.products, r.channel, r.source]),
    [band, G] = state(null)
  const data = !!(r.products.length + r.keywords.length + r.painPoints.length)
  const switchTab = (t, b = null) => {
    G(b)
    view(r, t)
  }
  return (
    <main className="room">
      <div className="line">
        <button className="back" onClick={() => (portable ? view(r, 1) : nav('home'))}>
          <ChevronLeft />
          {portable ? '竞品明细' : '选品调研'}
        </button>
        <div className="buttons">
          <button
            onClick={() =>
              write(r.query.slice(0, 35) + '-' + r.site + '-选品报告.md', report(r), 'text/markdown')
            }
          >
            <FileDown />
            导出报告
          </button>
          <button className={r.pinned ? 'soft' : 'primary'} onClick={() => pin(r)}>
            {r.pinned ? <Check /> : <Plus />}
            {r.pinned ? '已加入对比' : '加入对比'}
          </button>
        </div>
      </div>
      <div className="heading detailhead">
        <div>
          <h1>{r.query}</h1>
          <div className="sub wrap">
            {siteName(r.site)} · {sites[r.site][2]}
            {data && (
              <>
                {' '}
                · {origin(r)}
                {r.source && ' · ' + r.source}
                <br />
                {freshness(r)}
              </>
            )}
          </div>
        </div>
        {data && !portable && (
          <button className="outline" onClick={() => (r.store ? live(0, true, r) : run(r))}>
            <RefreshCw />
            {r.store ? '刷新报价' : r.evidence ? '豆包补查' : '重新调研'}
          </button>
        )}
      </div>
      <div className="tabs">
        {options.map((o, i) =>
          (r.store && (i === 1 || i === 2)) || (portable && i === 2) ? null : (
            <button className={tab === i ? 'on' : ''} onClick={() => switchTab(i)} key={o}>
              {r.store && i === 0 ? '官网报价' : o}
              {i === 1 && s.count > 0 && <small>{s.count}</small>}
            </button>
          ),
        )}
      </div>
      {r.request && <Pending key={r.request.filename} compact={data || tab === 3} />}
      {tab === 3 ? (
        <Profit />
      ) : !data && r.request ? null : !data ? (
        <div className="blank">
          <MessageSquareText />
          <h2>{r.phase === '待回填' ? '把豆包的结果放到这里' : '先了解市场和竞品'}</h2>
          <p>{r.note || '粘贴竞品表，或发送调研任务，让豆包查找同类产品。'}</p>
          <div className="buttons">
            <button className="primary" onClick={() => imp(r)}>
              <ClipboardPaste />
              粘贴结果
            </button>
            <button className="outline" onClick={() => run(r)}>
              {r.phase === '待回填' ? '查看调研任务' : '让豆包调研'}
            </button>
          </div>
        </div>
      ) : r.store ? (
        <Offers />
      ) : tab === 0 ? (
        <Overview s={s} switchTab={switchTab} />
      ) : tab === 1 ? (
        <Products
          s={s}
          band={band === 'low' ? null : band}
          quickStart={band === 'low'}
          clear={() => G(null)}
        />
      ) : (
        <Voices />
      )}
      <section className="memo">
        <div className="heading">
          <h2>我的决定</h2>
          <select aria-label="决定" value={r.phase} onChange={(e) => update({ phase: e.target.value })}>
            {[...new Set([...choices, r.phase])].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <textarea
          rows={2}
          aria-label="选品笔记"
          value={r.memo}
          maxLength={950}
          onChange={(e) => update({ memo: e.target.value })}
          placeholder="记下报价、顾虑和下一步要做的事…"
        />
        <p>随项目保留。离开前记得点「保存项目」。</p>
      </section>
    </main>
  )
}
function Overview({ s, switchTab }) {
  const { r, run } = useDesk(),
    bars = bins(r.products),
    seller = sellerData(r),
    publicData = !seller && !s.salesCount && s.count > 0,
    hints = r.products.filter((p) => p.purchaseHint).length,
    bs = seller || publicData ? [] : brands(r.products),
    max = Math.max(...bars.map((b) => b.count))
  return (
    <div className="stack">
      <div className="insight">
        <div>
          <b>
            <Sparkles />
            选品观察
          </b>
          <h3>{verdict(r)}</h3>
          {verdict(r).includes('值得先拆解') && (
            <button className="link" onClick={() => switchTab(1, 'low')}>
              只看这些商品
              <ChevronRight />
            </button>
          )}
        </div>
        <button className="outline" onClick={() => switchTab(3)}>
          算一件赚多少
          <ArrowRight />
        </button>
      </div>
      <div className="stats">
        {[
          ['售价中位数', money(s.medianPrice, r.site), s.priceCount + ' 款有价格'],
          ...(publicData
            ? [
                [
                  '价格区间',
                  s.priceCount ? money(s.minPrice, r.site) + ' – ' + money(s.maxPrice, r.site) : '—',
                  '按当前样本',
                ],
                ['有购买提示', hints + ' / ' + s.count, '近 30 天公开提示'],
                ['覆盖品牌', f(s.brandCount), s.asinCount + ' 款可核对 ASIN'],
              ]
            : [
                ...(seller
                  ? [
                      ['有销量的商品', s.salesCount + ' / ' + s.count, '父体预估值，不累加'],
                      ['销量周期', r.period || '待核实', '以卖家精灵返回为准'],
                    ]
                  : [
                      ['样本月销合计', f(s.totalSales), s.salesCount + ' / ' + s.count + ' 款有销量'],
                      ['前三款销量占比', pct(s.top3Share), '按有销量的样本'],
                    ]),
                [
                  seller ? '评分人数中位数' : '评论数中位数',
                  f(s.medianReviews),
                  seller
                    ? '评分人数不等于评论数'
                    : s.reviewCount
                      ? s.lowReviewCount + ' 款不足 100 条'
                      : '缺少评论数',
                ],
              ]),
        ].map(([k, v, d]) => (
          <div key={k}>
            <p>{k}</p>
            <strong className={k === '价格区间' ? 'spread' : ''}>{v}</strong>
            <small>{d}</small>
          </div>
        ))}
      </div>
      <div className="halves">
        <section className="paper">
          <div className="heading">
            <h3>哪个价位最拥挤？</h3>
            <small>{sites[r.site][2]} · 款数</small>
          </div>
          {bars.length ? (
            bars.map((b) => (
              <button className="bar" key={b.min} onClick={() => switchTab(1, b)}>
                <span>{bandLabel(b)}</span>
                <i>
                  <u style={{ width: (b.count / max) * 100 + '%' }} />
                </i>
                <b>{b.count}</b>
                <ChevronRight />
              </button>
            ))
          ) : (
            <p>缺少价格。可从商品详情核价。</p>
          )}
          <small>点击价格带看竞品，区间含左端，不含右端。</small>
        </section>
        {publicData ? (
          <section className="paper stack">
            <h3>该先看哪一款？</h3>
            <p>
              {hints
                ? '先看有近期购买提示的同规格商品，再比较价格。不同规格可能共用购买提示，不能相加。'
                : '先确认规格和件数，再挑接近目标价的商品试算。没有购买提示，无法推断是否有人购买。'}
            </p>
            <button className="link" onClick={() => switchTab(1)}>
              看 {s.count} 款竞品
              <ChevronRight />
            </button>
          </section>
        ) : seller ? (
          <section className="paper stack">
            <h3>销量怎么读？</h3>
            <p>
              卖家精灵提供父体预估月销量。同款的颜色、尺寸等可能共用一个数值，不能相加，也不能当成店铺实际订单量。
            </p>
            <button className="link" onClick={() => switchTab(1)}>
              查看单款预估月销
              <ChevronRight />
            </button>
          </section>
        ) : (
          <section className="paper">
            <div className="heading">
              <h3>哪些品牌卖得多？</h3>
              <small>样本销量占比</small>
            </div>
            {bs.length ? (
              bs.slice(0, 5).map((b, i) => (
                <div className="bar rank" key={i}>
                  <span title={b.name}>{b.name}</span>
                  <i>
                    <u style={{ width: (b.share || 0) * 100 + '%' }} />
                  </i>
                  <b>{pct(b.share)}</b>
                </div>
              ))
            ) : (
              <p>暂无同时包含品牌和月销量的商品。</p>
            )}
            <small>
              仅含品牌与销量齐全的 {r.products.filter((p) => p.brand && p.sales != null).length} 款。
            </small>
          </section>
        )}
      </div>
      <div className="next">
        <button className="outline" onClick={() => switchTab(2)}>
          查看关键词与差评
          <ChevronRight />
        </button>
        <button className="outline" onClick={() => run(r, 'tiktok')}>
          验证 TikTok 机会
          <ArrowUpRight />
        </button>
      </div>
      {r.note && <p className="wrap">{r.note}</p>}
      {r.warnings?.map((x, i) => (
        <small key={i}>{x}</small>
      ))}
    </div>
  )
}
function bandLabel(b) {
  return b.max === Infinity ? f(b.min) + ' 以上' : f(b.min) + ' – ' + f(b.max)
}
function EvidenceCell({ d, asin }) {
  const { r, goUrl } = useDesk()
  const sourceData = r.observations?.filter((o) => o.asin === asin) || []
  if (!d) return null
  return (
    <details className="sourceDetail">
      <summary>
        {d.sources.map(providerLabel).join(' + ')}
        {d.notes.length ? ' · 需核对' : ''}
      </summary>
      <div>
        {sourceData.map((o, i) => (
          <small key={i}>
            {providerLabel(o.source)} · {(o.observedDate || o.checkedAt || '日期未提供').slice(0, 10)}
            {o.source === 'shelf' && (
              <button className="link" onClick={() => goUrl(shelfURL(o.asin))}>
                查看榜单
              </button>
            )}
            {o.source === 'xydc' && o.tool === 'public' && (
              <button
                className="link"
                onClick={() => goUrl(openDataPage({ site: r.site, query: o.asin, asin: o.asin }))}
              >
                查看西柚
              </button>
            )}
          </small>
        ))}
        {Object.entries({
          price: '价格',
          rating: '星级',
          ratingCount: '评分人数',
          purchaseHint: '购买提示',
        }).map(([k, n]) =>
          d.fields[k] ? (
            <small key={k}>
              {n} · {providerLabel(d.fields[k])}
            </small>
          ) : null,
        )}
        {d.notes.map((v, i) => (
          <small key={i} className="warn">
            {v}
          </small>
        ))}
      </div>
    </details>
  )
}
function Products({ s, band, clear, quickStart }) {
  const { r, goUrl, run, write, view, imp } = useDesk()
  const showRatings = !sellerData(r) && r.products.some((p) => p.ratingCount != null)
  const hasHints = r.products.some((p) => p.purchaseHint),
    hintsOnly = (hasHints || !!r.evidence) && !s.salesCount
  const dated = Object.fromEntries(
    (r.observations || []).filter((o) => o.source === 'shelf').map((o) => [o.asin, o.observedDate]),
  )
  const withEstimates = r.evidence && Object.values(r.evidence).some((d) => d.estimates.length)
  const modelUnits = (p) => r.evidence?.[p.asin]?.estimates.find((v) => v.scope === 'bsr')?.sales
  const seller = sellerData(r),
    salesLabel = seller ? '父体预估月销' : '月销量',
    reviewLabel = seller ? '评分人数' : '评论数'
  const [key, K] = state(''),
    [quick, U] = state(quickStart),
    [order, O] = state(s.salesCount ? 'sales' : 'price'),
    [limit, L] = state(20)
  const rows = r.products
    .filter(
      (p) =>
        (!quick || (p.reviews != null && p.reviews < 100 && p.sales > 0 && p.sales >= s.medianSales)) &&
        (!band || (p.price != null && p.price >= band.min && p.price < band.max)) &&
        [p.asin, p.brand, p.title].join(' ').toLowerCase().includes(key.toLowerCase()),
    )
    .sort((a, b) =>
      order === 'model'
        ? (modelUnits(b) ?? -1) - (modelUnits(a) ?? -1)
        : a[order] == null
          ? b[order] == null
            ? 0
            : 1
          : b[order] == null
            ? -1
            : (order === 'price' || order === 'reviews' ? 1 : -1) * (a[order] - b[order]),
    )
  const exportRows = () =>
    write(
      r.query.slice(0, 32) + '-竞品.csv',
      toCSV([
        [
          '站点',
          'ASIN',
          '标题',
          '品牌',
          '价格',
          salesLabel,
          '近30天购买提示',
          '评分',
          reviewLabel,
          ...(showRatings ? ['公开评分人数'] : []),
          '商品链接',
          '来源',
          '统计日',
          '查询时间',
          '销量周期',
          ...(r.evidence ? ['预估与范围', '报价来源', '购买提示来源', '核对事项'] : []),
        ],
        ...rows.map((p) => [
          r.site,
          p.asin,
          p.title,
          p.brand,
          p.price,
          p.sales,
          p.purchaseHint,
          p.rating,
          p.reviews,
          ...(showRatings ? [p.ratingCount] : []),
          p.asin ? link(r.site, p.asin) : p.url,
          r.source,
          r.date,
          r.queriedAt,
          r.period,
          ...(r.evidence
            ? [
                r.evidence[p.asin]?.estimates.map(estimateText).join(' / '),
                providerLabel(r.evidence[p.asin]?.fields.price),
                providerLabel(r.evidence[p.asin]?.fields.purchaseHint),
                r.evidence[p.asin]?.notes.join(' / '),
              ]
            : []),
        ]),
      ]),
      'text/csv',
    )
  const usePrice = (p) =>
    view(
      {
        ...r,
        priced: [p.brand, p.title, p.asin].filter(Boolean).join(' · '),
        plan: { ...r.plan, price: String(p.price) },
      },
      3,
    )
  return (
    <div className="stack">
      <div className="filters">
        <input placeholder="筛选品牌、ASIN 或品名" value={key} onChange={(e) => K(e.target.value)} />
        <select aria-label="竞品排序" value={order} onChange={(e) => O(e.target.value)}>
          {Object.entries({
            ...(s.salesCount ? { sales: '月销从高到低' } : {}),
            ...(r.products.some((p) => modelUnits(p) > 0) ? { model: '榜单月销估算从高到低' } : {}),
            price: '价格从低到高',
            ...(s.reviewCount ? { reviews: seller ? '评分人数从少到多' : '评论从少到多' } : {}),
            rating: '评分从高到低',
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {!seller && !!s.salesCount && !!s.reviewCount && (
          <button className={quick ? 'soft' : 'outline'} aria-pressed={quick} onClick={() => U(!quick)}>
            <Filter />
            低评高销
          </button>
        )}
        <button disabled={!rows.length} onClick={exportRows}>
          <Download />
          导出 {rows.length} 款
        </button>
      </div>
      {seller && (
        <small>
          卖家精灵 · {r.period || '周期待核实'} ·
          月销为父体估算，不同规格可能共用同一销量。评分人数与文字评论数不同。
        </small>
      )}
      {band && (
        <button className="soft" onClick={clear}>
          {bandLabel(band)} {sites[r.site][2]}
          <X />
        </button>
      )}
      {r.evidence && (
        <div className="evidenceNote">
          <span>已按站点和 ASIN 合并 {s.count} 款 · 展开商品下方来源可核对各项数据</span>
          {withEstimates && (
            <span>
              {Object.keys(dated).length
                ? 'ParseShelf 根据畅销排名估算月销，不能当作店铺订单。'
                : '代表款、父体与单款分开看，预估销量不可相加。'}
            </span>
          )}
          {r.warnings.map((w, k) => (
            <small key={k}>{w}</small>
          ))}
        </div>
      )}
      {hasHints && <small>近 30 天购买提示按来源原样展示，属于区间或门槛，不参与销量合计。</small>}
      {quick && <small>评论数不足 100 条，且月销量大于零、不低于本组中位数 {f(s.medianSales)}。</small>}
      {rows.length ? (
        <>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    '商品 / ASIN',
                    '价格',
                    ...(!hasHints && withEstimates ? [] : [hintsOnly ? '近30天购买提示' : salesLabel]),
                    ...(withEstimates ? ['销量预估 · 单独看'] : []),
                    '评分',
                    ...(showRatings ? ['评分人数'] : []),
                    ...(s.reviewCount ? [reviewLabel] : []),
                    '进一步看',
                  ].map((m) => (
                    <th key={m}>{m}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((p, i) => (
                  <tr key={i}>
                    <td>
                      <b title={p.title}>{[p.brand, p.title].filter(Boolean).join(' · ') || '未标注品牌'}</b>
                      {p.asin ? (
                        <button className="link" onClick={() => goUrl(link(r.site, p.asin))}>
                          {p.asin}
                          <ExternalLink />
                        </button>
                      ) : (
                        <small>{p.variant}</small>
                      )}
                      <EvidenceCell asin={p.asin} d={r.evidence?.[p.asin]} />
                    </td>
                    <td>
                      {money(p.price, r.site)}
                      {r.evidence?.[p.asin]?.fields.price && (
                        <small className="priceOrigin">
                          {providerLabel(r.evidence[p.asin].fields.price)}
                          {r.evidence[p.asin].fields.price === 'shelf' && (
                            <>
                              <br />
                              {dated[p.asin]}
                            </>
                          )}
                        </small>
                      )}
                    </td>
                    {(hasHints || !withEstimates) && (
                      <td>
                        {hintsOnly ? p.purchaseHint || '—' : f(p.sales)}
                        {!hintsOnly && p.purchaseHint && <small> · 购买提示 {p.purchaseHint}</small>}
                      </td>
                    )}
                    {withEstimates && (
                      <td className="estimates">
                        {r.evidence[p.asin]?.estimates.length
                          ? r.evidence[p.asin].estimates.map((v, j) =>
                              v.scope === 'bsr' ? (
                                <div key={j}>
                                  <b>约 {f(v.sales)} 件/月</b>
                                  <small>榜单估算 · {dated[p.asin]}</small>
                                </div>
                              ) : (
                                <small key={j}>{estimateText(v)}</small>
                              ),
                            )
                          : '—'}
                      </td>
                    )}
                    <td>{f(p.rating)}</td>
                    {showRatings && <td>{f(p.ratingCount)}</td>}
                    {!!s.reviewCount && <td>{f(p.reviews)}</td>}
                    <td>
                      <div className="buttons">
                        {p.price > 0 && (
                          <button className="soft" onClick={() => usePrice(p)}>
                            按此价试算
                          </button>
                        )}
                        {!portable && (p.asin || p.title) && (
                          <button
                            onClick={() =>
                              run(
                                record({
                                  query: p.asin || p.title.slice(0, 106),
                                  asin: p.asin,
                                  site: r.site,
                                }),
                                'rivals',
                              )
                            }
                          >
                            查竞品
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {limit < rows.length && (
            <button className="outline" onClick={() => L(limit + 40)}>
              查看更多 · 还剩 {rows.length - limit} 款
            </button>
          )}
        </>
      ) : (
        <div className="blank">
          <h3>{r.products.length ? '没有符合条件的竞品' : '还没有商品明细'}</h3>
          {r.products.length ? (
            <button
              className="outline"
              onClick={() => {
                U(false)
                K('')
                clear()
              }}
            >
              重置筛选
            </button>
          ) : (
            <button className="outline" onClick={() => imp(r)}>
              导入竞品表
            </button>
          )}
        </div>
      )}
    </div>
  )
}
function Voices() {
  const { r, run } = useDesk()
  return (
    <div className="halves voices">
      <section className="paper">
        <div className="heading">
          <h3>买家在搜什么</h3>
          <small>月搜索量</small>
        </div>
        {r.keywords.length ? (
          r.keywords.map((k, i) => (
            <button
              className="word"
              key={i}
              onClick={() => run(record({ query: k.word, site: r.site }), 'market')}
            >
              <b>{k.word}</b>
              <span>{f(k.volume)}</span>
              <ArrowUpRight />
            </button>
          ))
        ) : (
          <p>还没有关键词数据。</p>
        )}
        <small>选择一个词，继续查同站点的竞品。「—」表示没有可核对的数字。</small>
        <button
          className="outline"
          onClick={() => run(r, 'market', { extraText: '优先找本地场景词、购买意图和可证实的月搜索量。' })}
        >
          补充关键词
          <ArrowRight />
        </button>
      </section>
      <section className="paper">
        <div className="heading">
          <h3>差评里怎么改产品</h3>
          <small>提及次数</small>
        </div>
        {r.painPoints.length ? (
          r.painPoints.map((k, i) => (
            <div key={i} className="issue">
              <div className="line">
                <b>{k.issue}</b>
                <b>{f(k.count)}</b>
              </div>
              {k.evidence?.length ? (
                <details>
                  <summary>查看 {k.evidence.length} 条原文摘录</summary>
                  {k.evidence.map((v, i) => (
                    <p key={i}>{v}</p>
                  ))}
                </details>
              ) : (
                <small>未附原文，待核实</small>
              )}
              <p>{k.action || '先核对原评论、变体和规格。'}</p>
            </div>
          ))
        ) : (
          <p>还没有评论样本。按 ASIN 查差评，或在导入时加入痛点表。</p>
        )}
        {!!r.painPoints.length && (
          <button className="soft" onClick={() => run(r, 'sample')}>
            生成打样清单
            <ArrowRight />
          </button>
        )}
        <button className="outline" onClick={() => run(r, 'reviews')}>
          让豆包分析差评
          <ArrowRight />
        </button>
      </section>
    </div>
  )
}
function Profit() {
  const { r, update, run, tip } = useDesk()
  const m = r.site,
    p = r.plan,
    c = calc(p),
    median = summarize(r.products).medianPrice,
    unit = sites[m][2]
  const [working, Working] = state(false),
    [failure, Fail] = state('')
  const latest = useRef(r)
  latest.current = r
  const running = useRef(0)
  useEffect(
    () => () => {
      running.current++
    },
    [m],
  )
  const set = (k, x) => {
    if (k === 'fx') {
      running.current++
      Working(false)
      Fail('')
    }
    update({
      plan: { ...p, [k]: x },
      ...(k === 'fx' ? { fxDay: '' } : {}),
      ...(k === 'price' ? { priced: '' } : {}),
    })
  }
  const refresh = async () => {
    const ticket = ++running.current
    Working(true)
    Fail('')
    try {
      const { rate, date } = await rateFor(m)
      const current = latest.current
      if (ticket === running.current && current.id === r.id && current.site === m)
        update({ plan: { ...current.plan, fx: String(rate) }, fxDay: date }, current)
    } catch {
      if (ticket === running.current)
        Fail('暂时取不到最新参考汇率，原值已保留。可填写收款渠道的实际结算汇率。')
    } finally {
      if (ticket === running.current) Working(false)
    }
  }
  return (
    <div className="stack">
      <div className="heading choices">
        <div>
          <button className="link" disabled={working} onClick={refresh}>
            <RefreshCw />
            {working ? '查询中…' : '更新参考汇率'}
          </button>
          {median > 0 && (
            <button onClick={() => set('price', median.toFixed(2))}>用中位价 {money(median, m)}</button>
          )}
        </div>
        <button
          onClick={() => {
            running.current++
            Working(false)
            Fail('')
            update({ plan: {}, example: false, fxDay: '', priced: '' })
          }}
        >
          清空试算
        </button>
      </div>
      {r.priced && <small>试算规格 · {r.priced}</small>}
      {r.fxDay && (
        <small>
          Frankfurter · {r.fxDay} 参考汇率 · 1 {unit} ≈ {p.fx} 人民币。可按实际结算汇率修改。
        </small>
      )}
      {failure && <small className="warn">{failure}</small>}
      {r.example && (
        <small className="warn">
          含示例成本和假设汇率。请逐项换成真实报价后再做进货决定。
          <button className="link" onClick={() => update({ example: false })}>
            已全部核实
          </button>
        </small>
      )}
      <div className="profit">
        <div>
          <div className="formgrid">
            {Object.entries(currencyPlan).map(([k, label]) => (
              <label key={k} className="field">
                {label}
                <span className="number">
                  <input
                    aria-label={label}
                    inputMode="decimal"
                    value={p[k] ?? ''}
                    placeholder={k === 'extra' ? '0' : k === 'goal' ? '15' : '填写'}
                    maxLength={12}
                    onChange={(e) => set(k, e.target.value)}
                  />
                  <small>
                    {['price', 'fba'].includes(k)
                      ? unit
                      : ['fee', 'ads', 'returns', 'goal'].includes(k)
                        ? '%'
                        : k === 'fx'
                          ? '¥ / ' + unit
                          : '¥'}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <small>
            全部按每件填写，售价扣除代收税。佣金、广告与退货预留均按售价计。其他费用可计入包装、关税和仓储。
          </small>
        </div>
        <section className="result">
          <p>每卖一件，预计剩下</p>
          <h1>{money(c.contribution)}</h1>
          {c.rate == null ? (
            <p>{c.error || '还需填写' + c.missing.join('、') + '。没有的成本填 0。'}</p>
          ) : (
            <>
              <strong>
                {c.meets ? '达到' : '低于'}目标 · 贡献率 {pct(c.rate)}
              </strong>
              <div className="line">
                达标采购上限<b>{c.maxCost < 0 ? '无法达标' : money(c.maxCost)}</b>
              </div>
              <div className="line">
                广告保本占比<b>{c.maxAds < 0 ? '投放前已亏损' : pct(c.maxAds)}</b>
              </div>
              <div className="line">
                降价 10% 后<b>{money(c.stress)}</b>
              </div>
              <small>贡献额未扣固定开支。降价情景假设每件固定费用与各费率不变。</small>
            </>
          )}
          {!portable && (
            <button
              className="outline"
              onClick={() => {
                if (!r.query.trim() || r.query === '我的产品') return tip('请先填写要找货源的商品名称')
                run(r, 'sourcing', {
                  extraText:
                    c.maxCost >= 0 ? '目标采购价不高于人民币 ' + c.maxCost.toFixed(2) + ' 元/件。' : '',
                })
              }}
            >
              找 1688 货源
              <ArrowUpRight />
            </button>
          )}
        </section>
      </div>
      {r.products.filter((v) => v.price > 0).length > 1 && (
        <section className="paper stack">
          <div className="heading">
            <h3>同一套成本，跟哪款定价？</h3>
          </div>
          <small>用你的成本和费率，逐款试算跟价后的单件贡献。仅对比有售价的商品，不代表竞品实际利润。</small>
          <div className="scroll">
            <table aria-label="同成本跟价试算">
              <thead>
                <tr>
                  {['参照商品', '售价', '单件贡献', '贡献率', '降价 10% 后', '达标采购上限'].map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.products
                  .filter((v) => v.price > 0)
                  .sort((a, b) => a.price - b.price)
                  .slice(0, 100)
                  .map((v, i) => {
                    const alt = calc({ ...p, price: String(v.price) })
                    return (
                      <tr key={v.asin || i}>
                        <td>
                          <b title={v.title}>{[v.brand, v.title].filter(Boolean).join(' · ') || v.asin}</b>
                          <small>{v.asin}</small>
                        </td>
                        <td>
                          <button
                            className="link"
                            onClick={() =>
                              update({
                                priced: [v.brand, v.title, v.asin].filter(Boolean).join(' · '),
                                plan: { ...p, price: String(v.price) },
                              })
                            }
                          >
                            {money(v.price, m)}
                          </button>
                        </td>
                        <td>{money(alt.contribution)}</td>
                        <td>{pct(alt.rate)}</td>
                        <td>{money(alt.stress)}</td>
                        <td>{alt.maxCost < 0 ? '无法达标' : money(alt.maxCost)}</td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <details>
        <summary>计算方式</summary>
        <p>
          单件贡献额 = 售价 × 汇率 ×（1 − 佣金率 − 广告占比 − 退货预留率）− 采购 − 头程 − 履约费 × 汇率 −
          其他费用。除以人民币销售额得贡献率。采购上限在当前成本基础上加回超出目标的贡献额。广告保本占比是贡献率加回当前广告占比。
        </p>
      </details>
    </div>
  )
}
function Compare() {
  const { list, pins, view, pin, nav, update, live, write } = useDesk()
  const cols = ['方向', '售价中位数', '样本月销', '前三款占比', '单件贡献', '贡献率', '决定']
  const metrics = (d) => {
    const s = totals(d),
      c = calc(d.plan)
    return [
      money(s.medianPrice, d.site),
      f(s.totalSales),
      pct(s.top3Share),
      money(c.contribution),
      pct(c.rate),
    ]
  }
  const saveList = () =>
    write(
      '选品对比.csv',
      toCSV([
        [
          ...cols,
          '站点',
          '统计日',
          '查询时间',
          '数据类型',
          '试算规格',
          '参考汇率日期',
          '样本数',
          '有销量的款数',
          '备注',
          '来源',
          '案例',
          '演示成本',
        ],
        ...pins.map((d) => [
          d.query,
          ...metrics(d),
          d.phase,
          d.site,
          d.date,
          d.queriedAt,
          origin(d),
          d.priced,
          d.fxDay,
          d.products.length,
          summarize(d.products).salesCount,
          d.memo,
          d.source,
          d.caseNo != null ? '是' : '否',
          d.example ? '是' : '否',
        ]),
      ]),
      'text/csv',
    )
  return (
    <main className="room stack">
      <div className="heading">
        <h1>候选对比</h1>
        <button className="outline" disabled={!pins.length} onClick={saveList}>
          <Download />
          导出对比
        </button>
      </div>
      {pins.length ? (
        <>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {cols.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {pins.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <button className="link" onClick={() => view(d)}>
                        {d.query}
                      </button>
                      <small>
                        {d.site} · {d.caseNo != null ? '案例 · ' : ''}
                        {d.products.length} 款{d.example ? ' · 示例成本' : ''}
                      </small>
                    </td>
                    {metrics(d).map((v, i) => (
                      <td key={i}>
                        {i === 3 && v === '—' ? (
                          <button className="link" onClick={() => view(d, 3)}>
                            去试算
                          </button>
                        ) : (
                          v
                        )}
                      </td>
                    ))}
                    <td>
                      <select
                        aria-label={'决定 ' + d.query}
                        value={d.phase}
                        onChange={(e) => update({ phase: e.target.value }, d)}
                      >
                        {[...new Set([...choices, d.phase])].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button aria-label={'移出 ' + d.query} onClick={() => pin(d)}>
                        <X />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            卖家精灵的父体销量不相加。其他样本只合计有值的商品。先核对站点、日期与样本范围，避免将不同口径直接排序。
          </small>
        </>
      ) : (
        <div className="blank">
          <GitCompareArrows />
          <h2>把想比较的产品放在一起</h2>
          <p>打开报告，点「加入对比」，就能并排看价格、竞争和单件贡献。</p>
          <div className="buttons">
            <button className="primary" onClick={() => nav('home')}>
              去找产品
            </button>
            <button className="outline" onClick={() => live()}>
              查官网价格
            </button>
          </div>
        </div>
      )}
      {!!list.length && (
        <section className="paper">
          <div className="heading">
            <h2>全部调研</h2>
            <button onClick={() => nav('home')}>
              <Plus />
              新调研
            </button>
          </div>
          {list.map((d) => (
            <div key={d.id} className="record">
              <button className="grow" onClick={() => view(d)}>
                <b>{d.query}</b>
                <small>
                  {siteName(d.site)} · {d.caseNo != null ? '历史案例 · ' : ''}
                  {d.phase}
                </small>
              </button>
              <button className={d.pinned ? 'soft' : 'outline'} onClick={() => pin(d)}>
                {d.pinned ? <Check /> : <Plus />}
                {d.pinned ? '已加入' : '对比'}
              </button>
              <button aria-label={'打开 ' + d.query} onClick={() => view(d)}>
                <ChevronRight />
              </button>
            </div>
          ))}
        </section>
      )}
    </main>
  )
}
createRoot(root).render(<App />)

function LiveSearch({ initial, auto, prior }) {
  const { site, close, view, run } = useDesk()
  const [store, Store] = state(shops.find((s) => s.host === initial) || shops[0])
  const [term, Term] = state(prior?.term || store.term),
    [market, Market] = state(prior?.site || site)
  const [error, Err] = state(''),
    [busy, Busy] = state(false),
    active = useRef()
  async function lookup() {
    if (busy) return
    const req = new AbortController()
    active.current = req
    Busy(true)
    Err('')
    try {
      const result = await queryShop({ host: store.host, query: term, site: market, signal: req.signal })
      if (req.signal.aborted) return
      const label =
        store.name + ' · ' + (result.query === store.term ? store.category : result.query.slice(0, 83))
      const previous =
        prior?.store === store.host && prior.site === market && prior.term === result.query ? prior : null
      view(
        record({
          ...result,
          store: store.host,
          term: result.query,
          query: label,
          phase: '待核价',
          ...(previous
            ? {
                id: previous.id,
                memo: previous.memo,
                pinned: previous.pinned,
                phase: previous.phase,
                plan: previous.plan,
                fxDay: previous.fxDay,
                example: previous.example,
                priced: previous.priced,
                warnings: previous.plan.price
                  ? ['报价已更新，试算仍使用上次填写的售价，按新价试算可替换。']
                  : [],
              }
            : {}),
        }),
      )
    } catch (e) {
      if (!req.signal.aborted) Err(e.message)
    } finally {
      if (!req.signal.aborted) Busy(false)
    }
  }
  useEffect(() => {
    if (auto) lookup()
    return () => active.current?.abort()
  }, [])
  return (
    <Panel title="查品牌官网现价" close={close}>
      <div className="body stack">
        <div className="line">
          <Site
            value={market}
            disabled={busy}
            change={(value) => {
              Market(value)
              Err('')
            }}
          />
          <small>按所选地区的币种查询</small>
        </div>
        <label className="field">
          品牌店
          <select
            disabled={busy}
            value={store.host}
            onChange={(e) => {
              const s = shops.find((s) => s.host === e.target.value)
              Store(s)
              Term(s.term)
              Err('')
            }}
          >
            {shops.map((s) => (
              <option key={s.host} value={s.host}>
                {s.name} · {s.category}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          店内搜索词
          <input
            disabled={busy}
            value={term}
            maxLength={110}
            placeholder={store.term}
            onChange={(e) => Term(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) lookup()
            }}
          />
        </label>
        <small>只向 {store.host} 提交搜索词和地区。每款展示一个可售规格，实际结账价可能不同。</small>
        {busy && (
          <p role="status" className="accent">
            正在查询 {store.name} 的在售商品…
          </p>
        )}
        {error && (
          <p role="alert" className="warn">
            {error}
            {prior ? ' 原来的记录已保留。' : ''}
          </p>
        )}
      </div>
      <footer>
        {error && (
          <button onClick={() => run(record({ query: term || store.term, site: market }), 'market')}>
            改查 Amazon
          </button>
        )}
        <button className="primary" disabled={busy || !term.trim()} onClick={lookup}>
          <RefreshCw />
          {error ? '重新查询' : '查询官网'}
        </button>
      </footer>
    </Panel>
  )
}
function Offers() {
  const { r, view, goUrl, run, live } = useDesk()
  const store = shops.find((s) => s.host === r.store)
  const prices = r.products.map((p) => p.price).filter((p) => p > 0)
  function trusted(url) {
    try {
      const u = new URL(url)
      return (
        !!store &&
        u.protocol === 'https:' &&
        !u.username &&
        !u.password &&
        !u.port &&
        u.hostname.replace(/^www\./, '') === store.host.replace(/^www\./, '') &&
        /^\/products\/[\w-]+\/?$/.test(u.pathname)
      )
    } catch {
      return false
    }
  }
  return (
    <div className="stack">
      <div className="insight">
        <div>
          <b>
            <ShoppingBag />
            {r.products.length} 款 · {r.term}
          </b>
          <h3>
            {prices.length
              ? money(Math.min(...prices), r.site) +
                (Math.min(...prices) === Math.max(...prices)
                  ? ''
                  : ' – ' + money(Math.max(...prices), r.site))
              : '无有效价格'}
          </h3>
          <small>品牌独立站抽样，无法代表 Amazon 售价或销量。</small>
        </div>
        <button className="outline" onClick={() => run({ ...r, query: r.term || r.query }, 'market')}>
          查 Amazon 同类
          <ArrowRight />
        </button>
      </div>
      {r.warnings.map((w, i) => (
        <p className="warn" key={i}>
          {w}
        </p>
      ))}
      <section className="paper">
        <div className="heading">
          <h3>商品与规格</h3>
          <button className="link" onClick={() => live(0, false, r)}>
            换店或搜索词
            <ChevronRight />
          </button>
        </div>
        {r.products.map((p, i) => (
          <div className="offer" key={i}>
            <div className="wrap">
              <b>{p.title}</b>
              <small>{p.variant}</small>
              {trusted(p.url) && (
                <button className="link" onClick={() => goUrl(p.url)}>
                  查看原款
                  <ExternalLink />
                </button>
              )}
            </div>
            <strong>{money(p.price, r.site)}</strong>
            <div className="buttons">
              <button
                className="soft"
                disabled={!(p.price > 0)}
                onClick={() =>
                  view(
                    {
                      ...r,
                      plan: { ...r.plan, price: String(p.price) },
                      priced: p.title + ' · ' + p.variant,
                      warnings: r.warnings.filter((w) => !w.startsWith('报价已更新')),
                    },
                    3,
                  )
                }
              >
                按此价试算
              </button>
              <button
                onClick={() =>
                  run(record({ site: r.site, query: p.title.slice(0, 99) }), 'rivals', {
                    extraText: '对照规格 ' + (p.variant || '待确认') + '。只查 Amazon 原页，排除配件。',
                  })
                }
              >
                查竞品
              </button>
            </div>
          </div>
        ))}
        <small>{r.note}</small>
      </section>
    </div>
  )
}

const amazonPage = (x) =>
  x.asin
    ? link(x.site, x.asin)
    : 'https://www.amazon.' + sites[x.site][1] + '/s?k=' + encodeURIComponent(x.query)
function AmazonCheck({ x }) {
  const { view } = useDesk()
  const [url, Url] = state(x.asin || ''),
    [price, Price] = state(''),
    [error, Err] = state('')
  const page = amazonPage(x),
    xyPage = openDataPage(x)
  function note() {
    try {
      const { site, asin } = target(url, x.site)
      if (!asin) throw Error('请填商品链接或 10 位 ASIN。')
      if (site !== x.site) throw Error('站点与本次查询不符，请切换到对应站点。')
      if (!/^\d{1,8}(\.\d{1,2})?$/.test(price.trim()) || Number(price) <= 0)
        throw Error('请输入大于零的售价，最多两位小数。')
      view(
        record({
          query: x.asin ? asin : x.query,
          asin,
          site,
          phase: '待核价',
          source: 'Amazon · ' + asin,
          channel: 'manual',
          queriedAt: new Date().toISOString(),
          note: '商家根据商品页手动填写，请在下单前复查卖家、规格和结账价。',
          products: [{ asin, url: link(site, asin), price: Number(price) }],
          plan: { price: String(Number(price)) },
        }),
        3,
      )
    } catch (e) {
      Err(e.message)
    }
  }
  return (
    <div className="checkAmazon">
      <button className="link" onClick={() => openLink(page).catch((e) => Err(e.message))}>
        {x.asin ? '打开 Amazon 商品页' : '去 Amazon 搜同款'}
        <ExternalLink />
      </button>
      {xyPage && (
        <button className="link" onClick={() => openLink(xyPage).catch((e) => Err(e.message))}>
          西柚公开页
          <ExternalLink />
        </button>
      )}
      <details>
        <summary>手动记下价格</summary>
        <div className="stack">
          <label className="field">
            商品链接或 ASIN
            <input
              placeholder="粘贴当前款式链接"
              aria-label="核价商品"
              value={url}
              onChange={(e) => Url(e.target.value)}
            />
          </label>
          <label className="field">
            页面售价（{sites[x.site][2]}）
            <input
              inputMode="decimal"
              value={price}
              placeholder="填写看到的价格"
              onChange={(e) => Price(e.target.value)}
            />
          </label>
          <button className="soft" onClick={note}>
            记录并试算
            <ArrowRight />
          </button>
        </div>
      </details>
      {error && <small className="warn">{error}</small>}
    </div>
  )
}

function Pending({ compact = false }) {
  const { r, view, nav, tip, L, imp, tab } = useDesk()
  const input = useRef(),
    latest = useRef(r),
    reading = useRef(false),
    activeTab = useRef(tab)
  activeTab.current = tab
  latest.current = r
  const { filename, submitted, conversationId } = r.request
  const [message, M] = state(''),
    [watching, W] = state(false),
    [retry, R] = state(0)
  function complete(text, strict) {
    const current = latest.current
    if (reading.current || current.request?.filename !== filename) return
    const { item, ideas } = completeStudy(text, current, strict)
    reading.current = true
    if (ideas) {
      const next = ideas.map((d) => record({ ...d, site: current.site, pinned: true }))
      L((a) => [...next, ...a.filter((x) => x.id !== current.id)])
      nav('compare')
    } else view(item, activeTab.current === 3 ? 3 : item.evidence || sellerData(item) ? 1 : 0)
    tip(strict ? '已读入本次报告，请核对来源和时间' : '已导入报告')
  }
  useEffect(() => {
    if (!submitted || !conversationId || (r.request.quick && !r.request.canImport)) return
    const controller = new AbortController(),
      signal = controller.signal
    let timer,
      attempts = 0
    async function poll() {
      try {
        const h = await host()
        if (signal.aborted || !canReadReport(h, conversationId)) return
        W(true)
        const text = await readReport(h, { conversationId, filename, signal })
        if (signal.aborted) return
        if (text) return complete(text, true)
        if (++attempts < 240) timer = setTimeout(poll, attempts < 12 ? 5000 : 10000)
        else {
          W(false)
          M('报告尚未生成。可稍后重新读取，不会发起新查询。')
        }
      } catch (e) {
        if (signal.aborted) return
        W(false)
        if (e.code !== 'UNSUPPORTED') M(e.message || '暂时无法读取，请查看豆包会话。')
      }
    }
    poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [filename, retry])
  if (compact)
    return message ? (
      <small role="status">
        {message}
        <button className="link" onClick={() => R((n) => n + 1)}>
          重新读取
        </button>
      </small>
    ) : watching ? (
      <small role="status">豆包正在核价，已取得的数据可先试算。</small>
    ) : r.request.supplement ? (
      <small role="status">
        {r.request.note}原有明细和试算已保留。
        {r.request.portable && '请在本次豆包会话中打开补查后的交互页。'}
      </small>
    ) : null
  async function load(file) {
    if (!file) return
    try {
      if (file.size > 20 * 1024 * 1024) throw Error('报告超过 20 MB，请拆分后通过顶部「导入」打开。')
      const text = await file.text()
      if (input.current) complete(text, false)
    } catch (e) {
      M(e.message)
    }
  }
  return (
    <section
      className="blank"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        load(e.dataTransfer.files[0])
      }}
    >
      <MessageSquareText />
      <h2>
        {watching
          ? '正在核对竞品，完成后自动显示'
          : r.request.portable
            ? '在豆包会话打开「跨境电商选品」交互页'
            : r.request.quick
              ? '去豆包看竞品对比'
              : '先在豆包会话看结果'}
      </h2>
      <p>{r.note}</p>
      {watching ? (
        <p>保留此页面即可，查询时仍可填写成本。不会自动重复查询。</p>
      ) : (
        r.request.quick && (
          <p>
            {r.request.portable
              ? '当前豆包未开放完整的报告读取权限。若会话生成交互页，打开即可对比商品、试算利润。'
              : '在原会话继续核对商品，或点「算利润」试算。'}
          </p>
        )
      )}
      {r.request.provider === 'xydc' && <p>如果还没连接西柚洞察，回到首页点「豆包查竞品」即可查公开资料。</p>}
      {r.request.provider === 'seller' && (
        <p>若提示未连接，请在豆包「插件」里连接橙色 S 的「卖家精灵」，再回到会话继续。</p>
      )}
      <input
        hidden
        type="file"
        ref={input}
        accept=".json,application/json"
        onChange={(e) => {
          load(e.target.files[0])
          e.target.value = ''
        }}
      />
      <div className="buttons">
        {conversationId && (
          <button
            className="primary"
            onClick={() => openStudy(conversationId).catch(() => tip('请在豆包的最近对话中查看本次调研。'))}
          >
            查看豆包调研
            <ArrowUpRight />
          </button>
        )}
        {['market', 'rivals'].includes(r.request.action) && (
          <>
            <button className="outline" onClick={() => openLink(amazonPage(r)).catch((e) => tip(e.message))}>
              Amazon 原页
              <ArrowUpRight />
            </button>
            {openDataPage(r) && (
              <button
                className="outline"
                onClick={() => openLink(openDataPage(r)).catch((e) => tip(e.message))}
              >
                西柚公开页
                <ArrowUpRight />
              </button>
            )}
          </>
        )}
      </div>
      <details className="reportTools">
        <summary>使用报告文件</summary>
        <p>有文件时，可以直接拖到这里，或选一份报告继续分析。</p>
        <div className="buttons">
          <button className="outline" onClick={() => input.current.click()}>
            <Upload />
            导入报告文件
          </button>
          <button className="link" onClick={() => imp(r)}>
            已有竞品表
          </button>
        </div>
      </details>
      {message && (
        <p role="alert">
          {message}
          {!watching && submitted && conversationId && (
            <button
              className="link"
              onClick={() => {
                M('')
                R((x) => x + 1)
              }}
            >
              重新读取
            </button>
          )}
        </p>
      )}
    </section>
  )
}
