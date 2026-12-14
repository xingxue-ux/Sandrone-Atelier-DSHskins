// Compose the two already-built feature bundles into one ready-to-load DSH
// package. The output is generated source, not a runtime dependency on sibling
// packages: a profile only needs to install this one directory.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: {
    output: { type: 'string' },
    check: { type: 'boolean' }
  }
})
const output = values.output ? resolve(values.output) : fileURLToPath(new URL('client.js', import.meta.url))
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

// Refuse to compose stale artifacts: each feature bundle must still match its
// own source, stylesheet and embedded artwork.
for (const feature of ['dsh-theme', 'dsh-opening']) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../' + feature + '/build.mjs', import.meta.url)), '--check'], {
    encoding: 'utf8'
  })
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || '')
    throw new Error('Sandrone Atelier: rebuild ' + feature + ' before composing the all-in-one bundle')
  }
}

const theme = read('../dsh-theme/client.js')
const opening = read('../dsh-opening/client.js')
assert(theme.includes("id: '@local/sandrone-tea'"), 'theme bundle identity mismatch')
assert(opening.includes("id: '@local/sandrone-opening'"), 'opening bundle identity mismatch')
assert(!theme.includes('__STYLE__') && !theme.includes('__MARK__') && !opening.includes('__OPENING_'))
assert(!theme.includes('window.addEventListener'), 'theme bundle gained an unexpected Window dependency')

const template = read('atelier.template.js')
assert.equal(template.split('/*__THEME_BUNDLE__*/').length, 2)
assert.equal(template.split('/*__OPENING_BUNDLE__*/').length, 2)
const compiled = template
  .replace('/*__THEME_BUNDLE__*/', () => theme.trimEnd())
  .replace('/*__OPENING_BUNDLE__*/', () => opening.trimEnd())
assert(!compiled.includes('/*__THEME_BUNDLE__*/') && !compiled.includes('/*__OPENING_BUNDLE__*/'))
assert.equal(compiled.split("id: '@local/sandrone-atelier'").length, 2)
assert.equal(compiled.split("id: '@local/sandrone-tea'").length, 2)
assert.equal(compiled.split("id: '@local/sandrone-opening'").length, 2)

const current = existsSync(output) && readFileSync(output, 'utf8').replace(/\r\n/g, '\n') === compiled
if (values.check) assert(current, 'Rebuild the all-in-one bundle with node build.mjs')
else if (!current) {
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, compiled, 'utf8')
}
console.log('Sandrone Atelier (all-in-one) • ' + Buffer.byteLength(compiled) + ' bytes')
