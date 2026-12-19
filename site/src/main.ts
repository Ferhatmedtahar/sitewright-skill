import './tokens.css'
import './style.css'

// Reveal on scroll — the same pattern sitewright rebuilds: hidden until the
// element's top crosses ~88% of the viewport, then shown once, staggered within a group.
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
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

// Shadow under the nav once the page has scrolled.
const nav = document.querySelector<HTMLElement>('.nav')
const onScroll = () => nav?.classList.toggle('nav--scrolled', window.scrollY > 8)
window.addEventListener('scroll', onScroll, { passive: true })
onScroll()

// Seamless marquee: the track holds two copies and slides by half its width.
const track = document.querySelector<HTMLElement>('.marquee__track')
if (track) track.append(...[...track.children].map((child) => child.cloneNode(true)))
