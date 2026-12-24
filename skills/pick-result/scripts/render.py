"""Build the offline comparison page from this task's UTF-8 JSON report."""

import argparse
import base64
import json
import math
import os
from pathlib import Path
import re
import stat
import sys


MARKER = b"__SCOUT_REPORT_B64__"
TEMPLATE = Path(__file__).resolve().parents[1] / "assets" / "workbench.html"
REPORT_LIMIT = 2 * 1024 * 1024
TEMPLATE_LIMIT = 8 * 1024 * 1024
CURRENCIES = {
    "US": "USD", "UK": "GBP", "DE": "EUR", "JP": "JPY", "CA": "CAD",
    "FR": "EUR", "IT": "EUR", "ES": "EUR", "AU": "AUD",
}


def local_file(name, suffix):
    path = Path(name)
    if path.parent not in (Path("."), Path.cwd()) or path.name.startswith(".") or path.suffix.lower() != suffix:
        raise ValueError("请在当前工作目录使用指定类型的文件名。")
    return Path.cwd() / path.name


def read_limited(path, limit):
    if path.is_symlink() or not path.is_file():
        raise ValueError("找不到报告或随包模板，请检查本次工作目录与技能资源。")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    with os.fdopen(os.open(path, flags | getattr(os, "O_BINARY", 0)), "rb") as fp:
        info = os.fstat(fp.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size > limit:
            raise ValueError("文件类型或大小超出限制。")
        data = fp.read(limit + 1)
    if not data or len(data) > limit:
        raise ValueError("文件为空或超出大小限制。")
    return data


def unique_fields(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("报告存在重复字段，请核对数据。")
    sensitive = {"authorization", "apikey", "token", "accesstoken", "refreshtoken", "cookie", "password", "secret"}
    if any(key.lower().replace("_", "").replace("-", "") in sensitive for key in result):
        raise ValueError("报告含有凭据字段，请只交付公开商品资料。")
    return result


def finite_number(value):
    number = float(value)
    if not math.isfinite(number):
        raise ValueError("报告含无效数字，缺失项请用 null。")
    return number


def validate(data):
    report = json.loads(
        data.decode("utf-8"), object_pairs_hook=unique_fields,
        parse_constant=finite_number, parse_float=finite_number,
    )
    if not isinstance(report, dict):
        raise ValueError("请使用本次调研的数据对象。")
    site, currency = report.get("site"), report.get("currency")
    if not isinstance(site, str) or site not in CURRENCIES or CURRENCIES[site] != currency:
        raise ValueError("请核对目标站点和币种。")
    if not isinstance(report.get("query"), str) or not report["query"].strip():
        raise ValueError("报告缺少调研商品。")
    rows = report.get("observations")
    if not isinstance(rows, list) or not rows:
        raise ValueError("没有可供对比的商品，请在会话中说明资料缺口。")
    # The page independently validates the evidence. One bad observation
    # must not block other verified entries for the same product.
    if not any(
        isinstance(row, dict) and isinstance(row.get("asin"), str)
        and re.fullmatch(r"[A-Za-z0-9]{10}", row["asin"])
        and row.get("site") in (None, site) and row.get("currency") in (None, currency)
        and isinstance(row.get("source"), str) and row["source"].strip()
        for row in rows
    ):
        raise ValueError("请核对本次报告的商品、站点、币种和来源。")


def render(source, destination):
    source = local_file(source, ".json")
    destination = local_file(destination, ".html")
    data = read_limited(source, REPORT_LIMIT)
    validate(data)
    if TEMPLATE.parent.is_symlink():
        raise ValueError("请使用技能随附的模板。")
    template = read_limited(TEMPLATE, TEMPLATE_LIMIT)
    if template.count(MARKER) != 1:
        raise ValueError("交互页模板缺少唯一的数据位置。")
    page = template.replace(MARKER, base64.b64encode(data))
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    with os.fdopen(os.open(destination, flags, 0o600), "wb") as fp:
        fp.write(page)
    return destination.name


def main():
    parser = argparse.ArgumentParser(description="用本次选品数据生成离线对比和利润试算页。")
    parser.add_argument("--input", default="data.json")
    parser.add_argument("--output", default="跨境电商选品.html")
    args = parser.parse_args()
    try:
        print(render(args.input, args.output))
    except FileExistsError:
        print("同名文件已存在，请为本次交互页选择新文件名。", file=sys.stderr)
    except (OSError, UnicodeError, json.JSONDecodeError, RecursionError):
        print("无法生成交互页，请核对 UTF-8 JSON、模板和文件权限。", file=sys.stderr)
    except ValueError as error:
        print(error, file=sys.stderr)
    else:
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
