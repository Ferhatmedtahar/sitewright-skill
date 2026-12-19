<script lang="ts">
  import type { Snippet } from 'svelte'

  /** Generic width-limiting wrapper. Replace the sizing with the captured container rules. */
  let { children }: { children?: Snippet } = $props()
</script>

<div class="container" style="width: 100%; max-width: 1200px; margin-inline: auto; padding-inline: 16px">{@render children?.()}</div>
