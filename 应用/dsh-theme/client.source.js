// A local frontend plugin, rendered by Harness's own slot renderer.
// Rebuild client.js with node build.mjs after editing this file or theme.css.
window.__ModuleLoader__.load({
  id: '@local/sandrone-tea',
  factory(require) {
    const source = '@local/sandrone-tea'
    const brandSlot = 'conversation.hero.brand.mark'
    const themeSlot = 'shell.overlay'
    const noop = () => {}
    const stylesheet = "__STYLE__"
    const brandMark = "__MARK__"
    // The installer substitutes a JSON object only in its installed copy.
    // Greeting text is passed as React children, never HTML, a URL or CSS.
    const prefs = /*SANDRONE_PREFS*/{"name":"旅行者","greeting":""}/*END_PREFS*/
    const segmenter = typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null
    const split = text => segmenter
      ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text)
    function label(value, limit) {
      if (typeof value !== 'string') return ''
      const clean = value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
        .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim()
      return split(clean).slice(0, limit).join('').trim()
    }
    const name = label(prefs.name, 12)
    const customGreeting = label(prefs.greeting, 20)

    // Keep the stylesheet alive across workspace switches and new/existing chats.
    // The shell list only owns a non-visual stylesheet, never an overlay element.
    // React removes it when the registration goes away.
    function install(slots, h) {
      if (!slots?.inject || !slots.register || typeof h !== 'function') return
      function AtelierSheet() {
        return h('style', { 'data-sandrone-theme': 'tea', 'data-plugin': source }, stylesheet)
      }
      function Greeting({ size = 34 }) {
        const hour = new Date().getHours()
        const greeting = customGreeting || (hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 13 ? '中午好' : hour < 18 ? '下午好' : '晚上好')
        const comma = name && !/[，,。！？!?：:、…]$/u.test(greeting) ? '，' : ''
        const count = split(greeting + comma + name).length
        const density = count > 18 ? 'long' : count > 8 ? 'medium' : 'short'
        return h('span', { className: 'snd-tea', 'data-sandrone-welcome': '' },
          h('img', { src: brandMark, width: size, height: size, alt: '', draggable: false }),
          h('span', { className: 'snd-name' }, 'SANDRONE'),
          h('span', { className: 'snd-welcome', 'data-length': density },
            greeting + comma, name ? h('em', null, name) : null))
      }
      slots.inject(themeSlot, () => {
        try { return slots.register({ name: themeSlot, id: 'sandrone.tea.sheet' }, AtelierSheet) }
        catch { return noop }
      })
      // A first-party or user-installed brand takes precedence over our greeting.
      slots.inject(brandSlot, () => {
        try {
          if (slots.entriesOfSlot?.(brandSlot)?.length) return noop
          return slots.register({ name: brandSlot, priority: 1000000 }, Greeting)
        } catch { return noop }
      })
    }
    const pair = (light, dark) => ({ light, dark })
    const tokens = {
      // Porcelain and black tea. Let the host resolve light, dark or system.
      '--dsw-alias-bg-base':             pair('#FFFCF7', '#201C20'),
      '--dsw-alias-bg-layer-1':          pair('#FFFEFB', '#282327'),
      '--dsw-alias-bg-layer-2':          pair('#FFFFFF', '#302A2E'),
      '--dsw-alias-bg-layer-3':          pair('#FFFDF9', '#393037'),
      '--dsw-alias-bg-module-platform':  pair('#F7F2EB', '#272226'),
      '--dsw-alias-bg-multi-select':     pair('#F2ECE3', '#392F31'),
      '--dsw-alias-bg-overlay':          pair('#F1EBE4', '#41363A'),
      '--dsw-alias-label-primary':       pair('#352C2A', '#FFF4E6'),
      '--dsw-alias-label-primary-dimmed': pair('#443536', '#F0DFD5'),
      '--dsw-alias-label-secondary':     pair('#63504C', '#DCC9C0'),
      '--dsw-alias-label-tertiary':      pair('#75635F', '#BFB0A6'),
      '--dsw-alias-label-caption':       pair('#7A6861', '#BCAEA3'),
      '--dsw-alias-brand-text':          pair('#352C2A', '#FFF4E6'),
      '--dsw-alias-menu-icon':           pair('#63504C', '#E7D6CB'),

      // Blue for interactions, garnet for primary actions. Do not override
      // error, success, warning, tool approval or syntax-highlighting tokens.
      '--dsw-alias-state-business-primary':  pair('#355E91', '#A4C9F5'),
      '--dsw-alias-state-business-tertiary': pair('#DFEAF8', '#283F5B'),
      '--dsw-alias-brand-primary':           pair('#355E91', '#B8D5F8'),
      '--dsw-alias-button-primary-fill':     pair('#882F3A', '#F1B8BE'),
      '--dsw-alias-button-primary-hover':    pair('#6C222F', '#FFD1D6'),
      '--dsw-alias-button-primary-dimmed':   pair('#F2E7E4', '#4A393E'),
      '--dsw-alias-button-floating-fill':    pair('#FFFEFB', '#393037'),
      '--dsw-alias-button-floating-hover':   pair('#F5EFE6', '#46383E'),
      // DSH 0.3 renamed the chat-bubble CSS module. The alias token still
      // reaches it, so the tea tint no longer depends on the old bubble class.
      '--dsw-specific-bubble':               pair('#F5EDE7', '#3E3233'),
      '--dsw-alias-interactive-bg-hover':    pair('#BA883F14', '#F6CC8821'),
      '--dsw-alias-interactive-bg-active':   pair('#BA883F26', '#F6CC8830'),
      '--dsw-alias-interactive-bg-hover-accent': pair('#BA883F33', '#F6CC883B'),
      '--dsw-alias-interactive-bg-hover-solid':  pair('#F4EDE4', '#403538'),
      '--dsw-alias-border-l1':               pair('#703F1E0D', '#FFE0B813'),
      '--dsw-alias-border-l2':               pair('#703F1E1C', '#FFE0B822'),
      '--dsw-alias-border-l3':               pair('#703F1E27', '#FFE0B831'),
      '--dsw-alias-border-l4':               pair('#703F1E35', '#FFE0B844')
    }
    return {
      inject: ['theme', 'slots'],
      apply(ctx) {
        ctx.effect(() => ctx.theme.overrideTokens(source, tokens), 'Sandrone: afternoon tea colors')
        try { install(ctx.slots, require('react').createElement) }
        catch { /* Missing view services leave native colors intact. */ }
      }
    }
  }
})
