import { render, type RenderOptions } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'

type Options = RenderOptions & { route?: string }

/** Render a component inside a MemoryRouter at the given route. */
export function renderWithRouter(ui: ReactElement, { route = '/', ...options }: Options = {}) {
  return render(ui, {
    wrapper: ({ children }) => <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>,
    ...options,
  })
}
