<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { createScene } from './createScene'
import type { SceneHandle } from './createScene'

/**
 * The captured 3D scene (plain three.js): camera, lights and background from the
 * capture, then the models, the shape dump, or placeholder shapes. It fills its
 * parent, so size and position the wrapper where the original canvas sat.
 * Listen to `ready` to add animation with handle.onFrame(...).
 */
const emit = defineEmits<{ ready: [handle: SceneHandle] }>()
const host = ref<HTMLDivElement | null>(null)
let handle: SceneHandle | null = null

onMounted(() => {
  if (!host.value) return
  handle = createScene(host.value)
  emit('ready', handle)
})
onBeforeUnmount(() => handle?.dispose())
</script>

<template>
  <div ref="host" class="scene-canvas" />
</template>

<style scoped>
.scene-canvas {
  position: relative;
  width: 100%;
  height: 100%;
}
</style>
