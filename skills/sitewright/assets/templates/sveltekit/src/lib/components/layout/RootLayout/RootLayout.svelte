<script lang="ts">
  import type { Snippet } from 'svelte'

  /** Persistent shell around every route. Put the shared header/footer here (from their modules), never inside screens. */
  let { children }: { children: Snippet } = $props()
</script>

<div style="display: flex; flex-direction: column; min-height: 100vh">
  <main style="flex: 1">{@render children()}</main>
</div>
