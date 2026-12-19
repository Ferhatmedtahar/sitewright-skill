<script setup lang="ts">
import { computed, ref } from 'vue'
import { useInView } from './useInView'

/**
 * Reveal-on-scroll wrapper. Two modes:
 * - `from` / `to` given: swaps the original site's classes exactly, so the captured CSS animates it.
 * - otherwise: uses the default fade-up from motion.css (`data-reveal`).
 */
const props = withDefaults(
  defineProps<{
    as?: string
    /** Classes before the reveal (motion.json reveals[].change "-[…]"). */
    from?: string
    /** Classes after the reveal (motion.json reveals[].change "+[…]"). */
    to?: string
    /** Delay in ms, for staggered lists: index * step. */
    delay?: number
    threshold?: number | number[]
    rootMargin?: string
    once?: boolean
  }>(),
  { as: 'div', delay: 0, threshold: 0.1, rootMargin: '0px 0px -10% 0px', once: true },
)

const el = ref<HTMLElement | null>(null)
const inView = useInView(el, { threshold: props.threshold, rootMargin: props.rootMargin, once: props.once })
const classMode = computed(() => props.from != null || props.to != null)
const stateClass = computed(() => (classMode.value ? (inView.value ? props.to : props.from) : undefined))
const style = computed(() => (props.delay ? { '--reveal-delay': `${props.delay}ms`, transitionDelay: classMode.value ? `${props.delay}ms` : undefined } : undefined))
</script>

<template>
  <component
    :is="props.as"
    ref="el"
    :class="stateClass"
    :style="style"
    :data-reveal="classMode ? undefined : inView ? 'shown' : 'hidden'"
    :data-in-view="inView ? 'true' : 'false'"
  >
    <slot />
  </component>
</template>
