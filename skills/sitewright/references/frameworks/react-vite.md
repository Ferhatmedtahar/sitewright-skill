# Target: React + Vite + React Router

`--target react-vite` (aliases: `react`, `vite`). Single-page app built by Vite into `dist/`, routes with React Router 7 (`createBrowserRouter`), React 19, TypeScript, Vitest + Testing Library. This is the reference target: `references/architecture.md` uses its syntax throughout.

## Tree

```
app/
├── index.html                     # lang/dir/title set by scaffold
├── vite.config.ts                 # react plugin, @ alias, Vitest
├── ARCHITECTURE.md                # the plan (commit it)
├── .sitewright/                   # working files: capture, mirror, reports (git-ignored)
├── public/                        # mirrored static files + media/<host>/… (original paths)
├── scripts/check-architecture.mjs # npm run check:arch (settings: package.json → "sitewright")
└── src/
    ├── main.tsx                   # mounts <App/>, imports tokens → captured → base → motion CSS
    ├── app/                       # App.tsx (RouterProvider), router.tsx (route table)
    ├── screens/<page>/            # <Page>Screen.tsx, index.ts, sections/<Section>/
    ├── modules/<domain>/          # index.ts barrel, types.ts, data.ts, components/, hooks/
    ├── features/                  # motion/ (Reveal, useInView, motion.css), media/ (BackgroundVideo), …
    ├── components/ui/             # Button, Container, Icon…
    ├── components/layout/RootLayout/  # header + <Outlet/> + footer, once
    ├── hooks/ · lib/ · types/
    ├── styles/                    # tokens.css, captured.css, base.css
    └── test/                      # setup.ts, render.tsx (renderWithRouter)
```

## Routes

One child route per captured page, lazy so each page is its own chunk:

```tsx
// src/app/router.tsx
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteErrorScreen />,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('@/screens/home')).HomeScreen }) },
      { path: 'pricing', lazy: async () => ({ Component: (await import('@/screens/pricing')).PricingScreen }) },
      { path: 'blog/:slug', lazy: async () => ({ Component: (await import('@/screens/post')).PostScreen }) },
    ],
  },
])
```

- `#hash` links are anchors inside a screen, not routes: keep the section `id`.
- Dynamic pages read `useParams()` and look the item up in the module's `data.ts`; unknown ids render a not-found state.
- In-page anchor scrolling: React Router doesn't scroll to hashes by itself. Add a small `useHashScroll` hook in `hooks/` (scroll to `location.hash` after render) if the original nav uses anchors.
- Static hosting: every path must fall back to `index.html` (Netlify `_redirects`, Vercel rewrites). `verify.mjs` serves `dist/` with that fallback.

## Section, module, feature

```tsx
// src/screens/home/sections/FeaturesSection/FeaturesSection.tsx
import { Reveal } from '@/features/motion'
import { FeatureCard, features } from '@/modules/product'

export function FeaturesSection() {
  return (
    <section id="features" className="py-24">
      <h2 className="text-4xl font-semibold">Everything you need</h2>
      <ul className="grid gap-6 md:grid-cols-3">
        {features.map((f, i) => (
          <Reveal as="li" key={f.id} delay={i * 80} from="opacity-0 translate-y-8" to="opacity-100 translate-y-0">
            <FeatureCard feature={f} />
          </Reveal>
        ))}
      </ul>
    </section>
  )
}
```

- Use `className` exactly as captured; `cn()` joins conditional classes.
- Client state stays in the module or feature that owns it (`useState`); no global store unless the capture shows app-wide state.
- Background video: `<BackgroundVideo sources={[{ src: '/media/cdn.example.com/hero.mp4', type: 'video/mp4' }]} poster="/media/…/poster.jpg" className="absolute inset-0 h-full w-full object-cover" />`.

## Styles and assets

- `main.tsx` imports `tokens.css` → `captured.css` → `base.css` → `features/motion/motion.css`. Keep that order.
- Optional per-component CSS: `<Name>.module.css` next to the component.
- Files in `public/` are served from `/` at their original paths. New images you add go in `src/assets/` and are imported.

## Commands

`npm run dev` · `npm test` · `npm run typecheck` · `npm run check:arch` · `npm run build` (→ `dist/`) · `npm run preview`.

## Gotchas

- `verbatimModuleSyntax` is on: use `import type` for types.
- Keep tests next to units; `renderWithRouter` from `@/test/render` for anything that uses links.
- Don't import from `@/modules/x/components/...` outside the module: use the barrel.
