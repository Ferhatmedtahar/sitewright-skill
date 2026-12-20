# Design guide: what to keep, what to change, how to make it theirs

People rarely want a copy of someone else's page. They want the parts that work (a layout, a rhythm, an animation, a way of showing pricing) in their own brand, inside their own project. Use this guide at three moments:

1. **Recommending** keep, change or drop for each row of `SECTIONS.md`.
2. **Adapting** a kept section to the user's brand and design system.
3. **Checking** the result before you report it (`verify.mjs` measures part of this for you).

It is a short working checklist, not a design system. When the user's own design system says otherwise, theirs wins. How the result itself must look (no eyebrows, three or four font sizes, no gradients, no hover movement, a simple header and the rest) is in `references/design-rules.md`: read both before filling `SECTIONS.md` in adapt and section mode.

## 1. Priorities, highest first

Fix a higher row before polishing a lower one. A beautiful section that a keyboard user can't reach is not done.

| # | Area | Must hold | Common mistakes in captured sites |
|---|---|---|---|
| 1 | Accessibility | Text contrast at least 4.5:1 (3:1 for 24px+ or bold 18.66px+). Every image has `alt` (empty for decoration). Icon-only buttons have `aria-label`. Visible focus ring. Headings in order. | Grey-on-grey body text, focus outlines removed, `div` buttons, text baked into images. |
| 2 | Touch and interaction | Tap targets at least 44×44 px on phones with 8px between them. Hover effects have a tap or focus equivalent. Buttons show pressed and loading states. | Hover-only menus, tiny icon links in the footer, carousels that only swipe. |
| 3 | Performance | Images sized for their slot (`srcset`/`sizes`, AVIF/WebP), lazy below the fold, width and height set to avoid layout shift. Fonts preloaded with `font-display: swap`. Video has a poster and doesn't autoplay with sound. | 4 MB hero images, three font families with six weights each, autoplaying background video on phones. |
| 4 | Fit to product and brand | The section's style suits what the user sells and who reads it. One visual language per page. SVG icons from one set. | Mixing a playful section into a serious product, emoji used as icons, a different icon set per section. |
| 5 | Layout and responsive | Mobile first. No sideways scrolling at any width. Readable line length (about 60–75 characters). Content reflows; nothing important is hidden on phones. | Fixed pixel widths, `100vw` inside padded containers, desktop grids squeezed onto a 390px screen. |
| 6 | Type and colour | Body text 16px or more, line height about 1.5. Three font sizes, four at most (`references/design-rules.md` rule 4). Colours come from semantic tokens (background, surface, text, muted, primary, accent, border), never raw hex in components. | Ten font sizes, colours copied as hex into every component. |
| 7 | Motion | Motion explains something (where a thing came from, what changed). 150–300 ms for small UI changes, up to about 600 ms for entrances. Animate `transform` and `opacity`, not layout. Respect `prefers-reduced-motion`. Check each breakpoint: layouts change and so does motion. | Everything fades up with the same timing, scroll-jacking, parallax that makes people sick, animations that only work at 1440px. |
| 8 | Forms and feedback | Visible labels (not placeholder-only). Errors next to the field, in words. Clear success state. | Placeholder labels, errors only at the top, no loading state on submit. |
| 9 | Navigation | Predictable back button, current page marked, deep links work, mobile menu reachable by keyboard and closable with Escape. | Menus that trap focus, anchor links hidden behind a sticky header. |

## 2. Recommending keep, change or drop

For each row of `SECTIONS.md`, recommend one of:

- **Keep**: the section fits the user's product and passes rows 1–3 above. Bring it over with the user's brand.
- **Change**: the idea is good but something must move: their copy and content, their colours, a layout that breaks on phones, motion that is too heavy, an accessibility problem. Say what changes.
- **Drop**: it doesn't fit their product (a "customers" wall when they have none), it duplicates another kept section, it can't be done well in their stack, or its value is mostly the original's brand (a mascot, custom illustrations, a 3D scene tied to the original's identity).

Write the **Why** in one line the user can act on: "Keep: the three-step layout explains the product fast; I'll use your colours and copy." Base it on what you saw (screenshots at each width, `motion-by-width.json`, the section's content), not on taste alone. Recommend; the user decides every row.

Always flag, whatever you recommend:

- Content that belongs to the original's owner (logos, illustrations, photos, product screenshots, testimonials, customer names, 3D models, sounds). These are never carried over for a site the user doesn't own; the plan says what replaces them.
- Sections whose motion differs by screen size (`differs` in `motion-by-width.json`), so the user knows each size gets its own check.
- Accessibility problems in the original that the adapted version will fix.

## 3. Making it theirs: the brand brief

Before adapting, write a short brand brief at the top of `ARCHITECTURE.md`. Fill it from, in order:

1. **What the user said** (colours, fonts, tone, "dark", "minimal", "like Linear but warmer").
2. **Their project** (`.sitewright/REPO.md`): design tokens in global CSS or the Tailwind theme, fonts already loaded, the UI kit (shadcn, MUI…), logo and brand files.
3. **The captured site** for anything still missing, marked as a guess, and only for structure and feel, never for identity (logo, name, illustrations).

When the brief is still missing something that changes the result (primary colour, fonts, light or dark, the logo), ask in one question with your suggestion, then continue.

The brief:

```md
## Brand brief
- Product and audience: …
- Tone: … (three words)
- Colours: background …, surface …, text …, muted text …, primary …, accent …, border … (tokens: --…)
- Type: display …, body …, mono …; scale …
- Shape: radius …, borders or shadows …, density …
- Motion: … (subtle / expressive), keep from the original: …
- Light/dark: …
- Sources: what came from the user, their repo, or is a guess
```

## 4. Mapping the original's design onto theirs

Map by role, not by value. The captured CSS has its own tokens (`INVENTORY.md` → CSS evidence; `section/styles-<width>.json` for one section).

1. List the original's colours by role: page background, raised surface, body text, secondary text, primary action, accent, borders. Do the same for type (display, body, small), radii, shadows and spacing steps.
2. Put each role next to the user's token for it. Missing in their system: propose one that fits their palette, and add it to their tokens rather than hard-coding it.
3. Keep the original's **structure and rhythm** (grid, proportions, spacing steps, order of content, motion choreography). Replace its **identity** (colours, fonts, logo, illustrations, copy).
4. Re-check contrast after mapping: their primary on their background may fail where the original's passed. `verify.mjs` lists text below WCAG AA at every width.
5. When the user said "use my design" for a section, rebuild its structure with their existing components (their `Button`, `Card`, `Section`) instead of porting the original's markup.

## 5. Before you call it done

- [ ] Every row of `SECTIONS.md` has the user's decision, and the build matches it.
- [ ] No logo, illustration, photo, copy, testimonial, 3D model or sound from a site the user doesn't own.
- [ ] Colours and fonts come from the user's tokens; no raw hex in components.
- [ ] The checklist at the end of `references/design-rules.md` passes (adapt and section mode).
- [ ] `verify.mjs`: no sideways scrolling at any tested width; motion present at every width where the plan kept it.
- [ ] Contrast, tap targets, alt text and labels fixed, or listed for the user with a reason.
- [ ] `prefers-reduced-motion` turns off non-essential motion.
- [ ] Keyboard: everything reachable, focus visible, menus close with Escape.
- [ ] Their checks pass (typecheck, lint, tests, build) and nothing outside the plan changed.

---

The priority order above takes inspiration from [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) by Next Level Builder. For deeper style, palette and font searches, users can install that skill alongside sitewright.
