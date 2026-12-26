"""Check candidate discovery, OCR routing and the manual publication boundary."""

import csv
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from collect_wechat_news import CST
from update_news import (
    approve, discover, export, parse_links, public_candidates, read_json, recognize, review_sheet, scan,
    validate_public,
)
from news_search import extract_official, government_url, official_id, search
from news_review_queue import merge
from wechat_discovery import subscriptions

URL = "https://mp.weixin.qq.com/s/sample"
ID = "MzI5NzA1NTU0NA==:2649803056:1"
ARTICLE = {"article_id": ID, "title": "反诈新闻示例", "publisher_account": "新闻发布方",
           "publish_time": "2025-06-11T13:28+08:00", "url": URL, "status": "mixed_media",
           "body_text": "Private article text", "images": 3}
KEYS = {"id", "title", "publisher", "published", "url", "category", "summaryZh", "summaryEn", "origin", "partners"}


class WeChatDiscoveryTests(unittest.TestCase):
    biz = ID.split(":")[0]
    album = {"name": "反诈合集", "biz": biz, "album": "12345"}
    feed = {"name": "订阅号", "biz": biz, "rss": "a" * 40}
    now = datetime.now(CST)
    recent = now.isoformat(timespec="minutes")
    config = {"articles": [], "officialPages": [], "wechatMaxAgeDays": 30}

    def sources(self, sources, html):
        return subscriptions(sources, lambda *a: (html.encode(), "text/html"), parse_links,
                             self.now - timedelta(days=30), lambda _: None)

    def test_album_ignores_position_and_normalizes_original_url(self):
        def entry(mid, days):
            stamp = int((self.now - timedelta(days=days)).timestamp())
            return (f'<li data-link="http://mp.weixin.qq.com/s?__biz={self.biz}&amp;mid={mid}&amp;idx=1#rd" '
                    f'data-title="风险提醒"><span class="js_article_create_time item">{stamp}</span></li>')
        raw = entry(1, 65) + entry(2, 4) + entry(3, 1) + entry(3, 1)
        leads, stats, warnings, blocked = self.sources([self.album], raw)
        self.assertFalse(blocked or warnings)
        self.assertEqual(stats[0]["links"], 4)
        self.assertEqual([lead["url"] for lead in leads],
                         [f"https://mp.weixin.qq.com/s?__biz={self.biz}&mid={mid}&idx=1" for mid in (3, 2)])

    def test_feed_retries_truncation_and_never_uses_mirrored_links(self):
        data = (f'<rss><channel><item><title>反诈新闻</title><link>{URL}</link>'
                '<description>https://mp.weixin.qq.com/s/embedded</description></item>'
                f'<item><title>旅游</title><link>{URL}2</link></item>'
                '<item><title>电诈</title><link>https://mp.weixin.qq.com.evil.test/s/1</link></item>'
                '<item><title>诈骗</title><link>https://mp.weixin.qq.com/s?__biz=MzA5MzE5MDAzOA==&amp;mid=4&amp;idx=2</link></item>'
                f'<item><title>涉诈</title><link>{URL}3?token=private</link></item></channel></rss>')
        attempts = iter([b"<rss>", data.encode()])
        leads, _, warnings, _ = subscriptions([self.feed], lambda *_: (next(attempts), "text/xml"),
                                              parse_links, None, lambda _: None)
        self.assertEqual([x["url"] for x in leads], [URL])
        self.assertEqual(warnings, [])
        leads, _, warnings, _ = self.sources([self.feed], '<!DOCTYPE rss><rss/>')
        self.assertFalse(leads)
        self.assertTrue(warnings)

    def test_official_list_dates_and_plaintext(self):
        page = {"name": "市级反诈专栏", "biz": self.biz, "page": "https://jxj.wuhan.gov.cn/list.html"}
        raw = (f'<a href="{URL}">17 2020-01 当心诈骗 2020-01-17</a>请阅读 {URL}2。'
               f'<script>var example="{URL}3"</script>')
        leads, *_ = self.sources([page], raw)
        self.assertEqual([x["url"] for x in leads], [URL + "2"])

    def test_verification_blocks_batch_but_keeps_only_metadata_for_next_run(self):
        rss = f'<rss><channel><item><title>电诈预警</title><link>{URL}</link></item></channel></rss>'
        def read(url, *_):
            return (rss if "xlab.app" in url else "请完成验证").encode(), ""
        report = scan({**self.config, "wechatSources": [self.album, self.feed]}, [], 4, False, 0,
                      read=read, get=lambda *_: self.fail("should pause"), pause=lambda _: None)
        self.assertTrue(report["wechatPaused"])
        self.assertEqual(report["wechatChecked"], 0)
        report["pendingLinks"][0]["body_text"] = "must not be copied"
        previous = merge(report, {})
        self.assertEqual(previous["results"], [])
        self.assertNotIn("body_text", previous["pendingLinks"][0])
        self.assertEqual(previous["pendingLinks"][0]["url"], URL)
        self.assertEqual(report["results"], [])
        resumed = scan({**self.config, "wechatSources": [self.feed]}, [], 4, False, 0,
                       get=lambda *_: {**ARTICLE, "publish_time": self.recent},
                       read=lambda *_: (b"<rss/>", ""), previous=previous)
        self.assertEqual(resumed["wechatVerified"], 1)
        queue = merge(resumed, previous)
        self.assertFalse(queue["pendingLinks"])
        again = scan({**self.config, "wechatSources": [self.feed]}, [], 4, False, 0, read=read,
                     get=lambda *_: self.fail("already queued"), previous=queue)
        self.assertEqual(again["wechatKnownSkipped"], 1)
        self.assertEqual(merge(again, queue), queue)

    def test_publisher_date_and_topic_must_match_at_original(self):
        rss = f'<rss><channel><item><title>电诈预警</title><link>{URL}</link></item></channel></rss>'
        cfg = {**self.config, "wechatSources": [self.feed]}
        for change, key in [({"article_id":"MzA5MzE5MDAzOA==:44:1"}, "wechatAccountSkipped"),
                            ({"publish_time":"2020-01-01T00:00+08:00"}, "wechatStaleSkipped"),
                            ({"title":"放假通知"}, "wechatUnrelatedSkipped")]:
            with self.subTest(key=key):
                report = scan(cfg, [], 2, False, 0, read=lambda *_: (rss.encode(), ""),
                              get=lambda *_: {**ARTICLE, "publish_time":self.recent, **change})
                self.assertEqual(report[key], 1)
                self.assertFalse(report["results"] or report["pendingLinks"])

    def test_blocked_item_does_not_starve_untried_link(self):
        rss = (f'<rss><channel><item><title>电诈预警</title><link>{URL}</link></item>'
               f'<item><title>反诈</title><link>{URL}2</link></item></channel></rss>')
        cfg = {**self.config, "wechatSources": [self.feed]}
        def run(previous, get):
            return scan(cfg, [], 2, False, 0, previous=previous, get=get, pause=lambda _:None,
                        read=lambda *_: (rss.encode(), ""))
        first = run({}, lambda url, _: {"status": "blocked", "url": url})
        self.assertEqual(first["wechatChecked"], 1)
        self.assertEqual(len(first["pendingLinks"]), 2)
        calls = []
        def get(url, _):
            calls.append(url)
            return {**ARTICLE, "url":url, "publish_time":self.recent}
        second = run(merge(first, {}), get)
        self.assertEqual(calls, [URL + "2"])
        self.assertEqual([x["url"] for x in second["pendingLinks"]], [URL])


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

    def test_discovered_wechat_archive_is_skipped_but_manual_input_survives(self):
        config = {"articles": [URL], "officialPages": [], "wechatMaxAgeDays": 30}
        automatic = scan(config, [], 10, False, 0, get=lambda *_: ARTICLE)
        self.assertEqual(automatic["results"], [])
        self.assertEqual(automatic["wechatStaleSkipped"], 1)
        manual = scan(config, [URL], 10, False, 0, get=lambda *_: ARTICLE)
        self.assertEqual(manual["results"], [ARTICLE])

    def test_recent_official_original_can_surface_a_wechat_link(self):
        from datetime import datetime
        from collect_wechat_news import CST
        site = "https://www.tj.gov.cn/test.html"
        today = datetime.now(CST).date().isoformat()
        feed = f"<rss><channel><item><title>反诈宣传</title><link>{site}</link></item></channel></rss>"
        original = (f'<meta name="ArticleTitle" content="反诈宣传"><meta name="PubDate" content="{today}">'
                    '<div class="TRS_UEDITOR">' + '开展电信网络诈骗防范宣传活动。' * 12
                    + f'<a href="{URL}">公众号原文</a></div>')

        def get_page(url, *_):
            return (original if url == site else feed).encode(), "text/html"

        report = scan({"articles": [], "officialPages": [], "searchQueries": ["反诈"], "wechatMaxAgeDays": 30},
                      [], 6, False, 0, read=get_page,
                      get=lambda url, _: {**ARTICLE, "url": url, "publish_time": today + "T00:00+08:00"})
        self.assertEqual(report["wechatSourceLinks"], 1)
        self.assertEqual(report["wechatVerified"], 1)
        self.assertEqual(report["officialVerified"], 1)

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

    def test_browser_queue_keeps_public_metadata_and_previous_candidates(self):
        enriched = {**ARTICLE, "ocr": {"recognized": 2, "detected": 3, "pages": ["private excerpt"]}}
        first = merge({"results": [enriched]}, {})
        row = first["results"][0]
        self.assertNotIn("body_text", row)
        self.assertNotIn("pages", row["ocr"])
        self.assertEqual(merge({"results": [{**enriched, "status": "retry"}]}, first), first)
        self.assertEqual(merge({"results": [{**enriched, "status": "unavailable"}]}, first)["results"], [])

    def test_category_signals_survive_collection_without_exposing_text(self):
        article = {**ARTICLE, "body_text": "内部样例：开展反诈宣传，提醒大家。",
                   "ocr": {"pages": [{"text": "图片内容：高风险 APP 清单"}]}}
        public = public_candidates({"results": [article]})
        row = merge(public, {})["results"][0]
        self.assertEqual(row["categorySignals"], {
            "body": ["反诈宣传", "宣传"], "ocr": ["高风险App"]})
        self.assertNotIn("内部样例", str(public))
        self.assertNotIn("图片内容", str(row))
        self.assertNotIn("category", row)
        self.assertEqual(merge({"results": [article]}, {})["results"][0], row)

    def test_ignore_untrusted_signals_and_partial_text(self):
        article = {**ARTICLE, "body_text": "", "categorySignals": {"body": ["任意输入"]}}
        partial = {**ARTICLE, "status": "partial", "body_text": "反诈宣传"}
        for record in (article, partial):
            row = merge({"results": [record]}, {})["results"][0]
            self.assertNotIn("categorySignals", row)

    def test_csv_export_preserves_browser_rejections(self):
        ignored = {"articles": [], "rejectedIds": [ID]}
        self.assertEqual(approve(self.review(), {"results": []}, ignored), ignored)
        row = {"article_id": ID, "审核状态": "审核通过", "分类_人工": "风险预警"}
        approved = approve(self.review(row), {"results": [ARTICLE]}, ignored)
        self.assertNotIn("rejectedIds", approved)
        self.assertEqual(approved["articles"][0]["id"], ID)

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
