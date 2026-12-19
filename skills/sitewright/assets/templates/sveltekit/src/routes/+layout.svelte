<script lang="ts">
  import type { Snippet } from 'svelte'
  import { RootLayout } from '#lib/components/layout/RootLayout/index.js'
  import '#lib/styles/tokens.css'
  import '#lib/styles/captured.css'
  import '#lib/styles/base.css'
  import '#lib/features/motion/motion.css'

  let { children }: { children: Snippet } = $props()
</script>

<svelte:head>
  <title>Sitewright rebuild</title>
  <meta name="description" content="Rebuilt with sitewright." />
</svelte:head>

<!-- Route files stay thin: the persistent shell lives in #lib/components/layout. -->
<RootLayout>
  {@render children()}
</RootLayout>
