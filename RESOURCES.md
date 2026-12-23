# 企业团队如何随工作台预装商店资源

团队要统一安装选品工具时，可以生成一个企业预装版。默认的通用版和企业版都不预装商店资源。找不到可核实的资源时，继续用默认版即可。

预装版沿用企业版的插件标识和版本号，适合作为同一企业工程的定制包。安装工作台时，豆包会一并发起资源安装。工具启用、账号授权和付费额度仍由平台及各服务商管理。移除预装声明不会卸载成员已经安装的工具。[豆包工作台开发规范](https://open.doubao.com/document/plugin-docs-center/build/custom-workplace/develop-custom-workplace.md)

## 1. 从豆包商店核实 ID

按[官方安装说明](https://open.doubao.com/document/plugin-docs-center/build/prepare-dev-env-dbx-cli.md)配置 Doubao Dev CLI。使用将要部署该工作台的账号运行 `dbx auth status`。未登录时，通过 `dbx auth login` 在官方页面完成登录。

在终端分别查询要使用的资源。[官方命令参考](https://open.doubao.com/document/plugin-docs-center/reference/dbx-command-reference.md)说明了可预装资源的搜索方式。

```sh
dbx workbench resource search "电商选品" --source store --json
dbx workbench resource search "卖家精灵" --source store --json
dbx workbench resource search "卖家精灵融合版" --source store --json
```

| 对照商店详情 | 核对类型 | 核对用途 |
| --- | --- | --- |
| [电商选品](https://www.doubao.com/share-skill/tvfuwxh9uo7x493zaiyinq39jtjduwv0) | `skill` | 从预算、站点和货源找方向 |
| [卖家精灵](https://www.doubao.com/share-plugin/nadesifjhzavv8ic32oz73zgqljxwp0f) | `plugin` | 亚马逊商品调研、评论洞察 |
| [卖家精灵融合版](https://www.doubao.com/share-plugin/hjbtkxa8en992ypkbq7ayi37vhlqzez3) | `plugin` | 对比亚马逊与 TikTok Shop 机会 |

逐条核对完整名称、发布者、功能描述和类型，尤其注意区分两个卖家精灵插件。只采用能明确对应到目标资源且 `source` 为 `store` 的结果。查不到、出现同名歧义或来源不同就跳过。请勿使用分享链接尾码、工程 ID、工具名称或文档示例 ID 代替检索结果。

## 2. 填写团队清单

在项目根目录执行以下命令。已有最新构建的 `dist/` 和本地依赖时可以跳过。

```sh
npm ci
node build.mjs
```

新建 `release/team-resources.json`。按上表顺序在空字符串内填写已核实的 `id`，保留原始字符和前导零。删掉不需要或没能核实的整项，至少保留一项。清单只接收这三个字段，不要粘贴完整搜索结果、账号、密钥或授权信息。

```json
{
  "preinstallResources": [
    { "type": "skill",  "id": "", "source": "store" },
    { "type": "plugin", "id": "", "source": "store" },
    { "type": "plugin", "id": "", "source": "store" }
  ]
}
```

## 3. 生成并核对企业预装版

```sh
python3 package.py --store-resources release/team-resources.json
```

命令仅生成 `release/custom/跨境选品工作台-企业预装版.zip`。它使用本地文件，检查字段、来源、空值和重复项。资源归属及可用性需要在第一步通过豆包核实。命令报错时，目录里可能保留上一次成功的包，请先修正清单再重新打包。

在项目根目录运行以下检查，确保 ZIP 内的声明与刚才核实的清单完全一致。

```sh
python3 - <<'PY'
import json
from pathlib import Path
from zipfile import ZipFile

expected = json.loads(Path("release/team-resources.json").read_text(encoding="utf-8-sig"))
with ZipFile("release/custom/跨境选品工作台-企业预装版.zip") as package:
    actual = json.loads(package.read("com.doubao/workbench/preinstall-resources.json"))
if actual != expected:
    raise SystemExit("清单不一致，请重新打包")
print("已核对商店资源", len(actual["preinstallResources"]), "项")
PY
```

先在团队测试账号上导入并检查实际安装项和授权提示。成员没有某项服务权限时，可以使用公开资料或导入竞品表继续选品。
