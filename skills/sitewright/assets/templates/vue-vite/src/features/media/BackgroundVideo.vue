<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { VideoSource } from './types'

/**
 * Autoplaying, muted, inline video (hero backgrounds, product loops).
 * Pauses while off-screen and stays on the poster for prefers-reduced-motion.
 */
const props = withDefaults(defineProps<{ sources: VideoSource[]; poster?: string; label?: string; loop?: boolean }>(), { loop: true })
const video = ref<HTMLVideoElement | null>(null)
let observer: IntersectionObserver | undefined

onMounted(() => {
  const el = video.value
  if (!el) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    el.removeAttribute('autoplay')
    el.pause()
    return
  }
  if (typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) void el.play().catch(() => {})
    else el.pause()
  })
  observer.observe(el)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <video
    ref="video"
    :poster="props.poster"
    autoplay
    muted
    :loop="props.loop"
    playsinline
    preload="metadata"
    :aria-hidden="props.label ? undefined : 'true'"
    :aria-label="props.label"
  >
    <source v-for="s in props.sources" :key="s.src" :src="s.src" :type="s.type" />
  </video>
</template>
