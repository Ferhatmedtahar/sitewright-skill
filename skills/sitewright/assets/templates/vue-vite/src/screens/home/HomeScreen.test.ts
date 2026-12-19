import { render, screen } from '@testing-library/vue'
import { HomeScreen } from '.'

describe('HomeScreen', () => {
  it('renders its sections', () => {
    render(HomeScreen)
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
  })
})
