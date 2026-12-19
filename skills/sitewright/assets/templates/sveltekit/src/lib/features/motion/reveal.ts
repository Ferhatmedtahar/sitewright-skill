import type { Action } from 'svelte/action'

export interface RevealOptions {
  /** Classes before the reveal (motion.json reveals[].change "-[…]"). */
  from?: string
  /** Classes after the reveal (motion.json reveals[].change "+[…]"). */
  to?: string
  /** Delay in ms, for staggered lists: index * step. */
  delay?: number
  /** IntersectionObserver threshold. Take it from motion.json → observers[].threshold. */
  threshold?: number | number[]
  /** motion.json revealAt 0.85 ≈ '0px 0px -15% 0px'. */
  rootMargin?: string
  /** Stop after the first reveal (most landing pages). false = toggle in and out. */
  once?: boolean
}

const split = (s?: string) => (s ?? '').split(/\s+/).filter(Boolean)

/**
 * `use:reveal` — reveal-on-scroll. Two modes:
 * - `from` / `to` given: swaps the original site's classes exactly, so the captured CSS animates it.
 * - otherwise: uses the default fade-up from motion.css (`data-reveal`).
 * Shows content immediately where IntersectionObserver is missing (tests, old browsers).
 */
export const reveal: Action<HTMLElement, RevealOptions | undefined> = (node, options = {}) => {
  const { from, to, delay = 0, threshold = 0.1, rootMargin = '0px 0px -10% 0px', once = true } = options
  const classMode = from != null || to != null

  const apply = (inView: boolean) => {
    node.dataset.inView = String(inView)
    if (classMode) {
      node.classList.remove(...split(inView ? from : to))
      node.classList.add(...split(inView ? to : from))
    } else {
      node.dataset.reveal = inView ? 'shown' : 'hidden'
    }
  }

  if (delay) {
    node.style.setProperty('--reveal-delay', `${delay}ms`)
    if (classMode) node.style.transitionDelay = `${delay}ms`
  }

  if (typeof IntersectionObserver === 'undefined') {
    apply(true)
    return {}
  }

  apply(false)
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) {
        apply(true)
        if (once) observer.unobserve(node)
      } else if (!once) {
        apply(false)
      }
    },
    { threshold, rootMargin },
  )
  observer.observe(node)
  return { destroy: () => observer.disconnect() }
}
