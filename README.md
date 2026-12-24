# 跨境电商选品

**[下载豆包工作安装包](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection.zip)**　1.4.3 · 首次使用只需这一个 ZIP。在豆包工作点「工作台 → 创建 → 上传压缩包」，选文件后「保存并应用」。保留压缩格式。GitHub 的「Code → Download ZIP」下载的是开发源码。

## 第一次使用

1. 点 **试试旅行收纳袋 → 豆包查竞品**。也可以输入自己的商品名、ASIN 或 Amazon 商品链接。标准版不预装个人连接器，默认只查公开资料，无需填写密钥。
2. 有匹配的美国站榜单记录时，直接进入 **竞品明细**。先核对套装数量、变体和统计日期，再展开商品下的来源，查看价格、评分和月销预估的出处。
3. 点任一报价的 **按此价试算**。填一套采购、物流、佣金等成本与汇率，往下看各款售价的单件贡献、降价 10% 后的结果和达标采购上限。点击另一款售价切换，成本保持不变。

![跨境电商选品首页](./docs/home.png)

## 结果在哪里？

- **直接进表**　美国站使用 [ParseShelf 公开畅销榜](https://parseshelf.com/amazon-mcp-server/)。支持部分中文品类词、英文品名和具体 ASIN。每次发起新查询，最多取 6 款，排除统计日超过 31 天的直接查询记录。榜单不覆盖所有商品。月销按排名建模估算，不能当成卖家的实售订单。库存、优惠和到手价请在 Amazon 原页复核。
- **补查**　未匹配时转交豆包核对 Amazon 和西柚洞察公开资料。已有结果还想找同规格商品，点「豆包补查」。同一站点、同一 ASIN 的记录按字段互补，价格有分歧会提示。能读取会话产物且返回会话编号时，工作台只读取该次指定的报告。保留页面即可，等待期间可先填成本。
- **会话交互页**　客户端未开放报告读取时，工作台会请豆包在会话中生成「跨境电商选品」交互页，打开即可对比和试算。能否生成取决于豆包的技能和文件能力。若只返回表格，可在原会话继续计算。会话结果无法自动写回此类客户端的原页面。回到「最近对话」查看进度，避免重复提交。
- **保存**　关闭前点「保存项目」保留已回填的数据、成本和笔记。保存的项目和交互页均为快照。再次查询可核对最新可用数据。

## 什么时候用其他数据源？

| 目的 | 操作 |
| --- | --- |
| 核价一款 | 输入 ASIN 或商品链接，点「Amazon 原页」或「西柚公开页」。公开页可能无记录或要求登录。 |
| 限定价格、尺寸或材质 | 点「更多选项」，补充要求，交给豆包逐款核对。 |
| 已有商品图或竞品表 | 「看图找同款」可在豆包草稿附图。已有 Excel、CSV、TSV 或 JSON 时，也可以从首页直接打开。 |
| 用已授权的西柚洞察补充 | 已有西柚插件可在「更多选项」里选用。如需首页直查，可单独安装[西柚直查版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection-xydc.zip)，按需勾选「同时查西柚洞察」。默认关闭。连接方式见[官方说明](https://platform.xydc.com/docs/mcp-access/doubao-work)。需客户端支持服务调用及本人授权。 |
| 用卖家精灵或 Sorftime | 到「更多选项」选已授权的服务。按各自规则消耗额度。团队直查见下文。 |
| 核对类目需求和退货趋势 | 有专业卖家账号时可用[亚马逊商机探测器](https://sell.amazon.com/tools/product-opportunity-explorer)。 |

西柚直查版使用选品工作台专属的连接器名称，避免与已有个人连接器同名。无需删除原有连接器。西柚直查先按[工具与计费规则](https://platform.xydc.com/docs/billing)核对赠送额度。程序将单次预算限制在 15 个赠送积分。无法确认套餐、周月余额不足或存在积分包时跳过，保留可用的公开结果，不自动切换到其他付费服务。连接是否可用以本人授权及实际返回为准。西柚的近月购买提示如 200+ 只代表门槛。代表款月销预估须有明确对应的 ASIN 和周期才单独列出。

## 团队专用安装包

管理员已开通相应服务和企业自建能力后，可选择 [卖家精灵企业版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection-sellersprite.zip) 或 [Sorftime 企业版](https://github.com/zysen1/doubao-amazon-selection/raw/refs/heads/main/downloads/doubao-amazon-selection-enterprise.zip)。企业直查在「更多选项」里，需确认后才会发起。

## 企业直查怎么开通？

团队的豆包工作环境须支持[企业自建工作台](https://open.doubao.com/document/plugin-docs-center/build/custom-workplace/develop-custom-workplace.md)调用包内声明的 MCP 服务。两个企业版各接入一家服务。请在豆包的授权页填写对应凭据，勿将密钥发到聊天、填入商品搜索框或写进源码。

- **卖家精灵企业版**　填写[卖家精灵 MCP](https://www.sellersprite.com/v3/knowledge/feature/mcp-interface-description) 密钥。选「卖家精灵企业直查」后，每次确认调用一次 `asin_list`。用站点当地语言的品类词查一页竞品，最多 12 款。用 ASIN 只查指定商品。
- **Sorftime 企业版**　填写 [Sorftime MCP](https://www.sorftime.com/zh-CN/mcp/index) 的 Account-SK，省略 `Bearer` 前缀。选「Sorftime 企业直查」后，每次确认请求一次商品搜索或详情。

直查成功后结果直接进入工作台，无需等会话报告。若当前环境不支持、账号未授权、额度不足或服务没返回可用商品，可回首页用公开资料查询。团队希望统一安装商店插件或技能时，见[资源预装指南](./RESOURCES.md)。

## 数据怎么看？

- **销量**　卖家精灵的月销量是父体预估值，同一父体下的颜色、尺寸等变体不能重复相加。预估值与店铺后台实售订单有区别。Amazon 公开页的「过去一个月有 100+ 人购买」只能说明购买人数下限。评分人数与文字评论数也要分开看。
- **时效**　直查时发起新请求。看数据新旧时以供应商统计日期和周期为准，查询时间只代表发起请求的时间。已保存项目和导入报表是历史快照。
- **站点与报价**　支持美、英、德、日、加、法、意、西、澳九个 Amazon 站点。首页品牌卡片通过 [Shopify Storefront API](https://shopify.dev/docs/api/storefront/latest/queries/search) 查询所选市场的官网报价。选美国站后，可以点「键盘」试查 Keychron。官网价格与 Amazon 售价、到手价可能不同。刷新报价不会改写已填试算。
- **利润**　可用 [Frankfurter](https://frankfurter.dev/) 最近公布的日参考汇率，也可填写实际结算汇率。单件贡献按人民币售价扣除佣金、广告、退货预留、采购、头程、履约及其他已填费用计算。税费、仓储等成本请自行补充。
- **隐私**　美国站公开榜单查询只向 ParseShelf 发送检索词或商品编号。豆包补查可携带已核实的商品资料，默认不附带试算成本或私人笔记。请勿在搜索词、补充要求或对话中包含密钥和客户信息。项目文件含报价、成本和笔记，请只分享给获准人员。工作台不会自动联系工厂、投放或下单。

## 开发与验证

开发者使用 Node.js 22.13 或更高版本和 Python 3，在仓库根目录运行以下命令。

```sh
npm ci
npm test
python3 -B -m unittest render_test
npm run build
npx playwright install chromium
npm run verify
```

`npm run build` 同时生成四个安装包和单文件浏览器预览。预览支持查美国站公开榜单、品牌官网与汇率，豆包会话和企业直查需在豆包工作内使用。

| 构建文件 | 对应下载文件 |
| --- | --- |
| `release/跨境电商选品.zip` | `downloads/doubao-amazon-selection.zip` |
| `release/optional/跨境电商选品-西柚直查版.zip` | `downloads/doubao-amazon-selection-xydc.zip` |
| `release/enterprise/跨境电商选品-卖家精灵企业版.zip` | `downloads/doubao-amazon-selection-sellersprite.zip` |
| `release/enterprise/跨境电商选品-Sorftime企业版.zip` | `downloads/doubao-amazon-selection-enterprise.zip` |
| `release/跨境电商选品预览.html` | 本地浏览器预览 |

`npm run verify` 使用测试数据和模拟的豆包环境验证界面。已安装 Chrome 时可用 `CHROME_PATH` 指定可执行文件。需要联网检查官网报价时运行 `node test-live.mjs`，或用 `node verify-host.mjs --live` 在模拟环境检查官网报价和汇率。这些命令均不验证付费数据权限。

[MIT 许可证](./LICENSE) · [参考项目和第三方说明](./THIRD_PARTY_NOTICES.md) · [安装包校验值](./downloads/SHA256SUMS)
