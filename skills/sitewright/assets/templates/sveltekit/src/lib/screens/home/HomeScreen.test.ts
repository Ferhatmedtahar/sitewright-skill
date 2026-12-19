import { render, screen } from '@testing-library/svelte'
import { HomeScreen } from './index.js'

describe('HomeScreen', () => {
  it('renders its sections', () => {
    render(HomeScreen)
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
  })
})
