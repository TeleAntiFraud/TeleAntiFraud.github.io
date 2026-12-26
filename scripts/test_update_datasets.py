"""Regression checks for dataset source, access and refresh behavior."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from update_datasets import INDEX, discover, refresh, sync, validate


class DatasetTests(unittest.TestCase):
    def setUp(self):
        self.feed = json.loads(INDEX.read_bytes())
        self.item = next(item for item in self.feed["datasets"] if item["source"] == "hf")
        self.row = dict(id=self.item["key"], _id=self.item["upstreamId"], private=False,
                        disabled=False, gated="manual", downloads=100, tags=["license:cc-by-4.0"],
                        lastModified="2026-10-20T01:02:03.000Z")

    def test_hub_access_and_license_change(self):
        refreshed = refresh(self.item, lambda _: self.row)
        self.assertEqual(refreshed["access"], "request")
        self.assertEqual(refreshed["license"], "cc-by-4.0")
        self.assertEqual(refreshed["downloads"], 100)
        self.assertEqual(refreshed["records"], self.item["records"])
        self.assertEqual(refreshed["modified"], "2026-10-20")
        for gated, access in ((False, "open"), ("auto", "terms")):
            row = {**self.row, "gated": gated, "tags": []}
            self.assertEqual(refresh(self.item, lambda _: row)["access"], access)
            self.assertEqual(refresh(self.item, lambda _: row)["license"], "source")

    def test_missing_private_or_replaced_source(self):
        self.assertEqual(refresh(self.item, lambda _: None)["state"], "unavailable")
        self.assertEqual(refresh(self.item, lambda _: {**self.row, "private": True})["state"], "unavailable")
        self.assertEqual(refresh(self.item, lambda _: {**self.row, "_id": "different"})["state"], "changed")

    def test_github_does_not_replace_dataset_license_with_code_license(self):
        item = next(item for item in self.feed["datasets"] if item["source"] == "github")
        repo = dict(id=int(item["upstreamId"]), full_name=item["key"], private=False,
                    disabled=False, pushed_at="2026-12-10T12:00:00Z", license={"spdx_id": "MIT"})
        refreshed = refresh(item, lambda _: repo)
        self.assertEqual(refreshed["license"], item["license"])
        self.assertEqual(refreshed["modified"], "2026-12-10")

    def test_invalid_sources_cannot_pass_validation(self):
        for changes in ({"url": "https://example.org/data"}, {"key": "owner/.."},
                        {"downloads": -1}, {"access": "other"}, {"papers": ["invalid"]}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate({**self.feed, "datasets": [{**self.item, **changes}]})

    def test_discovery_deduplicates_and_prioritizes_paper_matches(self):
        rows = [
            self.row,
            {"id": "lab/new", "tags": ["license:cc-by-4.0", "arxiv:2503.24115"]},
            {"id": "lab/private", "private": True, "tags": ["license:mit"]},
            {"id": "lab/unclear", "tags": ["license:unknown"]},
        ]
        self.assertEqual(discover([self.item], {"2503.24115"}, lambda _: rows),
                         {"lab/new": ["2503.24115"]})

    def test_failure_preserves_snapshot_and_repeat_makes_no_change(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "datasets.json"
            path.write_text(json.dumps({**self.feed, "datasets": [self.item]}), encoding="utf-8")
            before = path.read_bytes()

            def fail(_):
                raise TimeoutError()

            with self.assertRaises(TimeoutError):
                sync(path, fail)
            with self.assertRaises(ValueError):
                sync(path, lambda _: None)
            sync(path, lambda _: self.row, dry_run=True)
            self.assertEqual(before, path.read_bytes())
            sync(path, lambda _: self.row)
            updated = path.read_bytes()
            self.assertNotEqual(before, updated)
            sync(path, lambda _: self.row)
            self.assertEqual(updated, path.read_bytes())
