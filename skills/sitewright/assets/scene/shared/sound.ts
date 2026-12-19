import { sceneConfig } from './scene.config'

/**
 * Background sound that respects browser autoplay rules: nothing plays until the
 * visitor turns it on (a click is a user gesture), and it can always be muted again.
 * Swap `src` for your own file before publishing.
 */
export interface SoundLoop {
  readonly available: boolean
  readonly enabled: boolean
  toggle(): Promise<boolean>
  dispose(): void
}

export function createSoundLoop(src: string | undefined = sceneConfig.sounds[0]?.src, options: { loop?: boolean; volume?: number } = {}): SoundLoop {
  const loop = options.loop ?? sceneConfig.sounds[0]?.loop ?? true
  const volume = options.volume ?? 0.6
  let audio: HTMLAudioElement | null = null
  let enabled = false
  return {
    get available() {
      return Boolean(src)
    },
    get enabled() {
      return enabled
    },
    async toggle() {
      if (!src || typeof Audio === 'undefined') return false
      if (!audio) {
        audio = new Audio(src)
        audio.loop = loop
        audio.volume = volume
      }
      if (enabled) {
        audio.pause()
        enabled = false
      } else {
        try {
          await audio.play()
          enabled = true
        } catch {
          enabled = false
        }
      }
      return enabled
    },
    dispose() {
      audio?.pause()
      audio = null
      enabled = false
    },
  }
}

/** One-shot effect (hover or click sounds). Call it from an event handler so the browser allows it. */
export function playOnce(src: string, volume = 0.5): void {
  if (typeof Audio === 'undefined') return
  const audio = new Audio(src)
  audio.volume = volume
  void audio.play().catch(() => {})
}
