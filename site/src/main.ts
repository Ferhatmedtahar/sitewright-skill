import './tokens.css'
import './base.css'
import './components.css'
import './layout.css'
import './showcase.css'
import './illustrations.css'
import './motion.css'
import { mountShowcase } from './showcase'

type Theme = 'light' | 'dark'

const root = document.documentElement
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

const showcase = document.querySelector<HTMLElement>('[data-showcase]')
if (showcase) mountShowcase(showcase)

function setupFlow() {
  const box = document.querySelector<HTMLElement>('[data-flow]')
  if (!box) return

  const flow = box.querySelector<HTMLElement>('.flow')
  const caption = box.querySelector<HTMLElement>('[data-flow-caption]')
  const tabs = [...box.querySelectorAll<HTMLButtonElement>('[data-step]')]
  if (!flow || !caption || !tabs.length) return

  const captions: Record<string, string> = {
    capture: 'It opens the page and takes in everything, the way a visitor sees it.',
    plan: 'Your agent reads the site and your project, lists the sections for you to keep, change or drop, and plans with you before writing code.',
    rebuild: 'It adapts the sections you picked into your project and your brand, or rebuilds the page as it is, one section at a time.',
    verify: 'It compares the result with the original and fixes what is off.',
  }

  const show = (step: string) => {
    flow.dataset.active = step
    for (const tab of tabs) tab.setAttribute('aria-selected', String(tab.dataset.step === step))
    for (const part of flow.querySelectorAll<HTMLElement>('[data-on]')) {
      const on = (part.dataset.on ?? '').split(' ').includes(step)
      part.classList.toggle('is-on', on)
      part.classList.toggle('is-off', !on)
    }
    caption.textContent = captions[step] ?? ''
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => show(tab.dataset.step ?? 'capture'))
  }

  box.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const active = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true')
    const offset = event.key === 'ArrowRight' ? 1 : -1
    const next = tabs[(active + offset + tabs.length) % tabs.length]
    event.preventDefault()
    next.focus()
    show(next.dataset.step ?? 'capture')
  })

  show(tabs[0].dataset.step ?? 'capture')
}

function setupTheme() {
  const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')
  const isDark = () => root.dataset.theme === 'dark' || (!root.dataset.theme && systemDark.matches)
  const syncToggle = () =>
    toggle?.setAttribute('aria-label', isDark() ? 'Switch to light theme' : 'Switch to dark theme')

  const applyTheme = (next: Theme) => {
    root.dataset.theme = next
    try {
      localStorage.setItem('sw-theme', next)
    } catch {}
    syncToggle()
  }

  toggle?.addEventListener('click', () => {
    const next: Theme = isDark() ? 'light' : 'dark'
    if (!document.startViewTransition || reduceMotion) {
      applyTheme(next)
      return
    }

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
}

function setupReveal() {
  const items = [...document.querySelectorAll<HTMLElement>('[data-reveal]')]
  if (reduceMotion || !('IntersectionObserver' in window)) {
    for (const el of items) el.dataset.reveal = 'shown'
    return
  }

  for (const el of items) {
    el.dataset.reveal = 'hidden'
    const siblings = [...(el.parentElement?.children ?? [])].filter((child) => child.hasAttribute('data-reveal'))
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

function setupCopyButtons() {
  for (const button of document.querySelectorAll<HTMLButtonElement>('.copy')) {
    let resetTimer: number | undefined
    button.addEventListener('click', async () => {
      const code = button.closest('.snippet')?.querySelector('code')?.textContent ?? ''
      try {
        await navigator.clipboard.writeText(code)
        button.textContent = 'Copied'
      } catch {
        button.textContent = 'Select & copy'
      }
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => (button.textContent = 'Copy'), 1600)
    })
  }
}

function setupNav() {
  const nav = document.querySelector<HTMLElement>('.nav')
  const onScroll = () => nav?.classList.toggle('nav--scrolled', window.scrollY > 8)
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
}

function setupLogoMarquee() {
  const track = document.querySelector<HTMLElement>('.logos__track')
  if (!track) return
  for (const child of [...track.children]) {
    const copy = child.cloneNode(true) as HTMLElement
    copy.setAttribute('aria-hidden', 'true')
    track.append(copy)
  }
}

setupFlow()
setupTheme()
setupReveal()
setupCopyButtons()
setupNav()
setupLogoMarquee()
