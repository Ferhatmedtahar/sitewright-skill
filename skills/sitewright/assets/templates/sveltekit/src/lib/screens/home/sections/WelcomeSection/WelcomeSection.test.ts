import { render, screen } from '@testing-library/svelte'
import { WelcomeSection } from './index.js'

describe('WelcomeSection', () => {
  it('exposes a labelled section with its heading', () => {
    render(WelcomeSection)
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Get started' })).toBeInTheDocument()
  })
})
