# sitewright design system

Warm paper, ink and one clay accent. The look sits in the same family as the calm, bookish style many AI tools use today (cream surfaces, serif headlines, terracotta highlights) while staying its own: no borrowed logos, marks or exact brand colors.

Tokens: [`tokens.css`](tokens.css). Logo files: [`mark.svg`](mark.svg), [`logo.svg`](logo.svg), [`logo-dark.svg`](logo-dark.svg).

## Logo

The mark is a page being built: a browser window with its first sections laid out, held by a carpenter's square — the tool of a *wright*. It works as an app icon, a favicon and an avatar.

| File | Use |
|---|---|
| `mark.svg` | Square icon, favicon, avatar, social preview. Minimum 16px. |
| `logo.svg` | Mark + wordmark on light backgrounds. |
| `logo-dark.svg` | Mark + wordmark on dark backgrounds. |

- Wordmark: lowercase `sitewright`, serif (Fraunces 600), "site" in ink, "wright" in clay.
- Clear space: at least half the mark's width on every side.
- Don't recolor the square, rotate the mark, or put it on busy photos.

The logo was drawn by hand as SVG for this repo. (A logo-generator skill and the UI UX Pro Max skill were requested; neither was available in the session that made it, so the mark and system follow the same principles by hand: one idea, flat shapes, high contrast at 16px, an accessible palette.)

## Color

| Token | Hex | Role |
|---|---|---|
| `--sw-paper` | `#F5F1EA` | Page background |
| `--sw-paper-2` | `#EDE6DA` | Raised surfaces, table stripes |
| `--sw-paper-3` | `#E7DDCD` | Window chrome, chips |
| `--sw-ink` | `#1B1915` | Primary text, the square |
| `--sw-ink-2` | `#4A453D` | Secondary text |
| `--sw-muted` | `#6E675C` | Captions, metadata |
| `--sw-line` | `#DDD5C7` | Borders, dividers |
| `--sw-clay` | `#CF6A43` | Accent: links, primary buttons, highlights |
| `--sw-clay-deep` | `#A9502E` | Accent text on paper, hover |
| `--sw-clay-soft` | `#F2D6C8` | Accent backgrounds |
| `--sw-moss` | `#56704F` | Success / "works well" |
| `--sw-sky` | `#3E6A8A` | Info |
| `--sw-sun` | `#D9A441` | Warnings, small highlights |
| `--sw-night` | `#151310` | Dark sections, code blocks |
| `--sw-night-text` | `#EFE8DC` | Text on night |

Contrast (WCAG 2.1, measured): ink on paper 15.6:1, ink-2 on paper 8.4:1, muted on paper 4.9:1, clay-deep on paper 4.8:1, night-text on night 15.2:1, clay on night 5.1:1, ink on clay 4.8:1. `--sw-clay` on paper is 3.2:1, so use it for fills, icons and large text only; use `--sw-clay-deep` for small accent text on paper, and ink (not white) text on clay buttons.

## Type

| Role | Font | Size | Notes |
|---|---|---|---|
| Display | Fraunces 600, tracking −0.02em | `--sw-text-3xl` | Headlines only |
| Heading | Fraunces 600 | `--sw-text-2xl` / `--sw-text-xl` | |
| Body | Inter 400/500 | `--sw-text-md`, line-height 1.6 | |
| Small | Inter 500 | `--sw-text-sm` | Labels, captions |
| Code | JetBrains Mono 400 | 0.9em | Commands, paths, tokens |

All three are open-source (SIL OFL). Fallbacks are in the tokens.

## Layout and shape

- 4px spacing grid (`--sw-space-*`), content width 1120px, reading width 68ch.
- Radii: 8 (inputs, chips), 14 (cards), 22 (feature panels), pill (badges).
- One soft card shadow; borders do most of the separation.

## Motion

sitewright is about motion, so the brand uses a little of it, the same way the skill rebuilds it:

- Reveal on scroll: fade + 18px rise, 420ms `cubic-bezier(0.22, 1, 0.36, 1)`, fired by IntersectionObserver once, staggered 60–80ms in lists.
- Hover: 160ms color/translate.
- `prefers-reduced-motion: reduce` turns reveals into instant shows.

## Voice

Plain, specific, honest about limits. Say what it does ("captures the page while scrolling and rebuilds it in Next.js") and where it stops ("not for logged-in apps"). No hype words.
