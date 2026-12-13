// Build-time only. The client never accesses local files or the network.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
const { values } = parseArgs({ options: { output: { type: 'string' }, check: { type: 'boolean' } } })
const output = values.output ? resolve(values.output) : fileURLToPath(new URL('client.js', import.meta.url))
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
function data(svg) {
  assert.match(svg, /^\s*<svg[\s>]/)
  assert.doesNotMatch(svg, /<(?:script|image|style|foreignObject|animate|set|iframe|!DOCTYPE)\b|\bon\w+\s*=|(?:href|src)\s*=\s*['"](?!#)|url\(\s*(?!#)/i)
  const ids = new Set(Array.from(svg.matchAll(/\bid="([^"]+)"/g), m => m[1]))
  for (const [_, id] of svg.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) assert(ids.has(id), id)
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
}
const art = read('../art/dsh.svg')
function group(open) {
  const from = art.indexOf(open)
  assert(from >= 0, open)
  let depth = 0
  for (const m of art.slice(from).matchAll(/<\/?g(?:\s[^>]*)?>/g)) {
    depth += m[0].startsWith('</') ? -1 : 1
    if (!depth) return art.slice(from, from + m.index + m[0].length)
  }
  throw new Error('Unbalanced SVG group: ' + open)
}
const decorations = art.slice(art.indexOf('<defs>') + 6, art.indexOf('</defs>'))
const svg = (box, body) => '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="'+box+'" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>'
const use = (id, transform, opacity = 1) => '<use href="#'+id+'" transform="'+transform+'" opacity="'+opacity+'"/>'
const star = (x,y,r) => '<path fill="#dfb370" d="M-9 0Q-1.5-1 0-15Q1.5-1 9 0Q1.5 1 0 15Q-1.5 1-9 0" transform="translate('+x+' '+y+') scale('+r+')"/>'
const portrait = svg('210 -44 1278 1090',
  '<defs>'+decorations+'<radialGradient id="glow"><stop stop-color="#ffe1aa" stop-opacity=".63"/><stop offset="1" stop-color="#f9d7a1" stop-opacity="0"/></radialGradient><linearGradient id="ribbon-fade"><stop offset=".88" stop-color="white"/><stop offset="1" stop-color="black"/></linearGradient><mask id="wrap" maskUnits="userSpaceOnUse" x="210" y="-44" width="1278" height="1090"><rect x="210" y="-44" width="1278" height="1090" fill="url(#ribbon-fade)"/></mask></defs><g mask="url(#wrap)">'+
  '<ellipse cx="955" cy="566" rx="629" ry="574" fill="url(#glow)"/>'+
  use('dial', 'translate(889 516) rotate(-10) scale(2.64)', .66)+
  use('large-cog','translate(1305 803) rotate(-12) scale(2.2)',.52)+
  use('small-cog','translate(1381 456) rotate(2) scale(1.35)',.84)+
  use('small-cog','translate(500 205) scale(.87)',.58)+
  star(451,365,1.6)+star(605,278,.84)+star(293,748,1)+star(1340,287,1.3)+
  group('<g class="ribbons">') + group('<g class="figure">') + group('<g class="vapours">')+'</g>')
const winding = svg('0 0 360 160',
  '<defs>'+decorations.slice(0,decorations.indexOf('<g id="dial"'))+'</defs>'+
  '<g fill="none" stroke="#d6a664" opacity=".69"><circle cx="46" cy="168" r="149"/><circle cx="46" cy="168" r="152"/>'+
  '<path d="M73 115H324M102 119H276" stroke-width="1.1"/>'+
  '<path d="M64 115Q72 113 74 104Q75 113 84 115Q75 118 74 126Q72 118 64 115"/></g>'+
  use('large-cog','translate(35 157) rotate(17) scale(1.12)',.55)+
  use('small-cog','translate(179 93) scale(.54)',.64)+star(248,80,.6)+star(286,115,.7))
const orbit = svg('0 0 580 640',
  '<g fill="none" stroke="#c48e48" stroke-width="1.2" opacity=".4">'+
  '<path d="M15 628C25 327 92 130 442 -52M25 628C28 321 116 132 498 -52"/>'+
  '<path d="M10 670Q4 564 26 457" stroke-dasharray="1 8" stroke-width="5"/></g>'+
  star(97,262,.89)+star(308,121,.64)+star(74,628,.48))
const mark=read('../icons/dsh.svg').replace(/<rect x="-96"[^>]*\/>/,'')
const css = read('theme.css').replaceAll('@PORTRAIT@',data(portrait)).replaceAll('@WINDING@',data(winding)).replaceAll('@ORBIT@',data(orbit))
assert(!css.includes('@PORTRAIT@') && css.includes('data:image/svg+xml;base64,'))
const source = read('client.source.js')
const compiled = source.replace('"__STYLE__"', () => JSON.stringify(css)).replace('"__MARK__"', JSON.stringify(data(mark)))
assert(compiled !== source && !compiled.includes('"__MARK__"') && !compiled.includes('"__STYLE__"'))
assert.equal(compiled.split('/*SANDRONE_PREFS*/').length, 2)
assert.equal(compiled.split('/*END_PREFS*/').length, 2)
assert(compiled.includes('/*SANDRONE_PREFS*/{"name":"旅行者","greeting":""}/*END_PREFS*/'))
const current = existsSync(output) && readFileSync(output, 'utf8').replace(/\r\n/g, '\n') === compiled
if (values.check) assert(current, 'Rebuild the default theme with node build.mjs')
else if (!current) {
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, compiled, 'utf8')
}
console.log('Sandrone Tea • ' + Buffer.byteLength(compiled) + ' bytes')
