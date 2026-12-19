import { screen } from '@testing-library/react'
import { renderWithRouter } from '@/test/render'
import { HomeScreen } from './HomeScreen'

describe('HomeScreen', () => {
  it('renders the first section heading', () => {
    renderWithRouter(<HomeScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
  })
})
