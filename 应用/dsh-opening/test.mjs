// Run with "node test.mjs" after building. No Harness instance or dependency
// outside Node is needed. Besides checking the manifest and embedded artwork,
// this exercises the overlay state machine with a tiny hooks/timer harness.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { output: { type: 'string' } } })
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const manifest = JSON.parse(read('package.json'))
const compiled = values.output ? readFileSync(resolve(values.output), 'utf8') : read('client.js')

assert.equal(manifest.name, '@local/sandrone-opening')
assert.equal(manifest.private, true)
assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
assert.equal(manifest.dsh.client.platform, 'web')
assert.equal(manifest.dsh.client.immediately, true)
assert.deepEqual(manifest.dsh.client.inject, [
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-theme'
])
assert(read('cordis.patch.yml').includes("name: '" + manifest.name + "'"))
for (const key of ['.', './client', './icon']) assert(read(manifest.exports[key]).length > 0)
for (const lang of ['en', 'zh']) {
  const meta = JSON.parse(read('locale/' + lang + '.json')).meta
  assert(meta.title && meta.description && meta.description.length > 20)
}
assert.match(read('icon.svg'), /^<svg[\s>]/)

assert(!compiled.includes('"__OPENING_STYLE__"') && !compiled.includes('"__OPENING_ART__"') && !compiled.includes('"__OPENING_POSTER__"'))
for (const term of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'eval(', 'new Function', 'innerHTML', 'document.write']) {
  assert(!compiled.includes(term), 'unexpected side-effecting token: ' + term)
}
const embedded = compiled.match(/data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/)
assert(embedded, 'The generated bundle must embed the local SVG artwork')
const artwork = Buffer.from(embedded[1], 'base64').toString('utf8')
assert(artwork.startsWith('<svg class="dsh"'))
assert(artwork.includes('viewBox="0 0 1600 900"'))
assert(artwork.includes('@keyframes blueOrbit'))
assert(!/<(?:script|foreignObject|image|iframe)\b/i.test(artwork))
const embeddedPoster = compiled.match(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/)
assert(embeddedPoster, 'The generated bundle must embed the lightweight poster')
const poster = Buffer.from(embeddedPoster[1], 'base64')
assert.equal(poster.subarray(0, 4).toString('ascii'), 'RIFF')
assert.equal(poster.subarray(8, 12).toString('ascii'), 'WEBP')
assert(poster.length > 10_000 && poster.length < 512_000)

function createClock() {
  let now = 0
  let nextId = 0
  const jobs = new Map()
  return {
    setTimeout(fn, delay = 0) {
      const id = ++nextId
      jobs.set(id, { at: now + Math.max(0, delay), fn })
      return id
    },
    clearTimeout(id) { jobs.delete(id) },
    advance(ms) {
      const end = now + Math.max(0, ms)
      while (true) {
        let best
        for (const [id, job] of jobs) {
          if (job.at > end) continue
          if (!best || job.at < best.job.at || (job.at === best.job.at && id < best.id)) best = { id, job }
        }
        if (!best) break
        jobs.delete(best.id)
        now = best.job.at
        best.job.fn()
      }
      now = end
    },
    get now() { return now },
    get pending() { return jobs.size }
  }
}

function createHooks() {
  const states = []
  const refs = []
  const effects = []
  const focusLog = []
  let pending = []
  let cursor = 0
  const Fragment = Symbol('Fragment')
  const React = {
    Fragment,
    createElement(type, props, ...children) {
      const element = { type, props: {}, children }
      if (props) {
        for (const [key, value] of Object.entries(props)) {
          if (key === 'ref') {
            if (value && typeof value === 'object') value.current = element
          } else {
            element.props[key] = value
          }
        }
      }
      if (type === 'button') {
        element.focus = () => { focusLog.push(element.props.className || 'button') }
      }
      return element
    },
    useState(initial) {
      const index = cursor++
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial
      return [states[index], value => {
        states[index] = typeof value === 'function' ? value(states[index]) : value
      }]
    },
    useRef(initial) {
      const index = cursor++
      if (!(index in refs)) refs[index] = { current: initial }
      return refs[index]
    },
    useEffect(effect, dependencies) {
      pending.push({ index: cursor++, effect, dependencies })
    }
  }
  function render(component) {
    cursor = 0
    pending = []
    const tree = component({})
    for (const item of pending) {
      const old = effects[item.index]
      const dependencies = item.dependencies
      const changed = !old || !dependencies || !old.dependencies ||
        dependencies.length !== old.dependencies.length ||
        dependencies.some((value, index) => !Object.is(value, old.dependencies[index]))
      if (!changed) continue
      if (old?.cleanup) old.cleanup()
      const cleanup = item.effect()
      effects[item.index] = {
        dependencies,
        cleanup: typeof cleanup === 'function' ? cleanup : undefined
      }
    }
    return tree
  }
  function unmount() {
    for (const effect of effects) effect?.cleanup?.()
    effects.length = 0
  }
  return { React, Fragment, render, unmount, focusLog }
}

function textOf(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (!node) return ''
  if (Array.isArray(node)) return node.map(textOf).join('')
  return node.children.map(textOf).join('')
}

function mountOpening(code) {
  const clock = createClock()
  const hooks = createHooks()
  const listeners = new Map()
  const hostControl = {
    focused: 0,
    focus() { this.focused++ }
  }
  const documentStub = { activeElement: hostControl }
  let registration
  const idleQueue = new Map()
  let nextIdle = 0
  const requestIdleCallback = callback => {
    const id = ++nextIdle
    idleQueue.set(id, callback)
    return id
  }
  const cancelIdleCallback = id => { idleQueue.delete(id) }
  const windowStub = {
    __ModuleLoader__: { load(value) { registration = value } },
    addEventListener(type, listener) { listeners.set(type, listener) },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type)
    }
  }
  vm.runInNewContext(code, {
    window: windowStub,
    document: documentStub,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    requestIdleCallback,
    cancelIdleCallback,
    console
  })
  assert.equal(registration.id, manifest.name)
  const required = []
  const plugin = registration.factory(id => {
    required.push(id)
    return hooks.React
  })
  assert.deepEqual([...plugin.inject], ['theme', 'slots'])
  assert.deepEqual(required, ['react'])
  let slot
  let injected
  const disposers = []
  const chromeLayers = []
  plugin.apply({
    theme: {
      overrideTokens(source, tokens) {
        const layer = { source, tokens, active: true }
        chromeLayers.push(layer)
        return () => { layer.active = false }
      }
    },
    slots: {
      inject(name, start) {
        injected = name
        disposers.push(start())
      },
      register(options, component) {
        slot = { options, component }
        return () => { slot = undefined }
      }
    }
  })
  assert.equal(injected, 'shell.overlay')
  assert.equal(slot.options.name, 'shell.overlay')
  assert.equal(slot.options.id, 'sandrone.opening')
  assert.equal(slot.options.order, 1000)
  assert(typeof slot.options.label === 'string' && slot.options.label.length > 0)
  assert.equal(typeof slot.component, 'function')
  return {
    clock,
    listeners,
    focusLog: hooks.focusLog,
    hostControl,
    chromeLayers,
    idleCount() { return idleQueue.size },
    flushIdle(deadline = { didTimeout: false, timeRemaining: () => 50 }) {
      const entry = idleQueue.entries().next().value
      assert(entry, 'expected a pending idle callback')
      idleQueue.delete(entry[0])
      entry[1](deadline)
    },
    slot,
    Fragment: hooks.Fragment,
    render() { return hooks.render(slot.component) },
    unmount() { hooks.unmount() },
    dispose() { for (const dispose of disposers) dispose?.() }
  }
}

function partsOf(tree, app) {
  assert.equal(tree.type, app.Fragment)
  assert.equal(tree.children.length, 2)
  const style = tree.children[0]
  assert.equal(style.type, 'style')
  assert.equal(typeof style.children[0], 'string')
  assert(style.children[0].includes('.snd-open'))
  const overlay = tree.children[1]
  assert.equal(overlay.type, 'div')
  assert.equal(overlay.props.className, 'snd-open')
  return { style, overlay }
}

function passSettledIdle(app) {
  assert.equal(app.idleCount(), 1)
  app.flushIdle()
  app.clock.advance(280)
  assert.equal(app.idleCount(), 1)
  app.flushIdle()
}

// 1. Poster covers the first paint; motion waits for two idle passes around a
// quiet dwell. A timed-out idle pass retries instead of starting motion.
{
  const app = mountOpening(compiled)
  assert.equal(app.listeners.size, 0)
  let tree = app.render()
  let { style, overlay } = partsOf(tree, app)
  assert.equal(overlay.props.role, 'dialog')
  assert.equal(overlay.props['aria-modal'], 'true')
  assert.equal(overlay.props['data-leaving'], 'false')
  assert.equal(overlay.props['data-ready'], 'false')
  const film = overlay.children[0]
  assert.equal(film.type, 'div')
  assert.equal(film.props.className, 'snd-open-film')
  const art = film.children[0]
  assert.equal(art.type, 'img')
  assert.match(art.props.src, /^data:image\/webp;base64,/)
  assert.equal(art.props.alt, '')
  const posterSrc = art.props.src
  const aside = film.children[1]
  assert.equal(aside.props.hidden, true)
  const skip = overlay.children[1]
  assert.equal(skip.type, 'button')
  assert.equal(skip.props.className, 'snd-open-skip')
  assert.match(skip.props.title, /Esc/)
  assert.equal(textOf(skip), '跳过开场Esc')
  assert.equal(app.listeners.size, 1)
  assert.equal(typeof app.listeners.get('keydown'), 'function')
  assert.equal(app.clock.pending, 1, 'Only the warm-up safety deadline is armed before ready')
  assert.equal(app.idleCount(), 1)
  assert.deepEqual(app.focusLog, ['snd-open-skip'])
  assert.equal(app.hostControl.focused, 0)
  assert.equal(app.chromeLayers.length, 1)
  assert.equal(app.chromeLayers[0].source, '@local/sandrone-opening.titlebar')
  assert.equal(app.chromeLayers[0].active, true)
  assert.equal(app.chromeLayers[0].tokens['--dsw-specific-sidebar-fill'].light, 'rgba(0, 0, 0, 0)')
  assert.equal(app.chromeLayers[0].tokens['--dsw-specific-sidebar-fill'].dark, 'rgba(0, 0, 0, 0)')
  assert.equal(app.chromeLayers[0].tokens['--dsw-alias-label-primary'].light, '#493432')
  assert.equal(app.chromeLayers[0].tokens['--dsw-alias-label-primary'].dark, '#493432')

  // Even after a dialogue-length wait, the poster stays still until idle.
  app.clock.advance(359)
  tree = app.render()
  assert.equal(partsOf(tree, app).overlay.children[0].children[1].props.hidden, true)
  assert.equal(app.idleCount(), 1)

  // First idle starts the quiet dwell; a busy second pass is retried.
  app.flushIdle()
  assert.equal(app.idleCount(), 0)
  app.clock.advance(279)
  assert.equal(app.idleCount(), 0)
  app.clock.advance(1)
  assert.equal(app.idleCount(), 1)
  app.flushIdle({ didTimeout: true, timeRemaining: () => 0 })
  assert.equal(app.idleCount(), 1, 'A starved idle pass must be retried')
  tree = app.render()
  assert.equal(partsOf(tree, app).overlay.props['data-ready'], 'false')
  app.flushIdle()
  tree = app.render()
  ;({ style, overlay } = partsOf(tree, app))
  assert.equal(overlay.props['data-ready'], 'true')
  assert.match(overlay.children[0].children[0].props.src, /^data:image\/svg\+xml;base64,/)
  assert.notEqual(overlay.children[0].children[0].props.src, posterSrc)
  assert.equal(app.clock.pending, 2, 'Only auto-dismiss and the first dialogue timer remain')

  // Motion and dialogue timers start only now.
  app.clock.advance(359)
  tree = app.render()
  assert.equal(partsOf(tree, app).overlay.children[0].children[1].props.hidden, true)
  app.clock.advance(1)
  tree = app.render()
  ;({ style, overlay } = partsOf(tree, app))
  const shownAside = overlay.children[0].children[1]
  assert.equal(shownAside.props.hidden, false)
  assert.equal(shownAside.props['data-leaving'], 'false')
  const speaker = shownAside.children.find(child => child.props?.className === 'snd-open-speaker')
  assert.equal(textOf(speaker), '桑多涅')
  const dialogue = shownAside.children.find(child => child.props?.className === 'snd-open-dialogue')
  assert.equal(dialogue.children.length, 3)
  assert.equal(typeof dialogue.children[0], 'string')
  assert.equal(dialogue.children[1].type, 'br')
  assert.equal(typeof dialogue.children[2], 'string')
  assert(dialogue.children[0].length > 0 && dialogue.children[2].length > 0)
  assert(style.children[0].includes('sndOpenTeaIn'))

  // Auto-dismiss starts a fade, releases listeners and timers, then unmounts.
  app.clock.advance(6200 - 360)
  tree = app.render()
  overlay = partsOf(tree, app).overlay
  assert.equal(overlay.props['data-leaving'], 'true')
  assert.equal(overlay.children[1].props.disabled, true)
  assert.equal(overlay.children[0].children[1].props['data-leaving'], 'false',
    'The second beat stays visible through the outer fade')
  assert.equal(app.listeners.size, 0)
  assert.equal(app.hostControl.focused, 1, 'Focus returns to the host element')
  assert.equal(app.clock.pending, 1)
  assert.equal(app.chromeLayers[0].active, false, 'Fade-out immediately restores titlebar fill and glyph color')
  app.clock.advance(280)
  assert.equal(app.render(), null)
  assert.equal(app.clock.pending, 0)
  assert.equal(app.chromeLayers[0].active, false, 'Closing restores the native titlebar fill')
  assert.equal(app.render(), null, 'The opening stays closed for this window launch')
  app.unmount()
  app.dispose()
}

// 2. Escape during the poster pre-roll cancels idle waiting immediately.
{
  const app = mountOpening(compiled)
  app.render()
  const keydown = app.listeners.get('keydown')
  let prevented = false
  let stopped = false
  keydown({ key: 'Escape', preventDefault() { prevented = true }, stopPropagation() { stopped = true } })
  assert.equal(prevented, true)
  assert.equal(stopped, true)
  assert.equal(app.hostControl.focused, 0)
  let tree = app.render()
  assert.equal(partsOf(tree, app).overlay.props['data-leaving'], 'true')
  assert.equal(partsOf(tree, app).overlay.props['data-ready'], 'false')
  assert.equal(app.idleCount(), 0)
  assert.equal(app.clock.pending, 1, 'Only the fade timer remains')
  assert.equal(app.hostControl.focused, 1)
  assert.equal(app.listeners.size, 0)
  assert.equal(app.chromeLayers[0].active, false)
  app.clock.advance(280)
  assert.equal(app.render(), null)
  assert.equal(app.clock.pending, 0)
  app.unmount()
  app.dispose()
}

// 3. The visible skip button follows the same fade path after motion starts.
{
  const app = mountOpening(compiled)
  app.render()
  passSettledIdle(app)
  app.render()
  app.clock.advance(400)
  let tree = app.render()
  const overlay = partsOf(tree, app).overlay
  assert.equal(overlay.props['data-ready'], 'true')
  const skip = overlay.children[1]
  assert.equal(skip.props.disabled, false)
  skip.props.onClick()
  tree = app.render()
  assert.equal(partsOf(tree, app).overlay.props['data-leaving'], 'true')
  assert.equal(app.hostControl.focused, 1)
  assert.equal(app.chromeLayers[0].active, false)
  app.clock.advance(280)
  assert.equal(app.render(), null)
  app.unmount()
  app.dispose()
}

// 4. Unloading during the poster pre-roll cancels idle wait, deadline, listeners.
{
  const app = mountOpening(compiled)
  app.render()
  assert(app.clock.pending > 0)
  assert.equal(app.idleCount(), 1)
  assert.equal(app.listeners.size, 1)
  app.unmount()
  assert.equal(app.clock.pending, 0)
  assert.equal(app.idleCount(), 0)
  assert.equal(app.listeners.size, 0)
  assert.equal(app.chromeLayers[0].active, false)
  app.dispose()
}

// 5. Tab is trapped on the skip button even while the poster is showing.
{
  const app = mountOpening(compiled)
  app.render()
  assert.equal(app.focusLog.length, 1)
  const keydown = app.listeners.get('keydown')
  let prevented = false
  let stopped = false
  keydown({ key: 'Tab', preventDefault() { prevented = true }, stopPropagation() { stopped = true } })
  assert.equal(prevented, true)
  assert.equal(stopped, true)
  assert.deepEqual(app.focusLog, ['snd-open-skip', 'snd-open-skip'])
  app.unmount()
  app.dispose()
}

// 6. Starved idle callbacks cannot leave the poster up forever.
{
  const app = mountOpening(compiled)
  app.render()
  app.clock.advance(3000)
  let tree = app.render()
  assert.equal(partsOf(tree, app).overlay.props['data-ready'], 'true')
  assert.equal(app.idleCount(), 0)
  assert.equal(app.clock.pending, 2)
  app.unmount()
  assert.equal(app.clock.pending, 0)
  app.dispose()
}

console.log('OK: poster pre-roll, idle-settle gate, transparent titlebar, modal overlay and focus trap, two-beat dialogue, auto fade, Esc/button skip, cleanup.')
