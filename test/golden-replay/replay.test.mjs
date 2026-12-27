import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./replay.sh', import.meta.url))
const good = {
  state: 'committed',
  read: { outcome: 'ok', source: 'fresh', check: 'passed' },
  return: { outcome: 'ok', name: '@taprun/cli', latest: '1.2.3', version_count: 3 },
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tap-golden-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const bin = join(dir, 'tap')
  writeFileSync(bin, `#!/bin/bash
set -eu
if [[ "$1" = --version ]]; then echo 1.2.3; exit; fi
test -f "$TAP_HOME/flows/$1.flow.json"
if [[ "$1" = github/* ]]; then
  test -s "$TAP_HOME/config/secrets"
  test -z "\${API_READ_TOKEN:-}"
  ! grep -F 'fixture-only' "$TAP_HOME/flows/$1.flow.json" || exit 8
else
  test ! -e "$TAP_HOME/config/secrets"
fi
echo "$RESPONSE"
exit "$EXIT_CODE"
`, { mode: 0o700 })
  return (body, plan = 'npm/taprun-cli', code = 0) => {
    const run = spawnSync('bash', [script], {
      env: { PATH: process.env.PATH, TMPDIR: dir, TAP_BIN: bin, PLAN: plan, API_READ_TOKEN: 'fixture-only',
        RESPONSE: JSON.stringify(body), EXIT_CODE: String(code) },
      encoding: 'utf8',
    })
    assert.deepEqual(readdirSync(dir), ['tap'])
    assert(!run.error, run.error?.message)
    assert.doesNotMatch(run.stdout + run.stderr, /fixture-only/)
    return run.status
  }
}

test('only fresh, verified reads count, and a nonzero CLI status survives', t => {
  const run = fixture(t)
  assert.equal(run(good), 0)
  for (const change of [{ source: 'cache' }, { outcome: 'blocked' }, { check: 'absent' }, { check: 'failed' }]) {
    assert.equal(run({ ...good, read: { ...good.read, ...change } }), 1)
  }
  assert.equal(run({ ...good, read: undefined }), 1)
  assert.equal(run({ ...good, state: 'aborted' }), 1)
  assert.equal(run(good, 'npm/taprun-cli', 17), 17)
})

test('check the installed version, package identity and actual list lengths', t => {
  const run = fixture(t)
  for (const change of [{ name: 'other' }, { latest: '1.2.2' }, { version_count: 0 }]) {
    assert.equal(run({ ...good, return: { ...good.return, ...change } }), 1)
  }
  for (const [plan, field] of [['github/stagehand-recent-issues', 'issues'], ['hn/newest_ids', 'ids'],
    ['hn/top', 'ids'], ['algolia/hn-search', 'hits']]) {
    const result = { outcome: 'ok', count: 1, [field]: [{}] }
    assert.equal(run({ ...good, return: result }, plan), 0)
    assert.equal(run({ ...good, return: { ...result, count: 2 } }, plan), 1)
  }
})
