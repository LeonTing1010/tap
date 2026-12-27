#!/bin/bash
# Exercise the public, unpinned install command. An older working CLI is a failure.
set -euo pipefail
expected=${1:?expected CLI version}
command=$(sed -nE 's/^[[:space:]]+npx: "([^"]+)"$/\1/p' docs/_data/cli.yml)
[[ "$command" == 'npx -y @taprun/cli --version' ]] || {
  echo "Missing or unexpected npx install command in cli.yml" >&2
  exit 1
}
read -r -a argv <<< "$command"
actual=$("${argv[@]}")
if [[ "$actual" != "$expected" ]]; then
  echo "Expected Tap $expected, installed '$actual'" >&2
  exit 1
fi
echo "Installed Tap $actual via $command"

# One server process must report this version and serve the public tool set.
response=$(npx -y @taprun/cli mcp stdio <<'JSON'
{"jsonrpc":"2.0","method":"initialize","id":1,"params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"release-smoke","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","method":"tools/list","id":2}
JSON
)
jq -se --arg expected "$expected" '
  [.[] | select(.id == 1)] as $init |
  [.[] | select(.id == 2)] as $list |
  ($init|length) == 1 and ($list|length) == 1 and
  all(.[]; .error == null) and
  $init[0].result.serverInfo.name == "tap" and
  $init[0].result.serverInfo.version == $expected and
  ([$list[0].result.tools[].name] | sort) == ["capture","mark","run","verify"]
' <<< "$response" >/dev/null || {
  echo "Expected MCP server tap $expected with capture, mark, run and verify" >&2
  exit 1
}
echo "MCP tap $expected returned all four tools"
