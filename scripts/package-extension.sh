#!/bin/bash
# Ship the same committed MV3 runtime to the store and GitHub Releases.
set -euo pipefail
out=${1:?usage: package-extension.sh path/to/extension.zip [expected-version]}
[[ "$out" = /* ]] || out="$PWD/$out"
cd "$(dirname "$0")/../extension"
git diff --quiet HEAD -- . || { echo "Commit extension edits before packaging" >&2; exit 1; }
version=$(jq -er '.version' manifest.json)
if [[ -n "${2:-}" && "$2" != "$version" ]]; then
  echo "Expected extension $2, found $version" >&2
  exit 1
fi
# A positive list excludes test profiles, local dependencies and store copy.
# git archive fails on any missing file and replaces stale zip entries.
git archive --format=zip --output="$out" HEAD -- \
  manifest.json background.js tap-deep.js lib/pdf-lib.esm.js \
  popup.html popup.css popup.js sidepanel.html sidepanel.js \
  icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png
unzip -tq "$out"
