'use client'

import type { CSSProperties, ElementType, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useInView, type InViewOptions } from './useInView'

export interface RevealProps extends InViewOptions {
  as?: ElementType
  className?: string
  /** Classes the original had before the reveal (motion.json reveals[].change "-[…]"). */
  from?: string
  /** Classes the original had after the reveal (motion.json reveals[].change "+[…]"). */
  to?: string
  /** Delay in ms, for staggered lists: index * step. */
  delay?: number
  style?: CSSProperties
  children?: ReactNode
  [attr: `data-${string}` | `aria-${string}`]: unknown
}

/**
 * Reveal-on-scroll wrapper. Two modes:
 * - `from` / `to` given: swaps the original site's classes exactly, so the captured CSS animates it.
 * - otherwise: uses the default fade-up from motion.css (`data-reveal`).
 */
export function Reveal({ as: Tag = 'div', className, from, to, delay = 0, style, threshold, rootMargin, once, children, ...rest }: RevealProps) {
  const [ref, inView] = useInView<HTMLElement>({ threshold, rootMargin, once })
  const classMode = from != null || to != null
  return (
    <Tag
      ref={ref}
      className={cn(className, classMode && (inView ? to : from))}
      data-reveal={classMode ? undefined : inView ? 'shown' : 'hidden'}
      data-in-view={inView ? 'true' : 'false'}
      style={delay ? { ...style, '--reveal-delay': `${delay}ms`, transitionDelay: classMode ? `${delay}ms` : undefined } as CSSProperties : style}
      {...rest}
    >
      {children}
    </Tag>
  )
}
