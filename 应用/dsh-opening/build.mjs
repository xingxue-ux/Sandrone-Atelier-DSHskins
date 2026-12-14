// Build-time only. The generated client.js is self-contained: there is no
// network access or runtime filesystem read in the browser bundle.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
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

function embedSvg(svg) {
  assert.match(svg, /^\s*<svg[\s>]/)
  // This SVG is rendered by the browser as an image, not injected as markup.
  // It may carry its own keyframes, but never scripts, foreign documents,
  // remote resources, event handlers or embedded bitmap/raster elements.
  assert.doesNotMatch(svg, /<(?:script|foreignObject|image|iframe|!DOCTYPE)\b/i)
  assert.doesNotMatch(svg, /\son[a-z]+\s*=/i)
  assert.doesNotMatch(svg, /(?:href|src)\s*=\s*['"](?!#)/i)
  assert.doesNotMatch(svg, /url\(\s*['"]?(?!#)/i)
  assert.doesNotMatch(svg, /@import|javascript:|data:/i)
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
}

const css = read('opening.css')
assert.doesNotMatch(css, /@import|url\(\s*['"]?https?:|javascript:/i)
assert.match(css, /\.snd-open\[data-leaving=["']true["']\]/)

const art = embedSvg(read('../art/dsh-intro.svg'))
const posterBytes = readFileSync(new URL('poster.webp', import.meta.url))
assert.equal(posterBytes.subarray(0, 4).toString('ascii'), 'RIFF')
assert.equal(posterBytes.subarray(8, 12).toString('ascii'), 'WEBP')
assert(posterBytes.length > 10_000 && posterBytes.length < 512_000)
const poster = 'data:image/webp;base64,' + posterBytes.toString('base64')
const source = read('opening.source.js')
const compiled = source
  .replace('"__OPENING_STYLE__"', () => JSON.stringify(css))
  .replace('"__OPENING_ART__"', () => JSON.stringify(art))
  .replace('"__OPENING_POSTER__"', () => JSON.stringify(poster))
assert(!compiled.includes('"__OPENING_STYLE__"') && compiled.includes('data:image/svg+xml;base64,'))
assert(!compiled.includes('"__OPENING_ART__"') && compiled.includes('data:image/webp;base64,'))
assert(!compiled.includes('"__OPENING_POSTER__"'))
assert.equal(compiled.split("id: '@local/sandrone-opening'").length, 2)
assert.equal(compiled.split("id: 'sandrone.opening'").length, 2)
assert.equal(compiled.split('snd-open').length > 30, true)

const current = existsSync(output) && readFileSync(output, 'utf8').replace(/\r\n/g, '\n') === compiled
if (values.check) assert(current, 'Rebuild the opening bundle with node build.mjs')
else if (!current) {
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, compiled, 'utf8')
}
console.log('Sandrone Opening • ' + Buffer.byteLength(compiled) + ' bytes')
