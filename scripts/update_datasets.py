"""Refresh anti-fraud dataset metadata without retrieving dataset files."""

import argparse
from datetime import date, datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import Request, urlopen


DATA = Path(__file__).resolve().parents[1] / "assets/data"
INDEX = DATA / "datasets.json"
REPO = re.compile(r"[\w.-]+/[\w.-]+", re.ASCII)
PAPER = re.compile(r"\d{4}\.\d{4,5}")
TOPICS = {"voice", "sms", "web", "video", "spoof", "apps"}
ACCESS = {"open", "terms", "request"}
SEARCH = ("telecom-fraud", "smishing", "phishing", "speech-deepfake")


def valid_repo(value):
    return REPO.fullmatch(value) and all(part not in {".", ".."} for part in value.split("/"))


def source_url(item):
    source, key = item["source"], item["key"]
    if source == "hf":
        return "https://huggingface.co/datasets/" + key
    if source == "github":
        return "https://github.com/" + key
    if source == "uci":
        return "https://archive.ics.uci.edu/dataset/" + key
    if source == "androzoo":
        return "https://androzoo.uni.lu/access"
    raise ValueError(f"Unsupported source: {source}")


def validate(feed):
    date.fromisoformat(feed["updatedAt"])
    ids, sources = set(), set()
    if not isinstance(feed["datasets"], list) or not feed["datasets"]:
        raise ValueError("Empty dataset catalog")
    for item in feed["datasets"]:
        ident, key, source = item["id"], item["key"], item["source"]
        pair = (source, key.casefold())
        if not re.fullmatch(r"[a-z0-9-]+", ident) or ident in ids or pair in sources:
            raise ValueError(f"Duplicate or invalid dataset ID: {ident}")
        if not ((source in {"hf", "github"} and valid_repo(key))
                or (source == "uci" and key.isdecimal())
                or (source, key) == ("androzoo", "androzoo")):
            raise ValueError(f"Invalid source for {ident}")
        if source in {"hf", "github"} and not str(item["upstreamId"]).isalnum():
            raise ValueError(f"Invalid upstream ID for {ident}")
        if item["url"] != source_url(item):
            raise ValueError(f"Invalid catalog link for {ident}")
        if item["topic"] not in TOPICS or item["access"] not in ACCESS:
            raise ValueError(f"Invalid classification for {ident}")
        if item["state"] not in {"active", "unavailable", "changed"}:
            raise ValueError(f"Invalid availability state for {ident}")
        for field in ("name", "summaryZh", "summaryEn", "license"):
            if not isinstance(item[field], str) or not item[field].strip():
                raise ValueError(f"Missing {field} for {ident}")
        if not all(PAPER.fullmatch(p) for p in item["papers"]):
            raise ValueError(f"Invalid paper ID for {ident}")
        for field in ("languages", "modalities"):
            if not isinstance(item[field], list) or not all(
                re.fullmatch(r"[a-z][a-z-]*", k) for k in item[field]
            ):
                raise ValueError(f"Invalid {field} for {ident}")
        if item.get("modified"):
            date.fromisoformat(item["modified"])
        for field in ("records", "downloads"):
            count = item.get(field)
            if count is not None and (type(count) is not int or count < 0):
                raise ValueError(f"Invalid {field} for {ident}")
        ids.add(ident)
        sources.add(pair)


def fetch(url, *, read=True):
    headers = {"User-Agent": "TeleAntiFraud-dataset-catalog/1.0"}
    token = os.environ.get("GH_TOKEN")
    if token and urlsplit(url).hostname == "api.github.com":
        headers["Authorization"] = "Bearer " + token
    request = Request(url, headers=headers)
    for attempt in range(3):
        try:
            with urlopen(request, timeout=15) as response:
                return json.load(response) if read else True
        except HTTPError as error:
            if error.code in {404, 410}:
                return None
            if error.code < 500 or attempt == 2:
                raise
        except (TimeoutError, URLError):
            if attempt == 2:
                raise
        time.sleep(3 * (attempt + 1))


def date_value(value):
    return date.fromisoformat(value[:10]).isoformat() if value else None


def refresh(item, get):
    source, key = item["source"], item["key"]
    changes = {}
    if source == "hf":
        row = get("https://huggingface.co/api/datasets/" + quote(key, safe="/"))
        if row is None or row["private"] or row["disabled"]:
            return {**item, "state": "unavailable"}
        if row["_id"] != item["upstreamId"] or row["id"].casefold() != key.casefold():
            return {**item, "state": "changed"}
        access = {False: "open", "auto": "terms", "manual": "request"}[row["gated"]]
        licenses = [tag.removeprefix("license:") for tag in row["tags"] if tag.startswith("license:")]
        license_name = licenses[0] if len(licenses) == 1 and licenses[0] not in {"unknown", "other"} else "source"
        changes = dict(access=access, license=license_name, downloads=row["downloads"],
                       modified=date_value(row["lastModified"]))
    elif source == "uci":
        response = get("https://archive.ics.uci.edu/api/dataset?" + urlencode({"id": key}))
        if response is None:
            return {**item, "state": "unavailable"}
        row = response["data"]
        if str(row["uci_id"]) != key:
            return {**item, "state": "changed"}
        modified = datetime.strptime(row["last_updated"], "%a %b %d %Y").date().isoformat() if row["last_updated"] else None
        changes = dict(records=row["num_instances"], modified=modified)
    elif source == "github":
        row = get("https://api.github.com/repos/" + key)
        if row is None or row["private"] or row["disabled"]:
            return {**item, "state": "unavailable"}
        if str(row["id"]) != item["upstreamId"] or row["full_name"].casefold() != key.casefold():
            return {**item, "state": "changed"}
        changes = dict(modified=date_value(row["pushed_at"]))
    elif get(source_url(item), read=False) is None:
        return {**item, "state": "unavailable"}
    return {**item, **changes, "state": "active"}


def discover(items, papers, get):
    known = {item["key"].casefold() for item in items if item["source"] == "hf"}
    suggestions = {}
    for term in SEARCH:
        rows = get("https://huggingface.co/api/datasets?" + urlencode({
            "search": term, "sort": "lastModified", "direction": -1,
            "limit": 15, "full": "true",
        }))
        if not isinstance(rows, list):
            raise ValueError("Unexpected Hugging Face search response")
        for row in rows:
            key = row.get("id", "")
            if (not valid_repo(key) or key.casefold() in known
                    or row.get("private") or row.get("disabled")):
                continue
            tags = row.get("tags", [])
            if not any(tag.startswith("license:") and tag not in {"license:other", "license:unknown"} for tag in tags):
                continue
            matched = sorted({tag.removeprefix("arxiv:") for tag in tags if tag.startswith("arxiv:")} & papers)
            suggestions[key] = matched
    return suggestions


def sync(path, get, papers=None, dry_run=False):
    feed = json.loads(path.read_bytes())
    validate(feed)
    old = feed["datasets"]
    refreshed = [refresh(item, get) for item in old]
    if not any(item["state"] == "active" for item in refreshed):
        raise ValueError("No reachable sources. Keeping previous snapshot.")
    suggestions = discover(refreshed, papers, get) if papers is not None else {}
    changed = sum(a != b for a, b in zip(old, refreshed))
    if changed:
        result = {**feed, "datasets": refreshed,
                  "updatedAt": datetime.now(timezone(timedelta(hours=8))).date().isoformat()}
        validate(result)
        if not dry_run:
            temporary = path.with_suffix(".json.tmp")
            temporary.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n",
                                 encoding="utf-8", newline="\n")
            temporary.replace(path)
    lines = [f"## 数据集目录共 {len(refreshed)} 项，{changed} 项有变化", ""]
    for item in refreshed:
        if item["state"] != "active":
            lines.append(f"- {item['id']} · {item['state']}")
    if papers is not None:
        lines.extend(["", f"### 来自 Hugging Face 的待核实候选（{len(suggestions)}）", ""])
        for key in sorted(suggestions, key=lambda k: (not suggestions[k], k.casefold())):
            refs = ", ".join(suggestions[key])
            suffix = f"（标签匹配资料库论文 {refs}）" if refs else ""
            lines.append(f"- [Hugging Face](https://huggingface.co/datasets/{key}) · {key}{suffix}")
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--discover", action="store_true")
    args = parser.parse_args()
    if args.check:
        validate(json.loads(INDEX.read_bytes()))
        print("Dataset catalog validated.")
        sys.exit(0)
    paper_ids = None
    if args.discover:
        paper_ids = {p["id"] for p in json.loads((DATA / "library.json").read_bytes())["papers"]}
    report = sync(INDEX, fetch, paper_ids, args.dry_run)
    print(report)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            print(report, file=summary)
