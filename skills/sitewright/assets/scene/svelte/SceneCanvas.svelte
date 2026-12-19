<script lang="ts">
  import { createScene } from './createScene'
  import type { SceneHandle } from './createScene'

  /**
   * The captured 3D scene (plain three.js): camera, lights and background from the
   * capture, then the models, the shape dump, or placeholder shapes. It fills its
   * parent, so size and position the wrapper where the original canvas sat.
   * Use onready to add animation with handle.onFrame(...).
   */
  let { class: className = '', onready }: { class?: string; onready?: (handle: SceneHandle) => void } = $props()
  let host: HTMLDivElement | undefined = $state()

  $effect(() => {
    if (!host) return
    const handle = createScene(host)
    onready?.(handle)
    return () => handle.dispose()
  })
</script>

<div bind:this={host} class="scene-canvas {className}"></div>

<style>
  .scene-canvas {
    position: relative;
    width: 100%;
    height: 100%;
  }
</style>
