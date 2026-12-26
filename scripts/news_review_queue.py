"""Build the browser review queue from verified public candidate metadata."""

import argparse
from datetime import datetime
from pathlib import Path

from collect_wechat_news import CST
from update_news import canonical_entry, public_candidates, read_json, write_json
from wechat_discovery import subscription_url


def merge(report, previous, now=None):
    now = now or datetime.now(CST)
    records = {row["article_id"]: row for row in previous.get("results", [])}
    for row in public_candidates(report)["results"]:
        ident = row.get("article_id")
        if not ident:
            continue
        if row["status"] == "unavailable":
            records.pop(ident, None)
            continue
        if row["status"] in {"blocked", "retry", "unverified", "invalid"}:
            continue
        entry = canonical_entry({
            "id": ident, "title": row["title"], "publisher": row["publisher_account"],
            "published": row["publish_time"], "url": row["url"], "category": "alerts",
        })
        records[ident] = {
            "article_id": ident, "title": entry["title"], "publisher_account": entry["publisher"],
            "publish_time": entry["published"], "url": entry["url"], "status": row["status"],
            **{key: row[key] for key in ("body_chars", "images", "ocr", "discoveredVia", "categorySignals") if key in row},
        }
    new = sorted(records.values(),
                 key=lambda row: (row["publish_time"], row["article_id"]), reverse=True)[:150]
    # Unverified links are read-only and never become review records on their own.
    pending = []
    for lead in report.get("pendingLinks", [])[:100]:
        pending.append({"url": subscription_url(lead["url"]),
                        **{k: lead[k] for k in ("title", "date", "rank", "biz", "source", "attempted") if k in lead}})
    if new == previous.get("results") and pending == previous.get("pendingLinks", []):
        return previous
    return {"updatedAt": now.date().isoformat(), "results": new, "pendingLinks": pending}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    previous = read_json(args.output) if args.output.exists() else {}
    write_json(args.output, merge(read_json(args.report), previous))
