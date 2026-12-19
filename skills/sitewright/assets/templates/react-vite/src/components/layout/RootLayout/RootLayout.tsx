import { Outlet } from 'react-router-dom'

/**
 * Persistent shell around every route. Put the shared header/footer here
 * (imported from their modules), never inside individual screens.
 */
export function RootLayout() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <main style={{ flex: 1 }}>
        <Outlet />
      </main>
    </div>
  )
}
