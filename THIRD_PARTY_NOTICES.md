# 第三方说明

本项目原创代码采用 [MIT 许可证](./LICENSE)。第三方软件、品牌、商标、商品内容和数据分别适用各自的授权条件。

## 参考项目

选品流程参考 [liangdabiao/amazon-sorftime-research-MCP-skill](https://github.com/liangdabiao/amazon-sorftime-research-MCP-skill/tree/9c1ab9b6260174e86dbfd608261ba2bac4d68d2c) 的研究思路。该版本未附开源许可。本项目独立实现工作台，不分发该项目的代码、技能文件、报告或原始数据。

宿主连接依据[豆包工作台开发规范](https://open.doubao.com/document/plugin-docs-center/build/custom-workplace/develop-custom-workplace.md) 和 [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) 实现。项目与所列平台和品牌均无官方隶属关系。

## 随包软件

| 软件 | 授权说明 |
| --- | --- |
| React、React DOM、Scheduler | MIT |
| Lucide React | ISC，源自 Feather 的部分采用 MIT |
| read-excel-file、fflate | MIT |
| @modelcontextprotocol/sdk | MIT |
| @modelcontextprotocol/ext-apps | 按随包 LICENSE 区分 Apache-2.0 与 MIT，文档另有授权 |
| Zod | MIT |
| zod-to-json-schema | ISC |

构建脚本会读取实际打入页面的各个软件包，将版本号、版权声明和完整 LICENSE 附在安装包的 `com.doubao/workbench/web/app.js` 与浏览器预览文件末尾的注释中。版本锁定信息见 `package-lock.json`。Vite、esbuild、sharp 和 Playwright 只用于构建或测试，安装包中不分发这些工具。

## 数据与服务

Frankfurter 汇率、品牌官网商品信息和选品服务的返回内容适用各数据源的使用条款。使用者须自行取得所需的服务权限。安装包不提供商家账号、密钥、付费额度或数据再分发许可。

美国站榜单检索和商品快照来自 [ParseShelf](https://parseshelf.com/amazon-mcp-server/)。月销量为其榜单模型估值。西柚洞察的[公开资料](https://www.xydc.com/)与[授权工具](https://platform.xydc.com/docs/billing)分别适用对应的访问和计费条件。安装包不含在线调研结果，测试用例使用合成记录。
