"""Search public news feeds and verify official anti-fraud articles at source."""

from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from hashlib import sha256
from html import unescape
import re
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit
from xml.etree import ElementTree as ET

from collect_wechat_news import ArticleHTML, CST, as_text, public_url, published_time

SEARCH_HOST = "www.bing.com"
FOCUS = re.compile(r"反诈|反詐|电信(?:网络)?诈骗|電信(?:網絡)?詐騙|涉诈|涉詐|防骗|防騙|钓鱼(?:网站|短信)|96110")
BODIES = {"trs_editor", "trs_ueditor", "contentinner", "article-detail", "article", "article-body",
          "article_content", "pages_content", "contentarticle", "zoom"}
SITE_BODIES = {
    "www.hmo.gov.cn": {"text_area"},
    "www.tongren.gov.cn": {"article-detail-inner"},
    "yzcity.gov.cn": {"zoomcon"},
}
DATE_TEXT = re.compile(r"(20\d{2})[-年/.](\d{1,2})[-月/.](\d{1,2})(?:日)?(?:\s+(\d{1,2}):(\d{2}))?")
SOURCES = {
    "www.hmo.gov.cn": "国务院港澳事务办公室", "yzcity.gov.cn": "永州市人民政府",
    "www.tj.gov.cn": "天津政务网", "www.tongren.gov.cn": "铜仁市人民政府",
    "legalinfo.moj.gov.cn": "智慧普法平台", "www.miit.gov.cn": "工业和信息化部",
    "www.spp.gov.cn": "最高人民检察院", "www.nxgy.gov.cn": "固原市人民政府",
    "www.gov.cn": "中国政府网", "www.mps.gov.cn": "公安部",
}


def government_url(value):
    parts = urlsplit(value.strip())
    host = parts.hostname or ""
    if (parts.scheme not in {"https", "http"} or parts.netloc.lower() != host
            or not re.fullmatch(r"(?:[a-z0-9-]+\.)+gov\.cn", host)
            or not parts.path.startswith("/") or parts.path.endswith("/")
            or not re.search(r"(?:\.s?html?|/content_\d+)$", parts.path, re.I)):
        raise ValueError("Expected an article on a government domain")
    # Official HTML publishers commonly use HTTP links for the same HTTPS article.
    return urlunsplit(("https", host, parts.path, "", ""))


def official_id(url):
    return "gov-" + sha256(government_url(url).encode()).hexdigest()[:24]


def result_url(link):
    parts = urlsplit(link)
    if parts.netloc.lower() in {"www.bing.com", "bing.com"} and parts.path == "/news/apiclick.aspx":
        return parse_qs(parts.query).get("url", [""])[0]
    return link


def search(queries, read):
    official, wechat, warnings = {}, [], []
    rank = {}
    for query in queries:
        url = f"https://{SEARCH_HOST}/news/search?" + urlencode({"q": query, "format": "rss", "setlang": "zh-cn"})
        try:
            raw, _ = read(url, {SEARCH_HOST}, 800_000)
            if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
                raise ValueError("Unexpected feed declaration")
            feed = ET.fromstring(raw)
            if feed.tag != "rss":
                raise ValueError("Unexpected search response")
        except (OSError, ValueError, ET.ParseError) as error:
            warnings.append(f"{query} · {type(error).__name__}")
            continue
        for item in feed.findall("./channel/item")[:30]:
            title = " ".join(item.findtext("title", "").split())
            link = result_url(item.findtext("link", ""))
            try:
                wechat.append(public_url(link))
                continue
            except ValueError:
                pass
            try:
                source = government_url(link)
            except ValueError:
                continue
            if FOCUS.search(title):
                official.setdefault(source, title)
                try:
                    date = parsedate_to_datetime(item.findtext("pubDate", ""))
                    if date.tzinfo is not None:
                        rank[source] = max(rank.get(source, 0), date.timestamp())
                except (TypeError, ValueError, OverflowError):
                    pass
    ordered = sorted(official, key=lambda url: rank.get(url, 0), reverse=True)
    return {url: official[url] for url in ordered}, list(dict.fromkeys(wechat)), warnings


class OfficialHTML(ArticleHTML):
    def __init__(self, host):
        super().__init__()
        self.body_markers = SITE_BODIES.get(host, BODIES)
        self.dates = []
        self.sources = []

    def handle_starttag(self, tag, attrs):
        fields = {key: value or "" for key, value in attrs}
        markers = set(fields.get("class", "").lower().split()) | {fields.get("id", "").lower()}
        if not self.root and markers & self.body_markers:
            attrs = [(k, v) for k, v in attrs if k != "id"] + [("id", "js_content")]
        if not self.root:
            if tag == "h1" and not self.heading:
                self.capture = tag, self.heading
            elif tag in {"time", "publishtime"} or markers & {"date", "pubdate", "pubtime", "c_time"}:
                self.capture = tag, self.dates
                if fields.get("datetime"):
                    self.dates.append(fields["datetime"])
            elif markers & {"source", "ly", "c_ly"}:
                self.capture = tag, self.sources
        super().handle_starttag(tag, attrs)


def page_date(raw, meta):
    for key in ("pubdate", "article:published_time", "publishdate", "publishtime", "datepublished"):
        value = published_time(meta.get(key))
        if value:
            return value
    text = unescape(re.sub(r"<[^>]*>", " ", raw))
    match = DATE_TEXT.search(" ".join(text.split()))
    if not match:
        return None
    year, month, day, hour, minute = (int(n or 0) for n in match.groups())
    try:
        return published_time(datetime(year, month, day, hour, minute, tzinfo=CST).isoformat())
    except ValueError:
        return None


def extract_official(raw, url, *, max_age_days):
    host = urlsplit(url).netloc
    document = OfficialHTML(host)
    document.feed(raw)
    document.close()
    metadata = {key.lower(): value for key, value in document.meta.items()}
    title = metadata.get("articletitle") or metadata.get("og:title") or as_text(document.heading)
    text = as_text(document.text)
    count = len(re.sub(r"\s", "", text))
    if not title or not FOCUS.search(title) or not FOCUS.search(text) or not document.closed or count < 80:
        return None
    published = page_date(" ".join(document.dates), metadata)
    if not published or datetime.now(CST) - datetime.fromisoformat(published) > timedelta(days=max_age_days):
        return None
    source = metadata.get("contentsource") or metadata.get("articlesource")
    if not source:
        prefix = " ".join(" ".join(document.sources).split())
        match = re.search(r"(?:新闻来源|信息来源|来源)\s*[:：]\s*([^\s]{2,35})", prefix)
        source = match[1] if match else metadata.get("sitename") or SOURCES.get(host, host)
    return {"article_id": official_id(url), "channel": "government", "url": url,
            "title": " ".join(title.split()), "publisher_account": " ".join(source.split()),
            "publish_time": published, "status": "text_extracted", "action": "check_source_and_review",
            "body_chars": count, "body_text": text, "images": 0, "container_closed": True}
