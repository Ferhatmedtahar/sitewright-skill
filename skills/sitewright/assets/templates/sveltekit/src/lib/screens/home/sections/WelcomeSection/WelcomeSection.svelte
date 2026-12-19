<script lang="ts">
  import { Button } from '#lib/components/ui/Button/index.js'
  import { Container } from '#lib/components/ui/Container/index.js'
  import { reveal } from '#lib/features/motion/index.js'
</script>

<!--
  Template section: replace it with a section from the capture.
  A section composes modules/features/ui and keeps section-only pieces in a sibling components/ folder.
-->
<section aria-labelledby="welcome-heading" class="welcome">
  <Container>
    <h1 id="welcome-heading" class="welcome__title">Welcome</h1>
    <p class="welcome__lead" use:reveal>Replace this section with the first section from the captured page.</p>
    <div use:reveal={{ delay: 120 }}>
      <Button class="welcome__cta">Get started</Button>
    </div>
  </Container>
</section>

<style>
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
  .welcome :global(.welcome__cta) {
    margin-top: 24px;
  }
</style>
