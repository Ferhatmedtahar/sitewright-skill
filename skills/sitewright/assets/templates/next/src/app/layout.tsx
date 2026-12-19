import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { RootLayout } from '@/components/layout/RootLayout'
import '@/styles/tokens.css'
import '@/styles/captured.css'
import '@/styles/globals.css'
import '@/features/motion/motion.css'

// Filled by scaffold from the capture (title, description, Open Graph). Keep it in sync with meta.json/media.json.
export const metadata: Metadata = {
  title: 'Sitewright rebuild',
  description: 'Rebuilt with sitewright.',
}

/** App Router root layout: html element, global CSS and the persistent shell. Route files stay thin. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body>
        <RootLayout>{children}</RootLayout>
      </body>
    </html>
  )
}
