import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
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

test('the installer verifies the selected executable before claiming success', { skip: process.platform === 'win32' }, t => {
  const box = mkdtempSync(join(tmpdir(), 'tap-install-'))
  t.after(() => rmSync(box, { recursive: true, force: true }))
  const bin = join(box, 'commands')
  const prefix = join(box, 'npm root')
  mkdirSync(bin)
  mkdirSync(join(prefix, 'bin'), { recursive: true })
  const executable = (path, content) => writeFileSync(path, '#!/bin/sh\n' + content + '\n', { mode: 0o755 })
  executable(join(bin, 'npm'), 'case "$1" in install) exit 0 ;; prefix) echo "$PREFIX" ;; *) exit 9 ;; esac')
  executable(join(bin, 'tap'), 'echo 0.0.1')
  executable(join(prefix, 'bin/tap'), [
    'case "$*" in',
    '  --version) echo "$VER" ;;',
    '  "bridge setup") echo setup >> "$HOME/called" ;;',
    '  *) exit 3 ;;',
    'esac',
  ].join('\n'))
  const run = version => spawnSync('/bin/sh', [join(root, 'docs/install.sh')], {
    encoding: 'utf8', cwd: box, env: { HOME: box, PREFIX: prefix, VER: version, PATH: bin + ':/bin:/usr/bin' },
  })
  const invalid = run('unknown')
  assert.notEqual(invalid.status, 0)
  assert.doesNotMatch(invalid.stdout, /Installed Tap/)
  const valid = run('1.2.3')
  assert.equal(valid.status, 0, valid.stderr)
  assert.match(valid.stdout, /Installed Tap 1\.2\.3/)
  assert.match(valid.stdout, /tap embed codex/)
  assert.equal(readFileSync(join(box, 'called'), 'utf8'), 'setup\n')
})

test('a direct install checks the exact asset and preserves the verified bytes', { skip: process.platform === 'win32' }, t => {
  const box = mkdtempSync(join(tmpdir(), 'tap-direct-'))
  t.after(() => rmSync(box, { recursive: true, force: true }))
  const bin = join(box, 'tools')
  const dest = join(box, 'destination')
  mkdirSync(bin)
  mkdirSync(dest)
  for (const tool of ['awk', 'chmod', 'grep', 'mkdir', 'mktemp', 'mv', 'rm']) {
    const path = spawnSync('/bin/sh', ['-c', 'command -v ' + tool], {
      encoding: 'utf8', env: { PATH: '/bin:/usr/bin' },
    }).stdout.trim()
    symlinkSync(path, join(bin, tool))
  }
  const executable = (name, script) => writeFileSync(join(bin, name), '#!/bin/sh\n' + script + '\n', { mode: 0o755 })
  executable('uname', 'case "$1" in -m) echo arm64 ;; -s) echo Darwin ;; esac')
  executable('curl', 'case "$2" in */tap-macos-arm64) /bin/cp "$HOME/candidate" "$4" ;; */SHA256SUMS) /bin/cp "$HOME/sums" "$4" ;; *) exit 6 ;; esac')
  const checksum = spawnSync('/bin/sh', ['-c', 'command -v sha256sum || command -v shasum'], {
    encoding: 'utf8', env: { PATH: '/bin:/usr/bin' },
  }).stdout.trim()
  symlinkSync(checksum, join(bin, checksum.split('/').at(-1)))
  const source = readFileSync(join(root, 'docs/install.sh'), 'utf8')
  assert.ok(source.includes('BIN_DIR="/usr/local/bin"'))
  const installer = source.replace('BIN_DIR="/usr/local/bin"', 'BIN_DIR="$HOME/destination"')
  const invoke = () => spawnSync('/bin/sh', ['-s'], {
    encoding: 'utf8', cwd: box, env: { HOME: box, TMPDIR: box, PATH: bin }, input: installer,
  })
  const fixture = '#!/bin/sh\ncase "$*" in --version) echo 1.2.3 ;; "bridge setup") exit 0 ;; *) exit 2 ;; esac\n'
  const sum = createHash('sha256').update(fixture).digest('hex')
  writeFileSync(join(dest, 'tap'), 'previous')
  writeFileSync(join(box, 'candidate'), fixture)
  writeFileSync(join(box, 'sums'), sum + '  tap-macos-arm64-other\n')
  assert.notEqual(invoke().status, 0)
  assert.equal(readFileSync(join(dest, 'tap'), 'utf8'), 'previous')
  for (const bad of ['#!/bin/sh\nexit 1\n', '#!/bin/sh\necho unknown\n']) {
    writeFileSync(join(box, 'candidate'), bad)
    writeFileSync(join(box, 'sums'), createHash('sha256').update(bad).digest('hex') + '  tap-macos-arm64\n')
    assert.notEqual(invoke().status, 0)
    assert.equal(readFileSync(join(dest, 'tap'), 'utf8'), 'previous')
  }
  writeFileSync(join(box, 'candidate'), fixture)
  writeFileSync(join(box, 'sums'), sum + '  tap-macos-arm64\n')
  const result = invoke()
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Installed Tap 1\.2\.3/)
  assert.equal(readFileSync(join(dest, 'tap'), 'utf8'), fixture)
})
