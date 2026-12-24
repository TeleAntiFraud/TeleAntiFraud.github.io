"""Offline checks. All writes go to a temporary directory."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from xml.etree.ElementTree import ParseError

from update_library import fetch, parse_feed, read_snapshot, refresh, review_report, verify_auto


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
        self.assertEqual(parse_feed(feed(comment="Retracted by authors.")), [])
        self.assertEqual(parse_feed(feed(summary="This submission has been withdrawn.")), [])
        for title, topic in (("Video Call Scams", "video"), ("Phone-Scam Detection", "voice"),
                             ("Romance Scams", "social"), ("Detecting Fraudulent Apps", "apps")):
            with self.subTest(title=title):
                self.assertEqual(parse_feed(feed(title))[0]["topic"], topic)
        paper = parse_feed(feed("Phishing Sites", "We analyze SMS campaigns."))[0]
        self.assertEqual(paper["topic"], "web")
        self.assertNotIn("summary", paper)

    def test_malformed_feed(self):
        for xml in ("<feed>", "<html/>", '<feed xmlns="http://www.w3.org/2005/Atom"/>',
                    feed().replace("2606.12345v2", "api/error")):
            with self.assertRaises((ParseError, ValueError)):
                parse_feed(xml)

    @patch("update_library.time.sleep")
    @patch("update_library.urlopen")
    def test_retry_transient_error_only(self, request, sleep):
        request.side_effect = [HTTPError("url", 429, "busy", {"Retry-After": "20"}, None),
                               request.return_value]
        request.return_value.__enter__.return_value.read.return_value = b"response"
        self.assertEqual(fetch(), b"response")
        sleep.assert_called_once_with(20)
        request.side_effect = HTTPError("url", 400, "bad request", {}, None)
        with self.assertRaises(HTTPError):
            fetch()
        self.assertEqual(request.call_count, 3)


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

    def test_auto_allows_screened_metadata_only(self):
        new = {**self.paper, "id": "2606.23456"}
        batch = [self.paper, new]
        refresh(self.path, batch)
        saved = read_snapshot(self.path)
        verify_auto(self.initial, saved, batch)
        report = review_report(self.initial, saved, len(batch), "auto")
        self.assertIn("新增（1）", report)
        self.assertIn("更新（1）", report)
        self.assertNotIn("待", report)
        with self.assertRaises(ValueError):
            verify_auto(self.initial, saved, [self.paper])
        with self.assertRaises(ValueError):
            verify_auto(self.initial, {**saved, "excludedIds": ["2606.99999"]}, batch)
        for papers in ([new], [self.paper, new],
                       [saved["papers"][0], {**new, "code": "https://example.org/"}]):
            with self.assertRaises(ValueError):
                verify_auto(self.initial, {**saved, "papers": papers}, batch)

    def test_empty_or_dry_run_keeps_original_bytes(self):
        original = self.path.read_bytes()
        self.assertFalse(refresh(self.path, []))
        self.assertTrue(refresh(self.path, [self.paper], dry_run=True))
        self.assertEqual(self.path.read_bytes(), original)

    def test_invalid_review_queue_stops_before_writing(self):
        for bad in ([self.paper, self.paper], [{**self.paper, "id": "../"}],
                    [{**self.paper, "authors": []}], [{**self.paper, "published": "invalid"}],
                    [{**self.paper, "topic": "unknown"}], [{**self.paper, "code": "invalid"}]):
            with self.subTest(papers=bad):
                original = json.dumps({**self.initial, "papers": bad}).encode()
                self.path.write_bytes(original)
                with self.assertRaises(ValueError):
                    refresh(self.path, [self.paper])
                self.assertEqual(self.path.read_bytes(), original)

    def test_review_summary_distinguishes_matches_from_unpublished_changes(self):
        candidate = {**self.paper, "id": "2607.55555", "title": "SMS <review>"}
        refresh(self.path, [candidate, self.paper])
        # The next fetch no longer returns the older candidate.
        self.assertFalse(refresh(self.path, [self.paper]))
        report = review_report(self.initial, read_snapshot(self.path), 1)
        self.assertIn("待新增（1）", report)
        self.assertIn("待更新（1）", report)
        self.assertIn("待移除（0）", report)
        self.assertIn("https://arxiv.org/abs/2607.55555", report)
        self.assertIn("SMS &lt;review&gt;", report)

    def test_excluded_candidate_is_not_readded(self):
        self.initial["excludedIds"] = ["2607.55555"]
        self.path.write_text(json.dumps(self.initial), encoding="utf-8")
        self.assertFalse(refresh(self.path, [{**self.paper, "id": "2607.55555"}]))
        self.assertEqual(read_snapshot(self.path), self.initial)

    def test_keep_unmerged_candidates_and_skip_rejected_ids(self):
        self.initial["excludedIds"] = ["2607.11111"]
        self.path.write_text(json.dumps(self.initial), encoding="utf-8")
        older = {**self.paper, "id": "2601.11111", "published": "2026-01-05"}
        newer = {**self.paper, "id": "2608.12345", "published": "2026-08-04"}
        pending = {"updatedAt": "2026-01-05", "papers": [older], "excludedIds": ["2607.22222"]}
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
