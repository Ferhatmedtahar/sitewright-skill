import './tokens.css'
import './style.css'
import './showcase.css'
import './illustrations.css'
import { mountShowcase } from './showcase'

const root = document.documentElement
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Showcase: original on top, rebuild below, numbers from showcase.json.
const showcase = document.querySelector<HTMLElement>('[data-showcase]')
if (showcase) mountShowcase(showcase, document.querySelector<HTMLElement>('[data-showcase-stats]'))

// How it works: tabs light up the part of the flow each step uses.
const flowBox = document.querySelector<HTMLElement>('[data-flow]')
if (flowBox) {
  const flow = flowBox.querySelector<HTMLElement>('.flow')!
  const caption = flowBox.querySelector<HTMLElement>('[data-flow-caption]')!
  const tabs = [...flowBox.querySelectorAll<HTMLButtonElement>('[data-step]')]
  const captions: Record<string, string> = {
    capture: 'A real browser scrolls the page to the bottom, so every lazy section, reveal and video fires, and saves what it saw.',
    plan: 'INVENTORY.md sums up the evidence. Your agent writes ARCHITECTURE.md: routes, sections, modules and open guesses.',
    rebuild: 'A typed starter for your framework with the captured CSS, fonts and media, then section by section with the real timings.',
    verify: 'Types, tests, lint and build, then the same scroll pass on your app and a pixel diff against the capture. VERIFY.md lists the biggest gaps first.',
  }
  const show = (step: string) => {
    flow.dataset.active = step
    for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.step === step))
    for (const part of flow.querySelectorAll<HTMLElement>('[data-on]')) {
      const on = (part.dataset.on ?? '').split(' ').includes(step)
      part.classList.toggle('is-on', on)
      part.classList.toggle('is-off', !on)
    }
    caption.textContent = captions[step] ?? ''
  }
  for (const t of tabs) t.addEventListener('click', () => show(t.dataset.step!))
  show('capture')
}

// Theme: follows the system until the visitor picks one, then remembers it.
const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
const isDark = () => root.dataset.theme === 'dark' || (!root.dataset.theme && systemDark.matches)
const syncToggle = () => toggle?.setAttribute('aria-label', isDark() ? 'Switch to light theme' : 'Switch to dark theme')
toggle?.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark'
  root.dataset.theme = next
  try {
    localStorage.setItem('sw-theme', next)
  } catch {}
  syncToggle()
})
systemDark.addEventListener('change', syncToggle)
syncToggle()

// Reveal on scroll — the same pattern sitewright rebuilds: hidden until the
// element's top crosses ~88% of the viewport, then shown once, staggered within a group.
const items = [...document.querySelectorAll<HTMLElement>('[data-reveal]')]
if (reduce || !('IntersectionObserver' in window)) {
  for (const el of items) el.dataset.reveal = 'shown'
} else {
  for (const el of items) {
    el.dataset.reveal = 'hidden'
    const siblings = [...(el.parentElement?.children ?? [])].filter((c) => c.hasAttribute('data-reveal'))
    el.style.setProperty('--reveal-delay', `${Math.min(siblings.indexOf(el), 6) * 70}ms`)
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        ;(entry.target as HTMLElement).dataset.reveal = 'shown'
        observer.unobserve(entry.target)
      }
    },
    { rootMargin: '0px 0px -12% 0px', threshold: 0 },
  )
  for (const el of items) observer.observe(el)
}

// Copy buttons on install snippets.
for (const button of document.querySelectorAll<HTMLButtonElement>('.copy')) {
  button.addEventListener('click', async () => {
    const code = button.parentElement?.querySelector('code')?.textContent ?? ''
    try {
      await navigator.clipboard.writeText(code)
      button.textContent = 'Copied'
    } catch {
      button.textContent = 'Select & copy'
    }
    setTimeout(() => (button.textContent = 'Copy'), 1600)
  })
}

// Hairline under the nav once the page has scrolled.
const nav = document.querySelector<HTMLElement>('.nav')
const onScroll = () => nav?.classList.toggle('nav--scrolled', window.scrollY > 8)
window.addEventListener('scroll', onScroll, { passive: true })
onScroll()

// Seamless marquee: the track holds two copies and slides by half its width.
const track = document.querySelector<HTMLElement>('.marquee__track')
if (track) track.append(...[...track.children].map((child) => child.cloneNode(true)))
