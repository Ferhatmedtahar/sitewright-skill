import type { NextConfig } from 'next'

/**
 * Landing pages are static: export plain HTML/CSS/JS to `out/` so the rebuild
 * can be hosted anywhere (and served by sitewright's verify step).
 * Remove `output: 'export'` if the rebuild later needs server features.
 */
const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  trailingSlash: false,
}

export default nextConfig
