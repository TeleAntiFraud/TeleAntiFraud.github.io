"""Collect public WeChat article metadata and assess the extraction result."""

import argparse
import csv
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, unquote, urljoin, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

HOST = "mp.weixin.qq.com"
CST = timezone(timedelta(hours=8))
MAX_HTML = 16 * 1024 * 1024
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
MESSAGE_ID = re.compile(r"[A-Za-z0-9+/]{8,}={0,2}")
ARTICLE_PATH = re.compile(r"/s(?:/[\w-]+)?/?", re.ASCII)
BLOCK = {"p", "div", "section", "article", "li", "ul", "ol", "h1", "h2", "h3", "h4",
         "h5", "h6", "blockquote", "tr", "br", "hr", "figure", "figcaption"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
        "param", "source", "track", "wbr"}
SKIP = {"script", "style", "svg", "template", "noscript", "button"}
MARKERS = ("环境异常", "访问过于频繁", "完成安全验证", "请完成验证", "请在微信客户端打开",
           "请在微信客户端中打开", "请在微信中打开")
REMOVED = ("该内容已被发布者删除", "该内容因违规无法查看", "该内容已无法查看", "该内容不存在")
FOOTER_HEADINGS = {"喜欢此内容的人还喜欢", "作者推荐", "继续滑动看下一个", "相关推荐"}
ACTIONS = {
    "text_extracted": "draft_summary",
    "mixed_media": "draft_from_text_and_review_media",
    "media_only": "ocr_or_manual_review",
    "partial": "retry_then_review",
    "metadata_only": "link_candidate_only",
    "unverified": "verify_identity_before_review",
    "blocked": "retry_later_and_pause_batch",
    "retry": "retry_later",
    "unavailable": "verify_source_availability",
    "invalid": "correct_input_url",
}


def public_url(value):
    value = unescape(value.strip())
    parts = urlsplit(value)
    if (parts.scheme != "https" or parts.netloc.lower() != HOST
            or not ARTICLE_PATH.fullmatch(parts.path)):
        raise ValueError("Expected a public HTTPS mp.weixin.qq.com/s article URL")
    return urlunsplit(("https", HOST, parts.path.rstrip("/"), parts.query, ""))


def query_identity(url):
    query = parse_qs(urlsplit(url).query)
    return {key: query.get(param, [""])[0].replace(" ", "+")
            for key, param in (("biz", "__biz"), ("mid", "mid"), ("idx", "idx"))}


def identity(values):
    biz, mid, idx = (values[k] for k in ("biz", "mid", "idx"))
    if MESSAGE_ID.fullmatch(biz) and re.fullmatch(r"[1-9]\d{0,19}", mid) and re.fullmatch(r"[1-9]\d?", idx):
        return f"{biz}:{mid}:{idx}"
    return None


def clean(value):
    value = re.sub(r"[\u200b-\u200d\ufeff]", "", unescape(value))
    return "\n\n".join(part for line in value.splitlines() if (part := " ".join(line.split())))


def as_text(chunks):
    return clean("".join(chunks))


def metadata_title(chunks):
    return " ".join(as_text(chunks).split())


def media_url(value):
    if not value:
        return None
    try:
        parsed = urlsplit(urljoin(f"https://{HOST}/", unescape(value)))
        if parsed.scheme != "https" or parsed.username or parsed.password or parsed.port is not None:
            return None
    except ValueError:
        return None
    host = parsed.hostname or ""
    if host == HOST or host.endswith(".qpic.cn") or host.endswith(".qlogo.cn"):
        return urlunsplit((parsed.scheme, host, parsed.path, parsed.query, ""))
    return None


class ArticleHTML(HTMLParser):
    """Track the actual article element and extract visible text in its bounds."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta = {}
        self.canonical = ""
        self.scripts = []
        self.page_text = []
        self.title_text = []
        self.heading = []
        self.publisher = []
        self.text = []
        self.media = {}
        self.root = None
        self.depth = 0
        self.closed = False
        self.suppressed = []
        self.capture = None
        self.script_depth = False

    def handle_starttag(self, tag, pairs):
        attrs = {k: v or "" for k, v in pairs}
        classes = set(attrs.get("class", "").split())
        identifier = attrs.get("id", "")
        if self.depth:
            if tag == self.root:
                self.depth += 1
            if self.suppressed:
                if tag not in VOID:
                    self.suppressed.append(tag)
                return
            if tag in SKIP or "hidden" in attrs or attrs.get("aria-hidden") == "true":
                if tag not in VOID:
                    self.suppressed.append(tag)
                return
            if tag in BLOCK:
                self.text.append("\n")
            if tag in {"img", "mpvoice", "mp-video", "video", "audio", "iframe", "mp-common-mpaudio"}:
                self.capture_media(tag, attrs, classes)
            return

        if not self.root and (identifier == "js_content" or
                              "rich_media_content" in classes or attrs.get("itemprop") == "articleBody"):
            self.root, self.depth = tag, 1
        elif tag == "meta":
            key = attrs.get("property") or attrs.get("name")
            if key and attrs.get("content"):
                self.meta.setdefault(key, attrs["content"])
        elif tag == "link" and attrs.get("rel", "").lower() == "canonical":
            self.canonical = attrs.get("href", "")
        elif tag == "script":
            self.script_depth = True
        elif tag == "title":
            self.capture = tag, self.title_text
        elif identifier == "activity-name" or "rich_media_title" in classes:
            self.capture = tag, self.heading
        elif identifier == "js_name":
            self.capture = tag, self.publisher

    def handle_endtag(self, tag):
        if self.depth:
            if tag in self.suppressed:
                while self.suppressed.pop() != tag:
                    pass
            elif not self.suppressed and tag in BLOCK:
                self.text.append("\n")
            if tag == self.root:
                self.depth -= 1
                if not self.depth:
                    self.closed = True
                    self.suppressed.clear()
            return
        if self.capture and self.capture[0] == tag:
            self.capture = None
        if tag == "script":
            self.script_depth = False

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_data(self, data):
        if self.depth:
            if not self.suppressed:
                self.text.append(data)
        elif self.script_depth:
            self.scripts.append(data)
        else:
            if self.capture:
                self.capture[1].append(data)
            if len(self.page_text) < 120:
                self.page_text.append(data[:200])

    def capture_media(self, tag, attrs, classes):
        # Inline emoji and pixel trackers carry little information for review.
        if (classes & {"emoji", "rich_pages_emoji", "weui-emoticon"}
                or attrs.get("width") in {"0", "1"} or attrs.get("height") in {"0", "1"}):
            return
        if tag == "img":
            address = (attrs.get("data-src") or attrs.get("data-original")
                       or attrs.get("data-lazy-src") or attrs.get("src"))
            link = media_url(address)
            if link:
                self.media[("image", link)] = {"kind": "image", "url": link}
            elif address and not address.startswith("data:"):
                self.media.setdefault(("image", address), {"kind": "image"})
        else:
            kind = "audio" if tag in {"audio", "mpvoice", "mp-common-mpaudio"} else "embedded"
            address = attrs.get("src") or attrs.get("data-src") or attrs.get("voice_encode_fileid")
            self.media.setdefault((kind, address or str(len(self.media))), {"kind": kind})


# WeChat can use alternatives such as mid: "" || "2649803056" || "".
JS_ATOM = r"""(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\d+)"""
JS_CHOICES = rf"{JS_ATOM}(?:\s*\|\|\s*{JS_ATOM})*"


def decode_js(value):
    if value.startswith('"'):
        try:
            return unescape(json.loads(value))
        except ValueError:
            pass
    if value[0] in "\"'":
        value = value[1:-1]
    value = re.sub(r"\\(?:u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2}))",
                   lambda match: chr(int(match.group(1) or match.group(2), 16)), value)
    value = re.sub(r"""\\(['"/\\])""", r"\1", value)
    return unescape(value.replace(r"\n", "\n").replace(r"\r", "\r"))


def js_value(js, *names, valid=bool, declarations_only=False):
    fields = "|".join(re.escape(name) for name in names)
    value_pattern = rf"\s*(?:htmlDecode\(\s*)?({JS_CHOICES})"
    # WeChat's bundle also contains unrelated object fields named ct, mid, etc.
    declaration = rf"\b(?:var|let|const)\s+(?:{fields})\s*=" + value_pattern
    object_field = r"""(?:[{,]\s*|\bwindow\.)""" + rf"""["']?(?:{fields})["']?\s*[:=]""" + value_pattern
    patterns = (declaration,) if declarations_only else (declaration, object_field)
    for pattern in patterns:
        for match in re.finditer(pattern, js):
            for token in re.findall(JS_ATOM, match[1]):
                value = decode_js(token).strip()
                if valid(value):
                    return value
    return ""


def published_time(value, now=None):
    if not value:
        return None
    try:
        if re.fullmatch(r"\d{10}(?:\d{3})?", value):
            timestamp = int(value) / (1000 if len(value) == 13 else 1)
            date = datetime.fromtimestamp(timestamp, CST)
        else:
            date = datetime.fromisoformat(value.replace("Z", "+00:00"))
            date = date.replace(tzinfo=CST) if date.tzinfo is None else date.astimezone(CST)
    except (ValueError, OverflowError, OSError):
        return None
    now = now or datetime.now(CST)
    return date.isoformat(timespec="minutes") if date.year >= 2014 and date <= now + timedelta(minutes=5) else None


def result(url, status, *, reason=None, **fields):
    return {"url": url, "status": status, "action": ACTIONS[status],
            **({"reason": reason} if reason else {}), **fields}


def article_identity(doc, js, url):
    # The request query alone is not evidence of the identity returned by WeChat.
    def account(value):
        return unquote(value).replace(" ", "+")

    def read_identity(block, declarations_only):
        return identity({
            "biz": account(js_value(block, "appuin", "biz", "__biz", declarations_only=declarations_only,
                                    valid=lambda value: MESSAGE_ID.fullmatch(account(value)))),
            "mid": js_value(block, "mid", "appmsgid", declarations_only=declarations_only,
                            valid=lambda value: re.fullmatch(r"[1-9]\d{0,19}", value)),
            "idx": js_value(block, "idx", "itemidx", declarations_only=declarations_only,
                            valid=lambda value: re.fullmatch(r"[1-9]\d?", value)),
        })

    identities = {read_identity(js, True)}
    for candidate in (doc.canonical, doc.meta.get("og:url", ""), js_value(js, "msg_link", "msgLink")):
        try:
            identities.add(identity(query_identity(public_url(candidate))))
        except ValueError:
            continue
    identities.discard(None)
    if not identities:
        # Accept a fallback object only when it carries the entire article identity.
        for match in re.finditer(r"\{[^{}]{0,1500}\}", js):
            block = match[0]
            if "biz" in block and "mid" in block and "idx" in block:
                identities.add(read_identity(block, False))
        identities.discard(None)
    if len(identities) != 1:
        return None, len(identities) > 1
    found = identities.pop()
    from_page = dict(zip(("biz", "mid", "idx"), found.split(":")))
    requested = query_identity(url)
    conflict = any(requested[k] and from_page[k] and requested[k] != from_page[k] for k in from_page)
    return None if conflict else found, conflict


def extract(raw, url, include_text=False):
    doc = ArticleHTML()
    doc.feed(raw)
    doc.close()
    js = "\n".join(doc.scripts)
    title = (doc.meta.get("og:title") or metadata_title(doc.heading)
             or js_value(js, "msg_title") or metadata_title(doc.title_text))
    publisher = (metadata_title(doc.publisher) or js_value(js, "nickname")
                 or doc.meta.get("og:article:author") or doc.meta.get("article:author", ""))
    timestamp = js_value(js, "ct", "publish_time", "oriCreateTime", valid=published_time)
    published = published_time(timestamp or doc.meta.get("article:published_time"))
    if not (publisher and published):
        message = " ".join([title, *doc.page_text])
        if any(marker in message for marker in REMOVED):
            return result(url, "unavailable", reason="article removed or unavailable at source")
        if any(marker in message for marker in MARKERS) or re.search(r"wappoc_appmsgcaptcha|appmsgcaptcha", raw[:150000], re.I):
            return result(url, "blocked", reason="verification or rate-limit page")
    if not title or not publisher or not published or title in {"微信公众平台", "微信", "Weixin Official Accounts Platform"}:
        return result(url, "retry", reason="article metadata missing")

    paragraphs = as_text(doc.text).split("\n\n")
    for index, paragraph in enumerate(paragraphs):
        if paragraph in FOOTER_HEADINGS:
            paragraphs = paragraphs[:index]
            break
    body = "\n\n".join(paragraphs)
    count = len(re.sub(r"\s", "", body))
    media = list(doc.media.values())
    article_id, conflict = article_identity(doc, js, url)
    fields = dict(article_id=article_id, title=title, publisher_account=publisher, publish_time=published,
                  body_chars=count, paragraphs=body.count("\n\n") + 1 if body else 0,
                  container_closed=doc.closed, media_count=len(media),
                  images=sum(item["kind"] == "image" for item in media))
    if include_text:
        fields.update(body_text=body, media=media)
    if article_id is None:
        return result(url, "unverified", reason="article identity conflict" if conflict else "article ID not confirmed", **fields)
    if doc.root and not doc.closed:
        return result(url, "partial", reason="article container not closed", **fields)
    if media:
        if count < 40:
            return result(url, "media_only", reason="article relies on non-text media", **fields)
        return result(url, "mixed_media", **fields)
    if count >= 40:
        return result(url, "text_extracted", **fields)
    if count:
        return result(url, "partial", reason="only a small amount of text available", **fields)
    return result(url, "metadata_only", reason="article text is missing", **fields)


class ArticleRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        try:
            target = public_url(newurl)
        except ValueError:
            return None
        return super().redirect_request(request, fp, code, msg, headers, target)


def retry_after(headers):
    value = headers.get("Retry-After", "")
    if value.isdecimal():
        return int(value)
    if value:
        try:
            return max(0, int((parsedate_to_datetime(value) - datetime.now(timezone.utc)).total_seconds()))
        except (ValueError, TypeError):
            pass
    return None


def fetch(url, include_text, *, opener=None, pause=time.sleep):
    opener = opener or build_opener(ArticleRedirect())
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml"})
    for attempt in range(2):
        try:
            with opener.open(request, timeout=20) as response:
                raw = response.read(MAX_HTML + 1)
                if len(raw) > MAX_HTML:
                    return result(url, "partial", reason="page exceeds the HTML size limit")
                row = extract(raw.decode("utf-8", errors="replace"), response.geturl(), include_text)
                if row["status"] not in {"partial", "retry"} or attempt == 1:
                    if response.geturl() != url:
                        row["aliases"] = [url]
                    return row
        except HTTPError as error:
            if error.code in {403, 429} or (300 <= error.code < 400 and error.headers.get("Location")):
                seconds = retry_after(error.headers)
                return result(url, "blocked", reason=f"HTTP {error.code}", retry_after_seconds=seconds)
            if error.code in {404, 410}:
                return result(url, "unavailable", reason=f"HTTP {error.code}")
            if error.code < 500 or attempt == 1:
                return result(url, "retry", reason=f"HTTP {error.code}")
        except (URLError, TimeoutError, OSError):
            if attempt == 1:
                return result(url, "retry", reason="network request failed")
        pause(3)


def merge_results(records):
    """Deduplicate by a verified article ID, preferring usable text over failures."""
    rank = {"text_extracted": 6, "mixed_media": 6, "media_only": 5, "partial": 4,
            "metadata_only": 3, "unverified": 2}
    unique = {}
    for item in records:
        key = item.get("article_id") or item["url"]
        if key not in unique:
            unique[key] = item
            continue
        current = unique[key]
        order = lambda row: (rank.get(row["status"], 0), row.get("body_chars", 0))
        chosen = item if order(item) > order(current) else current
        urls = list(dict.fromkeys([current["url"], *current.get("aliases", []),
                                   item["url"], *item.get("aliases", [])]))
        unique[key] = {**chosen, "aliases": [url for url in urls if url != chosen["url"]]}
    return list(unique.values())


def input_urls(path):
    if path.suffix.lower() == ".csv":
        with path.open(encoding="utf-8-sig", newline="") as handle:
            return [row.get("原文链接") or row.get("url") or "" for row in csv.DictReader(handle)]
    return [line.strip() for line in path.read_text(encoding="utf-8-sig").splitlines()
            if line.strip() and not line.lstrip().startswith("#")]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("urls", nargs="*")
    parser.add_argument("--input", type=Path, help="URL list or WorkBuddy review CSV")
    parser.add_argument("--html", type=Path, help="Parse one locally saved HTML page offline")
    parser.add_argument("--output", type=Path, help="Write a local JSON report")
    parser.add_argument("--include-text", action="store_true", help="Keep article text and media URLs in the local report")
    args = parser.parse_args()
    seeds = args.urls + (input_urls(args.input) if args.input else [])
    if not seeds or (args.html and len(seeds) != 1):
        parser.error("Provide article URLs. Offline replay accepts exactly one URL.")
    rows = []
    paused = False
    for seed in dict.fromkeys(seed for seed in seeds if seed.strip()):
        try:
            url = public_url(seed)
        except ValueError:
            rows.append(result(seed, "invalid", reason="not an approved public article URL"))
            continue
        if args.html:
            row = extract(args.html.read_text(encoding="utf-8-sig"), url, args.include_text)
        elif paused:
            row = result(url, "retry", reason="batch paused after source returned a restriction")
        else:
            if rows:
                time.sleep(3)
            row = fetch(url, args.include_text)
            paused = row["status"] == "blocked"
        rows.append(row)
    report = json.dumps({"results": merge_results(rows)}, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        temp = args.output.with_suffix(args.output.suffix + ".tmp")
        temp.write_text(report, encoding="utf-8", newline="\n")
        temp.replace(args.output)
        for row in rows:
            print(row["status"], row.get("body_chars", 0), row.get("images", 0), row.get("title", ""), file=sys.stderr)
    else:
        print(report, end="")


if __name__ == "__main__":
    main()
