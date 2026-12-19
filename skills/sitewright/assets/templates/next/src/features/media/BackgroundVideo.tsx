'use client'

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

export interface VideoSource {
  src: string
  type?: string
}

export interface BackgroundVideoProps {
  /** Sources in the order the original listed them (media.json → videos[].sources). */
  sources: VideoSource[]
  poster?: string
  className?: string
  /** Decorative by default: hidden from screen readers. */
  label?: string
  loop?: boolean
}

/**
 * Autoplaying, muted, inline video (hero backgrounds, product loops).
 * Pauses while off-screen and stays on the poster for prefers-reduced-motion.
 */
export function BackgroundVideo({ sources, poster, className, label, loop = true }: BackgroundVideoProps) {
  const ref = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      video.removeAttribute('autoplay')
      video.pause()
      return
    }
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void video.play().catch(() => {})
      else video.pause()
    })
    observer.observe(video)
    return () => observer.disconnect()
  }, [])

  return (
    <video
      ref={ref}
      className={cn(className)}
      poster={poster}
      autoPlay
      muted
      loop={loop}
      playsInline
      preload="metadata"
      aria-hidden={label ? undefined : true}
      aria-label={label}
    >
      {sources.map((s) => (
        <source key={s.src} src={s.src} type={s.type} />
      ))}
    </video>
  )
}
