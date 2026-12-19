<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { createSoundLoop } from './sound'

/** Sound on/off button. Sound stays off until the visitor presses it. */
const props = defineProps<{ src?: string }>()
const sound = createSoundLoop(props.src)
const enabled = ref(false)

async function toggle() {
  enabled.value = await sound.toggle()
}
onBeforeUnmount(() => sound.dispose())
</script>

<template>
  <button v-if="sound.available" type="button" :aria-pressed="enabled" @click="toggle">
    {{ enabled ? 'Sound on' : 'Sound off' }}
  </button>
</template>
