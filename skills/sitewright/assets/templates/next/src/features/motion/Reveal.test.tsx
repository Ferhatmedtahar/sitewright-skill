import { render, screen } from '@testing-library/react'
import { Reveal } from './Reveal'

describe('Reveal', () => {
  it('shows content when IntersectionObserver is unavailable (jsdom)', () => {
    render(<Reveal data-testid="r">Hello</Reveal>)
    expect(screen.getByTestId('r')).toHaveAttribute('data-reveal', 'shown')
  })

  it('swaps the captured classes in class mode', () => {
    render(<Reveal data-testid="r" className="card" from="opacity-0 translate-y-8" to="opacity-100 translate-y-0">Hi</Reveal>)
    const el = screen.getByTestId('r')
    expect(el).toHaveClass('card', 'opacity-100', 'translate-y-0')
    expect(el).not.toHaveClass('opacity-0')
  })
})
