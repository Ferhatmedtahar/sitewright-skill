# Target: Next.js 16 (App Router, static export)

`--target next` (alias: `nextjs`). Next.js 16.5 App Router, React 19, TypeScript, Vitest + Testing Library. `next.config.ts` sets `output: 'export'`, so `npm run build` writes plain HTML/CSS/JS to `out/` that any static host can serve; remove it only if the rebuild later needs server features.

## Tree

```
app/
├── next.config.ts                 # output: 'export', images.unoptimized
├── vitest.config.ts               # React plugin + jsdom + @ alias (tests don't run through Next)
├── ARCHITECTURE.md                # the plan (commit it)
├── .sitewright/                   # working files: capture, mirror, reports (git-ignored)
├── public/                        # mirrored static files + media/<host>/…
├── scripts/                       # check-architecture.mjs (npm run check:arch), preview.mjs (serves out/)
└── src/
    ├── app/                       # ROUTES ONLY: thin files
    │   ├── layout.tsx             # <html lang dir>, metadata, global CSS, <RootLayout>
    │   ├── page.tsx               # "/" → <HomeScreen />
    │   ├── pricing/page.tsx       # "/pricing" → <PricingScreen />
    │   ├── blog/[slug]/page.tsx   # dynamic page + generateStaticParams
    │   └── not-found.tsx
    ├── screens/<page>/            # <Page>Screen.tsx, index.ts, sections/<Section>/
    ├── modules/<domain>/          # index.ts barrel, types.ts, data.ts, components/
    ├── features/                  # motion/ ('use client' Reveal), media/ ('use client' BackgroundVideo)
    ├── components/ui/ · components/layout/RootLayout/
    ├── hooks/ · lib/ · types/
    ├── styles/                    # tokens.css, captured.css, globals.css
    └── test/setup.ts
```

`src/app/` holds only Next's routing files (`page.tsx`, `layout.tsx`, `not-found.tsx`, `loading.tsx`, `opengraph-image.*`). Each `page.tsx` is a few lines that render a screen; all UI lives in `screens/`, `modules/`, `features/` and `components/`. This keeps the same layering as the other targets and keeps route files easy to move.

## Routes

```tsx
// src/app/pricing/page.tsx
import type { Metadata } from 'next'
import { PricingScreen } from '@/screens/pricing'

export const metadata: Metadata = { title: 'Pricing — Acme', description: '…from routes/N/media.json head…' }

export default function Page() {
  return <PricingScreen />
}
```

```tsx
// src/app/blog/[slug]/page.tsx
import { notFound } from 'next/navigation'
import { PostScreen } from '@/screens/post'
import { posts } from '@/modules/blog'

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }))
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = posts.find((p) => p.slug === slug)
  if (!post) notFound()
  return <PostScreen post={post} />
}
```

- `params` is a Promise in Next 15+; await it.
- With `output: 'export'`, every dynamic route needs `generateStaticParams`.
- Page metadata comes from the capture: `meta.json` title, `media.json → head` description / Open Graph / icons. Put the site-wide defaults in `layout.tsx` and override per page.
- Links between pages: `next/link` `<Link href="/pricing">`. In-page anchors stay plain `<a href="#features">`.

## Server and client components

- Screens and sections are **server components** by default: no hooks, no event handlers, no `window`.
- Anything interactive or animated is a **client component** with `'use client'` at the top, living in `features/` (Reveal, BackgroundVideo, Marquee, Parallax) or in a module (`modules/navigation/components/MobileMenu.tsx`).
- A server section can render client components and pass server-rendered children into them:

```tsx
// server section
import { Reveal } from '@/features/motion'      // 'use client' inside
export function HeroSection() {
  return (
    <section className="hero">
      <Reveal from="opacity-0 translate-y-6" to="opacity-100 translate-y-0">
        <h1 className="hero__title">Ship faster</h1>   {/* stays server-rendered */}
      </Reveal>
    </section>
  )
}
```

- Props from server to client must be serialisable (strings, numbers, plain objects, JSX children); no functions.
- `useInView`, GSAP, Lenis, Swiper: client-only, in features.

## Styles, fonts and images

- Global CSS is imported once in `src/app/layout.tsx`: `tokens.css` → `captured.css` → `globals.css` → `features/motion/motion.css`.
- Component CSS: CSS Modules (`Name.module.css`). Tailwind originals: keep the captured utility CSS; add Tailwind v4 only if you need classes the capture doesn't contain.
- Fonts from the capture are files in `public/` referenced by `@font-face` in `tokens.css`; you don't need `next/font` for parity. If the original used Google Fonts (`media.json → head.fontLinks`), `next/font/google` with the same family/weights is the idiomatic choice.
- Images: plain `<img>` with the captured `src`/`srcset`/`sizes` is closest to the original. `next/image` works with `images.unoptimized: true` (required for static export).
- Video: `BackgroundVideo` from `@/features/media` with files from `public/media/`.

## Reading a Next.js source

If `stack.json` says the original is Next.js: `routes/N/payload.json` holds `__NEXT_DATA__` (Pages Router props) or the App Router flight data (`self.__next_f`), which contains the copy, image URLs and props of server components. Images served through `/_next/image?url=…&w=…`: take the decoded `url` parameter as the real asset.

## Commands

`npm run dev` · `npm test` · `npm run typecheck` (`next typegen && tsc`) · `npm run check:arch` · `npm run build` (→ `out/`) · `npm run preview` (serves `out/`).

## Gotchas

- Don't put hooks in screens/sections; move the interactive part into a client component.
- `window`/`document` only inside effects of client components.
- `output: 'export'` doesn't support route handlers with dynamic data, middleware/`proxy.ts`, ISR or `next/image` optimisation. Landing pages don't need them.
- Tests run through Vitest with the React plugin, not through Next; `next/navigation` hooks need mocking in tests.
