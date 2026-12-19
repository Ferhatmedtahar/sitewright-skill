<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'

  /** Generic primitive: no domain knowledge, styling hooks via class (string, array or object, like Svelte's class attribute). */
  let { variant = 'primary', type = 'button', class: className = '', children, ...rest }: HTMLButtonAttributes & { variant?: 'primary' | 'ghost'; children?: Snippet } = $props()
</script>

<button {type} class={['btn', `btn--${variant}`, className]} {...rest}>{@render children?.()}</button>
