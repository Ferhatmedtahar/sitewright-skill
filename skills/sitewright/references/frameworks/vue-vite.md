# Target: Vue 3 + Vite + Vue Router

`--target vue-vite` (alias: `vue`). Vue 3.5 single-file components with `<script setup lang="ts">`, Vue Router 5 (classic `createRouter` API, unchanged from v4), Vite, Vitest + Testing Library for Vue. Builds to `dist/`.

## Tree

```
app/
├── index.html                     # lang/dir/title set by scaffold
├── vite.config.ts                 # vue plugin, @ alias, Vitest
├── ARCHITECTURE.md                # the plan (commit it)
├── .sitewright/                   # working files: capture, mirror, reports (git-ignored)
├── public/                        # mirrored static files + media/<host>/…
├── scripts/check-architecture.mjs # npm run check:arch
└── src/
    ├── main.ts                    # createApp(App).use(router); imports tokens → captured → base → motion CSS
    ├── app/                       # App.vue (<RouterView/>), router.ts (route table + scrollBehavior)
    ├── screens/<page>/            # <Page>Screen.vue, index.ts, sections/<Section>/<Section>.vue + index.ts
    ├── modules/<domain>/          # index.ts barrel, types.ts, data.ts, components/*.vue, composables/
    ├── features/                  # motion/ (Reveal.vue, useInView.ts, motion.css), media/ (BackgroundVideo.vue)
    ├── components/ui/ · components/layout/RootLayout/   # RootLayout.vue holds header + <RouterView/> + footer
    ├── composables/ · lib/ · types/                      # composables = shared hooks layer
    ├── styles/                    # tokens.css, captured.css, base.css
    └── test/setup.ts
```

Every folder exposes components through an `index.ts` barrel (`export { default as HeroSection } from './HeroSection.vue'`), so imports look the same as in the other targets: `import { HeroSection } from './sections/HeroSection'`, `import { FeatureCard, features } from '@/modules/product'`.

## Routes

```ts
// src/app/router.ts
export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: RootLayout,
    children: [
      { path: '', name: 'home', component: () => import('@/screens/home').then((m) => m.HomeScreen) },
      { path: 'pricing', name: 'pricing', component: () => import('@/screens/pricing').then((m) => m.PricingScreen) },
      { path: 'blog/:slug', name: 'post', component: () => import('@/screens/post').then((m) => m.PostScreen), props: true },
      { path: ':pathMatch(.*)*', name: 'not-found', component: () => import('@/screens/not-found').then((m) => m.NotFoundScreen) },
    ],
  },
]
```

- `scrollBehavior` in the template scrolls smoothly to `#hash` anchors and to the top on new pages, like most landing sites.
- `props: true` passes `slug` to the screen; look the item up in the module's data.
- Links: `<RouterLink to="/pricing" class="nav__link">` keeps captured classes. External links stay `<a>`.
- Static hosting needs the SPA fallback to `index.html`; `verify.mjs` serves `dist/` with it.

## Section, module, feature

```vue
<!-- src/screens/home/sections/FeaturesSection/FeaturesSection.vue -->
<script setup lang="ts">
import { Reveal } from '@/features/motion'
import { FeatureCard, features } from '@/modules/product'
</script>

<template>
  <section id="features" class="py-24">
    <h2 class="text-4xl font-semibold">Everything you need</h2>
    <ul class="grid gap-6 md:grid-cols-3">
      <Reveal v-for="(f, i) in features" :key="f.id" as="li" :delay="i * 80" from="opacity-0 translate-y-8" to="opacity-100 translate-y-0">
        <FeatureCard :feature="f" />
      </Reveal>
    </ul>
  </section>
</template>
```

- Typed props: `defineProps<{ feature: Feature }>()`; types live in `modules/<domain>/types.ts`.
- Local state: `ref`/`computed` in the component or a composable inside the module/feature. Pinia only if the capture shows app-wide state (rare on landing pages).
- Captured class names go on elements as-is. New component-only CSS: `<style scoped>` (the original's `[data-v-xxxx]` selectors in captured CSS are a strong hint that it was Vue with scoped styles; you can't reuse those hashes — port the rules into `<style scoped>`).
- Reveal timing: `motion.json` values → `Reveal` props (`threshold`, `rootMargin`, `delay`, `from`, `to`). Composable for custom effects: `useInView(elRef, options)`.

## Styles and assets

- `main.ts` imports `tokens.css` → `captured.css` → `base.css` → `features/motion/motion.css`.
- `public/` files are served from `/` at their original paths; video files from the capture are under `/media/<host>/…`.

## Reading a Vue source

When `stack.json` says Vue or Nuxt: `tree.txt` comes from the `__vue_app__` vnode tree (component names survive in many builds through `__name`), scoped styles show as `[data-v-…]` attribute selectors, and Nuxt pages carry their data in `routes/N/payload.json` (`__NUXT__` / `__NUXT_DATA__`).

## Commands

`npm run dev` · `npm test` · `npm run typecheck` (`vue-tsc`) · `npm run check:arch` · `npm run build` (→ `dist/`) · `npm run preview`.

## Gotchas

- Template refs: `const el = ref<HTMLElement | null>(null)` + `ref="el"` in the template.
- Don't destructure props in `<script setup>` without `toRefs`/reactive props destructure; keep `props.x` in templates for clarity.
- Testing Library for Vue: `render(Component, { props, slots, attrs })`.
