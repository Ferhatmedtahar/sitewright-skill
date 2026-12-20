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
type Child = Node | string
type VideoKind = 'original' | 'ours'
type VideoFrame = { figure: HTMLElement; video: HTMLVideoElement }

const examples = data.examples as Example[]

const TARGETS: Record<string, string> = {
  next: 'Next.js',
  'react-vite': 'React + Vite',
  'vue-vite': 'Vue + Vite',
  sveltekit: 'SvelteKit',
}

const BASE_RATE = 1.5
const FAST_RATE = 2

const AGENT_ICON_LABELS: Record<ToolId, string> = {
  claude: 'Claude Code',
  opencode: 'OpenCode',
  gemini: 'Gemini',
  deepseek: 'DeepSeek',
  antigravity: 'Antigravity',
}

const videoSrc = (example: Example, kind: VideoKind) =>
  `${import.meta.env.BASE_URL}recordings/v2/${example.slug}/${example.slug}-${kind}.mp4`

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
) {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value)
  node.append(...children)
  return node
}

function buildIconLibrary() {
  const icons = new Map<string, SVGElement>()
  for (const item of document.querySelectorAll<HTMLLIElement>('.agents__list li')) {
    const label = item.querySelector('span')?.textContent?.trim()
    const svg = item.querySelector('svg')
    if (label && svg) icons.set(label, svg)
  }
  return icons
}

function cloneIcon(icons: Map<string, SVGElement>, id: ToolId) {
  const source = icons.get(AGENT_ICON_LABELS[id])
  if (!source) return null
  const clone = source.cloneNode(true) as SVGElement
  clone.classList.add('tool-pill__icon')
  clone.setAttribute('aria-hidden', 'true')

  if (id === 'antigravity') {
    clone.querySelectorAll<SVGElement>('[id]').forEach((node) => {
      node.id = `${node.id}-sc`
    })
    clone.querySelectorAll<SVGElement>('[mask], [filter]').forEach((node) => {
      for (const attr of ['mask', 'filter']) {
        const value = node.getAttribute(attr)
        if (value) node.setAttribute(attr, value.replace(/url\(#([^)]+)\)/g, 'url(#$1-sc)'))
      }
    })
  }

  return clone
}

function makeVideoFrame(icons: Map<string, SVGElement>, kind: VideoKind, example: Example, playbackRate: number): VideoFrame {
  const badgeText =
    kind === 'original'
      ? `Original · ${example.title}`
      : `${example.kindLabel} · ${TARGETS[example.target] ?? example.target}`

  const head = el(
    'div',
    { class: 'frame__head' },
    el('span', { class: kind === 'original' ? 'badge' : 'badge badge--ink' }, badgeText),
  )

  const video = el('video', {
    class: 'frame__video',
    src: videoSrc(example, kind),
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

  const body = el('div', { class: 'frame__body frame__body--video' }, video)
  const figure = el('figure', { class: `frame frame--${kind === 'ours' ? 'rebuild' : 'original'}` }, head, body)
  return { figure, video }
}

function infoCard(icons: Map<string, SVGElement>, example: Example) {
  const toolWrap = el('div', { class: 'tools' })
  for (const tool of example.tools) {
    const pill = el('span', { class: 'tool-pill' })
    const icon = cloneIcon(icons, tool.id)
    if (icon) pill.append(icon)
    pill.append(el('span', {}, tool.label))
    toolWrap.append(pill)
  }

  const rows = el('dl', { class: 'metrics__list' })
  const addRow = (label: string, value: string) => {
    rows.append(el('div', {}, el('dt', {}, label), el('dd', {}, value)))
  }
  addRow('Mode', example.kindLabel)
  addRow('Prompts', example.prompts)
  addRow('Stack', TARGETS[example.target] ?? example.target)
  addRow('Playback', '1.5× smooth replay (MP4)')

  const children: Child[] = [
    el(
      'div',
      { class: 'metrics__top' },
      el('span', { class: example.kind === 'attempt' ? 'badge' : 'badge badge--ink' }, example.prompts),
      el('h3', { class: 'metrics__title' }, example.title),
    ),
    el('p', { class: 'metrics__desc' }, example.note),
  ]

  if (example.disclaimer) {
    children.push(el('p', { class: 'metrics__disclaimer' }, example.disclaimer))
  }

  children.push(
    el('div', { class: 'tools-block' }, el('p', { class: 'tools-block__label' }, 'Built with'), toolWrap),
    rows,
    el(
      'a',
      { class: 'metrics__link', href: example.url, target: '_blank', rel: 'noopener noreferrer' },
      `Open ${new URL(example.url).hostname.replace(/^www\./, '')} ↗`,
    ),
  )

  return el('div', { class: 'metrics' }, ...children)
}

export function mountShowcase(root: HTMLElement) {
  const icons = buildIconLibrary()
  let current = examples[0]
  let fast = false

  const rate = () => (fast ? FAST_RATE : BASE_RATE)

  const setRate = (videos: Iterable<HTMLVideoElement>, nextRate: number) => {
    for (const video of videos) {
      video.defaultPlaybackRate = nextRate
      video.playbackRate = nextRate
    }
  }

  const replay = (container: ParentNode) => {
    const nextRate = rate()
    container.querySelectorAll<HTMLVideoElement>('video').forEach((video) => {
      video.currentTime = 0
      video.playbackRate = nextRate
      video.play().catch(() => {})
    })
  }

  const toggleFast = (stage: HTMLElement) => {
    fast = !fast
    const nextRate = rate()
    document.querySelectorAll<HTMLButtonElement>('.speed-toggle').forEach((button) => {
      button.setAttribute('aria-pressed', String(fast))
    })
    setRate(stage.querySelectorAll<HTMLVideoElement>('video'), nextRate)
    setRate(document.querySelectorAll<HTMLVideoElement>('.compare-modal video'), nextRate)
  }

  const openCompareModal = (example: Example, trigger: HTMLElement, stage: HTMLElement) => {
    document.querySelector('.compare-modal')?.remove()

    const inlineVideos = stage.querySelectorAll<HTMLVideoElement>('video')
    const startOriginal = inlineVideos[0]?.currentTime ?? 0
    const startOurs = inlineVideos[1]?.currentTime ?? 0
    const playbackRate = rate()

    const backdrop = el('div', {
      class: 'compare-modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': `${example.title} side-by-side comparison`,
    })
    const panel = el('div', { class: 'compare-modal__panel' })

    const originalFrame = makeVideoFrame(icons, 'original', example, playbackRate)
    const oursFrame = makeVideoFrame(icons, 'ours', example, playbackRate)
    originalFrame.video.addEventListener(
      'loadedmetadata',
      () => {
        if (Number.isFinite(startOriginal) && startOriginal > 0) originalFrame.video.currentTime = startOriginal
      },
      { once: true },
    )
    oursFrame.video.addEventListener(
      'loadedmetadata',
      () => {
        if (Number.isFinite(startOurs) && startOurs > 0) oursFrame.video.currentTime = startOurs
      },
      { once: true },
    )

    const fastButton = el(
      'button',
      { type: 'button', class: 'seg__btn speed-toggle', 'aria-pressed': String(fast) },
      '2× speed',
    )
    const replayButton = el('button', { type: 'button', class: 'seg__btn replay-btn' }, '↻ Replay')
    const closeButton = el(
      'button',
      { type: 'button', class: 'seg__btn compare-modal__close', 'aria-label': 'Close comparison dialog' },
      '✕ Close',
    )

    fastButton.addEventListener('click', () => toggleFast(stage))
    replayButton.addEventListener('click', () => replay(panel))

    const header = el(
      'div',
      { class: 'compare-modal__head' },
      el(
        'div',
        { class: 'compare-modal__titles' },
        el('h3', { class: 'compare-modal__title' }, example.title),
        el('span', { class: 'badge' }, example.kindLabel),
        el('span', { class: 'badge' }, example.prompts),
      ),
      el('div', { class: 'compare-modal__actions' }, fastButton, replayButton, closeButton),
    )

    const grid = el('div', { class: 'compare-modal__grid' }, originalFrame.figure, oursFrame.figure)
    panel.append(header, grid)
    backdrop.append(panel)
    document.body.append(backdrop)
    document.body.style.overflow = 'hidden'

    const computeOrigin = () => {
      const buttonRect = trigger.getBoundingClientRect()
      const panelRect = panel.getBoundingClientRect()
      const dx = buttonRect.left + buttonRect.width / 2 - (panelRect.left + panelRect.width / 2)
      const dy = buttonRect.top + buttonRect.height / 2 - (panelRect.top + panelRect.height / 2)
      const sx = Math.max(0.08, buttonRect.width / Math.max(1, panelRect.width))
      const sy = Math.max(0.08, buttonRect.height / Math.max(1, panelRect.height))
      panel.style.setProperty('--from-x', `${dx}px`)
      panel.style.setProperty('--from-y', `${dy}px`)
      panel.style.setProperty('--from-sx', sx.toFixed(4))
      panel.style.setProperty('--from-sy', sy.toFixed(4))
    }

    let closing = false
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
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

    computeOrigin()
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        backdrop.classList.add('is-open')
        originalFrame.video.play().catch(() => {})
        oursFrame.video.play().catch(() => {})
        closeButton.focus()
      })
    })

    document.addEventListener('keydown', onKey)
    closeButton.addEventListener('click', close)
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) close()
    })
  }

  const tabs = el('div', { class: 'seg seg--scroll', role: 'tablist', 'aria-label': 'Examples' })
  const controls = el('div', { class: 'showcase__controls' })
  const stage = el('div', { class: 'showcase__stage', role: 'tabpanel' })
  const tabsWrap = el('div', { class: 'tabs-scroll' }, tabs)

  const fastButton = el(
    'button',
    { type: 'button', class: 'seg__btn speed-toggle', 'aria-pressed': String(fast) },
    '2× speed',
  )
  const replayButton = el('button', { type: 'button', class: 'seg__btn replay-btn' }, '↻ Replay')
  const compareButton = el(
    'button',
    { type: 'button', class: 'seg__btn compare-btn', 'aria-haspopup': 'dialog' },
    '⤢ Compare',
  )

  fastButton.addEventListener('click', () => toggleFast(stage))
  replayButton.addEventListener('click', () => replay(stage))
  compareButton.addEventListener('click', () => openCompareModal(current, compareButton, stage))
  controls.append(compareButton, fastButton, replayButton)

  const tabButtons = examples.map((example) => {
    const button = el(
      'button',
      { type: 'button', role: 'tab', class: 'seg__btn', 'aria-selected': 'false' },
      example.title,
    )
    if (example.kind === 'attempt') button.classList.add('seg__btn--muted')
    button.addEventListener('click', () => {
      if (current === example) return
      current = example
      syncTabs()
      draw()
      const target = button.offsetLeft - (tabsWrap.clientWidth - button.offsetWidth) / 2
      tabsWrap.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
    })
    return button
  })

  const syncTabs = () => {
    tabButtons.forEach((button, index) => {
      button.setAttribute('aria-selected', String(examples[index] === current))
    })
  }

  const draw = () => {
    const playbackRate = rate()
    const original = makeVideoFrame(icons, 'original', current, playbackRate)
    const rebuild = makeVideoFrame(icons, 'ours', current, playbackRate)
    const frames = el('div', { class: 'frames' }, original.figure, rebuild.figure)
    stage.replaceChildren(frames, infoCard(icons, current))
    original.video.play().catch(() => {})
    rebuild.video.play().catch(() => {})
  }

  tabs.replaceChildren(...tabButtons)
  root.replaceChildren(el('div', { class: 'showcase__bar' }, tabsWrap, controls), stage)
  syncTabs()
  draw()
}
