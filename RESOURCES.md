# 团队如何预装豆包商店的插件和技能

**商家直接使用 [1.4.3 安装包](./README.md) 即可。** 下面的命令供团队管理员定制安装包。个人版、卖家精灵企业版、Sorftime 企业版默认都不预装外部商店资源。

预装只让豆包在导入工作台时一并发起资源安装。每位成员仍需按账号权限启用并授权，相关费用和额度由服务商管理。个人版预装卖家精灵后仍通过会话调研。企业直查另需豆包环境支持服务调用，并在授权页连接对应的 MCP 服务。报告能否自动读取取决于豆包对本次会话开放的文件权限，详见[报告读取条件](./README.md#结果在哪里)。

定制包沿用所选版本的插件标识与版本号。移除预装声明不会卸载成员已经安装的工具。参见[豆包工作台开发规范](https://open.doubao.com/document/plugin-docs-center/build/custom-workplace/develop-custom-workplace.md)。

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

在仓库根目录使用 Node.js 22.13 或更高版本和 Python 3。首次打包或源码更新后先运行以下命令，生成最新的 `dist/` 和 `release/`。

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

## 3. 选择一个版本打包

同一份清单可用于不同版本。按需要选择下面一条命令，每次只生成一个定制包，输出在 `release/custom/`。

```sh
# 个人版
python3 package.py --store-resources release/team-resources.json --provider personal

# 卖家精灵企业版
python3 package.py --store-resources release/team-resources.json --provider sellersprite

# Sorftime 企业版
python3 package.py --store-resources release/team-resources.json --provider sorftime
```

| 版本参数 | 输出文件名 | 直查服务 |
| --- | --- | --- |
| `personal` | `跨境电商选品-个人预装版.zip` | ParseShelf 公开查询，默认不预装个人连接器 |
| `sellersprite` | `跨境电商选品-卖家精灵企业预装版.zip` | 卖家精灵 MCP |
| `sorftime` | `跨境电商选品-企业预装版.zip` | Sorftime MCP |

`--provider` 只能与 `--store-resources` 一起使用。为兼容旧命令，只提供清单时默认生成 Sorftime 企业预装版。无需预装时运行 `npm run build`，一次生成标准版、西柚直查版和两个企业版。

打包工具在本地检查字段、来源、空值和重复项，资源归属及可用性需要在第一步通过豆包核实。命令报错后目录里可能保留旧包，请先修正清单，再重新打包。

## 4. 核对资源与授权

在仓库根目录运行以下检查，将首行的 ZIP 路径换成上一步生成的文件。

```sh
python3 - "release/custom/跨境电商选品-卖家精灵企业预装版.zip" <<'PYTHON'
import json
import sys
from pathlib import Path
from zipfile import ZipFile

expected = json.loads(Path("release/team-resources.json").read_text(encoding="utf-8-sig"))
with ZipFile(sys.argv[1]) as package:
    actual = json.loads(package.read("com.doubao/workbench/preinstall-resources.json"))
    plugin = json.loads(package.read("plugin.json"))
if actual != expected:
    raise SystemExit("清单不一致，请重新打包")
print(plugin["name"], plugin["version"], "已核对商店资源", len(actual["preinstallResources"]), "项")
PYTHON
```

先用团队测试账号导入，核对工作台名称、实际安装项和授权提示。卖家精灵企业版只在豆包授权页填卖家精灵 MCP 密钥，Sorftime 企业版填不带 `Bearer` 前缀的 Account-SK。不要把凭据写进清单或分发包。成员未开通相关服务时，可用公开资料或导入竞品表继续选品。
