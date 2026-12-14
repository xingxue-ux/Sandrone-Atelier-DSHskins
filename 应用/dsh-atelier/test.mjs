// Integration test for the composed package. It runs the generated client.js
// with a minimal React and Cordis context, then verifies that one installed
// plugin id owns both the tea theme and the in-window opening.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { output: { type: 'string' } } })
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const manifest = JSON.parse(read('package.json'))
const compiled = values.output ? readFileSync(resolve(values.output), 'utf8') : read('client.js')

assert.equal(manifest.name, '@local/sandrone-atelier')
assert.equal(manifest.private, true)
assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
assert.equal(manifest.dsh.client.platform, 'web')
assert.equal(manifest.dsh.client.immediately, true)
assert.deepEqual(manifest.dsh.client.inject, [
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-theme'
])
const patch = read('cordis.patch.yml')
assert(patch.includes("id: sandrone-atelier"))
assert(patch.includes("name: '@local/sandrone-atelier'"))
assert.equal((patch.match(/^\s*- insert:/gm) || []).length, 1)
for (const key of ['.', './client', './icon']) assert(read(manifest.exports[key]).length > 0)
for (const lang of ['en', 'zh']) {
  const meta = JSON.parse(read('locale/' + lang + '.json')).meta
  assert(meta.title && meta.description && meta.description.length > 20)
}
assert.match(read('icon.svg'), /^<svg[\s>]/)

for (const term of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'eval(', 'new Function', 'document.write']) {
  assert(!compiled.includes(term), 'unexpected side-effecting token: ' + term)
}
assert.equal(compiled.split("id: '@local/sandrone-atelier'").length, 2)
assert.equal(compiled.split("id: '@local/sandrone-tea'").length, 2)
assert.equal(compiled.split("id: '@local/sandrone-opening'").length, 2)
assert(compiled.includes('data:image/svg+xml;base64,'))

const react = {
  Fragment: Symbol('Fragment'),
  createElement(type, props, ...children) {
    return { type, props: props || {}, children }
  },
  useEffect() {},
  useRef(value) { return { current: value } },
  useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] }
}
const required = []
let registration
const windowStub = {
  __ModuleLoader__: { load(value) { registration = value } },
  addEventListener() {},
  removeEventListener() {}
}
vm.runInNewContext(compiled, {
  window: windowStub,
  document: { activeElement: null },
  setTimeout,
  clearTimeout,
  console
})
assert.equal(registration.id, manifest.name)
const plugin = registration.factory(id => {
  required.push(id)
  return react
})
assert.deepEqual(required, ['react'])
assert.deepEqual([...plugin.inject], ['theme', 'slots'])

const state = { source: '', tokens: null, entries: [] }
const injected = []
const effectDisposers = []
const slotDisposers = []
const ctx = {
  effect(start) {
    const dispose = start()
    effectDisposers.push(dispose)
    return dispose
  },
  theme: {
    overrideTokens(source, tokens) {
      state.source = source
      state.tokens = tokens
      return () => { state.tokens = null }
    }
  },
  slots: {
    inject(name, start) {
      injected.push(name)
      const dispose = start()
      if (typeof dispose === 'function') slotDisposers.push(dispose)
      return dispose
    },
    register(options, component) {
      const entry = { options, component, active: true }
      state.entries.push(entry)
      return () => { entry.active = false }
    },
    entriesOfSlot() { return [] }
  }
}
assert.equal(plugin.apply(ctx), undefined)

assert.equal(state.source, '@local/sandrone-tea')
assert(state.tokens && typeof state.tokens === 'object')
assert.equal(Object.keys(state.tokens).length, 31)
assert.equal(state.tokens['--dsw-specific-bubble'].light, '#F5EDE7')
assert.equal(state.tokens['--dsw-specific-bubble'].dark, '#3E3233')
assert.deepEqual(injected, ['shell.overlay', 'conversation.hero.brand.mark', 'shell.overlay'])
assert.equal(state.entries.length, 3)
assert(state.entries.every(entry => entry.active))

const styleEntry = state.entries.find(entry => entry.options.id === 'sandrone.tea.sheet')
assert(styleEntry)
assert.equal(styleEntry.options.name, 'shell.overlay')
const styleTree = styleEntry.component()
assert.equal(styleTree.type, 'style')
assert.equal(typeof styleTree.children[0], 'string')
assert(styleTree.children[0].includes('.mP3x-q_frame'))
assert(styleTree.children[0].includes('--snd-bubble'))

const brandEntry = state.entries.find(entry => entry.options.name === 'conversation.hero.brand.mark')
assert(brandEntry)
assert.equal(brandEntry.options.priority, 1000000)
const brandTree = brandEntry.component({ size: 34 })
assert.equal(brandTree.type, 'span')
assert.equal(brandTree.props.className, 'snd-tea')

const openingEntry = state.entries.find(entry => entry.options.id === 'sandrone.opening')
assert(openingEntry)
assert.equal(openingEntry.options.name, 'shell.overlay')
assert.equal(openingEntry.options.order, 1000)
assert.equal(typeof openingEntry.component, 'function')
assert(openingEntry.options.label.includes('桑多涅'))

for (const dispose of [...effectDisposers, ...slotDisposers].reverse()) dispose?.()
assert.equal(state.tokens, null)
assert(state.entries.every(entry => !entry.active))
console.log('OK: one all-in-one package, one Client plugin, theme + opening entries, 31 tokens, shared cleanup.')
