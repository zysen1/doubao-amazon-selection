# 跨境电商选品

**[下载豆包工作安装包](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection.zip)**　1.3.2 · 首次使用只需这一个 ZIP。在豆包工作点「工作台 → 创建 → 上传压缩包」，选文件后「保存并应用」。保留压缩格式。GitHub 的「Code → Download ZIP」下载的是开发源码。

## 第一次使用

1. 选站点，输入中文品名、ASIN 或亚马逊商品链接。可以试试「旅行收纳袋 6 件套」。
2. 点 **豆包查竞品**。在豆包会话里看同规格商品、售价、近月购买提示和来源。桌面端若出现任务小窗，点开就能看进度。首页请豆包只搜一轮，先列最多 3 款，缺数据就留空。实际耗时取决于豆包及访问的页面，可能需要几分钟。默认只查公开资料，无需卖家精灵账号或密钥，能查到的内容取决于原页可访问性。
3. 在原会话继续问「哪些款不适合第一次进货？」。拿到报价后，点工作台「利润试算」，比较降价前后还剩多少钱。退出前可用「保存项目」保存工作台里的数据和笔记。

![跨境电商选品首页](./docs/home.png)

## 哪些情况需要更多选项？

| 想解决的问题 | 怎么做 |
| --- | --- |
| 只想快速核对一款商品 | 输入 ASIN 或亚马逊商品链接，直接点「Amazon 原页」或「西柚公开页」，不用等完整调研。部分 ASIN 暂无公开记录。 |
| 限定价格、尺寸或材质 | 输入商品后点「更多选项」，补一句要求。无需更换数据来源。 |
| 有自己的竞品表或图片 | 从首页「导入竞品表」打开 Excel 首张表、CSV、TSV、JSON。也可以「看图找同款」，到豆包草稿附图。 |
| 想看关键词竞品和近月购买提示 | 已在豆包授权后，到「更多选项」选西柚洞察。可参考[官方接入教程](https://platform.xydc.com/docs/mcp-access/doubao-work)。首次需添加 HTTP 连接器，并登录授权。[公测免费额度](https://platform.xydc.com/pricing)适用于 MCP，有周限额，可能调整。 |
| 有专业卖家账号 | 用[亚马逊商机探测器](https://sell.amazon.com/tools/product-opportunity-explorer)核对细分市场需求、价格和退货趋势。 |
| 需要预估月销 | 选择已授权的[卖家精灵独立版](https://www.sellersprite.com/v3/knowledge/article/doubao-mcp-setup)或 Sorftime。按服务商规则消耗额度。 |

[西柚公开页](https://www.xydc.com/opendata/search-term-analysis/US/keycron)的近月购买提示来自 Amazon 展示的购买门槛。比如 200+ 不能当作精确售出 200 件。工作台分开保存购买提示、月销量、评分人数和文字评论数。选西柚时，只让豆包按需调用已授权的[竞品或 ASIN 工具](https://platform.xydc.com/docs/billing)，最多两次。额度不足时不自动调用其他服务。

## 结果在哪里？

- **先看会话。** 一键查询优先交付会话里的表格和来源，不需要复制数据。如果没看到回复，先查豆包「最近对话」，避免重复提交。浏览器预览不能代替豆包执行调研。
- **需要在工作台继续比较。** 若豆包支持读取报告并返回会话编号，工作台只读取本次会话的指定 JSON 报告。没有这种权限时，一键查询只要求会话表格。需要附件可在「更多选项」里发起调研，生成后从「使用报告文件」导入或拖入文件。报告能否生成取决于当前豆包能力。手上已有竞品表可直接导入。
- **保护数据。** 个人版不会从工作台直接调用需密钥的数据服务。是否连接成功，以豆包里的授权和实际工具记录为准。密钥仅在官方授权页填写。导出的工作台项目不包含豆包对话全文或读取权限。

## 团队专用安装包

管理员已开通相应服务和企业自建能力后，可选择 [卖家精灵企业版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection-sellersprite.zip) 或 [Sorftime 企业版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection-enterprise.zip)。企业直查在「更多选项」里，需确认后才会发起。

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
| `release/跨境电商选品.zip` | `downloads/doubao-amazon-selection.zip` |
| `release/enterprise/跨境电商选品-卖家精灵企业版.zip` | `downloads/doubao-amazon-selection-sellersprite.zip` |
| `release/enterprise/跨境电商选品-Sorftime企业版.zip` | `downloads/doubao-amazon-selection-enterprise.zip` |
| `release/跨境电商选品预览.html` | 本地浏览器预览 |

`npm run verify` 使用测试数据和模拟的豆包环境验证界面。已安装 Chrome 时可用 `CHROME_PATH` 指定可执行文件。需要联网检查官网报价时运行 `node test-live.mjs`，或用 `node verify-host.mjs --live` 在模拟环境检查官网报价和汇率。这些命令均不验证付费数据权限。

[MIT 许可证](./LICENSE) · [参考项目和第三方说明](./THIRD_PARTY_NOTICES.md) · [安装包校验值](./downloads/SHA256SUMS)
