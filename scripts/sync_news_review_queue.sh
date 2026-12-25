#!/usr/bin/env bash
# Run in the workflow checkout. The queue branch stores only sanitized candidates.
set -euo pipefail
queue="$RUNNER_TEMP/news-review-queue.json"
branch=refs/heads/news-review-queue
parent=()
previous=()
if git ls-remote --exit-code --heads origin "$branch" >/dev/null; then
  git fetch --no-tags origin "$branch"
  parent=(-p "$(git rev-parse FETCH_HEAD)")
  git show FETCH_HEAD:news-review-queue.json > "$queue"
  previous=(--previous "$queue")
else
  code=$?
  if [[ "$code" != 2 ]]; then exit "$code"; fi
fi

if [[ "${2:-}" == "--collect" ]]; then
  python3 -B scripts/update_news.py collect --ocr "${previous[@]}" --output "$1"
fi
python3 -B scripts/news_review_queue.py "$1" "$queue"
blob=$(git hash-object -w -- "$queue")
tree=$(printf '100644 blob %s\tnews-review-queue.json\n' "$blob" | git mktree)
if (( ${#parent[@]} )) && [[ "$(git rev-parse "FETCH_HEAD^{tree}")" == "$tree" ]]; then
  exit 0
fi
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
commit=$(git commit-tree "$tree" "${parent[@]}" -m "Update news review candidates")
git push origin "$commit:$branch"
