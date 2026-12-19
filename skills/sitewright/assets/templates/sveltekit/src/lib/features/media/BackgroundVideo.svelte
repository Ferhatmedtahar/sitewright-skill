<script lang="ts">
  import type { VideoSource } from './types.js'

  /**
   * Autoplaying, muted, inline video (hero backgrounds, product loops).
   * Pauses while off-screen and stays on the poster for prefers-reduced-motion.
   */
  let { sources, poster, label, loop = true, class: className = '' }: { sources: VideoSource[]; poster?: string; label?: string; loop?: boolean; class?: string } = $props()
  let video: HTMLVideoElement | undefined = $state()

  $effect(() => {
    const el = video
    if (!el) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      el.removeAttribute('autoplay')
      el.pause()
      return
    }
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void el.play().catch(() => {})
      else el.pause()
    })
    observer.observe(el)
    return () => observer.disconnect()
  })
</script>

<video bind:this={video} class={className} {poster} autoplay muted {loop} playsinline preload="metadata" aria-hidden={label ? undefined : 'true'} aria-label={label}>
  {#each sources as s (s.src)}
    <source src={s.src} type={s.type} />
  {/each}
</video>
