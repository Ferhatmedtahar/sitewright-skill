# Testing and verification

Two layers:

1. **Vitest + Testing Library** inside the app — fast, jsdom, proves content and behavior.
2. **`verify.mjs`** — typecheck, tests, architecture lint, production build, preview server, real-browser screenshots at 390/768/1440 and pixel comparison with the capture.

## Contents

1. Test setup in the template
2. What to test where
3. Query patterns and RTL/Arabic content
4. Testing interactions
5. Route and shell tests
6. Test data rules
7. The verification harness
8. Reading `VERIFY.md`
9. Debugging common visual diffs
10. Definition of done

## 1. Test setup in the template

- `vite.config.ts` has `test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.ts', css: false }`.
- `src/test/setup.ts` imports `@testing-library/jest-dom/vitest`.
- `src/test/render.tsx` exports `renderWithRouter(ui, { route })` wrapping in `MemoryRouter`.
- Tests live next to the code: `HeroSection.test.tsx`, `ProjectCard.test.tsx`, `HomeScreen.test.tsx`.
- `npm test` runs `vitest run`. Use `npm run test:watch` while building.
- `tsc --noEmit` covers test files too, so tests are type-checked.

## 2. What to test where

| Unit | Required tests |
|---|---|
| UI primitive (`Button`, `Badge`, `Accordion`) | Renders label/children; props like `disabled`/`aria-expanded`; click calls handler; keyboard where relevant. |
| Shared module / domain component (`ProjectCard`, `SiteHeader`, module provider) | Renders typed props/data; maps list items; interaction state (menu open/close, filter, active tab); links/hrefs/aria labels. |
| Section | Key heading/text; renders all items from data; local interaction if the section owns it. |
| Screen | Smoke test: renders with router at its route, key headings/landmarks present, main sections exist. For dynamic screens test found and not-found states. |
| App/router | Shell appears on routes; lazy route resolves (`findBy…` since lazy screens suspend while loading). |

Do not write snapshot tests of whole pages — they break on every styling/copy change and hide real assertions. Prefer role/text queries and explicit presence/absence checks.

Do not test CSS pixel values in Vitest (jsdom has no layout). Use `verify.mjs` for visual checks.

## 3. Query patterns and RTL/Arabic content

- Query by accessible role and name: `getByRole('heading', { level: 2, name: '…' })`, `getByRole('link', { name: '…' })`, `getByRole('button', { name: '…' })`.
- Use exact text copied from the capture. For long text with dynamic children, a regex or `{ exact: false }` is fine, but test at least one exact heading per section.
- Icon-only buttons need an accessible name (`aria-label`) in the component; test them by role + name.
- For RTL/Arabic content, write the literal string in the test (UTF-8) — no transliteration. `dir` is on `<html>`, so tests that assert direction should render the app/index shell or skip; jsdom doesn't apply `index.html` attrs.
- When the same text appears multiple times (e.g. repeated "شاهد العمل" links), use `getAllByRole` and assert length/count matching data.

## 4. Testing interactions

```tsx
import { renderWithRouter } from '@/test/render'
import userEvent from '@testing-library/user-event'
import { ProjectsSection } from './ProjectsSection'

it('filters projects by category', async () => {
  const user = userEvent.setup()
  renderWithRouter(<ProjectsSection />)
  await user.click(screen.getByRole('button', { name: 'تطبيقات' }))
  expect(screen.getByRole('heading', { name: 'تطبيق إدارة المشاريع' })).toBeInTheDocument()
})
```

Guidelines:

- Use `userEvent` (async) rather than `fireEvent` for clicks, typing and keyboard.
- If an interaction uses timers/transitions, prefer waiting with `findBy…`/`waitFor`; mock timers only when necessary.
- Mock data modules only when testing states that real data can't reach; do not mock the module you're testing.
- Forms: submit with valid data → success state; invalid → error message; assert no network (there is none).
- Routes with params: render the screen inside a `MemoryRouter` + `Routes` or test through `<App />` after `window.history.pushState({}, '', '/project/1')`? Simpler: test the route component with a memory router setup or add a `renderRoute` helper. Keep one shell-level test in `App.test.tsx` for lazy + layout.

## 5. Route and shell tests

- `App.test.tsx` renders `<App />` and awaits a heading from the lazy home screen. This proves router wiring.
- Add a test for each static route using `createMemoryRouter` and the same route objects, or export `routes` from `router.tsx` and build a memory router in tests:

```tsx
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { routes } from './router'
// ...
const router = createMemoryRouter(routes, { initialEntries: ['/about'] })
render(<RouterProvider router={router} />)
expect(await screen.findByRole('heading', { name: '…' })).toBeInTheDocument()
```

To make this easy, `router.tsx` can export `routes` and create the browser router from it. Keep `RootLayout` in the parent route so shell tests cover header/footer on every screen.

- Test that the shell appears once and does not get duplicated inside screens.
- Dynamic route: test a known id renders item content and an unknown id renders the not-found state.

## 6. Test data rules

- Tests may import data from the module's barrel (`@/modules/projects`) to drive expected counts/text.
- Prefer asserting concrete visible values from the capture (e.g. first project title) rather than only looping over data — otherwise a broken data file passes tests.
- Keep test names descriptive of user-visible behavior.

## 7. The verification harness

From the app root (where `.sitewright/` lives):

```bash
node $SKILL/scripts/verify.mjs            # defaults: --app . --capture .sitewright/capture --report .sitewright/verify-report
```

What it does:

1. Checks the app has `node_modules` (run `npm install` in the app first).
2. Runs `npm run typecheck`, `npm test`, `npm run check:arch`, `npm run build` inside the app; failures become FAIL checks.
3. Serves the production build itself on a free port: `dist/` (React/Vue, with SPA fallback), `out/` (Next.js static export) or `build/` (SvelteKit), as set in the app's `package.json` → `"sitewright"`.
4. For every captured route (`capture/routes/N/url.txt`) and width (default 390,768,1440):
   - opens the rebuild at the captured pathname in Chromium,
   - scrolls through the page like `capture.mjs` (until the bottom stops moving) so lazy content and reveals fire, returns to top, waits for fonts,
   - takes a full-page screenshot into `verify-report/shots/`,
   - asserts the page isn't blank and records console errors, page errors and failed requests,
   - compares against the capture's `N/<width>.png` with pixelmatch (threshold 0.12) on both images padded to the larger canvas with opaque white, and records pixel diff % and height delta %,
   - writes a diff image into `verify-report/diff/`.
5. Writes `verify-report/VERIFY.md` and `verify-report/verify.json`.

Options: `--widths 390,768,1440`, `--max-diff 0.2` (20% pixels), `--max-height-delta 0.1` (10% height), `--strict` (exit 1 on visual warnings too), `--report <dir>`.

Verdicts and exit code:

- **PASS** — all checks pass, no page problems, no visual warnings. Exit 0.
- **WARN** — checks pass, but one or more screenshots exceed pixel or height thresholds. Exit 0 normally; exit 1 with `--strict`.
- **FAIL** — a check failed (typecheck/tests/arch/build/serve build), a page looked blank or failed to load, or the app has no `node_modules`. Exit 1.

Hard failures always exit non-zero. Warnings still need to be inspected and fixed or explained before declaring done.

## 8. Reading `VERIFY.md`

1. **Checks table** — fix every FAIL first; read the output tail in the report.
2. **Visual table** — compare pixel diff and height delta:
   - Height delta > ~2–3% usually means a real structural difference: missing/extra section, wrong padding/margins, wrong line-height/font loading, broken responsive layout, or content mismatch.
   - Small height delta with high pixel diff often means wrong colors/background, wrong image, font fallback, missing decoration, or reveal animation captured mid-flight.
   - Exact height but a localized diff: open the diff image; pink/red pixels show where it differs.
3. **Page problems** — console errors (missing assets, React warnings/errors), failed requests (wrong public paths), blank pages (route error or JS crash).
4. **Screenshots** — compare `shots/route-N-W.png` with `capture/routes/N/W.png` visually, especially top-of-page and transitions between sections.

The capture screenshots may have a different viewport width than the requested width in old captures (e.g. 421px content at 390 setting) — the harness still pads to max and reports both sizes, so look at the size columns.

## 9. Debugging common visual diffs

| Symptom | Likely cause | Fix |
|---|---|---|
| Text wraps differently, page taller | Font not loading | Check `@font-face` URL exists in `public/`, `document.fonts` in devtools, filename case in Linux vs macOS |
| Everything shifted/different colors | Captured CSS not loading | Global CSS import order (`main.tsx`, `main.ts`, `app/layout.tsx` or `+layout.svelte`); `captured.css` content copied; CSS syntax error |
| Whole section at the wrong position | Container/section wrapper missing or extra default padding/max-width | Compare DOM/tree structure; use captured classes and wrapper elements |
| Mobile layout broken | Missing responsive wrapper or wrong order relative to `dir="rtl"` | Check `index.html` lang/dir, captured utility classes, logical properties |
| Images missing or wrong aspect ratio | Wrong public path, `srcset`, or `object-fit` | Match paths from `info.json.images`; keep captured classes |
| Diff pixels concentrated in animation area | Reveal animation state differs | Keep original keyframes/delay classes; ensure harness scroll-through triggers it before screenshot |
| Extra vertical space at bottom | Placeholder template section or RootLayout min-height/flex style | Remove template WelcomeSection; keep shell close to captured markup |
| Console errors about unknown route | Lazy screen missing / router path mismatch | Add route/screen; verify path from `meta.json.path` |

Visual parity is iterative: change the largest discrepancies first, rerun, then chase smaller ones.

## 10. Definition of done

- `npm run typecheck`, `npm test`, `npm run check:arch`, `npm run build` all pass.
- `verify.mjs` says PASS, or every remaining WARN has an explicit, reasonable explanation recorded in `ARCHITECTURE.md`/final report (e.g. browser font antialiasing sub-pixel noise).
- No placeholder template sections/components remain.
- Every captured route is represented by a screen + route; shared shell lives in layout/modules; architecture lint passes.
- `ARCHITECTURE.md` is up to date, including mocked parts, guesses and intentional gaps.

## 11. Test libraries per target

| Target | Library | Render call | Notes |
|---|---|---|---|
| React + Vite | `@testing-library/react` | `render(<X />)`, `renderWithRouter(<X />, { route })` | `src/test/render.tsx` wraps a MemoryRouter |
| Next.js | `@testing-library/react` via `vitest.config.ts` | `render(<X />)` | Tests don't run through Next; mock `next/navigation` hooks when a component uses them |
| Vue + Vite | `@testing-library/vue` | `render(X, { props, slots, attrs })` | Components that use `RouterLink` need a router: `render(X, { global: { plugins: [router] } })` |
| SvelteKit | `@testing-library/svelte` | `render(X, { props })` | Actions (`use:reveal`) can be unit-tested by calling them on a DOM node |

Feature tests (motion, media, marquee…) run in jsdom without IntersectionObserver: the templates' features fall back to the revealed state there. To test the hidden → shown transition, stub `IntersectionObserver` with a class that stores the callback and call it with `[{ isIntersecting: true, target }]`.

