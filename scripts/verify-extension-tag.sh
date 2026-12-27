#!/usr/bin/env bash
# A CLI release may reuse an unchanged, previously tagged Chrome extension.
# A missing reference, changed package inputs or an unrelated tag must fail.
set -euo pipefail
tag=${1:?expected a vX.Y.Z tag}
extension=$(jq -er '.version' extension/manifest.json)
[[ "$extension" =~ ^[0-9]+(\.[0-9]+){2,3}$ && "$tag" =~ ^v[0-9]+(\.[0-9]+){2,3}$ ]] || exit 1
if [[ "$tag" == "v$extension" ]]; then
  echo "unchanged=false"
  exit 0
fi
cli=$(sed -nE 's/^version: "([0-9]+\.[0-9]+\.[0-9]+)"$/\1/p' docs/_data/cli.yml)
if [[ "$tag" != "v$cli" ]]; then
  echo "Tag $tag matches neither the CLI nor the extension" >&2
  exit 1
fi
git fetch --no-tags --depth=1 origin "refs/tags/v$extension" >&2
if ! git diff --quiet FETCH_HEAD HEAD -- extension scripts/package-extension.sh; then
  echo "Extension inputs changed since v$extension. Update the manifest before releasing." >&2
  exit 1
fi
echo "$tag still uses Chrome extension $extension. No new store upload." >&2
echo "unchanged=true"
