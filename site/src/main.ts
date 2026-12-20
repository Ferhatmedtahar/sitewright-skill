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
    capture: 'It opens the page and takes in everything, the way a visitor sees it.',
    plan: 'Your agent reads the site and your project, lists the sections for you to keep, change or drop, and plans with you before writing code.',
    rebuild: 'It adapts the sections you picked into your project and your brand, or rebuilds the page as it is, one section at a time.',
    verify: 'It compares the result with the original and fixes what is off.',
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
// The new theme spreads from the button over the whole page as one circle
// (View Transitions API). Without it, or with reduced motion, it just switches.
const applyTheme = (next: 'light' | 'dark') => {
  root.dataset.theme = next
  try {
    localStorage.setItem('sw-theme', next)
  } catch {}
  syncToggle()
}
toggle?.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark'
  if (!document.startViewTransition || reduce) return applyTheme(next)
  const box = toggle.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  root.classList.add('is-theming')
  const transition = document.startViewTransition(() => applyTheme(next))
  transition.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(0.2, 0, 0, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(() => {})
  transition.finished.finally(() => root.classList.remove('is-theming'))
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

// Seamless logo strip: the track holds two copies and slides by half its width.
// The copy is hidden from screen readers, so each name is read once.
const track = document.querySelector<HTMLElement>('.logos__track')
if (track) {
  for (const child of [...track.children]) {
    const copy = child.cloneNode(true) as HTMLElement
    copy.setAttribute('aria-hidden', 'true')
    track.append(copy)
  }
}
