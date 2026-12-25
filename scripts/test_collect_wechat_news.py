"""Exercise WeChat parser boundaries and failure routing without the network."""

from email.message import Message
from io import BytesIO
import unittest
from unittest.mock import Mock
from urllib.error import HTTPError, URLError

from collect_wechat_news import extract, fetch, merge_results, public_url


SHORT = "https://mp.weixin.qq.com/s/test-short-link"
LONG = "https://mp.weixin.qq.com/s?__biz=MzI5NzA1NTU0NA%3D%3D&mid=2649803056&idx=2"
BIZ = "MzI5NzA1NTU0NA=="
HEAD = f"""<html><head>
<meta content="反诈文章测试" property="og:title">
<script>
var params = {{biz: "" || "{BIZ}", mid: "" || "2649803056" || "", idx: "2" || ""}};
var ct = '1781155702';
var nickname = htmlDecode("公安部刑侦局");
</script></head><body>"""
PARAGRAPH = "这是示例的一段文字用于回归测试正文文本提取。"
TEXT = PARAGRAPH * 4


def page(body, closing="</div>"):
    return HEAD + f"<div id='js_content'>{body}{closing}"


class WeChatTests(unittest.TestCase):
    def test_reads_full_container_and_skips_injected_script(self):
        html = page(f"<section>{TEXT}</section><script>bad()</script><p>最后一段</p>") + "<aside>页面相关推荐</aside>"
        article = extract(html, SHORT, True)
        self.assertEqual(article["status"], "text_extracted")
        self.assertTrue(article["container_closed"])
        self.assertIn("最后一段", article["body_text"])
        self.assertNotIn("页面相关推荐", article["body_text"])
        self.assertNotIn("bad()", article["body_text"])
        self.assertNotIn("body_text", extract(html, SHORT))

    def test_long_inline_html_and_nested_elements_have_no_fixed_cutoff(self):
        html = page(f'<div data-value="{"x" * 601_000}"><div>{TEXT}</div></div><p>最后一段</p>')
        article = extract(html, SHORT, True)
        self.assertEqual(article["body_text"], TEXT + "\n\n最后一段")
        self.assertEqual(article["status"], "text_extracted")

    def test_recommendations_inside_the_article_wrapper_are_excluded(self):
        html = page(f"<p>{TEXT}</p><p>喜欢此内容的人还喜欢</p><p>另一条推荐</p>")
        self.assertEqual(extract(html, SHORT, True)["body_text"], TEXT)

    def test_encoded_url_and_short_page_fields_deduplicate(self):
        short, long = (extract(page(TEXT), url) for url in (SHORT, LONG))
        self.assertEqual(short["article_id"], BIZ + ":2649803056:2")
        self.assertEqual(short["article_id"], long["article_id"])
        self.assertEqual(merge_results([short, long])[0]["aliases"], [LONG])

    def test_prefers_page_declarations_to_generic_bundle_fields(self):
        noise = """<script>const options = {ct: 0, mid: "9", nickname: "placeholder"};</script>"""
        row = extract(noise + page(TEXT), SHORT)
        self.assertEqual(row["status"], "text_extracted")
        self.assertEqual(row["article_id"], BIZ + ":2649803056:2")
        self.assertEqual(row["publisher_account"], "公安部刑侦局")

    def test_query_cannot_replace_a_conflicting_identity(self):
        self.assertEqual(extract(page(TEXT), LONG.replace("idx=2", "idx=1"))["status"], "unverified")
        without_id = page(TEXT).replace('2649803056', '')
        self.assertEqual(extract(without_id, LONG)["status"], "unverified")

    def test_incomplete_and_metadata_only_are_not_used_for_summary(self):
        self.assertEqual(extract(page(TEXT, ""), SHORT)["status"], "partial")
        self.assertEqual(extract(HEAD, SHORT)["status"], "metadata_only")
        self.assertEqual(extract(page("零星文字"), SHORT)["status"], "partial")

    def test_image_and_mixed_media_follow_review_rules(self):
        image = '<img data-src="//mmbiz.qpic.cn/example/picture">'
        pure = extract(page(image), SHORT, True)
        self.assertEqual(pure["status"], "media_only")
        self.assertEqual(pure["action"], "ocr_or_manual_review")
        self.assertEqual(pure["media"][0]["url"], "https://mmbiz.qpic.cn/example/picture")
        mixed = extract(page(TEXT + image), SHORT)
        self.assertEqual(mixed["status"], "mixed_media")
        self.assertNotIn("media", mixed)
        icon = '<img class="emoji" src="https://mmbiz.qpic.cn/example/emoji">'
        self.assertEqual(extract(page(TEXT + icon), SHORT)["status"], "text_extracted")

    def test_layout_change_and_explicit_error_pages(self):
        wrapper = HEAD + f'<section class="rich_media_content">{TEXT}</section>'
        self.assertEqual(extract(wrapper, SHORT)["status"], "text_extracted")
        self.assertEqual(extract("<title>验证</title><p>环境异常</p>", SHORT)["status"], "blocked")
        self.assertEqual(extract("<p>该内容已被发布者删除</p>", SHORT)["status"], "unavailable")
        self.assertEqual(extract("<p>其他页面</p>", SHORT)["status"], "retry")

    def test_url_validation_scrapes_article_pages_only(self):
        for invalid in ("https://mp.weixin.qq.com.evil.test/s/x", "https://mp.weixin.qq.com@evil.test/s",
                        "https://mp.weixin.qq.com/mp/profile_ext", "https://mp.weixin.qq.com:443/s/x",
                        "http://mp.weixin.qq.com/s/x"):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                public_url(invalid)
        self.assertEqual(public_url(SHORT + "#rd"), SHORT)

    def test_rate_limit_pauses_and_network_failure_retries_once(self):
        headers = Message()
        headers["Retry-After"] = "120"
        rate = Mock()
        rate.open.side_effect = HTTPError(SHORT, 429, "rate limit", headers, None)
        pause = Mock()
        value = fetch(SHORT, False, opener=rate, pause=pause)
        self.assertEqual((value["status"], value["retry_after_seconds"]), ("blocked", 120))
        rate.open.assert_called_once()
        pause.assert_not_called()
        body = BytesIO(page(TEXT).encode())
        body.geturl = lambda: SHORT
        network = Mock()
        network.open.side_effect = [URLError("timeout"), body]
        self.assertEqual(fetch(SHORT, False, opener=network, pause=pause)["status"], "text_extracted")
        pause.assert_called_once_with(3)

    def test_retries_truncated_article_and_returns_full_second_response(self):
        first = BytesIO(page(TEXT, "").encode())
        first.geturl = lambda: SHORT
        second = BytesIO(page(TEXT + "<p>最后一段</p>").encode())
        second.geturl = lambda: SHORT
        opener = Mock()
        opener.open.side_effect = [first, second]
        pause = Mock()
        self.assertIn("最后一段", fetch(SHORT, True, opener=opener, pause=pause)["body_text"])
        pause.assert_called_once_with(3)

    def test_dedup_keeps_more_useful_result_and_original_source(self):
        partial = extract(page(TEXT, ""), SHORT)
        full = extract(page(TEXT + "<p>最后一段</p>"), LONG)
        merged = merge_results([partial, full])
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0]["status"], "text_extracted")
        self.assertEqual(merged[0]["url"], LONG)
        self.assertEqual(merged[0]["aliases"], [SHORT])
