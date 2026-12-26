"""Discover and collect public WeChat news, then publish only reviewed entries."""

import argparse
import csv
from datetime import datetime, timedelta
from functools import lru_cache
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
import time
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from collect_wechat_news import (
    CST, USER_AGENT, fetch, identity, input_urls, media_url, merge_results,
    public_url, published_time, query_identity, result,
)
from news_search import extract_official, government_url, official_id, search
from wechat_discovery import TOPIC as WECHAT_TOPIC, article_link, link_key, subscriptions

BASE = Path(__file__).resolve().parent
INDEX = BASE.parent / "assets/data/news.json"
APPROVED = BASE / "news_approved.json"
SOURCES = BASE / "news_sources.json"
OFFICIAL_HOSTS = {"legalinfo.moj.gov.cn", "ao.china-embassy.gov.cn", "www.miit.gov.cn"}
TOPIC = re.compile(r"反诈|电信网络诈骗|电信诈骗|涉诈|网络诈骗|钓鱼|非法转账")
CATEGORIES = {
    "技术前沿": "technology", "行业动态": "industry", "治理动态": "government",
    "学术动态": "research", "风险预警": "alerts", "宣传教育": "education",
}
MAX_IMAGE = 10 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
IMAGE_HOSTS = {"mmbiz.qpic.cn", "mmbiz.qlogo.cn"}
OCR_STATES = {"media_only", "mixed_media"}


class PublicRedirect(HTTPRedirectHandler):
    def __init__(self, hosts):
        self.hosts = hosts

    def redirect_request(self, request, fp, code, msg, headers, newurl):
        if not trusted_url(newurl, self.hosts):
            return None
        if urlsplit(request.full_url).netloc.lower() != urlsplit(newurl).netloc.lower():
            return None
        return super().redirect_request(request, fp, code, msg, headers, newurl)


def trusted_url(url, hosts):
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc.lower() in hosts


def read_public(url, hosts, limit):
    if not trusted_url(url, hosts):
        raise ValueError("Unexpected source host")
    request = Request(url, headers={"User-Agent": USER_AGENT})
    opener = build_opener(PublicRedirect(hosts))
    with opener.open(request, timeout=15) as response:
        raw = response.read(limit + 1)
        if len(raw) > limit:
            raise ValueError("Response exceeds size limit")
        return raw, response.headers.get_content_type()


class SourceLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.active = None
        self.parts = []
        self.links = []
        self.hidden = False

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.hidden = True
        if tag == "a":
            self.active = dict(attrs).get("href")
            self.parts = [dict(attrs).get("title") or ""]

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.hidden = False
        if tag == "a" and self.active:
            self.links.append((self.active, " ".join(self.parts).strip()))
            self.active = None

    def handle_data(self, data):
        if self.hidden:
            return
        if self.active:
            self.parts.append(data)
        else:
            # Some government sites print a WeChat URL as text, without an anchor.
            for match in re.finditer(r"https?://mp\.weixin\.qq\.com/s(?:/[\w-]+|\?[\w%=&+./-]+)", data, re.ASCII):
                self.links.append((match[0], ""))


def page_links(page, read=read_public):
    response, _ = read(page, OFFICIAL_HOSTS, 3 * 1024 * 1024)
    return parse_links(page, response.decode("utf-8", "replace"))


def parse_links(page, source):
    parser = SourceLinks()
    parser.feed(source)
    return [(urljoin(page, url), text) for url, text in parser.links]


def discover(config, read=read_public):
    urls = list(config["articles"])
    warnings = []
    for page in config["officialPages"]:
        try:
            links = page_links(page, read)
        except (OSError, ValueError) as error:
            warnings.append(f"{page} · {type(error).__name__}")
            continue
        related = list(dict.fromkeys(url for url, label in links
                                     if trusted_url(url, OFFICIAL_HOSTS) and TOPIC.search(label) and url != page))
        for url, _ in links:
            try:
                urls.append(article_link(url))
            except ValueError:
                continue
        for related_url in related[:5]:
            try:
                article_links = page_links(related_url, read)
            except (OSError, ValueError) as error:
                warnings.append(f"{related_url} · {type(error).__name__}")
                continue
            for url, _ in article_links:
                try:
                    urls.append(article_link(url))
                except ValueError:
                    continue
    return list(dict.fromkeys(urls)), warnings


@lru_cache(maxsize=1)
def rapid_engine():
    os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", "40000000")
    try:
        from rapidocr_onnxruntime import RapidOCR
    except ImportError as error:
        raise RuntimeError("Install scripts/requirements-news-ocr.txt for local OCR") from error
    return RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)


def ocr_image(path):
    engine = shutil.which("tesseract")
    if not engine:
        try:
            lines, _ = rapid_engine()(str(path))
        except Exception as error:
            raise RuntimeError("OCR failed for the image") from error
        return "\n".join(line[1] for line in (lines or []))
    command = [engine, str(path), "stdout", "-l", "chi_sim+eng", "--psm", "3"]
    output = subprocess.run(command, check=True, capture_output=True, encoding="utf-8",
                            errors="replace", timeout=45)
    return output.stdout.strip()


def recognize(record, limit, *, read=read_public, engine=ocr_image):
    images = [media["url"] for media in record.get("media", [])
              if media["kind"] == "image" and media.get("url")]
    texts, failures = [], 0
    with TemporaryDirectory(prefix="taf-news-ocr-") as directory:
        for i, url in enumerate(images if limit == 0 else images[:limit]):
            try:
                public = media_url(url)
                if not public or not trusted_url(public, IMAGE_HOSTS):
                    raise ValueError("Unexpected OCR image host")
                image, mime = read(public, IMAGE_HOSTS, MAX_IMAGE)
                if mime not in IMAGE_TYPES:
                    raise ValueError("Unsupported OCR image format")
                path = Path(directory) / (str(i) + IMAGE_TYPES[mime])
                path.write_bytes(image)
                text = engine(path)
                if text:
                    texts.append({"image": i + 1, "text": text})
                else:
                    failures += 1
            except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
                failures += 1
    total = record.get("images", len(images))
    status = "complete" if total and len(texts) == total else "partial" if texts else "unavailable"
    return {**record, "ocr": {"status": status, "detected": total, "recognized": len(texts),
                             "failed": failures, "pages": texts}}


def scan(config, seeds, max_articles, use_ocr, max_images, *, get=fetch, read=read_public, pause=time.sleep,
         previous=None):
    limit = config.get("wechatMaxAgeDays")
    cutoff = datetime.now(CST) - timedelta(days=limit) if limit else None
    previous = previous or {}
    leads, stats, issues, blocked = subscriptions(config.get("wechatSources", []), read, parse_links, cutoff,
                                                 pause, previous.get("pendingLinks", []))
    subscriptions_by_url = {item["url"]: item for item in leads}
    discovered, warnings = discover(config, read=read)
    warnings.extend(issues)
    official, found_wechat, search_warnings = search(config.get("searchQueries", []), read)
    warnings.extend(search_warnings)
    urls, manual = {}, set()
    for seed in seeds:
        try:
            manual.add(public_url(seed))
        except ValueError:
            continue
    for url in [*seeds, *discovered, *found_wechat]:
        try:
            urls[public_url(url)] = None
        except ValueError:
            try:
                official.setdefault(government_url(url), "")
            except ValueError:
                warnings.append("Unsupported article URL in source configuration or input")
    checked = 0
    verified, crosslinks = [], []
    for url in list(official)[:max_articles]:
        try:
            raw, _ = read(url, {urlsplit(url).netloc}, 3 * 1024 * 1024)
        except (OSError, ValueError) as error:
            warnings.append(f"{url} · {type(error).__name__}")
            continue
        checked += 1
        html = raw.decode("utf-8", "replace")
        row = extract_official(html, url, max_age_days=config.get("searchMaxAgeDays", 120))
        if not row:
            continue
        verified.append(row)
        for linked, _ in parse_links(url, html):
            try:
                crosslinks.append(article_link(linked))
            except ValueError:
                continue
    known = set()
    for item in previous.get("results", []):
        if (item["article_id"].startswith("gov-") or item["status"] not in
                {"text_extracted", "mixed_media", "media_only"}):
            continue
        known.update((item["article_id"], link_key(item["url"])))
    order = {}
    for url in [*filter(lambda url: url in manual, urls), *subscriptions_by_url, *crosslinks, *urls]:
        order.setdefault(link_key(url), url)
    pending = [url for key, url in order.items() if url in manual or key not in known]
    deferred = {url: subscriptions_by_url[url] for url in pending if url in subscriptions_by_url}
    today = datetime.now(CST).date().isoformat()
    pending_today = [url for url in pending if url in manual or
                     not deferred.get(url, {}).get("attempted", "").startswith(today)]
    records, stale, mismatched, unrelated = [], 0, 0, 0
    requested = 0
    for url in pending_today[:max_articles]:
        if blocked:
            break
        if requested or any(info["kind"] == "album" for info in stats):
            pause(3)
        row = get(url, True)
        requested += 1
        blocked = row["status"] == "blocked"
        if url in deferred:
            if row["status"] in {"retry", "blocked", "unverified"} or (
                    row["status"] == "partial" and not row.get("article_id")):
                deferred[url] = {**deferred[url], "attempted": datetime.now(CST).isoformat(timespec="minutes")}
            else:
                del deferred[url]
        published = row.get("publish_time")
        if cutoff and published and url not in manual and datetime.fromisoformat(published) < cutoff:
            stale += 1
            continue
        if row.get("article_id") and url not in manual:
            source = subscriptions_by_url.get(url)
            if source and row["article_id"].split(":")[0] != source["biz"]:
                mismatched += 1
                continue
            if not WECHAT_TOPIC.search(row["title"] + "\n" + row.get("body_text", "")):
                unrelated += 1
                continue
            if source:
                row["discoveredVia"] = source["source"]
        records.append(row)
    unique = merge_results(records)
    if use_ocr:
        unique = [recognize(row, max_images) if row["status"] in OCR_STATES and row.get("images")
                  else row for row in unique]
    official_results = []
    titles = {re.sub(r"\W+", "", row["title"]).casefold() for row in unique if row.get("article_id")}
    for row in verified:
        key = re.sub(r"\W+", "", row["title"]).casefold()
        if key not in titles:
            titles.add(key)
            official_results.append(row)
    verified_ids = {row.get("article_id") for row in unique}
    backlog = [lead for url, lead in deferred.items() if link_key(url) not in verified_ids]
    return {"results": unique + official_results, "discoveryWarnings": warnings,
            "pendingLinks": sorted(backlog, key=lambda lead: lead["rank"], reverse=True)[:100],
            "found": len(order) + len(official), "officialFound": len(official),
            "officialChecked": checked, "officialVerified": len(official_results),
            "wechatSearchFound": len(found_wechat), "wechatSourceLinks": len(set(crosslinks)),
            "wechatDiscovery": stats, "wechatSubscriptionLinks": len(leads),
            "wechatKnownSkipped": len(order) - len(pending), "wechatAccountSkipped": mismatched,
            "wechatUnrelatedSkipped": unrelated, "wechatPaused": blocked,
            "wechatChecked": requested, "wechatStaleSkipped": stale,
            "wechatVerified": sum(bool(row.get("article_id")) for row in unique)}


@lru_cache(maxsize=1)
def category_terms():
    rules = read_json(BASE.parent / "news-review/category-rules.json")
    if set(rules) != set(CATEGORIES.values()):
        raise ValueError("News category rules do not match the review categories")
    return tuple(term for rule in rules.values() for group in ("strong", "context")
                 for term in rule[group])


def category_signals(record):
    # The review queue is public. Only emit fixed vocabulary, never excerpts.
    terms = category_terms()
    pages = record.get("ocr", {}).get("pages", [])
    sources = {"body": record.get("body_text", ""),
               "ocr": "\n".join(page["text"] for page in pages if isinstance(page, dict))}
    signals = {}
    for key, text in sources.items():
        if text:
            compact = re.sub(r"[ \t\u3000]+", "", text).casefold()
            hits = [term for term in terms if term.casefold() in compact]
        else:
            # The queue builder also processes already sanitized reports.
            previous = record.get("categorySignals", {}).get(key, [])
            hits = [term for term in terms if term in previous]
        if hits:
            signals[key] = hits
    return signals


def public_candidates(report):
    # GitHub Actions is public. Upload identifiers and measures, never article/OCR text.
    visible = ("article_id", "channel", "title", "publisher_account", "publish_time", "url",
               "status", "action", "reason", "body_chars", "images", "discoveredVia")
    cleaned = []
    for record in report["results"]:
        item = {k: record[k] for k in visible if k in record}
        if record.get("article_id") and record["status"] in {"text_extracted", "mixed_media", "media_only"}:
            signals = category_signals(record)
            if signals:
                item["categorySignals"] = signals
        if "ocr" in record:
            item["ocr"] = {k: v for k, v in record["ocr"].items() if k != "pages"}
        cleaned.append(item)
    return {**report, "results": cleaned}


def valid_id(value):
    keys = value.split(":")
    return len(keys) == 3 and identity(dict(zip(("biz", "mid", "idx"), keys))) == value


def tidy(value, max_length, *, required=False):
    if not isinstance(value, str):
        raise ValueError("Expected news text")
    result = " ".join(value.split())
    if (required and not result) or len(result) > max_length:
        raise ValueError("News text is empty or exceeds its limit")
    return result


def canonical_entry(article):
    ident = article["id"]
    if not isinstance(ident, str):
        raise ValueError("Missing verified article ID")
    if ident.startswith("gov-"):
        href = government_url(article["url"])
        if ident != official_id(href):
            raise ValueError("Government article URL does not match its identifier")
    else:
        if not valid_id(ident):
            raise ValueError("Missing verified WeChat article ID")
        href = public_url(article["url"])
        query = query_identity(href)
        if any(query.values()):
            expected = dict(zip(("biz", "mid", "idx"), ident.split(":")))
            if any(value and value != expected[key] for key, value in query.items()):
                raise ValueError("WeChat article URL does not match its identifier")
    published = published_time(article["published"])
    if not published or article["category"] not in CATEGORIES.values():
        raise ValueError("Invalid news date or category")
    return {
        "id": ident,
        "title": tidy(article["title"], 250, required=True),
        "publisher": tidy(article["publisher"], 100, required=True),
        "published": published, "url": href, "category": article["category"],
        "summaryZh": tidy(article.get("summaryZh", ""), 450),
        "summaryEn": tidy(article.get("summaryEn", ""), 700),
        "origin": tidy(article.get("origin", ""), 100),
        "partners": tidy(article.get("partners", ""), 100),
    }


def review_sheet(path, candidates):
    # Preserve both WorkBuddy's existing columns and any edits made by reviewers.
    columns = ["article_id", "审核状态", "标题", "实际发布公众号", "发布时间", "归并主条目",
               "分类_人工", "摘要中文_人工", "摘要英文_人工", "审核意见", "采集状态", "OCR 状态", "原文链接"]
    existing = {}
    if path.exists():
        with path.open(encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            columns = list(dict.fromkeys([*(reader.fieldnames or []), *columns]))
            existing = {row["article_id"]: row for row in reader}
    for row in candidates["results"]:
        ident = row.get("article_id")
        if not ident or row["status"] in {"unverified", "blocked", "unavailable", "retry", "invalid"}:
            continue
        record = existing.setdefault(ident, {"article_id": ident, "审核状态": "待审核"})
        record.update({"标题": spreadsheet_text(row["title"]), "实际发布公众号": spreadsheet_text(row["publisher_account"]),
                       "发布时间": row["publish_time"], "采集状态": row["status"],
                       "OCR 状态": row.get("ocr", {}).get("status", ""), "原文链接": row["url"]})
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".csv.tmp")
    with temporary.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        writer.writerows(existing.values())
    temporary.replace(path)


def spreadsheet_text(value):
    text = " ".join(value.split())
    return "'" + text if text.startswith(("=", "+", "-", "@")) else text


def approve(review, candidates, previous=None):
    available = {row["article_id"]: row for row in candidates["results"]
                 if row.get("article_id") and row["status"] not in {"unverified", "blocked", "unavailable", "retry", "invalid"}}
    previous = previous or {"articles": []}
    selected = {item["id"]: item for item in previous["articles"]}
    rejected = set(previous.get("rejectedIds", []))
    with review.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            status = row["审核状态"].strip()
            article_id = row["article_id"].strip()
            if status == "不予收录" or row.get("归并主条目", "").strip():
                selected.pop(article_id, None)
                rejected.add(article_id)
                continue
            if status != "审核通过":
                continue
            if article_id not in available and article_id not in selected:
                raise ValueError(f"Approved row is missing verified metadata: {article_id}")
            category = (row.get("分类_人工") or row.get("分类_模型") or row.get("分类_自动") or "").strip()
            if category not in CATEGORIES:
                raise ValueError(f"Approved item requires a category: {article_id}")
            prior = selected.get(article_id)
            record = available.get(article_id)
            if record is None:
                record = {"title": prior["title"], "publisher_account": prior["publisher"],
                          "publish_time": prior["published"], "url": prior["url"]}
            attribution = row.get("原始信息来源") or ""
            is_repost = row.get("是否转载", "").strip() == "是"
            selected[article_id] = canonical_entry(dict(
                id=article_id, title=record["title"], publisher=record["publisher_account"],
                published=record["publish_time"], url=record["url"], category=CATEGORIES[category],
                summaryZh=row.get("摘要中文_人工") or row.get("摘要中文_自动") or "",
                summaryEn=row.get("摘要英文_人工") or row.get("摘要英文_自动") or "",
                origin=attribution if is_repost else "",
                partners=attribution if not is_repost else "",
            ))
            rejected.discard(article_id)
    catalog = {"articles": sorted(selected.values(), key=lambda item: item["id"])}
    if rejected:
        catalog["rejectedIds"] = sorted(rejected)
    return catalog


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\n")
    temporary.replace(path)


def read_json(path):
    return json.loads(path.read_bytes())


def export(approved, output, *, demo=False):
    if approved.get("demo"):
        raise ValueError("An approved catalog cannot contain a demo flag")
    articles = [canonical_entry(article) for article in approved["articles"]]
    if len({article["id"] for article in articles}) != len(articles):
        raise ValueError("Duplicate approved article")
    articles.sort(key=lambda article: (article["published"], article["id"]), reverse=True)
    previous = read_json(output) if output.exists() else None
    if previous is not None and previous.get("articles") == articles and bool(previous.get("demo")) == demo:
        return False
    report = {"updatedAt": datetime.now(CST).date().isoformat(), "articles": articles}
    if demo:
        if output.resolve() == INDEX.resolve():
            raise ValueError("Keep preview data out of the production index")
        report["demo"] = True
    write_json(output, report)
    return True


def validate_public(snapshot):
    if snapshot.get("demo"):
        raise ValueError("Demo output must not be published")
    articles = snapshot["articles"]
    if any(canonical_entry(article) != article for article in articles):
        raise ValueError("Unexpected fields or formatting in the public news index")
    if len({article["id"] for article in articles}) != len(articles):
        raise ValueError("Duplicate article")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    collect = modes.add_parser("collect")
    collect.add_argument("--sources", type=Path, default=SOURCES)
    collect.add_argument("--input", type=Path)
    collect.add_argument("--previous", type=Path, help="Verified review queue for incremental collection")
    collect.add_argument("--output", type=Path, required=True)
    collect.add_argument("--ocr", action="store_true")
    collect.add_argument("--include-text", action="store_true")
    collect.add_argument("--max-articles", type=int, default=16, help="Maximum articles checked per source type.")
    collect.add_argument("--max-images", type=int, default=4, help="Per article. Use 0 for all images.")
    review = modes.add_parser("approve")
    review.add_argument("--review", type=Path, required=True)
    review.add_argument("--candidates", type=Path, required=True)
    review.add_argument("--output", type=Path, required=True)
    sheet = modes.add_parser("review-sheet")
    sheet.add_argument("--candidates", type=Path, required=True)
    sheet.add_argument("--output", type=Path, required=True)
    publish = modes.add_parser("publish")
    publish.add_argument("--approved", type=Path, default=APPROVED)
    publish.add_argument("--output", type=Path, default=INDEX)
    publish.add_argument("--demo", action="store_true")
    modes.add_parser("check")
    args = parser.parse_args()

    if args.mode == "collect":
        if args.max_articles < 1 or args.max_images < 0:
            parser.error("Set a positive article limit and a nonnegative image limit.")
        report = scan(read_json(args.sources), input_urls(args.input) if args.input else [],
                      args.max_articles, args.ocr, args.max_images,
                      previous=read_json(args.previous) if args.previous else None)
        write_json(args.output, report if args.include_text else public_candidates(report))
        for item in report["results"]:
            print(item["status"], item.get("body_chars", 0), item.get("ocr", {}).get("status", ""))
        for warning in report["discoveryWarnings"]:
            print("Source unavailable:", warning)
        print(f"Government originals verified: {report['officialVerified']} "
              f"of {report['officialFound']} candidates ({report['officialChecked']} accessible).")
        print(f"WeChat: {report['wechatVerified']} verified, {report['wechatSearchFound']} search hits, "
              f"{report['wechatSubscriptionLinks']} subscription leads, "
              f"{report['wechatSourceLinks']} links from recent official pages, "
              f"{report['wechatKnownSkipped']} already queued, {report['wechatStaleSkipped']} archived, "
              f"{report['wechatAccountSkipped']} account mismatches, {report['wechatUnrelatedSkipped']} off topic, "
              f"{len(report['pendingLinks'])} awaiting verification.")
        for source in report["wechatDiscovery"]:
            print(source["name"], source["matched"], "leads from", source["links"], "links")
        if report["wechatPaused"]:
            print("WeChat collection paused after source restriction.")
    elif args.mode == "approve":
        previous = read_json(args.output) if args.output.exists() else None
        write_json(args.output, approve(args.review, read_json(args.candidates), previous))
    elif args.mode == "review-sheet":
        review_sheet(args.output, read_json(args.candidates))
    elif args.mode == "publish":
        print("News index updated." if export(read_json(args.approved), args.output, demo=args.demo)
              else "News index unchanged.")
    else:
        validate_public(read_json(INDEX))
        print("News index validated.")


if __name__ == "__main__":
    main()
