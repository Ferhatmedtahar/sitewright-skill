import { reveal } from './reveal.js'

describe('reveal action', () => {
  it('shows content when IntersectionObserver is unavailable (jsdom)', () => {
    const el = document.createElement('div')
    reveal(el)
    expect(el.dataset.reveal).toBe('shown')
  })

  it('swaps the captured classes in class mode', () => {
    const el = document.createElement('div')
    el.className = 'card'
    reveal(el, { from: 'opacity-0 translate-y-8', to: 'opacity-100 translate-y-0' })
    expect(el.classList.contains('opacity-100')).toBe(true)
    expect(el.classList.contains('opacity-0')).toBe(false)
    expect(el.classList.contains('card')).toBe(true)
  })
})
