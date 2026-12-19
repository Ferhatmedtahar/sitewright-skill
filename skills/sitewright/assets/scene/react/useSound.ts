import { useCallback, useEffect, useRef, useState } from 'react'
import { createSoundLoop } from './sound'
import type { SoundLoop } from './sound'

/**
 * Background sound that starts only when the visitor turns it on (browser
 * autoplay rules), with a toggle to mute it again.
 */
export function useSound(src?: string, options?: { loop?: boolean; volume?: number }) {
  const loopRef = useRef<SoundLoop | null>(null)
  const [enabled, setEnabled] = useState(false)
  const sound = (loopRef.current ??= createSoundLoop(src, options))
  useEffect(() => () => loopRef.current?.dispose(), [])
  const toggle = useCallback(async () => {
    setEnabled(await sound.toggle())
  }, [sound])
  return { enabled, toggle, available: sound.available }
}
