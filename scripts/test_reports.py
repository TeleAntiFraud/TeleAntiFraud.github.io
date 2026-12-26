"""Offline checks for reports, including separate documents in the same bulletin."""
from datetime import date
import json
from pathlib import Path
import re
import unittest


class ReportIndexTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = Path(__file__).resolve().parents[1] / "assets/data/reports.json"
        feed = json.loads(path.read_bytes())
        cls.year = date.fromisoformat(feed["updatedAt"]).year
        cls.reports = feed["reports"]

    def test_metadata(self):
        self.assertTrue(self.reports)
        for row in self.reports:
            with self.subTest(report=row["id"]):
                self.assertRegex(row["id"], r"^[a-z0-9-]+$")
                self.assertRegex(row["url"], r"^https://(?:(?:[a-z0-9-]+\.)+gov\.(?:cn|mo|hk)|www\.caict\.ac\.cn|weishi\.360\.cn)/[\w./%?=&-]+$")
                self.assertRegex(row["published"], r"^20\d{2}$")
                self.assertLessEqual(int(row["published"]), self.year)
                self.assertIn(row["topic"], {"justice", "telecom", "apps", "statistics", "local"})
                for key in ("title", "publisher", "summaryZh", "summaryEn"):
                    self.assertTrue(row[key].strip())
                self.assertIn(row["format"], {"pdf", "html"})
                if row["format"] == "pdf":
                    self.assertRegex(row["sha256"], r"^[a-f0-9]{64}$")
                    self.assertNotIn("focus", row)
                    if "page" in row:
                        self.assertIs(type(row["page"]), int)
                        self.assertGreater(row["page"], 1)
                else:
                    self.assertNotIn("sha256", row)
                    self.assertNotIn("page", row)
                    if "focus" in row:
                        self.assertTrue(row["focus"].strip())

    def test_distinct_documents(self):
        ids, titles, targets, hashes = set(), set(), set(), {}
        for row in self.reports:
            with self.subTest(report=row["id"]):
                self.assertNotIn(row["id"], ids)
                ids.add(row["id"])
                title = (re.sub(r"\W", "", row["title"]), row["publisher"], row["published"])
                self.assertNotIn(title, titles)
                titles.add(title)
                source = row.get("sha256", row["url"])
                self.assertEqual(hashes.setdefault(row["url"], source), source)
                target = (source, row.get("page", 1))
                self.assertNotIn(target, targets)
                targets.add(target)
