<script setup lang="ts">
import { cn } from '@/lib/cn'

/** Generic primitive: no domain knowledge, styling hooks via class. */
const props = withDefaults(defineProps<{ variant?: 'primary' | 'ghost'; type?: 'button' | 'submit' | 'reset' }>(), {
  variant: 'primary',
  type: 'button',
})
</script>

<template>
  <button :type="props.type" :class="cn('btn', `btn--${props.variant}`)"><slot /></button>
</template>
