"""Offline checks for the tools refresh. No network or working tree writes."""

import base64
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from urllib.error import HTTPError
from unittest.mock import patch

from update_tools import INDEX, discover, github, refresh_one, sync, validate


def row(repo, number):
    return dict(id=number, full_name=repo, owner={"id": 101}, language="Python",
                license={"spdx_id": "MIT"}, pushed_at="2026-01-01T00:00:00Z",
                stargazers_count=22, forks_count=2, size=40, archived=False, fork=False,
                private=False, disabled=False)


def content(text):
    return {"content": base64.b64encode(text.encode()).decode()}


class ToolTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "tools.json"
        self.path.write_bytes(INDEX.read_bytes())
        self.live = json.loads(self.path.read_bytes())
        self.tool = dict(repo="lab/tool", id=33, ownerId=101, spdx="MIT", license="MIT")
        self.repo = row("lab/tool", 33)

    def test_reject_malformed_index(self):
        for bad in ({"repo": "../test"}, {"repo": "x/y?z"}, {"stars": -1},
                    {"license": "unknown"}, {"topic": "random"}, {"state": "deleted"}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                validate({"updatedAt": "2026-01-02", "tools": [{**self.live["tools"][0], **bad}]})
        self.live["tools"].append(self.live["tools"][0])
        with self.assertRaises(ValueError):
            validate(self.live)

    def test_dry_run_and_repeat_preserve_snapshot(self):
        rows = {}
        for item in self.live["tools"]:
            item.update(spdx="MIT", license="MIT")
            item.pop("licenseDigest", None)
            data = row(item["repo"], item["id"])
            data["owner"]["id"] = item["ownerId"]
            rows["repos/" + item["repo"]] = data
        original = json.dumps(self.live).encode()
        self.path.write_bytes(original)
        sync(self.path, rows.get, dry_run=True)
        self.assertEqual(original, self.path.read_bytes())
        sync(self.path, rows.get)
        current = self.path.read_bytes()
        self.assertNotEqual(current, original)
        for old, new in zip(self.live["tools"], json.loads(current)["tools"]):
            self.assertEqual(new["summaryZh"], old["summaryZh"])
            self.assertEqual(new["stars"], 22)
        sync(self.path, rows.get)
        self.assertEqual(current, self.path.read_bytes())

    def test_failure_never_partially_writes(self):
        for error in (TimeoutError, ValueError):
            def unavailable(_):
                raise error()
            with self.assertRaises(error):
                sync(self.path, unavailable)
        with self.assertRaises(ValueError):
            sync(self.path, lambda _: None)
        self.assertEqual(self.path.read_bytes(), INDEX.read_bytes())

    def test_lifecycle(self):
        for updates, state in (({"id": 75}, "changed"), ({"owner": {"id": 44}}, "changed"),
                               ({"full_name": "lab/other"}, "changed"), ({"license": None}, "changed"),
                               ({"archived": True}, "archived"), ({"private": True}, "unavailable"),
                               ({"disabled": True}, "unavailable"), ({}, "active")):
            self.assertEqual(refresh_one(self.tool, lambda _: {**self.repo, **updates})["state"], state)
        self.assertEqual(refresh_one(self.tool, lambda _: None)["state"], "unavailable")

    def test_reviewed_license(self):
        tool = {**self.tool, "spdx": "NOASSERTION",
                "licenseDigest": hashlib.sha256(b"reviewed").hexdigest()}
        self.repo["license"]["spdx_id"] = "NOASSERTION"
        for text, state in (("reviewed", "active"), ("modified", "changed")):
            result = refresh_one(tool, lambda k: content(text) if k.endswith("LICENSE") else self.repo)
            self.assertEqual(result["state"], state)

    def test_discovery_requires_reciprocal_paper_link(self):
        paper = {"title": "Voice scams", "id": "2601.12345", "topic": "voice",
                 "code": "https://github.com/lab/tool"}
        readme = "Scam detection. Usage. https://arxiv.org/abs/2601.12345v2"
        def api(path):
            if path.startswith("search/"):
                return {"items": [self.repo, row("unknown/repo", 83)]}
            if path.endswith("/readme"):
                return content(readme)
            return self.repo
        tools = []
        self.assertEqual(discover(tools, [paper], api), ["unknown/repo"])
        self.assertEqual(tools[0]["topic"], "detect")
        self.assertEqual(tools[0]["repo"], self.tool["repo"])
        validate({"updatedAt": "2026-01-01", "tools": tools})
        discover(tools, [paper], api)
        self.assertEqual(len(tools), 1)
        for updates in ({"fork": True}, {"archived": True}, {"license": None}, {"size": 0}):
            self.repo = {**row("lab/tool", 33), **updates}
            tools = []
            discover(tools, [paper], api)
            self.assertEqual(tools, [])
        self.repo = row("lab/tool", 33)
        readme = readme.replace("12345", "123456")
        discover(tools, [paper], api)
        self.assertEqual(tools, [])

    def test_missing_vs_api_limits(self):
        for code in (404, 403, 429):
            with patch("update_tools.urlopen", side_effect=HTTPError("url", code, "", {}, None)):
                if code == 404:
                    self.assertIsNone(github("repos/lab/tool"))
                else:
                    with self.assertRaises(HTTPError):
                        github("repos/lab/tool")


if __name__ == "__main__":
    unittest.main()
