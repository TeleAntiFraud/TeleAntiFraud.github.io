#!/usr/bin/env bash
# Run only in the disposable Actions checkout. Never push the published branch.
set -euo pipefail
: "${GITHUB_STEP_SUMMARY:?Missing Actions summary path}" "${RUNNER_TEMP:?Missing runner directory}"
review=codex/library-arxiv
ref="refs/remotes/origin/$review"
file=assets/data/library.json
repo="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY"
published="$RUNNER_TEMP/published.json"
git show "HEAD:$file" > "$published"

git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git switch --detach HEAD

# The queue can exist without a PR. Never execute scripts from a review branch.
if git show-ref --quiet --verify "$ref" && ! git merge-base --is-ancestor "$ref" HEAD; then
  if ! git diff --quiet "HEAD...$ref" -- . ":(exclude)$file"; then
    echo "::error::Unexpected changes on $review outside $file. Inspect the branch before retrying."
    exit 1
  fi
  git merge --no-ff --no-commit "$ref"
  test -f "$file" && test ! -L "$file" || exit 1
fi

python3 -B scripts/update_library.py --published "$published" --report "$RUNNER_TEMP/review.md"

# The merge above is staged. Only a change made by the collector needs a push.
if ! git diff --quiet -- "$file"; then
  git add -- "$file"
  git commit -m "Refresh the arXiv review queue"
  git push origin "HEAD:refs/heads/$review"
fi

{
  cat "$RUNNER_TEMP/review.md"
  if ! cmp -s "$file" "$published"; then
    echo
    echo "[查看差异并发起审核]($repo/compare/main...$review?expand=1) · [查看已有审核]($repo/pulls?q=is%3Aopen+head%3A$review)"
    echo
    echo "仅候选分支包含待审数据。核对原文、相关性和导读，确认无误后合并到 main。"
  fi
} >> "$GITHUB_STEP_SUMMARY"
