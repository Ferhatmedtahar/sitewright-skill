import { render, screen } from '@testing-library/vue'
import { Reveal } from '.'

describe('Reveal', () => {
  it('shows content when IntersectionObserver is unavailable (jsdom)', () => {
    render(Reveal, { attrs: { 'data-testid': 'r' }, slots: { default: 'Hello' } })
    expect(screen.getByTestId('r')).toHaveAttribute('data-reveal', 'shown')
  })

  it('swaps the captured classes in class mode', () => {
    render(Reveal, { props: { from: 'opacity-0 translate-y-8', to: 'opacity-100 translate-y-0' }, attrs: { 'data-testid': 'r', class: 'card' }, slots: { default: 'Hi' } })
    const el = screen.getByTestId('r')
    expect(el).toHaveClass('card', 'opacity-100', 'translate-y-0')
    expect(el).not.toHaveClass('opacity-0')
  })
})
