import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

test('the website uses the Windows release smoke command and a separate connection check', () => {
  const read = path => readFileSync(join(root, path), 'utf8')
  const cli = read('docs/_data/cli.yml')
  const workflow = read('.github/workflows/release-smoke.yml')
  const commands = { bridge_setup: 'bridge setup', bridge_verify: 'embed --verify' }
  for (const [key, args] of Object.entries(commands)) {
    const command = `npx -y @taprun/cli@latest ${args}`
    assert.ok(cli.includes(`  ${key}: "${command}"`))
    if (key === 'bridge_setup') assert.ok(workflow.includes(command.replace('npx ', 'npx.cmd ')))
    for (const file of ['index.html', 'install.html', 'add.html', 'changelog.html']) {
      const page = read('docs/' + file)
      assert.match(page, /^---\r?\n/, file + ' requires Jekyll front matter')
      assert.ok(page.includes(`{{ site.data.cli.install.${key} }}`), file)
    }
    assert.ok(read('docs/skill-setup.md').includes(command.replace('npx ', 'npx.cmd ')))
    for (const file of ['llms.txt', 'skill-setup.md']) {
      assert.ok(read('docs/' + file).includes(command), file)
    }
  }
  assert.ok(read('docs/install.html').includes('id="windows"'))
})

test('the checked read example and HTTP 200 outcomes agree with the tutorial', () => {
  const read = path => readFileSync(join(root, 'docs', path), 'utf8')
  const rows = JSON.parse(read('_data/read_cases.json'))
  assert.deepEqual(rows.map(r => [r.http, r.outcome, r.gate, r.state, r.wrote_file, r.code]), [
    [200, 'ok', 'passed', 'committed', true, 0],
    [200, 'blocked', 'failed', 'aborted', false, 1],
    [200, 'ok', 'failed', 'aborted', false, 1],
    [200, 'ok', 'failed', 'aborted', false, 1],
  ])
  const flow = JSON.parse(read('examples/top-ids.flow.json'))
  const ref = flow.id.site + '/' + flow.id.name
  assert.equal(flow.act, undefined)
  assert.ok(flow.must.some(c => c.moment === 'post_return'))
  const guide = read('capture/index.md')
  assert.ok(guide.includes(flow.observe[0].url))
  assert.ok(guide.includes('"saved": false'))
  for (const file of ['capture/index.md', 'replay/index.md', 'llms.txt']) {
    for (const verb of ['show', 'verify', 'run']) assert.ok(read(file).includes(`tap ${verb} ${ref}`))
  }
  for (const file of ['index.html', 'verify/index.md', 'llms.txt']) {
    assert.doesNotMatch(read(file), /first_snapshot|snapshot_equivalent|snapshot equivalence/i)
  }
})

test('the advertised CLI and the desktop configuration point to the npm version', () => {
  const read = path => readFileSync(join(root, 'docs', path), 'utf8')
  const version = read('_data/cli.yml').match(/^version: "([0-9]+\.[0-9]+\.[0-9]+)"$/m)?.[1]
  assert.ok(version)
  const render = text => text.replaceAll('{{ site.data.cli.version }}', version)
  const download = `https://www.npmjs.com/package/@taprun/cli/v/${version}`
  assert.ok(render(read('index.html')).includes(`"downloadUrl": "${download}"`))
  const desktop = read('add.html').split('<h3>Claude Desktop</h3>')[1].split('</pre>')[0]
  const config = JSON.parse(render(desktop.split('<code>').at(-1).split('</code>')[0]))
  assert.deepEqual(config.mcpServers.tap, {
    command: 'npx',
    args: ['-y', `@taprun/cli@${version}`, 'mcp', 'stdio'],
  })
  const capture = read('capture/index.md')
  assert.ok(capture.includes('{#live-recording}'))
  for (const flag of ['--digest', '--ops', '--draft', '--freeze']) assert.ok(capture.includes(flag))
})
