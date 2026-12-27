import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))

test('require the released CLI and MCP versions, even if an old install serves every tool', t => {
  const bin = mkdtempSync(join(tmpdir(), 'tap-release-test-'))
  t.after(() => rmSync(bin, { recursive: true, force: true }))
  writeFileSync(join(bin, 'npx'), `#!/bin/bash
set -eu
case "$*" in
  '-y @taprun/cli --version') echo "$VERSION" ;;
  '-y @taprun/cli mcp stdio')
    jq -se 'map(.method) == ["initialize", "notifications/initialized", "tools/list"]' >/dev/null
    printf '%s\\n' "$RESPONSE"
    exit "$CODE" ;;
  *) exit 15 ;;
esac
`, { mode: 0o700 })
  const init = { id: 1, result: { serverInfo: { name: 'tap', version: '1.2.3' } } }
  const list = { id: 2, result: { tools: ['run', 'capture', 'mark', 'verify'].map(name => ({ name })) } }
  const run = (version, rows, exit = 0) => {
    const res = spawnSync('bash', ['test/release-smoke/check.sh', '1.2.3'], {
      cwd: root, encoding: 'utf8', timeout: 10000,
      env: {
        ...process.env, PATH: bin + ':' + process.env.PATH,
        VERSION: version, RESPONSE: rows.map(row => JSON.stringify(row)).join('\n'), CODE: String(exit)
      }
    })
    assert.ifError(res.error)
    return res.status
  }
  assert.equal(run('1.2.3', [init, list]), 0)
  assert.equal(run('1.2.2', [init, list]), 1)
  const stale = { id: 1, result: { serverInfo: { name: 'tap', version: '1.2.2' } } }
  for (const rows of [[stale, list], [], [init], [init, list, list], [init, { id: 2, result: { tools: [] } }], [init, list, { error: {} }]]) {
    assert.notEqual(run('1.2.3', rows), 0)
  }
  assert.equal(run('1.2.3', [init, list], 19), 19)
})
