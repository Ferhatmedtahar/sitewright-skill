import { Button } from '@/components/ui/Button'
import { Container } from '@/components/ui/Container'
import { Reveal } from '@/features/motion'

/**
 * Template section: replace it with a section from the capture.
 * Sections are server components; interactive pieces (Reveal, menus, carousels)
 * are client components imported from features/ or modules/.
 */
export function WelcomeSection() {
  return (
    <section aria-labelledby="welcome-heading" style={{ paddingBlock: 64 }}>
      <Container>
        <h1 id="welcome-heading" style={{ fontSize: 32, fontWeight: 600 }}>
          Welcome
        </h1>
        <Reveal as="p" style={{ marginTop: 8 }}>
          Replace this section with the first section from the captured page.
        </Reveal>
        <Reveal delay={120}>
          <Button style={{ marginTop: 24 }}>Get started</Button>
        </Reveal>
      </Container>
    </section>
  )
}
