import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export interface InViewOptions {
  /** IntersectionObserver threshold. Take it from motion.json → observers[].threshold. */
  threshold?: number | number[]
  /** Fire earlier/later than the viewport edge. motion.json revealAt 0.85 ≈ '0px 0px -15% 0px'. */
  rootMargin?: string
  /** Stop observing after the first reveal (most landing pages). false = toggle in and out. */
  once?: boolean
}

/**
 * True while (or once) `target` is in the viewport. Falls back to true where
 * IntersectionObserver is missing (tests, old browsers) so content is never left hidden.
 */
export function useInView(target: Ref<Element | null | undefined>, { threshold = 0.1, rootMargin = '0px 0px -10% 0px', once = true }: InViewOptions = {}) {
  // Without IntersectionObserver (tests, old browsers) start revealed instead of flashing hidden.
  const supported = typeof IntersectionObserver !== 'undefined'
  const inView = ref(!supported)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    const node = target.value
    if (!node || !supported) return
    observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          inView.value = true
          if (once) observer?.unobserve(entry.target)
        } else if (!once) {
          inView.value = false
        }
      },
      { threshold, rootMargin },
    )
    observer.observe(node)
  })
  onBeforeUnmount(() => observer?.disconnect())

  return inView
}
