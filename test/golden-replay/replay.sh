#!/bin/bash
# One run, one isolated home. The public fixtures never contain credentials.
set -euo pipefail
umask 077
case "${PLAN:?}" in
  hn/top|hn/newest_ids) field=ids ;;
  github/stagehand-recent-issues) field=issues ;;
  algolia/hn-search) field=hits ;;
  npm/taprun-cli) field=latest ;;
  *) echo "Unknown golden flow" >&2; exit 1 ;;
esac
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export HOME="$dir" TAP_HOME="$dir/.tap"
flow="$TAP_HOME/flows/$PLAN.flow.json"
mkdir -p "$(dirname "$flow")"
src="$(dirname "$0")/flows/$PLAN.flow.json"

if [[ "$PLAN" == github/stagehand-recent-issues && -n "${API_READ_TOKEN:-}" ]]; then
  # Only a single public GitHub GET can use the job's read-only API quota.
  jq -e '
    if ( .observe | length == 1 ) and (.act == null) and (.confirm == null)
      and .observe[0].op == "fetch" and .observe[0].method == "GET"
      and (.observe[0].url | startswith("https://api.github.com/repos/browserbase/stagehand/issues?"))
    then .observe[0].headers.Authorization = "Bearer ${GITHUB_READ}"
    else error("unexpected GitHub fixture") end
  ' "$src" > "$flow"
  mkdir -p "$TAP_HOME/config"
  printf 'GITHUB_READ=%s\n' "$API_READ_TOKEN" > "$TAP_HOME/config/secrets"
else
  cp "$src" "$flow"
fi
unset API_READ_TOKEN

bin=${TAP_BIN:-tap}
version=$("$bin" --version)
echo "Tap $version · $PLAN"
file="$dir/run.json"
"$bin" "$PLAN" >"$file" || {
  code=$?
  # Never dump full responses, which can include thousands of fields.
  jq '{kind, message: (.message // .error // "run failed" | tostring | .[:300])}' "$file" || true
  exit "$code"
}
jq -se --arg field "$field" --arg version "$version" '
  length == 1 and (.[0] |
    .state == "committed" and .read.outcome == "ok" and
    .read.check == "passed" and .read.source == "fresh" and
    .return.outcome == "ok" and
    (if $field == "latest" then
       .return.name == "@taprun/cli" and .return.latest == $version and
       (.return.version_count | type == "number" and . > 0)
     else
       (.return[$field] | type == "array" and length > 0) and
       .return.count == (.return[$field] | length)
     end))
' "$file" >/dev/null || {
  jq '{state, read, count: .return.count, latest: .return.latest}' "$file"
  echo "Expected verified fresh data from the current release" >&2
  exit 1
}
jq '{state, outcome: .read.outcome, check: .read.check, count: (.return.count // .return.version_count), latest: .return.latest}' "$file"
