import { createBrowserRouter } from 'react-router-dom'
import { RootLayout } from '@/components/layout/RootLayout'
import { RouteErrorScreen } from '@/screens/route-error'

/**
 * Route table. Each screen is lazy-loaded so its code/CSS becomes a separate
 * chunk, while the RootLayout shell and shared modules stay in the entry bundle.
 *
 * Add one child per captured page. A screen module must export the screen
 * component from its barrel (screens/<name>/index.ts).
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteErrorScreen />,
    children: [
      {
        index: true,
        lazy: async () => {
          const { HomeScreen } = await import('@/screens/home')
          return { Component: HomeScreen }
        },
      },
    ],
  },
])
