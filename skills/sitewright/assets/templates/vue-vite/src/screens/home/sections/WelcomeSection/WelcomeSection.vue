<script setup lang="ts">
import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { Reveal } from '@/features/motion'
</script>

<!--
  Template section: replace it with a section from the capture.
  A section composes modules/features/ui and keeps section-only pieces in a sibling components/ folder.
-->
<template>
  <section aria-labelledby="welcome-heading" class="welcome">
    <Container>
      <h1 id="welcome-heading" class="welcome__title">Welcome</h1>
      <Reveal as="p" class="welcome__lead">Replace this section with the first section from the captured page.</Reveal>
      <Reveal :delay="120">
        <Button class="welcome__cta">Get started</Button>
      </Reveal>
    </Container>
  </section>
</template>

<style scoped>
.welcome {
  padding-block: 64px;
}
.welcome__title {
  font-size: 32px;
  font-weight: 600;
}
.welcome__lead {
  margin-top: 8px;
}
.welcome__cta {
  margin-top: 24px;
}
</style>
