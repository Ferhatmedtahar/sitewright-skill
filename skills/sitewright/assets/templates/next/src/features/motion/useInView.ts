'use client'

import { useEffect, useRef, useState } from 'react'

export interface InViewOptions {
  /** IntersectionObserver threshold. Take it from motion.json → observers[].threshold. */
  threshold?: number | number[]
  /** Fire earlier/later than the viewport edge. motion.json revealAt 0.85 ≈ '0px 0px -15% 0px'. */
  rootMargin?: string
  /** Stop observing after the first reveal (most landing pages). false = toggle in and out. */
  once?: boolean
}

/**
 * True while (or once) the element is in the viewport.
 * Falls back to `true` where IntersectionObserver is missing (tests, old browsers)
 * so content is never left hidden.
 */
export function useInView<T extends Element>({ threshold = 0.1, rootMargin = '0px 0px -10% 0px', once = true }: InViewOptions = {}) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true)
          if (once) observer.unobserve(entry.target)
        } else if (!once) {
          setInView(false)
        }
      },
      { threshold, rootMargin },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [threshold, rootMargin, once])

  return [ref, inView] as const
}
