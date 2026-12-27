import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const manifest = JSON.parse(readFileSync(join(root, 'extension/manifest.json')))

test('release zip contains the complete MV3 runtime at its root', t => {
  const dir = mkdtempSync(join(tmpdir(), 'tap-zip-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const zip = join(dir, 'extension.zip')
  const pack = version => execFileSync('bash', ['scripts/package-extension.sh', zip, version],
    { cwd: root, stdio: 'pipe' })
  assert.throws(() => pack('wrong-version'), /Expected extension/)
  pack(manifest.version)
  const files = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n')
  assert(!files.some(path => /(^|\/)(?:test|e2e|node_modules|cn|\.)/.test(path)))
  const read = name => execFileSync('unzip', ['-p', zip, name], { encoding: 'utf8' })
  assert.deepEqual(JSON.parse(read('manifest.json')), manifest)
  const entries = [manifest.background.service_worker, manifest.action.default_popup,
    manifest.side_panel.default_path]
  for (const file of [...entries, ...Object.values(manifest.icons)]) assert(files.includes(file), file)
  for (const entry of entries) {
    for (const [, path] of read(entry).matchAll(/(?:from\s+|(?:src|href)=)["'](?:\.\/)?([^"']+)["']/g)) {
      if (/\.(js|css|png)$/.test(path) && !path.includes('://')) assert(files.includes(path), path)
    }
  }
})
