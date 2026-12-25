"""Check candidate discovery, OCR routing and the manual publication boundary."""

import csv
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from update_news import (
    approve, discover, export, public_candidates, read_json, recognize, review_sheet, scan,
    validate_public,
)
from news_search import extract_official, government_url, official_id, search

URL = "https://mp.weixin.qq.com/s/sample"
ID = "MzI5NzA1NTU0NA==:2649803056:1"
ARTICLE = {"article_id": ID, "title": "反诈新闻示例", "publisher_account": "新闻发布方",
           "publish_time": "2025-06-11T13:28+08:00", "url": URL, "status": "mixed_media",
           "body_text": "Private article text", "images": 3}
KEYS = {"id", "title", "publisher", "published", "url", "category", "summaryZh", "summaryEn", "origin", "partners"}


class NewsWorkflowTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def review(self, *rows):
        path = self.root / "review.csv"
        keys = ["article_id", "审核状态", "分类_人工", "摘要中文_人工", "归并主条目"]
        with path.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=keys)
            writer.writeheader()
            writer.writerows(rows)
        return path

    def test_discovery_follows_related_official_links_only(self):
        index = "https://legalinfo.moj.gov.cn/zhfxfzzx/fzzxyw/"
        article = index + "anti-fraud.html"
        html = {
            index: '<a href="anti-fraud.html">防范电信网络诈骗</a><a href="https://elsewhere.example/">反诈</a>',
            article: f'<a href="{URL}">公众号</a><a href="{URL}">原文</a>',
        }
        urls, warnings = discover({"articles": [], "officialPages": [index]},
                                  read=lambda url, *_: (html[url].encode(), "text/html"))
        self.assertEqual(warnings, [])
        self.assertEqual(urls, [URL])

    def test_public_news_search_filters_and_deduplicates(self):
        rss = b'''<?xml version="1.0"?><rss><channel>
        <item><title>96110</title><link>https://www.bing.com/news/apiclick.aspx?url=https%3A%2F%2Fwww.tj.gov.cn%2Fabc.html</link></item>
        <item><title>96110</title><link>http://www.tj.gov.cn/abc.html</link></item>
        <item><title>96110</title><link>https://www.gov.cn.example.com/abc.html</link></item>
        <item><title>Unrelated</title><link>https://www.tj.gov.cn/other.html</link></item>
        <item><title>WeChat</title><link>https://mp.weixin.qq.com/s/sample</link></item>
        </channel></rss>'''
        official, wechat, warnings = search(["test keyword"], lambda *_: (rss, "application/rss+xml"))
        self.assertEqual(official, {"https://www.tj.gov.cn/abc.html": "96110"})
        self.assertEqual(wechat, [URL])
        self.assertEqual(warnings, [])
        with self.assertRaises(ValueError):
            government_url("https://www.tj.gov.cn@elsewhere.test/abc.html")

    def test_source_topic_and_date_checked_before_review(self):
        from datetime import datetime
        from collect_wechat_news import CST
        url = "https://www.tj.gov.cn/test.html"
        date = datetime.now(CST).date().isoformat()
        title = "96110 来电提醒"
        raw = (f'<meta name="ArticleTitle" content="{title}"><meta name="PubDate" content="{date}">'
               '<meta name="ContentSource" content="天津日报"><div class="TRS_UEDITOR"><p>'
               + "电信网络诈骗预警专线提醒公众核验陌生来电。" * 8 + '</p></div>')
        row = extract_official(raw, url, max_age_days=120)
        article_id = official_id(url)
        self.assertEqual(row["article_id"], article_id)
        self.assertEqual(row["publisher_account"], "天津日报")
        self.assertIsNone(extract_official(raw.replace(title, "节日活动"), url, max_age_days=120))
        self.assertIsNone(extract_official(raw.replace(date,"2023-01-02"), url, max_age_days=120))
        self.assertIsNone(extract_official(raw.removesuffix("</p></div>"), url, max_age_days=120))
        review = self.review({"article_id": article_id, "审核状态": "审核通过", "分类_人工": "风险预警"})
        approved = approve(review, {"results": [row]})
        out = self.root / "news.json"
        export(approved, out)
        validate_public(read_json(out))
        self.assertEqual(read_json(out)["articles"][0]["url"], url)

    def test_search_outage_keeps_seed_queue_working(self):
        def unavailable(*args):
            raise TimeoutError("search feed unavailable")
        data = scan({"articles": [URL], "officialPages": [], "searchQueries": ["test"]},
                    [], 10, False, 0, get=lambda *_: ARTICLE, read=unavailable)
        self.assertEqual(data["results"], [ARTICLE])
        self.assertEqual(len(data["discoveryWarnings"]), 1)

    def test_ocr_limits_and_partial_status(self):
        row = {**ARTICLE, "media": [{"kind": "image", "url": f"https://mmbiz.qpic.cn/image/{i}"} for i in range(3)]}
        result = recognize(row, 2, read=lambda *args: (b"sample", "image/png"),
                           engine=lambda path: "已识别文字" if path.stem == "0" else "")
        self.assertEqual(result["ocr"]["status"], "partial")
        self.assertEqual(result["ocr"]["recognized"], 1)
        self.assertEqual(result["ocr"]["failed"], 1)
        public = public_candidates({"results": [result]})["results"][0]
        self.assertNotIn("body_text", public)
        self.assertNotIn("media", public)
        self.assertNotIn("pages", public["ocr"])

    def test_pending_rejected_duplicate_and_approved(self):
        report = {"results": [ARTICLE]}
        row = {"article_id": ID, "分类_人工": "风险预警"}
        for status, duplicate in (("待审核", ""), ("不予收录", ""), ("审核通过", "other-id")):
            file = self.review({**row, "审核状态": status, "归并主条目": duplicate})
            self.assertEqual(approve(file, report)["articles"], [])
        file = self.review({**row, "审核状态": "审核通过", "摘要中文_人工": "人工核实的简述"})
        approved = approve(file, report)
        item = approved["articles"][0]
        self.assertEqual(item["summaryZh"], "人工核实的简述")
        self.assertEqual(set(item), KEYS)
        output = self.root / "news.json"
        self.assertTrue(export(approved, output))
        self.assertFalse(export(approved, output))
        validate_public(read_json(output))
        revoked = self.review({**row, "审核状态": "不予收录"})
        self.assertEqual(approve(revoked, {"results": []}, approved)["articles"], [])

    def test_existing_approved_news_survives_unrelated_candidate_run(self):
        row = {"article_id": ID, "分类_人工": "风险预警", "审核状态": "审核通过"}
        approved = approve(self.review(row), {"results": [ARTICLE]})
        self.assertEqual(approve(self.review(), {"results": []}, approved), approved)
        with self.assertRaises(ValueError):
            approve(self.review(row), {"results": [{**ARTICLE, "status": "unverified"}]})

    def test_preview_and_format_validation(self):
        approved = approve(self.review({"article_id": ID, "分类_人工": "风险预警", "审核状态": "审核通过"}),
                           {"results": [ARTICLE]})
        output = self.root / "news.json"
        export(approved, output, demo=True)
        with self.assertRaises(ValueError):
            validate_public(read_json(output))
        output.write_text('{"articles":[]}', encoding="utf8")
        self.assertFalse(export({"articles": []}, output))

    def test_review_sheet_preserves_human_edits(self):
        path = self.review({"article_id": ID, "审核状态": "审核通过", "分类_人工": "风险预警",
                            "摘要中文_人工": "已核对的文字"})
        review_sheet(path, {"results": [ARTICLE]})
        with path.open(encoding="utf-8-sig", newline="") as handle:
            row = next(csv.DictReader(handle))
        self.assertEqual(row["审核状态"], "审核通过")
        self.assertEqual(row["摘要中文_人工"], "已核对的文字")
        self.assertEqual(row["原文链接"], URL)
