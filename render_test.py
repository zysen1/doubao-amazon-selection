"""Isolated tests for the bundled, network-free result renderer."""

import base64
from contextlib import redirect_stderr, redirect_stdout
import io
import json
import os
from pathlib import Path
import runpy
import shutil
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).parent / "skills/pick-result/scripts/render.py"
MARKER = b"__SCOUT_REPORT_B64__"


class RenderTest(unittest.TestCase):
    def setUp(self):
        sandbox = TemporaryDirectory()
        self.addCleanup(sandbox.cleanup)
        root = Path(sandbox.name)
        self.work = root / "task"
        self.script = root / "skill/scripts/render.py"
        self.template = root / "skill/assets/workbench.html"
        self.work.mkdir()
        self.script.parent.mkdir(parents=True)
        self.template.parent.mkdir()
        shutil.copyfile(SCRIPT, self.script)
        self.template.write_bytes(b"<main>" + MARKER + b"</main>")
        self.data = self.work / "data.json"
        self.output = self.work / "跨境电商选品.html"
        self.report = {
            "query": "键盘 📦 </script><script>test()</script>",
            "site": "US", "currency": "USD",
            "observations": [
                {"asin": "B0TEST0001", "source": "amazon", "tool": "public", "purchaseHint": "200+", "sales": None},
                {"asin": "B0TEST0001", "source": "xydc", "tool": "get_asin_info", "ratingCount": 80},
            ],
        }
        self.data.write_text(json.dumps(self.report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(self.work)

    def invoke(self, *args, success=False):
        output, errors = io.StringIO(), io.StringIO()
        with patch.object(sys, "argv", [str(self.script), *args]), redirect_stdout(output), redirect_stderr(errors):
            with self.assertRaises(SystemExit) as exit_code:
                runpy.run_path(str(self.script), run_name="__main__")
        self.assertEqual(exit_code.exception.code, 0 if success else 1, errors.getvalue())
        self.assertNotIn(self.report["query"], errors.getvalue())
        return output.getvalue().strip()

    def test_original_bytes_encoded_once(self):
        self.assertEqual(self.invoke(success=True), self.output.name)
        self.assertEqual(self.output.read_bytes(), b"<main>" + base64.b64encode(self.data.read_bytes()) + b"</main>")
        self.assertNotIn(b"<script>", self.output.read_bytes())
        self.assertEqual(set(self.work.iterdir()), {self.output, self.data})

    def test_explicit_arguments_and_no_overwrite(self):
        self.data.rename(self.work / "本轮报告.json")
        args = ("--input", "本轮报告.json", "--output", "对比.html")
        self.assertEqual(self.invoke(*args, success=True), "对比.html")
        target = self.work / "对比.html"
        target.write_bytes(b"previous task")
        self.invoke(*args)
        self.assertEqual(target.read_bytes(), b"previous task")

    def test_valid_rows_survive_incomplete_supplier_data(self):
        self.report["observations"].append({"asin": "", "error": True})
        self.data.write_bytes(json.dumps(self.report).encode())
        self.invoke(success=True)
        self.assertEqual(self.output.read_bytes(), b"<main>" + base64.b64encode(self.data.read_bytes()) + b"</main>")

    def test_missing_or_ambiguous_template(self):
        for value in [b"", b"missing", MARKER * 2, MARKER + b"x" * (8 * 1024 * 1024)]:
            self.template.write_bytes(value)
            self.invoke()
            self.assertFalse(self.output.exists())
        self.template.unlink()
        self.invoke()
        self.assertFalse(self.output.exists())

    def test_invalid_reports(self):
        for data in [
            b"[]", b"", b"\xff", b"{", b"{}",
            b'{"site":"US","site":"GB"}',
            self.data.read_bytes().replace(b"80", b"NaN"),
            self.data.read_bytes().replace(b"80", b"1e400"),
            json.dumps({**self.report, "api_key": "unwanted"}).encode(),
            b"x" * (2 * 1024 * 1024 + 1),
            json.dumps({**self.report, "observations": []}).encode(),
            json.dumps({**self.report, "currency": "EUR"}).encode(),
            json.dumps({**self.report, "observations": [{"asin": "invalid"}]}).encode(),
        ]:
            self.data.write_bytes(data)
            self.invoke()
            self.assertFalse(self.output.exists())

    def test_paths_are_local(self):
        external = self.work.parent / "elsewhere.json"
        shutil.copyfile(self.data, external)
        for path in ["../elsewhere.json", str(external)]:
            self.invoke("--input", path)
        self.invoke("--output", "../report.html")
        self.invoke("--output", "notes.txt")
        self.assertEqual(set(self.work.iterdir()), {self.data})
        self.assertFalse((self.work.parent / "report.html").exists())

    def test_symbolic_links(self):
        try:
            (self.work / "link.json").symlink_to(self.data)
            self.output.symlink_to(self.data)
        except (OSError, NotImplementedError):
            self.skipTest("Symbolic links unavailable")
        before = self.data.read_bytes()
        self.invoke()
        self.assertEqual(before, self.data.read_bytes())
        self.output.unlink()
        self.invoke("--input", "link.json")
        self.assertFalse(self.output.exists())


if __name__ == "__main__":
    unittest.main()
