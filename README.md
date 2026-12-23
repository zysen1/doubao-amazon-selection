# 跨境选品工作台

在豆包工作里，从一个商品词、一张图或一条 Amazon 链接开始。查同款、读差评、算清每单可以留下多少钱，再决定是否打样。

**[下载豆包工作安装包](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection.zip)**　·　[企业版与预装](#企业接入)　·　[数据说明](#数据从哪里来)

在豆包工作打开 **工作台 → 创建 → 上传压缩包**，选择下载的 ZIP，保存并应用。保留压缩包原样。GitHub 的 Code → Download ZIP 下载的是源码，不能直接安装。使用者电脑无需安装 Node、Python 或单独运行 MCP 服务。

![选品工作台首页。上方输入商品或链接，下方可查品牌官网当前报价。](./docs/home.png)

## 第一次怎么用

| 手里有什么 | 从哪里开始 | 能得到什么 |
| --- | --- | --- |
| 先想试一下 | 美国站点「键盘」 | 直接查询 Keychron 在售规格，点「查看原款」核对，再按该价格试算 |
| 有预算和货源 | 点「还没想好卖什么」 | 让豆包给出三个可搜的方向。把回复末尾的数据块粘回工作台，加入候选对比 |
| 有一张图 | 点「看图找同款」 | 在豆包新会话草稿中附图，确认后发送。图中文字和规格需人工核实 |
| 有 Amazon 商品 | 搜品名、ASIN 或完整链接 | 在原页手动记价，或选豆包联网搜索、已授权的插件进行调研 |
| 有竞品报表 | 点「导入竞品表」 | 读取 Excel 首张表、CSV、TSV 或 JSON，筛选竞品、价格带、关键词和差评 |
| 要找工厂 | 从「算利润」或「关键词与差评」进入 | 用采购上限找同规格货源，把买家反馈转成打样验收清单 |

关闭前点 **保存项目**。下次在顶部「导入」打开项目 JSON，保留报价、决策和笔记。导出报告可供复核，CSV 可继续筛选。

### 已发送，但右边没有显示结果

先看左侧「最近对话」。如果出现了相同商品名，任务已经创建。先保存当前项目，再打开那条对话查看进度。遇到 `revision-conflict` 也可以这样恢复。无需重复点击发送，以免重复消耗插件额度。回到工作台后，用「粘贴豆包结果」继续。若没有可靠商品数据，可在同款的 Amazon 页面核价后手动录入。

## 数据从哪里来

- **品牌官网**　点击卡片时按所选地区向品牌的 [Shopify Storefront API](https://shopify.dev/docs/api/storefront/latest/queries/search) 发起新请求。支持 Keychron、West Paw、Plus-Plus、Ugmonk、Thermos、Eric Javits、Love Your Melon 和 Allbirds。每次最多八件商品，每件显示一个可售规格。按域名、地区、币种和在售状态过滤。可刷新，查询失败保留旧记录。各店销售区域有限，先选美国站试用。品牌官网标价不代表 Amazon 价格、销量或最终含税运费。
- **Amazon**　支持美国、英国、德国、日本、加拿大、法国、意大利、西班牙和澳大利亚。公开页面可能有地区限制，查询结果以可打开的商品页和获准使用的数据源为准。普通豆包会话只返回提交回执，请复制回复末尾的数据块回填。回填和导入数据都要核对来源。没有可靠销量时留空，购买人数下限不能当作确切月销量。
- **豆包工作**　沿用账号当前可用的模型和会话能力，附带找方向、比竞品、读差评、算利润与寻源四个技能。可选用商店的 [电商选品](https://www.doubao.com/share-skill/tvfuwxh9uo7x493zaiyinq39jtjduwv0)、[卖家精灵](https://www.doubao.com/share-plugin/nadesifjhzavv8ic32oz73zgqljxwp0f) 和 [卖家精灵融合版](https://www.doubao.com/share-plugin/hjbtkxa8en992ypkbq7ayi37vhlqzez3)。可在「插件 · 技能」按名称查找。安装、授权和工具调用结果以实际账号为准，使用前请核对额度。
- **汇率与利润**　点「更新参考汇率」取 [Frankfurter](https://frankfurter.dev/) 最近公布的日参考值，可改成实际结算汇率。单件贡献等于人民币售价扣除佣金、广告、退货预留、采购、头程、履约及其他已填费用。税费、仓储等需自行计入。目标贡献率默认 15%，可以修改。
- **时间**　查询时间与来源统计日分开。没有统计日时显示缺失。导入的项目是历史快照。刷新报价不自动改写已填的试算售价。

报价和笔记随项目导出，请勿公开上传。页面只在操作时请求对应服务。品牌查询发送搜索词和市场，汇率请求发送货币对。发给豆包的任务可展开预览，涉及差评时先核对脱敏结果。没有自动发询盘、投放或下单的操作。

## 这个版本验证了什么

- 在豆包工作桌面端实际导入通用包，核对四项技能、商品卡片、第二次刷新时间、官网规格带入、汇率日期和单件利润试算。豆包会话已接收公开查价任务。普通对话的结果仍需手动回填。
- 在浏览器和网络自测中，八家品牌店都返回了美国市场的可售款式。商品价格和库存以每次请求为准，代码库不附带历史榜单。
- 模拟宿主测试覆盖看图草稿、无权限、取消、企业调用和归档恢复。企业服务使用测试响应，未使用真实付费账号。商品和插件的实际可用性依赖网络、账号和服务端。

## 企业接入

**[下载 Sorftime 企业自建版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection-enterprise.zip)**

企业自建环境可按[工作台规范](https://open.doubao.com/document/plugin-docs-center/build/custom-workplace/develop-custom-workplace.md)配置 [Sorftime MCP](https://www.sorftime.com/zh-CN/mcp/index)。在宿主授权页输入凭据，勿写入源码或聊天。选「Sorftime 企业直查」并确认后，页面请求一次产品搜索或详情并直接显示结果，可能消耗服务额度。数据统计周期取决于供应商。未授权、接口变化或没有可用行时会提示原因。

默认安装包不预装外部资源。团队有已核实的商店资源编号时，见[商店资源预装指南](./RESOURCES.md)。

## 开发与验证

使用 Node.js 22.13 或更高版本和 Python 3。以下命令在仓库根目录运行。

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run verify
```

构建产物在 `release/`，有两个 ZIP 和单文件浏览器预览。预览能查询独立站和汇率，发送给豆包的任务可复制。`npm run verify` 使用测试数据验证界面和模拟宿主，不消费服务额度。已安装 Chrome 时也可通过 `CHROME_PATH` 指定可执行文件。

主动联网验证可执行 `node test-live.mjs` 测试八家美国市场官网，或 `node verify-host.mjs --live` 在模拟宿主中验证官网报价与汇率。两者不测试付费数据权限。商店变更接口或关闭某地区时，请更新 `shops.js` 和 `package.py` 中的允许域名，并重新验证。

[MIT 许可证](./LICENSE) · [参考项目和第三方说明](./THIRD_PARTY_NOTICES.md) · [安装包校验值](./downloads/SHA256SUMS)
