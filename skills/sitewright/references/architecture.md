# Rebuild architecture

Every sitewright target (React + Vite, Next.js, Vue + Vite, SvelteKit) uses the same layers. The goal is that a reader can open any route and follow it down: route → screen → section → module / feature → primitive, with types and data living next to the thing that owns them.

This file is the shared contract, with React examples. The concrete tree, routing and syntax for each target are in `frameworks/<target>.md`:

| Target | Guide | Source root | Routes declared in |
|---|---|---|---|
| React + Vite + React Router | `references/frameworks/react-vite.md` | `src/` | `src/app/router.tsx` |
| Next.js 16 App Router | `references/frameworks/next.md` | `src/` | `src/app/**/page.tsx` (thin) |
| Vue 3 + Vite + Vue Router | `references/frameworks/vue-vite.md` | `src/` | `src/app/router.ts` |
| SvelteKit 3 + Svelte 5 | `references/frameworks/sveltekit.md` | `src/lib/` | `src/routes/**/+page.svelte` (thin) |

The five words used everywhere:

- **screen** — the body of one URL. Composes sections. Never imports another screen.
- **section** — one horizontal band of a screen (hero, pricing, FAQ). The unit you rebuild and compare.
- **module** — a domain concept with its own data and types (navigation, projects, pricing, testimonials). Imported through its barrel.
- **feature** — reusable behaviour with no domain data (reveal-on-scroll, marquee, background video, parallax, count-up, smooth scroll). Imported through its barrel.
- **component** — `components/ui` primitives (Button, Container, Icon) and `components/layout` (the persistent shell).

## Contents

1. Directory tree
2. Layer contracts
3. Screen pattern
4. Section pattern
5. Module pattern
6. UI primitives and layout shell
7. Types and data rules
8. Routing and multi-page sites
9. Styling strategy
10. Assets
11. Naming and file conventions
12. Anti-patterns

## 1. Directory tree

```
app/
├── index.html                     # Vite entry HTML (title/lang/dir set by scaffold)
├── vite.config.ts                 # react plugin, @ alias, Vitest config
├── tsconfig.json                  # strict, bundler resolution, @/* path
├── public/                        # mirrored static files at their ORIGINAL paths
├── scripts/check-architecture.mjs # layer lint (npm run check:arch)
└── src/
    ├── main.tsx                   # mounts App + imports tokens/captured/base CSS
    ├── vite-env.d.ts
    ├── app/
    │   ├── App.tsx                # RouterProvider
    │   ├── router.tsx             # route table; lazy screens; RootLayout parent
    │   └── App.test.tsx
    ├── screens/                   # one folder per route
    │   ├── home/
    │   │   ├── HomeScreen.tsx
    │   │   ├── HomeScreen.test.tsx
    │   │   ├── index.ts           # barrel: export { HomeScreen }
    │   │   └── sections/          # sections used by this screen
    │   │       ├── HeroSection/
    │   │       │   ├── HeroSection.tsx
    │   │       │   ├── HeroSection.module.css
    │   │       │   ├── HeroSection.test.tsx
    │   │       │   ├── components/   # optional: only this section uses these
    │   │       │   └── index.ts
    │   │       └── ProjectsSection/…
    │   ├── about/…
    │   └── route-error/           # router errorElement
    ├── features/                  # behaviour without domain data
    │   ├── motion/                # Reveal + useInView + motion.css (from the template)
    │   │   └── index.ts           # barrel
    │   └── media/                 # BackgroundVideo (from the template)
    ├── modules/                   # reusable domain modules
    │   ├── navigation/
    │   │   ├── index.ts           # public API (barrel)
    │   │   ├── types.ts
    │   │   ├── data.ts
    │   │   ├── navigation.module.css
    │   │   ├── components/
    │   │   │   ├── SiteHeader/
    │   │   │   └── MobileMenu/
    │   │   └── hooks/
    │   ├── projects/
    │   │   ├── index.ts
    │   │   ├── types.ts           # Project
    │   │   ├── data.ts            # Project[] mock content from capture
    │   │   └── components/
    │   │       ├── ProjectCard/
    │   │       └── ProjectGrid/
    │   └── contact/
    ├── components/
    │   ├── ui/                    # generic primitives
    │   │   ├── Button/
    │   │   ├── Container/
    │   │   ├── Icon/
    │   │   └── …
    │   └── layout/
    │       └── RootLayout/        # site shell mounted by the router
    ├── hooks/                     # generic hooks (useMediaQuery, useLockBodyScroll)
    ├── lib/                       # pure helpers (cn, format, scroll)
    ├── types/                     # shared cross-module types
    ├── styles/
    │   ├── tokens.css             # extracted :root variables + @font-face
    │   ├── captured.css           # original compiled stylesheet
    │   └── base.css               # small app-level additions
    └── test/
        ├── setup.ts
        └── render.tsx             # renderWithRouter helper
```

## 2. Layer contracts

Dependency arrows point downward only. `npm run check:arch` enforces every rule below.

| Layer | May import | Must not import |
|---|---|---|
| `app/` | anything (wires the app together) | — |
| `screens/<name>` | its own sections/files, `modules`, `features`, `components`, `hooks`, `lib`, `types` | other screens, `app` |
| `components/layout` | `components/ui`, `modules` (barrel), `features` (barrel), `hooks`, `lib`, `types` | screens, `app` |
| `modules/<name>` | its own files, `features` (barrel), `components/ui`, `hooks`, `lib`, `types` | other modules, `layout`, screens, `app` |
| `features/<name>` | its own files, `components/ui`, `hooks`, `lib`, `types` | modules, other features, `layout`, screens, `app` |
| `components/ui` | `components/ui`, `hooks`, `lib`, `types` | modules, layout, screens |
| `hooks` | `hooks`, `lib`, `types` | everything else |
| `lib` | `lib`, `types` | everything else |
| `types` | `types` | everything else |

`hooks` also covers Vue `composables/` and Svelte `actions/`; `lib` also covers `utils/` (SvelteKit keeps helpers in `src/lib/utils/` because `src/lib/` is the source root).

Extra rules:

- Outside a module or feature, import it through its barrel: `@/modules/projects`, never `@/modules/projects/components/ProjectCard`. The barrel is the module's contract; internals stay private so they can be refactored.
- A module never imports another module. If two modules need the same piece, lift it to `components/ui` (generic) or `lib`/`hooks` (logic).
- A shared section used by 2+ screens should become a module component (or the screen section imports the module that owns it), not a cross-screen import.

Why: one-way dependencies keep a screen easy to delete or change without breaking another page, and keep domain rules inside their module.

## 3. Screen pattern

A screen is the component for one URL. It composes sections and holds no global shell.

```tsx
// src/screens/home/HomeScreen.tsx
import { HeroSection } from './sections/HeroSection'
import { AboutSection } from './sections/AboutSection'
import { ProjectsSection } from './sections/ProjectsSection'

export function HomeScreen() {
  return (
    <div data-screen="home">
      <HeroSection />
      <AboutSection />
      <ProjectsSection />
    </div>
  )
}
```

```ts
// src/screens/home/index.ts
export { HomeScreen } from './HomeScreen'
```

- Sections appear in the same order as the capture screenshot/tree.
- Behavior that spans sections inside one screen (e.g. scroll-spy between sections) lives in the screen or in a hook under the screen folder, unless reusable.
- Screens are lazy-loaded in `app/router.tsx` so each route gets its own JS/CSS chunk.
- A screen test renders the screen (or the app at that path) and asserts its key landmarks/headings/text.

## 4. Section pattern

A section is a meaningful horizontal band of a screen: header, hero, services, projects, testimonials, contact, footer-band. It is the unit you rebuild and screenshot-check.

```
sections/ProjectsSection/
├── ProjectsSection.tsx        # composes ProjectGrid/ProjectCard from modules/projects or local components
├── ProjectsSection.module.css # only styles unique to this section (optional)
├── ProjectsSection.test.tsx   # interactive behavior + key content
├── components/                # optional private pieces used only here
└── index.ts
```

Rules:

- If the section renders a list of things, map over typed data (from `modules/<domain>/data.ts` or a local `data.ts` for one-screen content).
- Choose the section's outer element like the original: `<section id="...">` when the capture has a landmark/id (anchors like `#my-projects` depend on it); otherwise a plain `<div>`.
- Keep captured `id` and anchor `href="#..."` values: in-page navigation depends on them.
- Keep captured class names on elements; add `styles from module css` only where you introduce component structure.
- If a section is reused on 2+ screens (e.g. Contact band, CTA), move its implementation to the owning module or shared component; keep only a thin wrapper or direct import in each screen.

## 5. Module pattern

A module owns a domain concept and everything needed to render it anywhere:

```
modules/projects/
├── index.ts          # export public components, hooks and types only
├── types.ts          # domain types for this module
├── data.ts           # typed mock content recovered from the capture
├── projects.module.css   # styles shared by the module (optional)
├── components/
│   ├── ProjectCard/
│   │   ├── ProjectCard.tsx
│   │   ├── ProjectCard.module.css
│   │   ├── ProjectCard.test.tsx
│   │   └── index.ts
│   └── ProjectGrid/
├── hooks/            # optional module-only hooks
└── api.ts            # optional typed mock async functions (no real network)
```

Example types and data:

```ts
// src/modules/projects/types.ts
export interface Project {
  id: string
  title: string
  summary: string
  category: string
  image: string          // "/projects/project1.jpg" — served from public/
  imageAlt: string
  href: string           // "/project/1" or "#"
  status?: 'coming-soon'
}

// src/modules/projects/data.ts
import type { Project } from './types'

export const projects: Project[] = [
  { id: '1', title: '…', summary: '…', category: '…', image: '/projects/project1.jpg', imageAlt: '…', href: '/project/1' },
]
```

```ts
// src/modules/projects/index.ts
export { ProjectCard } from './components/ProjectCard'
export { ProjectGrid } from './components/ProjectGrid'
export { projects } from './data'
export type { Project } from './types'
```

Rules:

- All visible copy, hrefs, image paths and statuses come from `info.json`, `dom.html` or the bundle — not from imagination.
- Props are typed interfaces exported with the component; no `any`.
- Module-local state (filter, open/closed, active slide) lives in the module's components/hooks. Global UI state that several modules need can use a small module/provider in `app/`; do not reach for a state library by default.
- Interactions the original had (e.g. project filters, menu toggle, testimonial marquee, FAQ accordion) are implemented in the module and tested.
- `api.ts` (if needed) returns promises resolving to typed mock data; never call the original site.

## 5b. Feature pattern

A feature is behaviour that several sections reuse and that has no domain data of its own. Typical landing-page features:

| Feature | What it does | Evidence in the capture |
|---|---|---|
| `motion` (template) | Reveal-on-scroll, staggered lists, class swaps | `motion.json` reveals, observers, transitions |
| `media` (template) | Autoplaying muted background video, pause off-screen | `media.json` videos |
| `marquee` | Infinite logo/testimonial strip | looping `@keyframes` with `translateX(-50%)`, duplicated children |
| `parallax` | Scroll-linked transforms | `motion.json` reveals with trigger `scroll-linked` |
| `counter` | Count-up numbers when visible | text changing while scrolling, `requestAnimationFrame` count |
| `smooth-scroll` | Lenis-style smooth scrolling | `libraries.lenis`, `html.lenis` class |
| `sticky-scroll` | Pinned section with steps | `libraries.gsap.scrollTriggers[].pin`, `sticky` elements |

```
features/marquee/
├── index.ts            # barrel: export { Marquee }
├── Marquee.tsx         # props: items/children, speed (s), direction, pauseOnHover
├── marquee.css         # the captured @keyframes, renamed only if needed
└── Marquee.test.tsx
```

Rules: a feature takes everything it needs through props (speed, delay, classes, threshold) so the same code reproduces every site; the values come from `motion.json` and the captured CSS. If the original used a library (GSAP, Framer Motion, Lenis, Swiper), wrap that library inside a feature with the recovered parameters instead of re-implementing it. `references/motion.md` maps each motion pattern to code.

## 6. UI primitives and layout shell

`components/ui/<Name>` are generic, reusable building blocks without domain knowledge: `Button`, `Container`, `Icon`, `Badge`, `SectionHeading`. Keep them small and props-driven. If the original uses a button class like `.btn-glass` in many places, wrap it in a `GlassButton`/`Button` variant in ui and keep the captured class in the DOM.

`components/layout/RootLayout` is the persistent shell mounted by the router as the parent route of every screen:

```tsx
import { Outlet } from 'react-router-dom'
import { SiteHeader } from '@/modules/navigation'
import { SiteFooter } from '@/modules/navigation'

export function RootLayout() {
  return (
    <>
      <SiteHeader />
      <main>
        <Outlet />
      </main>
      <SiteFooter />
    </>
  )
}
```

- Anything visible on every captured route goes here exactly once.
- Anything only on one route goes in that screen.
- If the original has no footer on some routes, either render footer per screen or make `RootLayout` conditional on route data — decide from the captures and record it in `ARCHITECTURE.md`.

## 7. Types and data rules

- `types.ts` inside a module for domain types; `src/types/` only for types shared across modules (e.g. `NavItem` used by navigation + footer).
- Every data array has an explicit element type (`const items: NavItem[] = [...]`).
- Use `import type` for type-only imports (`verbatimModuleSyntax` is on).
- IDs/keys: use the capture's real id/slug when present; otherwise derive a stable slug from the title, not the array index.
- Mock forms with local state and a typed submit handler; no network.
- Keep text exactly as captured (including RTL/Arabic/emoji). `lang`/`dir` on `<html>` are set by scaffold from the capture.

## 8. Routing and multi-page sites

`react-router-dom` v7 (`createBrowserRouter`). Every real page gets a route + screen.

```tsx
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteErrorScreen />,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('@/screens/home')).HomeScreen }) },
      { path: 'about', lazy: async () => ({ Component: (await import('@/screens/about')).AboutScreen }) },
      { path: 'project/:projectId', lazy: async () => ({ Component: (await import('@/screens/project')).ProjectScreen }) },
    ],
  },
])
```

How to handle captured routes smartly:

1. Read `INVENTORY.md` internal links and `capture/routes/N/meta.json`. A path that appeared as a real page (`/about`) needs its own capture, screen and route. A `#hash` is an in-page anchor on the same screen — do not make a separate route for it; keep the `id` on the target section.
2. Compare captured routes for the shell: header/nav/footer with identical structure go in `RootLayout` + modules. Never duplicate header markup inside screens.
3. Shared sections (e.g. Contact CTA on `/` and `/about`) live in a module; screen-specific ordering stays in the screen.
4. Dynamic detail routes (`/project/1`, `/project/2`): capture one or two instances, define a route with `:projectId`, put the items in the module's `data.ts`, and have the screen look up by param (show a not-found state for unknown ids).
5. Unknown/uncaptured paths: include only routes that exist or are required by links in the capture; note anything skipped in `ARCHITECTURE.md`.

## 9. Styling strategy

The scaffold already wires styles in `src/main.tsx`:

```ts
import '@/styles/tokens.css'    // :root variables + @font-face extracted from capture
import '@/styles/captured.css'  // original compiled CSS (reset, utilities, custom classes, keyframes)
import '@/styles/base.css'      // small additions only
```

- **Keep the original class names** on elements. The captured stylesheet is the fastest path to pixel parity, including Tailwind-style utility classes and custom classes.
- **Use tokens** (`var(--color-…)`, font families) in any new CSS. `tokens.css` is the single named source. If the capture has no `:root` variables (compiled Tailwind often inlines values), read values from the CSS rules and add a `--…` token only for values you reuse; mention them in `ARCHITECTURE.md`.
- **Port custom classes** (e.g. `.btn-glass`, `.nav-roll`, `.bg-grid`, `.roll-up`, section-specific keyframes) into a `*.module.css` next to the component only when it helps readability; keep the same class names or apply both (`className={`btn-glass ${styles.root}`}`).
- If the original was Tailwind and you need utilities that were not in the captured CSS, add Tailwind v4 (`@import "tailwindcss";` + `@theme` tokens) or write a small module CSS rule. Do not rewrite hundreds of existing classes by hand.
- No new global resets in `base.css`; the captured preflight is already there.
- RTL/LTR: respect the captured `dir="rtl"`/`ltr` and use logical properties (`margin-inline`, `inset-inline-start`) in new CSS.
- Fonts: files live in `public/assets/...` at the paths `@font-face` expects. Do not rename hashed font files unless you update every `url()`.
- Animations: recover `@keyframes` names and values from the captured CSS; keep the same `animation` shorthand and delay classes (e.g. `[animation-delay:0.4s]`). If the site used a JS animation library (framer-motion `motion.div`, GSAP `gsap.to`), inspect the bundle, then install and use the library with the recovered parameters instead of hand-rolling approximations.
- Reduced motion: optional `@media (prefers-reduced-motion: reduce)` addition in `base.css` is fine; keep visual output identical otherwise.

## 10. Assets

- `public/` is the mirror copy, preserving original paths (`/projects/project1.jpg`, `/logos/x.svg`, `/assets/font.ttf`). Anything the captured CSS or data references with a leading `/` works unchanged.
- Start URLs in data as plain public paths (`image: '/projects/project1.jpg'`); this works in dev, build and preview without imports.
- New images introduced by the rebuild go in `src/assets/` and are imported so Vite hashes them.
- Alt text, dimensions and hrefs come from `info.json`/`dom.html` where present; otherwise write meaningful alt text and mark it as a guess in `ARCHITECTURE.md`.
- SVG icons from the capture: copy the inline SVG markup from `dom.html`/`tree.txt` into an icon component (`components/ui/Icon` or module-specific icons) with `currentColor` preserved from the original classes.

## 11. Naming and file conventions

- Components and their folders: `PascalCase` (`HeroSection`, `ProjectCard`), file named after the component.
- Screens: `<Name>Screen` (`HomeScreen`, `AboutScreen`), folder lowercase (`home`, `about`).
- Modules: lowercase folder (`navigation`, `projects`); hooks `useSomething.ts`; helpers camelCase.
- One exported component per file where practical; `index.ts` barrels for public exports.
- Tests next to the unit: `<Name>.test.tsx`.
- CSS modules: `<Name>.module.css`; global captured CSS stays in `styles/`.

## 12. Anti-patterns (the architecture lint catches most)

- A screen importing another screen's section.
- A module importing another module directly, or a feature importing a module.
- Animation logic copy-pasted into every section instead of one feature.
- Deep imports into a module from outside (`@/modules/x/components/...`).
- UI primitives importing domain modules or screens.
- A single 800-line `HomeScreen.tsx` with all sections inline.
- Copying text/colors that are not in the capture.
- Leaving template placeholders, unused imports, `any`, or failing typecheck/tests.
- Shipping original hashed JS bundles or making network calls to the original site.
