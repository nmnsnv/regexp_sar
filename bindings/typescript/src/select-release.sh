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

if [[ $(jq -r '.conclusion' <<< "$run") != success ]]; then
    if [[ ${ALLOW_UNASSIGNED_MACOS:-false} != true ]]; then
        echo "::error::CI has not succeeded for this commit. Check $url"
        exit 1
    fi

    # GitHub can mark the whole run failed when a hosted macOS runner is unavailable.
    # Never exempt a test that ran, a missing job, or a cancelled workflow.
    jq -e '.conclusion == null or .conclusion == "failure"' <<< "$run" > /dev/null
    gh api "$api/runs/$run_id/jobs?filter=latest&per_page=100" |
        jq -er '
            def unassigned:
                (.name | startswith("install (macos-latest, ")) and
                (.runner_id // 0) == 0 and (.steps | length) == 0 and
                (.status == "queued" or .conclusion == "cancelled");
            ["build", (["ubuntu-latest","macos-latest","windows-latest"][] as $os |
                [22,24,26][] as $node | "install (\($os), \($node))")] as $expected |
            if (.jobs | length) == .total_count and
                ($expected - [.jobs[].name] | length) == 0 and
                any(.jobs[]; unassigned) and
                all(.jobs[]; .conclusion == "success" or unassigned)
            then .jobs[] | select(unassigned) | "Allowed without a runner for this release: " + .name
            else error("Only macOS jobs without a runner can be excused. Check the CI jobs.")
            end
        ' | tee -a "$GITHUB_STEP_SUMMARY"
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
