"""Refresh the TeleAntiFraud arXiv index. Requires Python 3.10+, no packages."""

import argparse
import json
import re
import time
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from html import escape
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

LIBRARY = Path(__file__).resolve().parents[1] / "assets/data/library.json"
ATOM = "{http://www.w3.org/2005/Atom}"
DIRECT = (
    "telecom fraud", "telecommunication fraud", "telephone fraud", "phone fraud",
    "sms fraud", "call fraud", "voice fraud", "mobile fraud", "fraudulent apps",
    "sms phishing", "voice phishing", "smishing", "vishing",
)
TERMS = DIRECT + ("phishing", "scam", "scams", "scammers", "scamming", "anti fraud")
# Broader keywords must also have evidence of a telecom or messaging channel.
CHANNEL = re.compile(
    r"\b(?:sms|smishing|vishing|text messages?|phone calls?|voice calls?|robocalls?|"
    r"telecom(?:munications?)?|smartphones?|mobile (?:apps?|messaging)|"
    r"instant messaging|whatsapp|telegram|wechat|romance|online dating|"
    r"scam (?:calls?|conversations?|messages?|chats?|videos?)|(?:voice|phone|video|"
    r"message based|conversational|chatbot|video call) scams?)\b"
)
TOPICS = {
    "sms": r"sms|smishing|text messages?",
    "video": r"video|facial|face swap|deepfakes?",
    "voice": r"voice|vishing|audio|speech|telephone|calls?|robocalls?|phone (?:scams?|fraud)",
    "apps": r"apps?|android|apk",
    "social": r"social|romance|messaging|whatsapp|telegram|wechat|dating|chatbot|conversations?|conversational",
    "web": r"web|websites?|webpages?|urls?|domains?|phishing|e-?mails?",
    "finance": r"financial|banking|investment|payment|crypto\w*|bitcoin",
}


def fetch():
    # One bounded request per run. The overlap is intentional, e.g. after weekends.
    params = urlencode({
        "search_query": " OR ".join(f'ti:"{term}"' for term in TERMS),
        "sortBy": "submittedDate", "sortOrder": "descending", "max_results": 100,
    })
    request = Request("https://export.arxiv.org/api/query?" + params, headers={
        "User-Agent": "TeleAntiFraud-Library/1.0 (+https://teleantifraud.github.io/)",
        "Accept": "application/atom+xml",
    })
    for attempt in range(3):
        try:
            with urlopen(request, timeout=60) as response:
                return response.read()
        except (URLError, TimeoutError) as error:
            if attempt == 2 or (isinstance(error, HTTPError) and
                                error.code not in (429, 500, 502, 503, 504)):
                raise
            delay = 15 * (attempt + 1)
            if isinstance(error, HTTPError):
                retry_after = error.headers.get("Retry-After", "")
                if retry_after:
                    if not retry_after.isdecimal() or int(retry_after) > 90:
                        raise
                    delay = max(delay, int(retry_after))
            print(f"arXiv temporarily unavailable. Retrying in {delay}s.")
            time.sleep(delay)


def classify(text):
    for topic, words in TOPICS.items():
        if re.search(rf"\b({words})\b", text, re.I):
            return topic
    return "other"


def parse_feed(xml):
    feed = ET.fromstring(xml)
    if feed.tag != ATOM + "feed" or feed.find(ATOM + "entry") is None:
        raise ValueError("Unexpected or empty response from arXiv")
    papers = []
    for entry in feed.findall(ATOM + "entry"):
        url = entry.findtext(ATOM + "id", "").strip()
        match = re.fullmatch(r"https?://arxiv\.org/abs/(\d{4}\.\d{4,5})(?:v\d+)?", url)
        title = " ".join(entry.findtext(ATOM + "title", "").split())
        authors = [" ".join(a.findtext(ATOM + "name", "").split())
                   for a in entry.findall(ATOM + "author")]
        if not match or not title or not authors or not all(authors):
            raise ValueError(f"Invalid arXiv entry or API error: {title}")
        date = entry.findtext(ATOM + "published", "").replace("Z", "+00:00")
        published = datetime.fromisoformat(date).date().isoformat()
        comment = entry.findtext("{http://arxiv.org/schemas/atom}comment", "")
        abstract = entry.findtext(ATOM + "summary", "")
        if (re.search(r"\b(?:withdrawn|retracted|withdrawal|retraction)\b", comment, re.I)
                or re.search(r"^(?:this (?:paper|submission|article) (?:has been |is ))?"
                             r"(?:withdrawn|retracted)\b", abstract.strip(), re.I)):
            continue
        normalized = re.sub(r"[-‐–]", " ", title.lower())
        summary = " ".join(abstract.lower().split())
        channel = CHANNEL.search(normalized + " " + summary)
        terms = TERMS if channel else DIRECT
        if not any(re.search(rf"\b{term}\b", normalized) for term in terms):
            continue
        topic = classify(normalized)
        if channel and topic == "other":
            topic = classify(channel.group())
        papers.append({"id": match[1], "title": title, "authors": authors,
                       "published": published, "topic": topic})
    return papers


def read_snapshot(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    date.fromisoformat(data["updatedAt"])
    ids = set()
    for p in data["papers"]:
        if not re.fullmatch(r"\d{4}\.\d{4,5}", p["id"]) or p["id"] in ids:
            raise ValueError(f"Invalid or duplicate arXiv ID: {p['id']}")
        if not (isinstance(p["title"], str) and p["title"].strip()
                and isinstance(p["authors"], list) and p["authors"]
                and all(isinstance(a, str) and a.strip() for a in p["authors"])):
            raise ValueError(f"Invalid title or authors: {p['id']}")
        if date.fromisoformat(p["published"]).isoformat() != p["published"]:
            raise ValueError(f"Expected YYYY-MM-DD: {p['id']}")
        if p["topic"] not in TOPICS and p["topic"] != "other":
            raise ValueError(f"Unknown topic: {p['id']}")
        if p.get("code") and not p["code"].startswith("https://"):
            raise ValueError(f"Expected HTTPS code URL: {p['id']}")
        ids.add(p["id"])
    if not ids or ids.intersection(data.get("excludedIds", [])):
        raise ValueError("Empty snapshot or excluded paper still in the library")
    return data


def verify_auto(published, candidate, incoming):
    """Allow only screened records and upstream metadata changes on existing IDs."""
    old = {p["id"]: p for p in published["papers"]}
    new = {p["id"]: p for p in candidate["papers"]}
    approved = {p["id"]: p for p in incoming}
    if not old.keys() <= new.keys() or published.get("excludedIds") != candidate.get("excludedIds"):
        raise ValueError("Automatic sync cannot remove papers or change exclusions")
    for key, paper in new.items():
        if old.get(key) == paper:
            continue
        if key not in approved:
            raise ValueError(f"Paper did not pass screening: {key}")
        fields = ("title", "published", "authors") if key in old else (
            "id", "title", "published", "authors", "topic")
        expected = {**old.get(key, {}), **{k: approved[key][k] for k in fields}}
        if paper != expected:
            raise ValueError(f"Unexpected metadata change: {key}")


def review_report(published, candidate, matched, mode="review"):
    live = {p["id"]: p for p in published["papers"]}
    queue = {p["id"]: p for p in candidate["papers"]}
    additions = [p for key, p in queue.items() if key not in live]
    changed = [p for key, p in queue.items() if key in live and p != live[key]]
    removed = [p for key, p in live.items() if key not in queue]
    if mode == "auto":
        lines = ["## 论文资料库 · 自动筛选", "",
                 f"命中 {matched} 篇（含已收录），主分支共 {len(queue)} 篇。网页同步结果见发布步骤。", ""]
    else:
        lines = ["## 论文资料库 · 每日审核", "",
                 f"本次检索命中 {matched} 篇，官网已收录 {len(live)} 篇。以下为候选分支相对官网的累计差异。", ""]
    prefix = "" if mode == "auto" else "待"
    for label, papers in (("新增", additions), ("更新", changed), ("移除", removed)):
        lines.extend([f"### {prefix}{label}（{len(papers)}）", ""])
        for p in papers:
            title = escape(" ".join(p["title"].split())).replace("[", "&#91;")
            lines.append(f"- [{p['id']}](https://arxiv.org/abs/{p['id']}) · "
                         f"{p['published']} · {title}")
        lines.append("")
    return "\n".join(lines)


def refresh(path, incoming, pending=None, dry_run=False):
    if not incoming:
        print("No matching papers. Kept the previous snapshot.")
        return False

    data = read_snapshot(path)
    papers = {paper["id"]: paper.copy() for paper in data["papers"]}

    # Keep outstanding candidates even after they fall outside the latest 100.
    excluded = set(data.get("excludedIds", []))
    review = read_snapshot(pending) if pending else None
    if review:
        excluded.update(review.get("excludedIds", []))
        if excluded:
            data["excludedIds"] = sorted(excluded)
        for paper in review["papers"]:
            if paper["id"] not in papers and paper["id"] not in excluded:
                papers[paper["id"]] = paper.copy()
    for paper in incoming:
        if paper["id"] in excluded:
            continue
        current = papers.setdefault(paper["id"], paper.copy())
        # Preserve editorial tags, bilingual notes, verified links and future fields.
        for key in ("title", "published", "authors"):
            current[key] = paper[key]

    result = sorted(papers.values(), key=lambda item: item["published"], reverse=True)
    if result == data["papers"] or (review and result == review["papers"]):
        print("Library is already current.")
        return False
    print(f"{len(data['papers'])} -> {len(result)} papers")
    if not dry_run:
        data["updatedAt"] = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
        data["papers"] = result
        temporary = path.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                             encoding="utf-8", newline="\n")
        read_snapshot(temporary)
        temporary.replace(path)
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Validate the local index offline")
    parser.add_argument("--mode", choices=("review", "auto"), default="review")
    parser.add_argument("--pending", type=Path, help="Snapshot from the open review PR")
    parser.add_argument("--dry-run", action="store_true", help="Check without writing")
    parser.add_argument("--published", type=Path, help="Published snapshot for comparison")
    parser.add_argument("--report", type=Path, help="Write the review summary as Markdown")
    args = parser.parse_args()
    if args.check:
        snapshot = read_snapshot(LIBRARY)
        print(f"Validated {len(snapshot['papers'])} papers.")
        raise SystemExit(0)
    if args.report and (not args.published or args.dry_run):
        parser.error("--report requires --published and a non-dry run")
    if args.mode == "auto" and (args.pending or not args.published or args.dry_run):
        parser.error("Automatic sync requires --published and cannot use --pending or --dry-run")
    published = read_snapshot(args.published) if args.published else None
    incoming = parse_feed(fetch())
    refresh(LIBRARY, incoming, args.pending, args.dry_run)
    candidate = read_snapshot(LIBRARY)
    if args.mode == "auto":
        verify_auto(published, candidate, incoming)
    if args.report:
        args.report.write_text(review_report(published, candidate, len(incoming), args.mode),
                               encoding="utf-8")
