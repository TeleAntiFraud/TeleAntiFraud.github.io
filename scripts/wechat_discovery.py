"""Find candidate links in public WeChat albums, RSS and curated government lists."""

from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from html import unescape
from html.parser import HTMLParser
import re
from urllib.error import HTTPError
from urllib.parse import parse_qsl, urlsplit
from xml.etree import ElementTree as ET

from collect_wechat_news import CST, HOST, MARKERS, MESSAGE_ID, identity, public_url, query_identity
from news_search import DATE_TEXT

RSS_HOST = "wechat2rss.xlab.app"
LIST_HOSTS = {"jxj.wuhan.gov.cn"}
TOPIC = re.compile(
    r"反诈|防诈|涉诈|电诈|诈骗|反欺诈|骗术|骗局|防骗|被骗|骗取钱财|刷单返利|杀猪盘|96110|"
    r"钓鱼(?:网站|短信|邮件|链接)|(?:短信|网络|文档|邮件)钓鱼|虚假投资|仿冒贷|"
    r"(?:仿冒|山寨|涉诈|高风险)\s*App|冒充(?:客服|公检法|银行|领导)", re.I)


def article_link(value):
    # Some first-party album entries still use http. Never request them over HTTP.
    value = unescape(value.strip())
    if value.startswith("http://mp.weixin.qq.com/"):
        value = "https://" + value[7:]
    return public_url(value)


def subscription_url(value):
    url = article_link(value)
    parts = urlsplit(url)
    if len(url) > 1024 or not url.isascii() or any(ord(c) <= 32 for c in url):
        raise ValueError("Unexpected subscription link")
    if parts.path == "/s":
        params = parse_qsl(parts.query, keep_blank_values=True)
        keys = {key for key, _ in params}
        if (len(keys) != len(params) or not identity(query_identity(url))
                or not keys <= {"__biz", "mid", "idx", "sn", "chksm", "scene"}):
            raise ValueError("Unexpected article parameters")
    elif parts.query:
        raise ValueError("Expected a direct short link")
    return url


def link_key(url):
    path = urlsplit(url).path
    return identity(query_identity(url)) or (path if path != "/s" else url)


class Album(HTMLParser):
    """Each list item carries a link and a timestamp, not necessarily in date order."""

    def __init__(self):
        super().__init__()
        self.items = []
        self.current = None
        self.read_time = False

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "li" and fields.get("data-link"):
            self.current = [fields["data-link"], fields.get("data-title") or "", ""]
        elif tag == "span" and "js_article_create_time" in (fields.get("class") or "").split():
            self.read_time = True

    def handle_data(self, data):
        if self.current and self.read_time:
            self.current[2] += data.strip()

    def handle_endtag(self, tag):
        if tag == "span":
            self.read_time = False
        if tag == "li" and self.current:
            self.items.append(self.current)
            self.current = None


def rss_items(raw):
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper() or b"\0" in raw:
        raise ValueError("Unexpected feed declaration")
    root = ET.fromstring(raw)
    if root.tag != "rss":
        raise ValueError("Expected RSS")
    # Use only the entry link. Never follow links embedded in mirrored descriptions.
    return [(item.findtext("link", ""), item.findtext("title", ""), item.findtext("pubDate", ""))
            for item in root.findall("./channel/item")[:100]]


def listed_time(value):
    try:
        if re.fullmatch(r"\d{10}", value):
            return datetime.fromtimestamp(int(value), CST)
        match = DATE_TEXT.search(value)
        if match:
            return datetime(*map(int, match.groups()[:3]), tzinfo=CST)
        date = parsedate_to_datetime(value)
        return date.astimezone(CST) if date.tzinfo else None
    except (ValueError, TypeError, OverflowError, OSError):
        return None


def listing(source, read, parse_links, pause):
    biz = source["biz"]
    if not MESSAGE_ID.fullmatch(biz):
        raise ValueError("Invalid account")
    if "album" in source:
        if not re.fullmatch(r"[0-9]{1,22}", source["album"]):
            raise ValueError("Invalid album")
        url = f"https://{HOST}/mp/appmsgalbum?__biz={biz}&action=getalbum&album_id={source['album']}"
        raw, _ = read(url, {HOST}, 2_000_000)
        html = raw.decode("utf-8", "replace")
        album = Album()
        album.feed(html)
        album.close()
        if not album.items and (any(marker in html for marker in MARKERS) or "appmsgcaptcha" in html):
            raise PermissionError("WeChat verification required")
        return album.items
    if "rss" in source:
        if not re.fullmatch(r"[a-f0-9]{40}", source["rss"]):
            raise ValueError("Invalid subscription")
        url = f"https://{RSS_HOST}/feed/{source['rss']}.xml"
        for attempt in range(2):
            try:
                raw, _ = read(url, {RSS_HOST}, 5_000_000)
                return rss_items(raw)
            except (ET.ParseError, TimeoutError):
                # A truncated XML response can discard an entire feed.
                if attempt:
                    raise
                pause(3)
    url = source["page"]
    if urlsplit(url).scheme != "https" or urlsplit(url).netloc not in LIST_HOSTS:
        raise ValueError("Unexpected list URL")
    raw, _ = read(url, LIST_HOSTS, 3_000_000)
    return [(link, text, text) for link, text in parse_links(url, raw.decode("utf-8", "replace"))]


def subscriptions(sources, read, parse_links, cutoff, pause, backlog=()):
    """Return dated leads and non-sensitive per-source diagnostics, even on partial failure."""
    leads, stats, warnings = {}, [], []
    blocked = False
    album_read = False
    now = datetime.now(CST)
    accounts = {source["biz"]: source["name"] for source in sources}
    for item in backlog:
        if item["biz"] not in accounts:
            continue
        url = subscription_url(item["url"])
        if cutoff and item["date"] < cutoff.date().isoformat():
            continue
        leads[link_key(url)] = {**item, "source": accounts[item["biz"]], "url": url}
    for source in sources:
        name = source["name"]
        kind = "album" if "album" in source else "rss" if "rss" in source else "page"
        info = {"name": name, "kind": kind, "links": 0, "matched": 0}
        stats.append(info)
        if kind == "album":
            if blocked:
                info["error"] = "paused"
                continue
            if album_read:
                pause(3)
            album_read = True
        try:
            rows = listing(source, read, parse_links, pause)
        except (OSError, ValueError, ET.ParseError) as exc:
            if kind == "album" and (isinstance(exc, PermissionError) or
                                    isinstance(exc, HTTPError) and exc.code in {301, 302, 303, 307, 308, 403, 429}):
                blocked = True
            info["error"] = type(exc).__name__
            warnings.append(f"{name} · {info['error']}")
            continue
        for link, title, stamp in rows:
            try:
                url = subscription_url(link)
            except ValueError:
                continue
            biz = query_identity(url)["biz"]
            if biz and biz != source["biz"]:
                continue
            info["links"] += 1
            if kind == "rss" and not TOPIC.search(title):
                continue
            date = listed_time(stamp)
            if date and cutoff and date.date() < cutoff.date():
                continue
            info["matched"] += 1
            rank = date.timestamp() if date and date <= now else 0
            key = link_key(url)
            if kind == "page":
                title = re.sub(r"^\s*\d{1,2}\s+\d{4}-\d{2}\s+|\s+\d{4}-\d{2}-\d{2}\s*$", "", title)
            if key not in leads:
                leads[key] = {"url": url, "biz": source["biz"], "rank": rank, "source": name,
                              "title": " ".join(title.split())[:250],
                              "date": (date if rank else now).date().isoformat()}
        if not info["links"]:
            warnings.append(f"{name} · no usable WeChat links")
    # Prioritize curated anti-fraud lists. One restricted feed link should not
    # prevent the first-party sources or never-attempted articles from running.
    curated = {source["biz"] for source in sources if "rss" not in source}
    ordered = sorted(leads.values(), key=lambda item: (item.get("attempted", ""),
                                                       item["biz"] not in curated, -item["rank"]))
    return ordered, stats, warnings, blocked
