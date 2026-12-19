import { useSound } from './useSound'

export interface SoundToggleProps {
  className?: string
  src?: string
}

/** Sound on/off button. Sound stays off until the visitor presses it. */
export function SoundToggle({ className, src }: SoundToggleProps) {
  const { enabled, toggle, available } = useSound(src)
  if (!available) return null
  return (
    <button type="button" className={className} aria-pressed={enabled} onClick={() => void toggle()}>
      {enabled ? 'Sound on' : 'Sound off'}
    </button>
  )
}
