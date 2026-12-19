import { render, screen } from '@testing-library/react'
import { App } from './App'

describe('App routing', () => {
  it('renders the home route through the router and shell', async () => {
    render(<App />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
  })
})
