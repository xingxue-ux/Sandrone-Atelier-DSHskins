// Run with "node test.mjs". No Harness instance or external module needed.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { output: { type: 'string' } } })
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const manifest = JSON.parse(read('package.json'))
assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
assert(read('cordis.patch.yml').includes("name: '" + manifest.name + "'"))
assert.deepEqual(manifest.dsh.client.inject, ['@deepseek-ai/dsh-client-ui-theme'])
for (const lang of ['en', 'zh']) assert(JSON.parse(read('locale/' + lang + '.json')).meta.title)
for (const key of ['.', './icon']) assert(read(manifest.exports[key]).length)
const source = values.output ? readFileSync(values.output, 'utf8') : read(manifest.exports['./client'])
const left = '/*SANDRONE_PREFS*/', right = '/*END_PREFS*/'
const template = left + '{"name":"旅行者","greeting":""}' + right
assert.equal(source.split(left).length, 2)
assert.equal(source.split(right).length, 2)
assert(source.includes(template), 'Expected the public template with default values')

function load(code, hour = 14) {
  let registration
  vm.runInNewContext(code, {
    Date: class { getHours() { return hour } },
    window: { __ModuleLoader__: { load(value) { registration = value } } }
  })
  return registration
}
const module = load(source)
assert.equal(module.id, manifest.name)
const plugin = module.factory()
assert.deepEqual([...plugin.inject], ['theme', 'slots'])
let active = false, palette, dispose
plugin.apply({
  effect(start) { dispose = start() },
  theme: {
    overrideTokens(id, tokens) {
      assert.equal(id, manifest.name)
      assert.equal(active, false)
      active = true
      palette = tokens
      return () => { active = false }
    }
  }
})
assert(active)
for (const [key, pair] of Object.entries(palette)) {
  assert.match(key, /^--dsw-(?:alias|specific)-[a-z0-9-]+$/)
  for (const mode of ['light', 'dark']) assert.match(pair[mode], /^#[\dA-F]{6}([\dA-F]{2})?$/)
}
function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(h => parseInt(h, 16) / 255)
    .map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}
for (const mode of ['light', 'dark']) {
  const bg = luminance(palette['--dsw-alias-bg-base'][mode])
  for (const token of ['label-primary', 'label-secondary', 'state-business-primary', 'button-primary-fill']) {
    const fg = luminance(palette['--dsw-alias-' + token][mode])
    assert((Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) >= 4.5)
  }
}
dispose()
assert.equal(active, false)
console.log('OK: bundle, module, light and dark colors, contrast, cleanup.', Object.keys(palette).length, 'tokens.')
const hero = 'conversation.hero.brand.mark'
const persistent = 'shell.overlay'
const mark = read('../icons/dsh.svg').replace(/<rect x="-96"[^>]*\/>/,'')
const styleImage = /url\("data:image\/svg\+xml;base64,([^"]+)"\)/g
for (const mode of ['unoccupied', 'occupied', 'older-host', 'collision', 'missing-slots', 'no-react']) {
  const mounted = new Map(), cleanup = []
  const local = module.factory(name => {
    if (mode === 'no-react') throw Error('missing module')
    return {createElement(tag,attrs,...children) { return {tag,attrs,children} }}
  })
  local.apply({
    effect(start) { cleanup.push(start()) },
    theme: { overrideTokens() { active=true;return () => { active=false } } },
    slots: mode==='missing-slots'?undefined:{
      inject(id,start) { assert([hero,persistent].includes(id)); cleanup.push(start()) },
      entriesOfSlot: mode==='older-host'?undefined: id => mode==='occupied' && id===hero?[{options:{priority:0}}]:[],
      register(options, component) {
        if (mode==='collision' && options.name===hero) throw Error('already occupied')
        assert(!mounted.has(options.name))
        mounted.set(options.name,{options,component})
        return () => { mounted.delete(options.name) }
      }
    }
  })
  assert(active)
  assert.equal(mounted.has(persistent), !['missing-slots','no-react'].includes(mode))
  assert.equal(mounted.has(hero), ['unoccupied','older-host'].includes(mode))
  if (mounted.has(hero)) {
    const {component,options} = mounted.get(hero)
    assert(options.priority>0)
    const tree=component({size:34})
    assert.equal(tree.attrs.className,'snd-tea')
    const [icon,name,hello] = tree.children
    assert.equal(icon.tag,'img')
    assert.equal(icon.attrs.width,34)
    assert.equal(icon.attrs.alt,'')
    assert.equal(icon.attrs.draggable,false)
    assert.equal(icon.attrs.src,'data:image/svg+xml;base64,'+Buffer.from(mark).toString('base64'))
    assert.equal(name.children[0],'SANDRONE')
    assert.equal(hello.children[0],'下午好，')
    assert.equal(hello.children[1].children[0],'旅行者')
    cleanup.pop()() // Emulate new-chat slot release. The shell skin must persist.
    assert(!mounted.has(hero))
    assert(mounted.has(persistent))
  }
  if(mounted.has(persistent)) {
    const {component,options} = mounted.get(persistent)
    assert.equal(options.id,'sandrone.tea.sheet')
    const style=component()
    assert.equal(style.tag,'style')
    const css=style.children[0]
    assert(css.includes('[data-composer-card]'))
    assert(css.includes('data-phase="active"'))
    assert(!/\b(?:position\s*:\s*fixed|javascript:|https?:\/\/|@import)\b/i.test(css))
    const svgs=Array.from(css.matchAll(styleImage),m=>Buffer.from(m[1],'base64').toString('utf8'))
    assert(svgs.length>=2)
    assert(svgs.some(s=>s.includes('id="sandrone"')&&s.includes('id="saint-ribbons"')))
    assert(svgs.every(s=>s.startsWith('<svg') && s.endsWith('</svg>')))
  }
  while(cleanup.length) cleanup.pop()()
  assert.equal(mounted.size,0)
  assert.equal(active,false)
}
console.log('OK: native slots, stylesheet lifecycle, artwork, custom greeting, occupied-slot fallback, cleanup.')

function greeting(name, greeting, hour = 6) {
  const json = JSON.stringify({name, greeting}).replaceAll('/', '\\/')
  const modified = source.replace(template, () => left + json + right)
  assert.equal(modified.split(left).length, 2)
  assert.equal(modified.split(right).length, 2)
  const registered = new Map()
  load(modified, hour).factory(() => ({
    createElement(tag, attrs, ...children) { return { tag, attrs, children } }
  })).apply({
    effect() {},
    slots: {
      inject(id, start) { start() },
      register({name}, component) { registered.set(name, component) }
    }
  })
  const tree = registered.get(hero)({size:34})
  const [words, emphasis] = tree.children[2].children
  assert.equal(typeof words,'string')
  if (emphasis) {
    assert.equal(emphasis.tag,'em')
    assert.equal(emphasis.attrs,null)
    assert.equal(typeof emphasis.children[0],'string')
  }
  return words + (emphasis ? emphasis.children[0] : '')
}
for (const [hour, expected] of [[0,'夜深了'],[5,'早上好'],[11,'中午好'],[13,'下午好'],[18,'晚上好']]) {
  assert.equal(greeting('', '', hour), expected)
}
assert.equal(greeting('  阿黎  ', '  过来喝茶  '), '过来喝茶，阿黎')
assert.equal(greeting('客人', '请坐！'), '请坐！客人')
assert.equal(greeting(' ', '欢迎回来'), '欢迎回来')
assert.equal(greeting('\u202e向日葵\u202d', '\r\n'), '早上好，向日葵')
assert.equal(greeting(null, {}), '早上好')
assert.equal(greeting('茶'.repeat(16), '☕'.repeat(23)), '☕'.repeat(20) + '，' + '茶'.repeat(12))
assert.equal(greeting('🍰'.repeat(13), '客人'), '客人，' + '🍰'.repeat(12))
assert.equal(greeting('<img> $&', '</script>'), '</script>，<img> $&')
assert.equal(greeting('a\\b"c', '/*END_PREFS*/'), '/*END_PREFS*/，a\\b"c')
console.log('OK: default time, custom and hidden names, punctuation, length limits, controls, literal text.')
