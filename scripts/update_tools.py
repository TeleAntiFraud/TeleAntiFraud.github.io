"""Maintain the bilingual tool catalogue using public GitHub metadata only."""

import argparse
import base64
from datetime import date, datetime, timezone, timedelta
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

DATA = Path(__file__).resolve().parents[1] / "assets/data"
INDEX = DATA / "tools.json"
REPO = re.compile(r"[A-Za-z0-9][\w-]*/[\w-][\w.-]*", re.ASCII)
OPEN = {"MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "GPL-3.0", "GPL-2.0",
        "AGPL-3.0", "MPL-2.0", "ISC"}
TOPICS = {"detect", "web", "apps", "video", "bench", "data"}
SUBJECTS = {"sms": "detect", "voice": "detect", "video": "video",
            "web": "web", "apps": "apps", "social": "detect"}
SEARCH = ('"telecom fraud"', '"phone scam" detection', 'smishing detection')


def validate(feed):
    date.fromisoformat(feed["updatedAt"])
    seen, repos = set(), set()
    if not feed["tools"]:
        raise ValueError("Empty tool catalog")
    for tool in feed["tools"]:
        repo = tool["repo"]
        if not REPO.fullmatch(repo) or repo.lower() in repos or tool["id"] in seen:
            raise ValueError("Invalid or duplicate repository")
        if not all(type(tool[k]) is int and tool[k] >= 0 for k in ("id", "ownerId", "stars", "forks")):
            raise ValueError(f"Invalid GitHub identifiers or counts for {repo}")
        if not all(isinstance(tool[k], str) and tool[k].strip()
                   for k in ("name", "summaryZh", "summaryEn", "language", "spdx", "license")):
            raise ValueError(f"Incomplete metadata for {repo}")
        if (tool["topic"] not in TOPICS or tool["mode"] not in {"eval", "local"}
                or tool["state"] not in {"active", "archived", "changed", "unavailable"}
                or tool["license"] not in OPEN | {"CC BY-NC 4.0", "Research only"}
                or date.fromisoformat(tool["pushed"]).isoformat() != tool["pushed"]):
            raise ValueError(f"Invalid category, state, license or date for {repo}")
        if tool["spdx"] == "NOASSERTION":
            if not re.fullmatch("[0-9a-f]{64}", tool.get("licenseDigest", "")):
                raise ValueError(f"Missing reviewed license digest for {repo}")
        elif tool["spdx"] != tool["license"]:
            raise ValueError(f"Inconsistent license for {repo}")
        seen.add(tool["id"])
        repos.add(repo.lower())


def github(path):
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "TeleAntiFraud-tools"}
    if os.environ.get("GH_TOKEN"):
        headers["Authorization"] = "Bearer " + os.environ["GH_TOKEN"]
    req = Request("https://api.github.com/" + path, headers=headers)
    for attempt in range(3):
        try:
            with urlopen(req, timeout=18) as response:
                return json.load(response)
        except HTTPError as exc:
            if exc.code == 404:
                return None
            if exc.code < 500 or attempt == 2:
                raise
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(3 * (attempt + 1))


def metadata(row):
    return dict(stars=row["stargazers_count"], forks=row["forks_count"],
                language=row["language"] or "—", pushed=row["pushed_at"][:10],
                state="archived" if row["archived"] else "active")


def refresh_one(tool, get):
    path = "repos/" + tool["repo"]
    row = get(path)
    if row is None or row["private"] or row["disabled"]:
        return {**tool, "state": "unavailable"}
    if (row["id"] != tool["id"] or row["owner"]["id"] != tool["ownerId"]
            or row["full_name"].lower() != tool["repo"].lower()
            or (row.get("license") or {}).get("spdx_id") != tool["spdx"]):
        return {**tool, "state": "changed"}
    if tool.get("licenseDigest"):
        license_file = get(path + "/contents/LICENSE")
        if (not license_file or hashlib.sha256(base64.b64decode(
                license_file["content"])).hexdigest() != tool["licenseDigest"]):
            return {**tool, "state": "changed"}
    return {**tool, **metadata(row)}


def paper_repos(papers):
    linked = {}
    for paper in papers:
        code = paper.get("code", "").rstrip("/")
        repo = code.removeprefix("https://github.com/")
        if code != repo and REPO.fullmatch(repo) and paper["topic"] in SUBJECTS:
            linked[repo.lower()] = paper
    return linked


def eligible(row, paper, get):
    # A repository name, star count or search match alone never qualifies.
    spdx = (row.get("license") or {}).get("spdx_id")
    if (row["private"] or row["disabled"] or row["archived"] or row["fork"]
            or not row["language"] or not row["size"] or spdx not in OPEN):
        return None
    repo = row["full_name"]
    readme = get("repos/" + repo + "/readme")
    if not readme or "content" not in readme:
        return None
    text = base64.b64decode(readme["content"]).decode("utf-8", "replace")
    if (not re.search(r"https?://arxiv\.org/(?:abs|pdf)/" + re.escape(paper["id"]) + r"(?!\d)", text, re.I)
            or not re.search(r"\b(?:scams?|fraud|phishing|smishing|vishing)\b|反诈|诈骗|钓鱼", text, re.I)
            or not re.search(r"installation|pip install|quick start|usage|getting started|安装|使用方法", text, re.I)):
        return None
    return dict(repo=repo, id=row["id"], ownerId=row["owner"]["id"], name=repo.split("/")[1],
                topic=SUBJECTS[paper["topic"]], mode="eval", keywords=paper["id"],
                summaryZh=paper.get("summaryZh") or "论文复现代码《" + paper["title"] + "》",
                summaryEn=paper.get("summaryEn") or "Research code for “" + paper["title"] + "”.",
                spdx=spdx, license=spdx, **metadata(row))


def discover(tools, papers, get):
    known = {t["repo"].lower() for t in tools}
    ids = {t["id"] for t in tools}
    linked = paper_repos(papers)
    candidates = dict.fromkeys(k for k in linked if k not in known)
    for term in SEARCH:
        result = get("search/repositories?" + urlencode({
            "q": term + " in:name,description archived:false fork:false", "sort": "updated",
            "per_page": 10}))
        for row in (result or {}).get("items", []):
            repo = row["full_name"].lower()
            if (REPO.fullmatch(repo) and repo not in known and row["id"] not in ids
                    and (row.get("license") or {}).get("spdx_id") in OPEN):
                candidates[repo] = row
    suggestions = []
    for repo, row in candidates.items():
        if repo in linked:
            row = row or get("repos/" + repo)
            if row and row["full_name"].lower() == repo and row["id"] not in ids:
                item = eligible(row, linked[repo], get)
                if item:
                    tools.append(item)
                    ids.add(item["id"])
                    continue
        suggestions.append(repo)
    return suggestions


def sync(path, get, papers=None, dry_run=False):
    feed = json.loads(path.read_bytes())
    validate(feed)
    original = feed["tools"]
    refreshed = [refresh_one(item, get) for item in original]
    suggestions = discover(refreshed, papers, get) if papers is not None else []
    if all(t["state"] not in {"active", "archived"} for t in refreshed):
        raise ValueError("No reachable repositories. Keeping previous snapshot.")
    changes = sum(a != b for a, b in zip(original, refreshed))
    additions = len(refreshed) - len(original)
    today = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
    candidate = {"updatedAt": today, "tools": refreshed}
    validate(candidate)
    if refreshed != original and not dry_run:
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(candidate, ensure_ascii=False, indent=2) + "\n",
                       encoding="utf-8", newline="\n")
        tmp.replace(path)
    lines = [f"## 工具目录共 {len(refreshed)} 项，更新 {changes} 项，新增 {additions} 项", ""]
    for tool in refreshed:
        if tool["state"] != "active":
            lines.append(f"- {tool['repo']} · {tool['state']}")
    for item in refreshed[len(original):]:
        lines.append("- 新增 " + item["repo"])
    if suggestions:
        lines.extend(["", "### 本周发现，未自动收录", ""])
        lines.extend(f"- [{repo}](https://github.com/{repo})" for repo in suggestions)
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--discover", action="store_true")
    args = parser.parse_args()
    if args.check:
        validate(json.loads(INDEX.read_bytes()))
        print("Tool catalog validated.")
        sys.exit()
    papers = json.loads((DATA / "library.json").read_bytes())["papers"] if args.discover else None
    report = sync(INDEX, github, papers, args.dry_run)
    print(report)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            print(report, file=summary)
