import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export type ContainerProps = HTMLAttributes<HTMLDivElement>

/** Generic width-limiting wrapper. Replace the inline sizing with the captured container rules. */
export function Container({ className, style, ...rest }: ContainerProps) {
  return (
    <div
      className={cn('container', className)}
      style={{ boxSizing: 'border-box', width: '100%', maxWidth: 1200, marginInline: 'auto', paddingInline: 16, ...style }}
      {...rest}
    />
  )
}
