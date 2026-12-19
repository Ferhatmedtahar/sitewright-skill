import { WelcomeSection } from './sections/WelcomeSection'

/** Route "/" screen. A screen composes sections and owns no global shell. Server component by default. */
export function HomeScreen() {
  return (
    <div data-screen="home">
      <WelcomeSection />
    </div>
  )
}
