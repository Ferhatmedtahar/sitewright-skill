<script setup lang="ts">
import { WelcomeSection } from './sections/WelcomeSection'
</script>

<!-- Route "/" screen. A screen composes sections and owns no global shell. -->
<template>
  <div data-screen="home">
    <WelcomeSection />
  </div>
</template>
