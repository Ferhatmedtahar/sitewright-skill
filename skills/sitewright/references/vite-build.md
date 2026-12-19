# Vite + React + TypeScript build model

What Vite 8 actually emits, and what that means when rebuilding a captured site. Verified against the Vite 8 docs (`vite.dev/guide/`, `/guide/build.html`, `/guide/features`), the `@vitejs/plugin-react` README, and a test build with the versions below.

Versions the template pins:

| Package | Version |
|---|---|
| vite | 8.4.x |
| @vitejs/plugin-react | 6.3.x |
| react / react-dom | 19.3.x |
| react-router-dom | 7.18.x |
| typescript | 7.0.x |
| vitest | 5.1.x |
| @testing-library/react | 16.3.x |
| jsdom | 31.x |

## Contents

1. How a Vite app is wired
2. What the production build emits
3. React compilation (Oxc, JSX runtime, Fast Refresh)
4. TypeScript is transpiled only
5. Code splitting and lazy routes
6. CSS, fonts and assets
7. Dev server vs build vs preview
8. What this means for reverse-engineering
9. Common pitfalls in this template

## 1. How a Vite app is wired

- `index.html` is the entry, not a secondary file. Vite reads it, resolves `<script type="module" src="/src/main.tsx">` and any `<link rel="stylesheet">`, and rewrites the built HTML with hashed asset links.
- `src/main.tsx` mounts React into `<div id="root">` with `createRoot`.
- `vite.config.ts` registers `@vitejs/plugin-react`, the `@` → `src/` alias, and the Vitest block.
- `import.meta.env` exposes `MODE`, `BASE_URL`, `DEV`, `PROD`, and `VITE_*` variables. `import.meta.env.DEV` branches are statically removed in production.
- `import.meta.glob` is expanded at build time (not used by the template, handy if you need to load many local assets).

## 2. What the production build emits

`vite build` (Vite 8 uses Rolldown as bundler and Oxc for transforms/minification) writes `dist/`:

- `dist/index.html` — usually just the root div plus hashed `<script type="module">` and CSS `<link>` tags (and `modulepreload` hints for imported chunks).
- `dist/assets/index-[hash].js` — React, router, libraries and entry code merged and minified. Your component code ends up near the end, after vendor code.
- Extra JS chunks — one per dynamic `import()` (in this template, one per lazy screen).
- `dist/assets/index-[hash].css` — all imported CSS merged and minified, including theme variables and `@font-face` rules.
- `dist/assets/<file>-[hash].[ext]` — assets imported from `src/` (images/fonts) if any. Files in `public/` are copied to `dist/` unchanged at their original paths and are **not** hashed.

This is the same shape as the captured bundles (`assets/index-[hash].js` / `.css`) — the original site was likely built with Vite or a similar Rollup-based tool.

## 3. React compilation

`@vitejs/plugin-react` uses Oxc to transform JSX/TSX:

- JSX becomes calls to the automatic JSX runtime (`react/jsx-runtime`), i.e. `jsx(type, props)` / `jsxs(...)` with `children` inside props. This matches the `j.jsx`/`j.jsxs` patterns you recover from bundles.
- Fast Refresh works in development for components; it does not affect the production output.
- No Babel config is required by default. `@vitejs/plugin-react` is a thin wrapper; Vite 8 does the transform itself via Oxc.
- React 19 types + automatic runtime mean files do not need `import React from 'react'`; only import hooks/types you use.

## 4. TypeScript is transpiled only

Vite strips types with Oxc; it does **not** type-check. Type errors can still build successfully.

- The template runs `tsc --noEmit` separately: `npm run typecheck`, and `build` is `tsc --noEmit && vite build`.
- `tsconfig.json` uses `"moduleResolution": "bundler"`, `"jsx": "react-jsx"`, `"strict": true`, `"verbatimModuleSyntax": true`, `"noUncheckedSideEffectImports": true`, and `"paths": { "@/*": ["./src/*"] }`.
- TypeScript 7 removed `baseUrl`; do not add it back — non-relative `paths` entries must start with `./` (hence `./src/*`).
- `verbatimModuleSyntax` means type-only imports must use `import type`.
- Vitest globals (`describe`, `it`, `expect`) are declared via `"types": ["vitest/globals", …]`; no import needed in tests.

### Path aliases

`vite.config.ts` resolves `@` to `/src`, and `tsconfig.json` maps `@/*`. Both must stay in sync. The architecture lint resolves `@/...` itself and does not need a tsconfig parser.

## 5. Code splitting and lazy routes

- Static imports are bundled with their importer.
- Dynamic `import('@/screens/about')` creates a separate chunk; Rollup/Rolldown hoists shared dependencies out automatically.
- React Router v7 data routers support `lazy` on a route:

```ts
{
  path: 'about',
  lazy: async () => {
    const { AboutScreen } = await import('@/screens/about')
    return { Component: AboutScreen }
  },
}
```

This keeps `RootLayout` and shared modules in the entry chunk, and gives each screen its own JS (and CSS, if the screen imports CSS not shared elsewhere) chunk. In the build output you will see `dist/assets/about-[hash].js`.

- Avoid `React.lazy` + `<Suspense>` boilerplate for routes when `lazy` on the route object does the same job.
- A shared module imported by several screens ends up in a shared chunk (or the entry) — do not duplicate it inside screens.

## 6. CSS, fonts and assets

- CSS imported from JS/TS (`import '@/styles/captured.css'`) is injected in dev and extracted into hashed CSS files in production. Import order matters: `tokens.css` → `captured.css` → `base.css`.
- `*.module.css` files are CSS Modules: class names are locally scoped and exported as a default object. Use them for new component-specific styles; keep captured global class names in `captured.css`.
- PostCSS/autoprefixing comes from Vite's default browser targets. Lightning CSS can be enabled with `css.transformer: 'lightningcss'` but is not needed for this template.
- `url()` references in CSS are resolved at build time for relative paths; **root-absolute** `/assets/font.ttf` URLs are left as-is and resolve from `public/` in dev and `dist/` in production. Since scaffold copies mirrored files into `public/` preserving paths, captured CSS `url(/assets/…)` works unchanged.
- Assets in `public/` are never processed or hashed; reference them by absolute path (`/projects/1.jpg`) in data or JSX. Assets imported from `src/assets` get hashed and returned as URLs.
- `base` defaults to `/`; deploying under a subpath would need `base` plus matching asset paths.

## 7. Dev server vs build vs preview

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server, native ESM, dependency pre-bundling, Fast Refresh, SPA history fallback. |
| `npm run build` | `tsc --noEmit` then production bundle into `dist/`. |
| `npm run preview` | Serves `dist/` locally with SPA fallback; what `verify.mjs` screenshots. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm test` | `vitest run` (jsdom) via the `test` block in `vite.config.ts`. |
| `npm run check:arch` | `node scripts/check-architecture.mjs`. |

SPA fallback: both dev and preview rewrite unknown paths (e.g. `/about`) to `index.html`, so client routing works on refresh. Static hosts need the same rewrite rule; note it in the final report if deployment matters.

## 8. What this means for reverse-engineering

- The captured site's `assets/index-[hash].js` and CSS are almost certainly the same Vite/Rollup output shape: your job is to recover the *source tree* that would compile to it, not to recreate minified code.
- Recovered JSX maps directly to the automatic runtime: `children`, `className`, `style`, event props and `.map` loops survive minification.
- Component names, prop types, file/route layout and lazy boundaries are lost; choose them from the DOM/screenshot and the architecture rules.
- Original route-level code-splitting shows up as extra chunks; in the rebuild, lazy-route every screen so the output layout stays close.
- Original theme variables/fonts are in the compiled CSS (often inlined by Tailwind). Copy the CSS, extract tokens, and keep hashed asset paths stable by serving mirrored files from `public/`.
- For your own rebuild, run `tsc --noEmit` and tests because Vite will happily build code with type errors.

## 9. Common pitfalls in this template

- **Do not add `baseUrl`** (TS 7 error TS5102). Use `"paths": { "@/*": ["./src/*"] }`.
- **Type-only imports** must be `import type { … }` under `verbatimModuleSyntax`.
- **CSS is not type-checked**; missing class names silently do nothing. Compare screenshots.
- **Fonts in `public/`** must exist at the exact captions URL; otherwise fallback font changes line wraps and full-page height.
- **Hash links vs routes**: `<a href="#projects">` needs an element with `id="projects"` on the screen; React Router `<Link to="/about">` is for pages. Do not turn hash links into routes.
- **`import.meta.glob` / public assets**: Vite copies `public/` at build; files added later require rebuild (preview serves `dist/`).
- **Vitest 5** picks up `vite.config.ts`; keep `test` in the same config or add `vitest.config.ts`. Tests run in jsdom, not a real browser, so layout/visual assertions belong to `verify.mjs`.
