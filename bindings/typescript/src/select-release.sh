#!/usr/bin/env bash
set -euo pipefail

# Only accept this repository's own CI for the exact revision selected in the Actions UI.
api="repos/$GITHUB_REPOSITORY/actions"
run=$(gh api "$api/workflows/typescript-ci.yml/runs?branch=master&head_sha=$GITHUB_SHA" |
    jq -ce --arg repo "$GITHUB_REPOSITORY" --arg sha "$GITHUB_SHA" '
        [.workflow_runs[] | select(
            .head_repository.full_name == $repo and .head_branch == "master" and .head_sha == $sha
            and (.event == "push" or .event == "workflow_dispatch")
        )] | max_by(.run_number) // error("Run TypeScript and WebAssembly on master for this commit first")
    ')
run_id=$(jq -er '.id' <<< "$run")
url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$run_id"
echo "Checking $url"

if ! jq -e '.status == "completed" and .conclusion == "success"' <<< "$run" > /dev/null; then
    echo "::error::CI has not succeeded for this commit. Check $url"
    exit 1
fi

# Pin the archive by ID before requesting approval, even if CI is re-run during review.
artifact_id=$(gh api "$api/runs/$run_id/artifacts?name=regexp-sar-npm" |
    jq -er --arg sha "$GITHUB_SHA" '
        [.artifacts[] | select(.name == "regexp-sar-npm" and .expired == false and .workflow_run.head_sha == $sha)]
        | if length == 1 then .[0].id else error("Expected one unexpired npm archive for this commit") end
    ')
echo "run_id=$run_id" >> "$GITHUB_OUTPUT"
echo "artifact_id=$artifact_id" >> "$GITHUB_OUTPUT"
echo "Selected [CI run $run_id]($url), artifact $artifact_id for $GITHUB_SHA." >> "$GITHUB_STEP_SUMMARY"
