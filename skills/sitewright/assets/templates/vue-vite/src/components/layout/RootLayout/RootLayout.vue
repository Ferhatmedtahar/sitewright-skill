<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<!-- Persistent shell around every route. Put the shared header/footer here (from their modules), never inside screens. -->
<template>
  <div style="display: flex; flex-direction: column; min-height: 100vh">
    <main style="flex: 1">
      <RouterView />
    </main>
  </div>
</template>
