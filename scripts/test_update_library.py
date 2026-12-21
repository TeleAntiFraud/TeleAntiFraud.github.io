"""Offline checks. All writes go to a temporary directory."""

import json
import tempfile
import unittest
from pathlib import Path
from xml.etree.ElementTree import ParseError

from update_library import parse_feed, refresh


def feed(title="Smishing &amp; SMS\n    fraud", summary="", comment=""):
    return f"""<feed xmlns="http://www.w3.org/2005/Atom"
          xmlns:arxiv="http://arxiv.org/schemas/atom">
        <entry>
            <id>http://arxiv.org/abs/2606.12345v2</id>
            <published>2026-06-01T08:00:00Z</published>
            <updated>2026-11-02T08:00:00Z</updated>
            <title>{title}</title>
            <author><name>A. Author</name></author>
            <author><name>B. Author</name></author>
            <summary>{summary}</summary>
            <arxiv:comment>{comment}</arxiv:comment>
        </entry>
    </feed>"""


class FeedTests(unittest.TestCase):
    def test_first_publication_and_all_authors(self):
        self.assertEqual(parse_feed(feed()), [{
            "id": "2606.12345", "title": "Smishing & SMS fraud",
            "published": "2026-06-01", "topic": "sms",
            "authors": ["A. Author", "B. Author"],
        }])

    def test_relevance_and_withdrawals(self):
        for title in ("Phishing Website Classification", "Ethereum Transaction Scams",
                      "Facial Deepfake Detection", "Credit Card Fraud", "SCAMP"):
            with self.subTest(title=title):
                self.assertEqual(parse_feed(feed(title)), [])
        self.assertEqual(parse_feed(feed(comment="This paper has been withdrawn.")), [])
        for title, topic in (("Video Call Scams", "video"), ("Phone-Scam Detection", "voice"),
                             ("Romance Scams", "social"), ("Detecting Fraudulent Apps", "apps")):
            with self.subTest(title=title):
                self.assertEqual(parse_feed(feed(title))[0]["topic"], topic)
        paper = parse_feed(feed("Phishing Sites", "We analyze SMS campaigns."))[0]
        self.assertEqual(paper["topic"], "web")
        self.assertNotIn("summary", paper)

    def test_malformed_feed(self):
        for xml in ("<feed>", "<html/>", feed().replace("2606.12345v2", "api/error")):
            with self.assertRaises((ParseError, ValueError)):
                parse_feed(xml)


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "library.json"
        self.pending = Path(tmp.name) / "pending.json"
        self.paper = parse_feed(feed())[0]
        self.initial = {"updatedAt": "2026-01-01", "papers": [
            {**self.paper, "title": "Earlier title", "summaryZh": "人工导读",
             "code": "https://github.com/example/demo", "topic": "other"},
        ]}
        self.path.write_text(json.dumps(self.initial), encoding="utf-8")

    def test_preserve_notes_and_ignore_version_duplicates(self):
        self.assertTrue(refresh(self.path, [self.paper, self.paper]))
        saved = json.loads(self.path.read_text(encoding="utf-8"))
        self.assertEqual(saved["papers"], [
            {**self.initial["papers"][0], "title": self.paper["title"]}])
        self.assertFalse(refresh(self.path, [self.paper]))

    def test_empty_or_dry_run_keeps_original_bytes(self):
        original = self.path.read_bytes()
        self.assertFalse(refresh(self.path, []))
        self.assertTrue(refresh(self.path, [self.paper], dry_run=True))
        self.assertEqual(self.path.read_bytes(), original)

    def test_keep_unmerged_candidates_and_skip_rejected_ids(self):
        self.initial["excludedIds"] = ["2607.11111"]
        self.path.write_text(json.dumps(self.initial), encoding="utf-8")
        older = {**self.paper, "id": "2601.11111", "published": "2026-01-05"}
        newer = {**self.paper, "id": "2608.12345", "published": "2026-08-04"}
        pending = {"papers": [older], "excludedIds": ["2607.22222"]}
        self.pending.write_text(json.dumps(pending), encoding="utf-8")
        rejected = [{**self.paper, "id": num} for num in ("2607.11111", "2607.22222")]
        refresh(self.path, [newer, *rejected], self.pending)
        saved = json.loads(self.path.read_text(encoding="utf-8"))
        self.assertEqual(saved["excludedIds"], ["2607.11111", "2607.22222"])
        self.assertEqual(saved["papers"], [newer, self.initial["papers"][0], older])
        self.pending.write_bytes(self.path.read_bytes())
        self.path.write_text(json.dumps(self.initial), encoding="utf-8")
        self.assertFalse(refresh(self.path, [newer], self.pending))


if __name__ == "__main__":
    unittest.main()
