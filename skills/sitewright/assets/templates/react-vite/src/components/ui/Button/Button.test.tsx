import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button } from './Button'

describe('Button', () => {
  it('renders its label and calls onClick', async () => {
    let clicked = 0
    render(<Button onClick={() => clicked++}>Send</Button>)
    const button = screen.getByRole('button', { name: 'Send' })
    expect(button).toHaveAttribute('type', 'button')
    await userEvent.click(button)
    expect(clicked).toBe(1)
  })
})
