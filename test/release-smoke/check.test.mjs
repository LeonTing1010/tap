import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
  assert.ok(render(read('add.html')).includes(`/releases/download/v${version}/tap.mcpb`))
  const capture = read('capture/index.md')
  assert.ok(capture.includes('{#live-recording}'))
  for (const flag of ['--digest', '--ops', '--draft', '--freeze']) assert.ok(capture.includes(flag))
})

test('discovery launches the current package before passing Tap its MCP arguments', () => {
  const read = file => readFileSync(join(root, file), 'utf8')
  const version = read('docs/_data/cli.yml').match(/^version: "([0-9]+\.[0-9]+\.[0-9]+)"$/m)?.[1]
  const server = JSON.parse(read('docs/.well-known/mcp/server.json'))
  assert.ok(version)
  assert.equal(server.version, version)
  assert.equal(server.name, 'io.github.LeonTing1010/tap')
  const npm = server.packages.find(p => p.registryType === 'npm')
  assert.equal(npm.identifier, '@taprun/cli')
  assert.equal(npm.version, version)
  for (const pkg of server.packages) {
    assert.equal(pkg.transport.type, 'stdio')
    assert.deepEqual(pkg.runtimeArguments ?? [], [])
    assert.deepEqual(pkg.packageArguments, [
      { type: 'positional', value: 'mcp' }, { type: 'positional', value: 'stdio' },
    ])
  }
  assert.deepEqual(JSON.parse(read('.mcp.json')).mcpServers.tap, {
    command: 'npx', args: ['-y', '@taprun/cli', 'mcp', 'stdio'],
  })
})

test('the Codex installation commands agree across the setup guides', () => {
  for (const path of ['add.html', 'install.html', 'skill-setup.md', 'llms.txt']) {
    const guide = readFileSync(join(root, 'docs', path), 'utf8')
    for (const cmd of ['codex plugin marketplace add LeonTing1010/taprun',
      'codex plugin add tap@taprun', 'codex plugin list --marketplace taprun', 'tap embed codex']) {
      assert.ok(guide.includes(cmd), `${path} is missing ${cmd}`)
    }
  }
})

test('an unchanged extension skips packaging, release attachment and store publication', () => {
  const workflow = readFileSync(join(root, '.github/workflows/publish-extension.yml'), 'utf8')
  for (const name of ['Package extension', 'Attach extension to the existing release', 'Upload and publish to Chrome Web Store']) {
    const step = workflow.split('- name: ' + name + '\n')[1]?.split('- name: ')[0]
    assert.ok(step, name)
    const event = name.startsWith('Attach') ? "github.event_name == 'push' &&" : "github.event_name == 'workflow_dispatch' ||"
    assert.ok(step.includes(`if: ${event} steps.release.outputs.unchanged == 'false'`), name)
  }
})

test('a CLI tag can reuse the previous extension only when the package inputs match', t => {
  const temp = mkdtempSync(join(tmpdir(), 'tap-extension-release-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const git = (...args) => {
    const p = spawnSync('git', args, { cwd: temp, encoding: 'utf8' })
    assert.equal(p.status, 0, p.stderr)
  }
  const check = tag => spawnSync('bash', [join(root, 'scripts/verify-extension-tag.sh'), tag],
    { cwd: temp, encoding: 'utf8' })
  const commit = () => {
    git('add', 'extension', 'scripts', 'docs')
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture')
  }
  git('init', '-q')
  git('remote', 'add', 'origin', temp)
  for (const d of ['extension', 'scripts', 'docs/_data']) mkdirSync(join(temp, d), { recursive: true })
  writeFileSync(join(temp, 'scripts/package-extension.sh'), 'echo package\n')
  writeFileSync(join(temp, 'extension/manifest.json'), '{"version":"1.2.3"}')
  writeFileSync(join(temp, 'docs/_data/cli.yml'), 'version: "1.2.3"\n')
  commit()
  git('tag', 'v1.2.3')
  writeFileSync(join(temp, 'docs/_data/cli.yml'), 'version: "1.2.4"\n')
  commit()
  assert.equal(check('v1.2.3').stdout.trim(), 'unchanged=false')
  const unchanged = check('v1.2.4')
  assert.equal(unchanged.status, 0, unchanged.stderr)
  assert.equal(unchanged.stdout.trim(), 'unchanged=true')
  assert.notEqual(check('v7.7.7').status, 0)
  writeFileSync(join(temp, 'extension/background.js'), 'console.log("changed")')
  commit()
  assert.notEqual(check('v1.2.4').status, 0)
  git('tag', '-d', 'v1.2.3')
  assert.notEqual(check('v1.2.4').status, 0)
})
