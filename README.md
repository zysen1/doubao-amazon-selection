# 跨境选品工作台 · 亚马逊版

在豆包工作里输入商品词、ASIN 或 Amazon 链接，比较同款售价和预估月销，再按自己的成本算每单能留下多少钱。

| 我想怎么用 | 下载 1.2.0 安装包 | 结果在哪里 |
| --- | --- | --- |
| 第一次用，或已在豆包连接卖家精灵 | **[个人版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection.zip)** | 在豆包会话看结论。能否自动带回报告取决于豆包权限 |
| 团队已开通卖家精灵 MCP | [卖家精灵企业版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection-sellersprite.zip) | 企业环境支持直查且完成授权后，在工作台看竞品和预估月销 |
| 团队已开通 Sorftime MCP | [Sorftime 企业版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection-enterprise.zip) | 企业环境支持直查且完成授权后，在工作台看商品或竞品 |

**安装**　在豆包工作打开「工作台 → 创建 → 上传压缩包」，选择上表中的一个 ZIP，保存并应用。无需解压或安装开发工具。GitHub 的「Code → Download ZIP」是源码包，不能直接导入。

## 第一次查竞品

1. **选站点，输商品词。** 例如美国站输入 `packing cubes`，点「卖家精灵查销量」。使用 Sorftime 时点「开始调研」。想查某一款时，换成它的 ASIN 或 Amazon 商品链接。
2. **确认数据来源。** 个人版先在「插件 · 技能」找到橙色 S 的[卖家精灵](https://www.doubao.com/share-plugin/nadesifjhzavv8ic32oz73zgqljxwp0f)，按[接入指南](https://www.sellersprite.com/v3/knowledge/article/doubao-mcp-setup)授权。点「发送给豆包」，在会话中确认已选用该插件。企业版可选对应的「企业直查」，点「确认查询一次」。查询可能消耗服务额度。
3. **对比同规格商品。** 例如把 4 件套和 8 件套分开看。核对来源、统计周期、售价和销量，再打开原款复核规格。缺少销量时先留空。
4. **算采购上限。** 点「按此价试算」，填入采购价、头程、履约费和广告等成本，比较单件贡献。关闭前点「保存项目」，下次用「导入」打开项目 JSON。

没有付费数据服务也能开始。选「豆包联网搜索」查看公开商品页，或点「导入竞品表」读取 Excel 首张表、CSV、TSV 或 JSON。只有图片时选「看图找同款」，到会话草稿附图后发送。

![选品工作台首页，输入商品词或链接开始调研](./docs/home.png)

## 会话里有结果，工作台没显示怎么办？

点「查看豆包调研」或在豆包「最近对话」打开同名任务，避免重复提交扣费。只想看选品建议和对比表，可以直接看会话回复。

- **自动读报告**　看到「正在等豆包的调研报告」时，保持页面打开。豆包需确认任务已发送、返回会话编号，且开放文件列表和内容读取权限。工作台只读取本次会话中唯一匹配的有效 JSON 报告（最大 2 MB）。超时后可点「重新读取」，不会再次查询销量。
- **有附件**　下载本次会话的 JSON，拖到调研等待页，或点「导入报告文件」。原始插件数据请从顶部「导入」打开并核对站点。
- **没有附件**　可在原会话要求豆包按任务指定的文件名和字段导出 JSON。也可以直接导入服务商的竞品表。若会话提示未连接或额度不足，先核对插件授权与剩余额度。

个人版没有内置付费连接，无法直接从工作台调用卖家精灵。安装了商店插件也不能保证豆包会选用它或开放报告读取权限。查询后请检查会话中的实际工具调用和数据来源。

## 企业直查怎么开通？

团队的豆包工作环境须支持[企业自建工作台](https://open.doubao.com/document/plugin-docs-center/build/custom-workplace/develop-custom-workplace.md)调用包内声明的 MCP 服务。两个企业版各接入一家服务。请在豆包的授权页填写对应凭据，勿将密钥发到聊天、填入商品搜索框或写进源码。

- **卖家精灵企业版**　填写[卖家精灵 MCP](https://www.sellersprite.com/v3/knowledge/feature/mcp-interface-description) 密钥。选「卖家精灵企业直查」后，每次确认调用一次 `asin_list`。用站点当地语言的品类词查一页竞品，最多 12 款。用 ASIN 只查指定商品。
- **Sorftime 企业版**　填写 [Sorftime MCP](https://www.sorftime.com/zh-CN/mcp/index) 的 Account-SK，省略 `Bearer` 前缀。选「Sorftime 企业直查」后，每次确认请求一次商品搜索或详情。

直查成功后结果直接进入工作台，无需等会话报告。若当前环境不支持、账号未授权、额度不足或服务没返回可用商品，可改用已授权的会话插件或导入报表。团队希望统一安装商店插件或技能时，见[资源预装指南](./RESOURCES.md)。

## 数据怎么看？

- **销量**　卖家精灵的月销量是父体预估值，同一父体下的颜色、尺寸等变体不能重复相加。预估值与店铺后台实售订单有区别。Amazon 公开页的「过去一个月有 100+ 人购买」只能说明购买人数下限。评分人数与文字评论数也要分开看。
- **时效**　直查时发起新请求。看数据新旧时以供应商统计日期和周期为准，查询时间只代表发起请求的时间。已保存项目和导入报表是历史快照。
- **站点与报价**　支持美、英、德、日、加、法、意、西、澳九个 Amazon 站点。首页品牌卡片通过 [Shopify Storefront API](https://shopify.dev/docs/api/storefront/latest/queries/search) 查询所选市场的官网报价。选美国站后，可以点「键盘」试查 Keychron。官网价格与 Amazon 售价、到手价可能不同。刷新报价不会改写已填试算。
- **利润**　可用 [Frankfurter](https://frankfurter.dev/) 最近公布的日参考汇率，也可填写实际结算汇率。单件贡献按人民币售价扣除佣金、广告、退货预留、采购、头程、履约及其他已填费用计算。税费、仓储等成本请自行补充。
- **隐私**　调研任务发送前可查看内容。项目文件含报价、成本和笔记，请只分享给获准人员。工作台不会自动联系工厂、投放或下单。

## 开发与验证

开发者使用 Node.js 22.13 或更高版本和 Python 3，在仓库根目录运行以下命令。

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run verify
```

`npm run build` 同时生成三个安装包和单文件浏览器预览。预览支持查品牌官网与汇率，豆包会话和企业直查需在豆包工作内使用。

| 构建文件 | 对应下载文件 |
| --- | --- |
| `release/跨境选品工作台.zip` | `downloads/doubao-amazon-selection.zip` |
| `release/enterprise/跨境选品工作台-卖家精灵企业版.zip` | `downloads/doubao-amazon-selection-sellersprite.zip` |
| `release/enterprise/跨境选品工作台-Sorftime企业版.zip` | `downloads/doubao-amazon-selection-enterprise.zip` |
| `release/跨境选品工作台预览.html` | 本地浏览器预览 |

`npm run verify` 使用测试数据和模拟的豆包环境验证界面。已安装 Chrome 时可用 `CHROME_PATH` 指定可执行文件。需要联网检查官网报价时运行 `node test-live.mjs`，或用 `node verify-host.mjs --live` 在模拟环境检查官网报价和汇率。这些命令均不验证付费数据权限。

[MIT 许可证](./LICENSE) · [参考项目和第三方说明](./THIRD_PARTY_NOTICES.md) · [安装包校验值](./downloads/SHA256SUMS)
