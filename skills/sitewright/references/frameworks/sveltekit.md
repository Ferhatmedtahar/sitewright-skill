# Target: SvelteKit 3 + Svelte 5 (prerendered)

`--target sveltekit` (alias: `svelte`). SvelteKit 3 with Svelte 5 runes, `@sveltejs/adapter-static` (every page prerendered to `build/`), TypeScript, Vitest + Testing Library for Svelte.

SvelteKit 3 changes that the template already follows:

- Config lives in `vite.config.ts` (`sveltekit({ adapter, compilerOptions })`); there is no `svelte.config.js`.
- `$lib` is replaced by the `#lib` import alias declared in `package.json → imports`. Imports use explicit extensions: `#lib/screens/home/index.js`, `#lib/components/ui/Button/index.js` (TypeScript files are imported with `.js`).
- `tsconfig.json` extends `$app/tsconfig`.
- `$app/state` replaces `$app/stores` (`import { page } from '$app/state'`, then `page.url.pathname`); `$app/env` replaces `$app/environment`; `resolve()`/`asset()` from `$app/paths` replace `base`/`assets`.

## Tree

```
app/
├── vite.config.ts                 # sveltekit({ adapter: adapter-static }), Vitest
├── package.json                   # "imports": { "#lib": …, "#lib/*": "./src/lib/*" }
├── ARCHITECTURE.md                # the plan (commit it)
├── .sitewright/                   # working files: capture, mirror, reports (git-ignored)
├── static/                        # mirrored static files + media/<host>/…  (SvelteKit's public folder)
├── scripts/check-architecture.mjs # npm run check:arch (package.json → "sitewright": srcDir src/lib, appDirs src/routes)
└── src/
    ├── app.html                   # lang/dir set by scaffold
    ├── routes/                    # ROUTES ONLY: thin files
    │   ├── +layout.ts             # export const prerender = true
    │   ├── +layout.svelte         # global CSS, <svelte:head>, <RootLayout>{@render children()}</RootLayout>
    │   ├── +page.svelte           # "/" → <HomeScreen />
    │   ├── pricing/+page.svelte
    │   └── blog/[slug]/+page.ts + +page.svelte   # entries() for prerendering
    └── lib/                       # source root for the architecture rules
        ├── screens/<page>/        # <Page>Screen.svelte, index.ts, sections/<Section>/
        ├── modules/<domain>/      # index.ts barrel, types.ts, data.ts, components/*.svelte
        ├── features/              # motion/ (use:reveal action, motion.css), media/ (BackgroundVideo.svelte)
        ├── components/ui/ · components/layout/RootLayout/
        ├── actions/ · utils/ · types/    # actions = shared hooks layer, utils = helpers (cn)
        ├── styles/                # tokens.css, captured.css, base.css
        └── test/setup.ts
```

## Routes

```svelte
<!-- src/routes/pricing/+page.svelte -->
<script lang="ts">
  import { PricingScreen } from '#lib/screens/pricing/index.js'
</script>

<svelte:head>
  <title>Pricing — Acme</title>
  <meta name="description" content="…from routes/N/media.json head…" />
</svelte:head>

<PricingScreen />
```

Dynamic pages must list their params for prerendering:

```ts
// src/routes/blog/[slug]/+page.ts
import { error } from '@sveltejs/kit'
import { posts } from '#lib/modules/blog/index.js'

export function entries() {
  return posts.map((p) => ({ slug: p.slug }))
}

export function load({ params }) {
  const post = posts.find((p) => p.slug === params.slug)
  if (!post) error(404, 'Not found')
  return { post }
}
```

```svelte
<!-- src/routes/blog/[slug]/+page.svelte -->
<script lang="ts">
  import { PostScreen } from '#lib/screens/post/index.js'
  let { data } = $props()
</script>

<PostScreen post={data.post} />
```

- Links are plain `<a href="/pricing">`; SvelteKit handles client navigation. In-page anchors stay `<a href="#features">`.
- `+layout.svelte` holds the shell once; screens never render the header/footer.

## Section, module, feature

```svelte
<!-- src/lib/screens/home/sections/FeaturesSection/FeaturesSection.svelte -->
<script lang="ts">
  import { reveal } from '#lib/features/motion/index.js'
  import { FeatureCard, features } from '#lib/modules/product/index.js'
</script>

<section id="features" class="py-24">
  <h2 class="text-4xl font-semibold">Everything you need</h2>
  <ul class="grid gap-6 md:grid-cols-3">
    {#each features as f, i (f.id)}
      <li use:reveal={{ delay: i * 80, from: 'opacity-0 translate-y-8', to: 'opacity-100 translate-y-0' }}>
        <FeatureCard feature={f} />
      </li>
    {/each}
  </ul>
</section>
```

- Props with runes: `let { feature }: { feature: Feature } = $props()`. State: `$state`, derived values: `$derived`, effects: `$effect` (browser only, returns cleanup).
- Motion is an **action** (`use:reveal`) rather than a wrapper component: no extra DOM, works on any element. Other behaviour features can be actions too (`use:parallax`, `use:countUp`).
- Component CSS: `<style>` blocks are scoped. The original's `svelte-xxxx` class hashes can't be reused; port those rules into the component's `<style>`. Use `:global(...)` to style a child component's root.
- Pass classes to child components with a `class` prop (`let { class: className = '' } = $props()`).

## Styles and assets

- `+layout.svelte` imports `tokens.css` → `captured.css` → `base.css` → `features/motion/motion.css`.
- `static/` is served from `/`: mirrored files keep their original paths; downloaded media is under `/media/<host>/…`.

## Reading a Svelte source

When `stack.json` says Svelte or SvelteKit, component boundaries aren't visible at runtime: group elements by their `svelte-xxxx` class hash in `dom.html` and the CSS (one hash ≈ one component), and use the screenshots for the rest.

## Commands

`npm run dev` · `npm test` · `npm run typecheck` (`svelte-kit sync && svelte-check`) · `npm run check:arch` · `npm run build` (→ `build/`) · `npm run preview`.

## Gotchas

- Run `npm install` once before `typecheck`: `prepare` runs `svelte-kit sync`, which generates `$types` and `$app/tsconfig` support.
- `strict: true` in adapter-static fails the build if a route can't be prerendered (e.g. a dynamic route without `entries()`), which is what you want for a static landing site.
- Component tests need Svelte's browser build; the template sets `resolve.conditions: ['browser']` when Vitest runs.
