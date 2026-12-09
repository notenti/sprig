#!/usr/bin/env bash
# Applies the repo settings and the ruleset for main. Safe to re-run: updates the ruleset if it exists.
# Needs `gh` signed in with admin rights on the repo.
set -euo pipefail
cd "$(dirname "$0")"
repo="$(gh repo view --json nameWithOwner -q .nameWithOwner)"

# Squash merges only, titled after the pull request; delete merged branches; allow auto-merge.
gh api -X PATCH "repos/$repo" --silent \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY \
  -F delete_branch_on_merge=true -F allow_auto_merge=true -F allow_update_branch=true

id="$(gh api "repos/$repo/rulesets" -q '.[] | select(.name == "main") | .id')"
if [[ -n "$id" ]]; then
  gh api -X PUT "repos/$repo/rulesets/$id" --input main.json --silent
  echo "Updated ruleset main ($id) on $repo"
else
  gh api -X POST "repos/$repo/rulesets" --input main.json --silent
  echo "Created ruleset main on $repo"
fi
