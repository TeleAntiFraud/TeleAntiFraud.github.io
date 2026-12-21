"""Refresh the TeleAntiFraud arXiv index. Requires Python 3.10+, no packages."""

import argparse
import json
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path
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
    with urlopen(request, timeout=60) as response:
        return response.read()


def classify(text):
    for topic, words in TOPICS.items():
        if re.search(rf"\b({words})\b", text, re.I):
            return topic
    return "other"


def parse_feed(xml):
    feed = ET.fromstring(xml)
    if feed.tag != ATOM + "feed":
        raise ValueError("Unexpected response from arXiv")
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
        if re.search(r"\bwithdrawn\b", comment, re.I):
            continue
        normalized = re.sub(r"[-‐–]", " ", title.lower())
        summary = " ".join(entry.findtext(ATOM + "summary", "").lower().split())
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


def refresh(path, incoming, pending=None, dry_run=False):
    if not incoming:
        print("No matching papers. Kept the previous snapshot.")
        return False

    data = json.loads(path.read_text(encoding="utf-8"))
    papers = {paper["id"]: paper.copy() for paper in data["papers"]}
    if len(papers) != len(data["papers"]):
        raise ValueError("Duplicate IDs in the library. Review before syncing.")

    # Keep outstanding candidates even after they fall outside the latest 100.
    excluded = set(data.get("excludedIds", []))
    review = json.loads(pending.read_text(encoding="utf-8")) if pending else None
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
        temporary.replace(path)
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pending", type=Path, help="Snapshot from the open review PR")
    parser.add_argument("--dry-run", action="store_true", help="Check without writing")
    args = parser.parse_args()
    refresh(LIBRARY, parse_feed(fetch()), args.pending, args.dry_run)
