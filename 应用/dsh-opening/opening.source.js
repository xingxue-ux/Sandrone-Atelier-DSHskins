// Build client.js with "node build.mjs". DSH loads this bundle as an ordinary
// Client plugin: no native executable, shortcut, process polling or external
// launcher is involved. The artwork and every character of dialogue are local.
window.__ModuleLoader__.load({
  id: '@local/sandrone-opening',
  factory(require) {
    const source = '@local/sandrone-opening'
    const overlaySlot = 'shell.overlay'
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React
    const stylesheet = "__OPENING_STYLE__"
    const artwork = "__OPENING_ART__"
    const poster = "__OPENING_POSTER__"
    let hostTheme = null

    // The full-colour poster covers the window at once. Motion waits until the
    // main thread has stayed idle through one short dwell, so DSH's plugin
    // loading and first workspace render do not stutter the opening.
    const SHOW_MS = 6200
    const FADE_MS = 280
    const BEAT_GAP_MS = 165
    const FIRST_LINE_DELAY_MS = 360
    const QUIET_DWELL_MS = 280
    const IDLE_TIMEOUT_MS = 350
    const WARMUP_MAX_MS = 3000
    const FALLBACK_IDLE_MS = 32

    // Sixteen original two-beat vignettes, copied verbatim from the upstream
    // opening. A random scene is drawn for this launch, then both beats play.
    const teaTalk = [
      [['请坐。靠窗的位置，', '我给你留着呢。'], ['这把椅子认得你。', '瞧，它自己挪过来了。']],
      [['那孩子学会偷懒了。', '我让它替我搅茶……'], ['它倒好，又造了个', '更小的人偶来搅。']],
      [['那块小蛋糕，', '你已经看了三次了。'], ['拿去吧。上面的草莓', '可得留给我。']],
      [['这台新茶壶？', '我只改了十七处。'], ['当然算微调。', '壶柄就没动过呀。']],
      [['糖放一块，对吧？', '我记性一向很好。'], ['……那张小纸条？', '那是给人偶看的。']],
      [['别急着端杯子。', '它会自己走过来。'], ['……它绕了点远路。', '在躲那碟饼干呢。']],
      [['你又在敲桌子了。', '再敲两下试试？'], ['听见了吗？', '它在给你伴奏。']],
      [['今天的饼干，', '齿数总算对了。'], ['要尝一块吗？', '先让我把这圈转完。']],
      [['想夸我的话，', '不妨说得具体些。'], ['……说茶好喝也行。', '是我亲手泡的。']],
      [['这只怀表慢了半拍。', '你也听出来了？'], ['倒是难得。', '把那把小镊子给我。']],
      [['小心袖口。', '差点就沾上奶油了。'], ['手伸过来。', '袖扣又松了，我瞧瞧。']],
      [['你先看见了发条？', '眼光倒是不错。'], ['其他人只顾着数', '杯沿上有几朵花。']],
      [['请把茶匙递给我。', '对，最小的那把。'], ['你怎么知道', '它也是上弦的钥匙？']],
      [['尝尝今天的红茶。', '我把水温降了两度。'], ['你上次皱了下眉。', '我当然看得见。']],
      [['来猜猜看。', '哪只人偶是新做的？'], ['盯着点心看的那只。', '还没教它礼仪呢。']],
      [['每位客人的口味，', '人偶都记得。'], ['至于你的……', '我用不着问它。']]
    ]

    // One opening per loaded browser window. A page reload starts a new launch;
    // switching workspaces or minimising DSH does not replay it.
    let finished = false

    function pickScene() {
      return Math.floor(Math.random() * teaTalk.length)
    }

    function holdFor(lines) {
      return 1910 + lines.join('').length * 46
    }

    function Opening() {
      const [phase, setPhase] = useState(() => finished ? 'closed' : 'open')
      const [scene] = useState(pickScene)
      const [talk, setTalk] = useState({ beat: 0, entered: false, leaving: false })
      const [ready, setReady] = useState(false)
      const skipRef = useRef(null)
      const closed = phase === 'closed'
      const active = phase === 'open'

      // DSH's Windows preload mirrors --dsw-specific-sidebar-fill onto the
      // native window-controls overlay and reads its glyph color from
      // --dsw-alias-label-primary. While the opaque opening is up, clear the
      // fill and use dark ink so the native caption buttons stay readable on
      // the light artwork. Disposing at fade-out restores the host chrome.
      useEffect(() => {
        if (!active || typeof hostTheme?.overrideTokens !== 'function') return
        const clear = { light: 'rgba(0, 0, 0, 0)', dark: 'rgba(0, 0, 0, 0)' }
        const ink = { light: '#493432', dark: '#493432' }
        return hostTheme.overrideTokens(source + '.titlebar', {
          '--dsw-specific-sidebar-fill': clear,
          '--dsw-alias-label-primary': ink
        })
      }, [active])

      // Auto-dismiss and its fade. Pressing Esc or the button moves the same
      // state machine to "leaving", so the two paths cannot double-close.
      useEffect(() => {
        if (phase === 'open' && ready) {
          const timer = setTimeout(() => setPhase('leaving'), SHOW_MS)
          return () => clearTimeout(timer)
        }
        if (phase === 'leaving') {
          const timer = setTimeout(() => {
            finished = true
            setPhase('closed')
          }, FADE_MS)
          return () => clearTimeout(timer)
        }
      }, [phase, ready])

      // Show the closed-eyed poster immediately, then let the main thread
      // settle before swapping in the animated SVG and starting the dialogue.
      // Two idle callbacks around a quiet dwell catch both a blocked boot and
      // plugin work that only yields between chunks. The deadline is a safety
      // net for environments where idle callbacks are starved.
      useEffect(() => {
        if (phase !== 'open' || ready) return
        let cancelled = false
        let cancelCurrent = () => {}
        let dwell = 0
        const requestIdle = callback => {
          if (typeof requestIdleCallback === 'function') {
            const handle = requestIdleCallback(callback, { timeout: IDLE_TIMEOUT_MS })
            return () => {
              if (typeof cancelIdleCallback === 'function') cancelIdleCallback(handle)
            }
          }
          const handle = setTimeout(() => callback({
            didTimeout: false,
            timeRemaining: () => 50
          }), FALLBACK_IDLE_MS)
          return () => clearTimeout(handle)
        }
        const waitForSettledIdle = () => {
          cancelCurrent = requestIdle(deadline => {
            if (cancelled) return
            if (deadline && deadline.didTimeout) {
              waitForSettledIdle()
              return
            }
            setReady(true)
          })
        }
        cancelCurrent = requestIdle(() => {
          if (cancelled) return
          dwell = setTimeout(() => {
            if (!cancelled) waitForSettledIdle()
          }, QUIET_DWELL_MS)
        })
        const deadline = setTimeout(() => {
          if (!cancelled) setReady(true)
        }, WARMUP_MAX_MS)
        return () => {
          cancelled = true
          cancelCurrent()
          clearTimeout(dwell)
          clearTimeout(deadline)
        }
      }, [phase, ready])

      // Escape dismisses the overlay. Tab cycles on the only control inside
      // this modal so keyboard focus never reaches the host underneath. The
      // listener is removed as soon as leaving begins, or on slot disposal.
      useEffect(() => {
        if (phase !== 'open') return
        const onKeyDown = event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            setPhase('leaving')
          } else if (event.key === 'Tab') {
            event.preventDefault()
            event.stopPropagation()
            skipRef.current?.focus?.({ preventScroll: true })
          }
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, [phase])

      // Move focus to the visible skip control and hand it back to the host
      // element that owned it before this modal opened.
      useEffect(() => {
        if (phase !== 'open') return
        const previous = document.activeElement
        skipRef.current?.focus?.({ preventScroll: true })
        return () => {
          if (previous && previous.isConnected !== false && typeof previous.focus === 'function') {
            try { previous.focus({ preventScroll: true }) } catch { /* host element went away */ }
          }
        }
      }, [phase])

      // Two beats from the chosen vignette. The last beat stays through the
      // opening's fade instead of leaving a silent gap. Timers belong to this
      // effect and are disposed on skip or unmount.
      useEffect(() => {
        if (phase !== 'open' || !ready) return
        let cancelled = false
        let timer = 0
        const showBeat = beat => {
          if (cancelled) return
          const lines = teaTalk[scene][beat]
          setTalk({ beat, entered: true, leaving: false })
          if (beat === 0) {
            timer = setTimeout(() => {
              if (cancelled) return
              setTalk(current => ({ ...current, leaving: true }))
              timer = setTimeout(() => showBeat(1), BEAT_GAP_MS)
            }, holdFor(lines))
          }
        }
        timer = setTimeout(() => showBeat(0), FIRST_LINE_DELAY_MS)
        return () => {
          cancelled = true
          clearTimeout(timer)
        }
      }, [phase, ready, scene])

      if (closed) return null

      const lines = teaTalk[scene][talk.beat]
      return h(React.Fragment, null,
        h('style', { key: 'style', 'data-sandrone-opening-style': '' }, stylesheet),
        h('div', {
          key: 'opening',
          className: 'snd-open',
          'data-sandrone-opening': source,
          'data-leaving': phase === 'leaving' ? 'true' : 'false',
          'data-ready': ready ? 'true' : 'false',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': '桑多涅的午后茶歇开场动画',
          onContextMenu: event => event.preventDefault(),
          onDragStart: event => event.preventDefault()
        },
          h('div', { className: 'snd-open-film' },
            h('img', {
              className: 'snd-open-art',
              src: ready ? artwork : poster,
              alt: '',
              draggable: false,
              'aria-hidden': 'true'
            }),
            h('aside', {
              className: 'snd-open-remark',
              hidden: !talk.entered,
              'data-leaving': talk.leaving ? 'true' : 'false',
              'aria-live': 'off'
            },
              h('svg', {
                className: 'snd-open-porcelain',
                'aria-hidden': 'true',
                viewBox: '0 0 220 100',
                preserveAspectRatio: 'none'
              },
                h('path', { d: 'M20 1H187Q206 1 206 20V55Q207 66 219 74Q211 75 206 72V80Q206 99 187 99H20Q1 99 1 80V20Q1 1 20 1Z' })
              ),
              h('div', { className: 'snd-open-speaker', 'aria-hidden': 'true' },
                h('i', null),
                '桑多涅',
                h('i', null)
              ),
              h('div', { className: 'snd-open-dialogue' },
                lines[0],
                h('br', null),
                lines[1]
              )
            )
          ),
          h('button', {
            ref: skipRef,
            type: 'button',
            className: 'snd-open-skip',
            disabled: phase === 'leaving',
            title: '跳过开场（Esc）',
            onClick: () => setPhase('leaving')
          },
            h('span', null, '跳过开场'),
            h('kbd', null, 'Esc')
          )
        )
      )
    }

    return {
      inject: ['theme', 'slots'],
      apply(ctx) {
        hostTheme = ctx.theme ?? null
        ctx.slots.inject(overlaySlot, () => {
          try {
            return ctx.slots.register({
              name: overlaySlot,
              id: 'sandrone.opening',
              order: 1000,
              label: '桑多涅 · 午后茶歇'
            }, Opening)
          } catch {
            return () => {}
          }
        })
      }
    }
  }
})
