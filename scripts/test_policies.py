"""Offline integrity checks for the curated Chinese policy index."""
from datetime import date
import json
from pathlib import Path
import re
import unittest


class PolicyIndexTests(unittest.TestCase):
    def test_policy_index(self):
        path = Path(__file__).resolve().parents[1] / "assets/data/policies.json"
        index = json.loads(path.read_bytes())
        updated = date.fromisoformat(index["updatedAt"])
        policies = index["policies"]
        self.assertTrue(policies)
        for row in policies:
            with self.subTest(policy=row["id"]):
                self.assertRegex(row["id"], r"^[a-z0-9-]+$")
                self.assertRegex(row["url"], r"^https://(?:[a-z0-9-]+\.)+gov\.cn/[\w./%?=&-]+$")
                self.assertRegex(row["published"], r"^20\d\d$")
                self.assertLessEqual(int(row["published"]), updated.year)
                self.assertIn(row["topic"], {"law", "justice", "joint", "telecom", "finance", "local"})
                for name in ("title", "publisher", "summaryZh", "summaryEn"):
                    self.assertTrue(row[name].strip())
                self.assertIsInstance(row["number"], str)
        for key in ("id", "url", "number"):
            values = [row[key] for row in policies if row[key]]
            self.assertEqual(len(values), len(set(values)), f"Duplicate {key}")
        versions = {(re.sub(r"\W", "", p["title"]), p["publisher"], p["published"]) for p in policies}
        self.assertEqual(len(versions), len(policies), "Duplicate document version")
