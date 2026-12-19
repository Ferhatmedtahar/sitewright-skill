<script lang="ts">
  import { createSoundLoop } from './sound'

  /** Sound on/off button. Sound stays off until the visitor presses it. */
  let { src, class: className = '' }: { src?: string; class?: string } = $props()
  const sound = createSoundLoop(src)
  let enabled = $state(false)

  async function toggle() {
    enabled = await sound.toggle()
  }

  $effect(() => () => sound.dispose())
</script>

{#if sound.available}
  <button type="button" class={className} aria-pressed={enabled} onclick={toggle}>
    {enabled ? 'Sound on' : 'Sound off'}
  </button>
{/if}
