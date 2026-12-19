// Showcase: each example is one real sitewright run. The original capture sits on
// top, the rebuild below, and both scroll together. Numbers come from showcase.json,
// which scripts/add-showcase.mjs fills from a run's verify.json. Empty slots stay
// visibly empty instead of showing made-up figures.
import data from './showcase.json'

type Visual = { width: number; diffRatio: number; heightDelta: number }
type Check = { name: string; ok: boolean }
type Example = {
  slot: number
  title: string | null
  url: string | null
  target: string | null
  route: string | null
  verdict: 'pass' | 'fail' | null
  verifiedAt: string | null
  widths: number[]
  visual: Visual[]
  checks: Check[]
  agent: { tokens: number | null; minutes: number | null; model: string | null }
}

const examples = data.examples as Example[]
const TARGETS: Record<string, string> = {
  next: 'Next.js',
  'react-vite': 'React + Vite',
  'vue-vite': 'Vue + Vite',
  sveltekit: 'SvelteKit',
}

const filled = (e: Example) => e.widths.length > 0 && e.visual.length > 0
const match = (v: Visual) => (1 - v.diffRatio) * 100
const pct = (n: number) => `${n.toFixed(2)}%`
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const compact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
const img = (e: Example, kind: 'original' | 'rebuild' | 'diff', width: number) =>
  `${import.meta.env.BASE_URL}showcase/example-${e.slot}/${kind}-${width}.png`

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
  node.append(...kids)
  return node
}

function stat(value: string, label: string, source: string) {
  return el('div', { class: 'stat' }, el('p', { class: 'stat__value' }, value), el('p', { class: 'stat__label' }, label), el('p', { class: 'stat__source' }, source))
}

function renderStats(root: HTMLElement) {
  const done = examples.filter(filled)
  const at1440 = done.map((e) => e.visual.find((v) => v.width === 1440) ?? e.visual[e.visual.length - 1])
  const checks = done.flatMap((e) => e.checks)
  const tokens = done.map((e) => e.agent.tokens).filter((n): n is number => typeof n === 'number')
  const minutes = done.map((e) => e.agent.minutes).filter((n): n is number => typeof n === 'number')
  root.replaceChildren(
    stat(at1440.length ? pct(at1440.reduce((a, v) => a + match(v), 0) / at1440.length) : '—', 'Average pixel match at desktop width', 'from verify.json'),
    stat(checks.length ? `${checks.filter((c) => c.ok).length}/${checks.length}` : '—', 'Checks passed: types, tests, lint, build', 'from verify.json'),
    stat(tokens.length ? compact(median(tokens)) : '—', 'Tokens per rebuild (median)', 'reported by the agent session'),
    stat(minutes.length ? `${Math.round(median(minutes))} min` : '—', 'Time per rebuild (median)', 'reported by the agent session'),
  )
}

function frame(kind: 'original' | 'rebuild', e: Example, width: number) {
  const label = kind === 'original' ? 'Original' : `sitewright rebuild${e.target ? ` · ${TARGETS[e.target] ?? e.target}` : ''}`
  const head = el('div', { class: 'frame__head' }, el('span', { class: kind === 'original' ? 'badge' : 'badge badge--ink' }, label))
  const body = el('div', { class: 'frame__body', tabindex: '0', 'aria-label': `${label}, scrollable screenshot` })
  if (filled(e)) {
    const image = el('img', { src: img(e, kind, width), alt: `${label} at ${width}px`, decoding: 'async' }) as HTMLImageElement
    body.append(image)
  } else {
    body.classList.add('frame__body--empty')
    const slot = el('div', { class: 'slot' })
    slot.innerHTML = '<svg class="slot__mark" viewBox="0 0 64 64" aria-hidden="true"><use href="#mark" /></svg>'
    slot.append(
      el('p', { class: 'slot__title' }, kind === 'original' ? 'Original screenshot goes here' : 'Rebuild screenshot goes here'),
      el('code', {}, `public/showcase/example-${e.slot}/${kind}-${width}.png`),
    )
    body.append(slot)
  }
  return el('figure', { class: `frame frame--${kind}` }, head, body)
}

function metrics(e: Example, width: number) {
  if (!filled(e)) {
    return el('div', { class: 'metrics metrics--empty' },
      el('h3', {}, `Example ${e.slot} is waiting for a run`),
      el('p', {}, 'Rebuild a page you own, then fill this slot from the run:'),
      el('pre', {}, el('code', {}, `cd site\nnpm run showcase:add -- <app>/.sitewright \\\n  --slot ${e.slot} --title "My site" --url https://my-site.example \\\n  --tokens 180000 --minutes 35`)),
      el('p', { class: 'metrics__note' }, 'Match and checks are read from verify.json. Tokens and minutes are optional and come from your agent session.'),
    )
  }
  const v = e.visual.find((x) => x.width === width) ?? e.visual[0]
  const rows = el('dl', { class: 'metrics__list' })
  const add = (k: string, val: string) => rows.append(el('div', {}, el('dt', {}, k), el('dd', {}, val)))
  add('Height difference', pct(v.heightDelta * 100))
  add('Checks', e.checks.length ? `${e.checks.filter((c) => c.ok).length} of ${e.checks.length} passed` : '—')
  add('Tokens', e.agent.tokens != null ? compact(e.agent.tokens) : 'not reported')
  add('Time', e.agent.minutes != null ? `${e.agent.minutes} min` : 'not reported')
  if (e.agent.model) add('Model', e.agent.model)
  if (e.verifiedAt) add('Verified', new Date(e.verifiedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }))

  const bars = el('div', { class: 'bars' })
  for (const x of [...e.visual].sort((a, b) => a.width - b.width)) {
    const m = match(x)
    const bar = el('div', { class: 'bar' }, el('span', { class: 'bar__label' }, `${x.width}px`), el('span', { class: 'bar__track' }, el('i', { style: `--w:${m.toFixed(2)}%` })), el('span', { class: 'bar__value' }, pct(m)))
    bars.append(bar)
  }
  return el('div', { class: 'metrics' },
    el('div', { class: 'metrics__top' },
      el('p', { class: 'metrics__big' }, pct(match(v))),
      el('p', { class: 'metrics__caption' }, `pixels matching at ${width}px`),
      e.verdict ? el('span', { class: e.verdict === 'pass' ? 'badge badge--ink' : 'badge' }, e.verdict === 'pass' ? 'Verify passed' : 'Verify failed') : '',
    ),
    bars,
    rows,
    e.url ? el('a', { class: 'metrics__link', href: e.url, rel: 'noopener' }, 'Open the original ↗') : '',
  )
}

export function mountShowcase(root: HTMLElement, statsRoot: HTMLElement | null) {
  if (statsRoot) renderStats(statsRoot)
  let current = examples.find(filled) ?? examples[0]
  let width = current.widths.includes(1440) ? 1440 : (current.widths[0] ?? 1440)
  let showDiff = false

  const tabs = el('div', { class: 'seg', role: 'tablist', 'aria-label': 'Examples' })
  const controls = el('div', { class: 'showcase__controls' })
  const stage = el('div', { class: 'showcase__stage', role: 'tabpanel' })
  root.replaceChildren(el('div', { class: 'showcase__bar' }, tabs, controls), stage)

  const draw = () => {
    tabs.replaceChildren(
      ...examples.map((e) => {
        const b = el('button', { type: 'button', role: 'tab', class: 'seg__btn', 'aria-selected': String(e === current) }, e.title ?? `Example ${e.slot}`)
        if (!filled(e)) b.classList.add('seg__btn--empty')
        b.addEventListener('click', () => {
          current = e
          width = e.widths.includes(width) ? width : e.widths.includes(1440) ? 1440 : (e.widths[0] ?? 1440)
          showDiff = false
          draw()
        })
        return b
      }),
    )

    controls.replaceChildren()
    if (filled(current)) {
      const widths = el('div', { class: 'seg seg--sm', 'aria-label': 'Screen width' })
      for (const w of [...current.widths].sort((a, b) => b - a)) {
        const b = el('button', { type: 'button', class: 'seg__btn', 'aria-pressed': String(w === width) }, `${w}`)
        b.addEventListener('click', () => ((width = w), draw()))
        widths.append(b)
      }
      const diff = el('button', { type: 'button', class: 'toggle', 'aria-pressed': String(showDiff) }, el('span', { class: 'toggle__knob' }), 'Show diff')
      diff.addEventListener('click', () => ((showDiff = !showDiff), draw()))
      controls.append(widths, diff)
    }

    const original = frame('original', current, width)
    const rebuild = frame('rebuild', current, width)
    if (showDiff && filled(current)) {
      const im = rebuild.querySelector('img')!
      im.src = img(current, 'diff', width)
      im.alt = `Pixel difference at ${width}px: changed pixels are marked`
      rebuild.querySelector('.badge')!.textContent = 'Pixel diff · changed pixels marked'
    }
    const frames = el('div', { class: 'frames' }, original, rebuild)
    stage.replaceChildren(frames, metrics(current, width))
    syncScroll(original.querySelector('.frame__body')!, rebuild.querySelector('.frame__body')!)
  }
  draw()
}

// Scroll the two frames together, by proportion, so the same section lines up.
function syncScroll(a: HTMLElement, b: HTMLElement) {
  let lock: HTMLElement | null = null
  const follow = (from: HTMLElement, to: HTMLElement) => () => {
    if (lock && lock !== from) return
    lock = from
    const max = from.scrollHeight - from.clientHeight
    to.scrollTop = max > 0 ? (from.scrollTop / max) * (to.scrollHeight - to.clientHeight) : 0
    requestAnimationFrame(() => (lock = null))
  }
  a.addEventListener('scroll', follow(a, b), { passive: true })
  b.addEventListener('scroll', follow(b, a), { passive: true })
}
