// Showcase: real looping scroll recordings comparing each original site on top
// with our rebuild or adaptation below.
import data from './showcase.json'

type ToolId = 'deepseek' | 'opencode' | 'claude' | 'gemini' | 'antigravity'
type Tool = { id: ToolId; label: string }
type Example = {
  slug: string
  title: string
  url: string
  kind: 'rebuild' | 'adaptation' | 'attempt'
  kindLabel: string
  target: string
  prompts: string
  tools: Tool[]
  note: string
  disclaimer?: string
}

const examples = data.examples as Example[]

const TARGETS: Record<string, string> = {
  next: 'Next.js',
  'react-vite': 'React + Vite',
  'vue-vite': 'Vue + Vite',
  sveltekit: 'SvelteKit',
}

// Recordings are pre-encoded at 1.3× real-time.
const ENCODED_SPEED = 1.3
const BASE_REAL_SPEED = 1.5
const FAST_REAL_SPEED = 2
const BASE_RATE = BASE_REAL_SPEED / ENCODED_SPEED
const FAST_RATE = FAST_REAL_SPEED / ENCODED_SPEED

const AGENT_ICON_LABELS: Record<ToolId, string> = {
  claude: 'Claude Code',
  opencode: 'OpenCode',
  gemini: 'Gemini',
  deepseek: 'DeepSeek',
  antigravity: 'Antigravity',
}

function getReusedIcon(id: ToolId): SVGElement | null {
  const targetName = AGENT_ICON_LABELS[id]
  const items = document.querySelectorAll('.agents__list li')
  for (const li of items) {
    const label = li.querySelector('span')?.textContent?.trim()
    if (label === targetName) {
      const svg = li.querySelector('svg')
      if (!svg) return null
      const clone = svg.cloneNode(true) as SVGElement
      clone.classList.add('tool-pill__icon')
      clone.setAttribute('aria-hidden', 'true')
      // Avoid duplicate mask/filter IDs inside cloned Antigravity SVG
      if (id === 'antigravity') {
        clone.querySelectorAll('[id]').forEach((node) => {
          node.id = `${node.id}-sc`
        })
        clone.querySelectorAll('[mask], [filter]').forEach((node) => {
          const m = node.getAttribute('mask')
          const f = node.getAttribute('filter')
          if (m) node.setAttribute('mask', m.replace(/url\(#([^)]+)\)/g, 'url(#$1-sc)'))
          if (f) node.setAttribute('filter', f.replace(/url\(#([^)]+)\)/g, 'url(#$1-sc)'))
        })
      }
      return clone
    }
  }
  return null
}

const videoSrc = (e: Example, kind: 'original' | 'ours') =>
  `${import.meta.env.BASE_URL}recordings/${e.slug}/${e.slug}-${kind}.mp4`

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...kids: (Node | string)[]
) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
  node.append(...kids)
  return node
}

function makeVideoFrame(kind: 'original' | 'ours', e: Example, playbackRate: number) {
  const badgeText =
    kind === 'original'
      ? `Original · ${e.title}`
      : `${e.kindLabel} · ${TARGETS[e.target] ?? e.target}`
  const head = el(
    'div',
    { class: 'frame__head' },
    el('span', { class: kind === 'original' ? 'badge' : 'badge badge--ink' }, badgeText),
  )

  const body = el('div', { class: 'frame__body frame__body--video' })
  const video = el('video', {
    class: 'frame__video',
    src: videoSrc(e, kind),
    autoplay: '',
    loop: '',
    muted: '',
    playsinline: '',
    preload: 'metadata',
    'aria-label': `${badgeText} scrolling recording`,
  }) as HTMLVideoElement
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.defaultPlaybackRate = playbackRate
  video.playbackRate = playbackRate
  video.addEventListener('loadedmetadata', () => {
    video.playbackRate = playbackRate
    video.play().catch(() => {})
  })
  body.append(video)

  return {
    figure: el('figure', { class: `frame frame--${kind === 'ours' ? 'rebuild' : 'original'}` }, head, body),
    video,
  }
}

function infoCard(e: Example) {
  const toolWrap = el('div', { class: 'tools' })
  for (const tool of e.tools) {
    const pill = el('span', { class: 'tool-pill' })
    const icon = getReusedIcon(tool.id)
    if (icon) pill.append(icon)
    pill.append(el('span', {}, tool.label))
    toolWrap.append(pill)
  }

  const rows = el('dl', { class: 'metrics__list' })
  const add = (k: string, val: string) => rows.append(el('div', {}, el('dt', {}, k), el('dd', {}, val)))
  add('Mode', e.kindLabel)
  add('Prompts', e.prompts)
  add('Stack', TARGETS[e.target] ?? e.target)
  add('Playback', '1.5× looping MP4')

  const kids: (Node | string)[] = [
    el(
      'div',
      { class: 'metrics__top' },
      el('span', { class: e.kind === 'attempt' ? 'badge' : 'badge badge--ink' }, e.prompts),
      el('h3', { class: 'metrics__title' }, e.title),
    ),
    el('p', { class: 'metrics__desc' }, e.note),
  ]

  if (e.disclaimer) {
    kids.push(el('p', { class: 'metrics__disclaimer' }, e.disclaimer))
  }

  kids.push(
    el('div', { class: 'tools-block' }, el('p', { class: 'tools-block__label' }, 'Built with'), toolWrap),
    rows,
    el(
      'a',
      { class: 'metrics__link', href: e.url, target: '_blank', rel: 'noopener noreferrer' },
      `Open ${new URL(e.url).hostname.replace(/^www\./, '')} ↗`,
    ),
  )

  return el('div', { class: 'metrics' }, ...kids)
}

export function mountShowcase(root: HTMLElement, _statsRoot: HTMLElement | null) {
  let current = examples[0]
  // Default is always 1.5× real-time; optional 2× toggle if visitor wants it faster.
  let fast = false
  const currentRate = () => (fast ? FAST_RATE : BASE_RATE)

  const tabs = el('div', { class: 'seg seg--scroll', role: 'tablist', 'aria-label': 'Examples' })
  const controls = el('div', { class: 'showcase__controls' })
  const stage = el('div', { class: 'showcase__stage', role: 'tabpanel' })
  const tabsWrap = el('div', { class: 'tabs-scroll' }, tabs)
  root.replaceChildren(el('div', { class: 'showcase__bar' }, tabsWrap, controls), stage)

  const openCompareModal = (e: Example, trigger: HTMLElement) => {
    const existing = document.querySelector<HTMLElement>('.compare-modal')
    if (existing) existing.remove()

    const r = currentRate()
    // Sync start timestamps with the inline videos when available
    const inlineVideos = stage.querySelectorAll('video')
    const startOrig = inlineVideos[0]?.currentTime ?? 0
    const startOurs = inlineVideos[1]?.currentTime ?? 0

    const backdrop = el('div', {
      class: 'compare-modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': `${e.title} side-by-side comparison`,
    })
    const panel = el('div', { class: 'compare-modal__panel' })

    const origFrame = makeVideoFrame('original', e, r)
    const oursFrame = makeVideoFrame('ours', e, r)
    origFrame.video.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(startOrig) && startOrig > 0) origFrame.video.currentTime = startOrig
    }, { once: true })
    oursFrame.video.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(startOurs) && startOurs > 0) oursFrame.video.currentTime = startOurs
    }, { once: true })

    const modalFastBtn = el(
      'button',
      { type: 'button', class: 'seg__btn speed-toggle', 'aria-pressed': String(fast) },
      '2× speed',
    )
    const modalReplayBtn = el('button', { type: 'button', class: 'seg__btn replay-btn' }, '↻ Replay')
    const closeBtn = el(
      'button',
      { type: 'button', class: 'seg__btn compare-modal__close', 'aria-label': 'Close comparison dialog' },
      '✕ Close',
    )

    modalFastBtn.addEventListener('click', () => {
      fast = !fast
      const next = currentRate()
      modalFastBtn.setAttribute('aria-pressed', String(fast))
      const mainToggle = controls.querySelector<HTMLButtonElement>('.speed-toggle')
      if (mainToggle) mainToggle.setAttribute('aria-pressed', String(fast))
      panel.querySelectorAll('video').forEach((v) => {
        v.defaultPlaybackRate = next
        v.playbackRate = next
      })
      stage.querySelectorAll('video').forEach((v) => {
        v.defaultPlaybackRate = next
        v.playbackRate = next
      })
    })

    modalReplayBtn.addEventListener('click', () => {
      const next = currentRate()
      panel.querySelectorAll('video').forEach((v) => {
        v.currentTime = 0
        v.playbackRate = next
        v.play().catch(() => {})
      })
    })

    const header = el(
      'div',
      { class: 'compare-modal__head' },
      el(
        'div',
        { class: 'compare-modal__titles' },
        el('h3', { class: 'compare-modal__title' }, e.title),
        el('span', { class: 'badge' }, e.kindLabel),
        el('span', { class: 'badge' }, e.prompts),
      ),
      el('div', { class: 'compare-modal__actions' }, modalFastBtn, modalReplayBtn, closeBtn),
    )

    const grid = el('div', { class: 'compare-modal__grid' }, origFrame.figure, oursFrame.figure)
    panel.append(header, grid)
    backdrop.append(panel)
    document.body.append(backdrop)
    document.body.style.overflow = 'hidden'

    // Compute exact offset from the "Compare" button so the dialog scales out of / back into it.
    const computeOrigin = () => {
      const btnRect = trigger.getBoundingClientRect()
      const panelRect = panel.getBoundingClientRect()
      const dx = btnRect.left + btnRect.width / 2 - (panelRect.left + panelRect.width / 2)
      const dy = btnRect.top + btnRect.height / 2 - (panelRect.top + panelRect.height / 2)
      const sx = Math.max(0.08, btnRect.width / Math.max(1, panelRect.width))
      const sy = Math.max(0.08, btnRect.height / Math.max(1, panelRect.height))
      panel.style.setProperty('--from-x', `${dx}px`)
      panel.style.setProperty('--from-y', `${dy}px`)
      panel.style.setProperty('--from-sx', `${sx.toFixed(4)}`)
      panel.style.setProperty('--from-sy', `${sy.toFixed(4)}`)
    }

    computeOrigin()
    // Double rAF guarantees the browser paints the initial button-origin state before animating.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        backdrop.classList.add('is-open')
        origFrame.video.play().catch(() => {})
        oursFrame.video.play().catch(() => {})
        closeBtn.focus()
      })
    })

    let closing = false
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') close()
    }
    const close = () => {
      if (closing) return
      closing = true
      document.removeEventListener('keydown', onKey)
      computeOrigin()
      backdrop.classList.remove('is-open')
      backdrop.classList.add('is-closing')
      window.setTimeout(() => {
        backdrop.remove()
        document.body.style.overflow = ''
        trigger.focus()
      }, 520)
    }

    document.addEventListener('keydown', onKey)
    closeBtn.addEventListener('click', close)
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) close()
    })
  }

  const draw = () => {
    tabs.replaceChildren(
      ...examples.map((e) => {
        const b = el(
          'button',
          { type: 'button', role: 'tab', class: 'seg__btn', 'aria-selected': String(e === current) },
          e.title,
        )
        if (e.kind === 'attempt') b.classList.add('seg__btn--muted')
        b.addEventListener('click', () => {
          current = e
          draw()
          // Scroll only the horizontal tab strip — never shift the outer page viewport.
          const activeBtn = tabs.querySelector<HTMLButtonElement>('[aria-selected="true"]')
          if (activeBtn) {
            const target = activeBtn.offsetLeft - (tabsWrap.clientWidth - activeBtn.offsetWidth) / 2
            tabsWrap.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
          }
        })
        return b
      }),
    )

    const fastBtn = el(
      'button',
      { type: 'button', class: 'seg__btn speed-toggle', 'aria-pressed': String(fast) },
      '2× speed',
    )
    fastBtn.addEventListener('click', () => {
      fast = !fast
      const r = currentRate()
      fastBtn.setAttribute('aria-pressed', String(fast))
      stage.querySelectorAll('video').forEach((v) => {
        v.defaultPlaybackRate = r
        v.playbackRate = r
      })
    })

    const replayBtn = el('button', { type: 'button', class: 'seg__btn replay-btn' }, '↻ Replay')
    replayBtn.addEventListener('click', () => {
      const r = currentRate()
      stage.querySelectorAll('video').forEach((v) => {
        v.currentTime = 0
        v.playbackRate = r
        v.play().catch(() => {})
      })
    })
    const compareBtn = el(
      'button',
      { type: 'button', class: 'seg__btn compare-btn', 'aria-haspopup': 'dialog' },
      '⤢ Compare',
    )
    compareBtn.addEventListener('click', () => openCompareModal(current, compareBtn))

    controls.replaceChildren(compareBtn, fastBtn, replayBtn)

    const rate = currentRate()
    const original = makeVideoFrame('original', current, rate)
    const rebuild = makeVideoFrame('ours', current, rate)
    const frames = el('div', { class: 'frames' }, original.figure, rebuild.figure)
    stage.replaceChildren(frames, infoCard(current))

    original.video.play().catch(() => {})
    rebuild.video.play().catch(() => {})
  }

  draw()
}
