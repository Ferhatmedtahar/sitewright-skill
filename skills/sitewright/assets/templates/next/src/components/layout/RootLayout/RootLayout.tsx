import type { ReactNode } from 'react'

/**
 * Persistent shell around every route, rendered once by src/app/layout.tsx.
 * Put the shared header/footer here (imported from their modules), never inside screens.
 */
export function RootLayout({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  )
}
