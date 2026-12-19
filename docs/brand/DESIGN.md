# sitewright design system

Monochrome and very rounded. Ink on white, flat surfaces, pill buttons, big tight headlines. The brand lives in contrast and type, not in color. It takes its design language (not any logo, name or asset) from the calm, reference-library style of modern design tools: lots of white, one ink, soft grey panels and generous radii.

Tokens: [`tokens.css`](tokens.css). Logo files: [`mark.svg`](mark.svg), [`logo.svg`](logo.svg), [`logo-dark.svg`](logo-dark.svg).

## Logo

The mark is a small helper bot whose face is a web page: a rounded page for a head, a tab for an antenna, two pill eyes, and a cursor where a cheek would be, pointing at the page it is about to rebuild. It works as an app icon, a favicon and an avatar, and stays readable at 16px.

| File | Use |
|---|---|
| `mark.svg` | Square icon, favicon, avatar, social preview. Minimum 16px. |
| `logo.svg` | Mark + wordmark on light backgrounds. |
| `logo-dark.svg` | Mark + wordmark on dark backgrounds (colors inverted). |

- Wordmark: lowercase `sitewright` in Bricolage Grotesque, weight 652, tracking −0.5px, outlined to paths so it looks the same without the font.
- On the site the mark is one inline SVG symbol that takes its colors from the theme, and its eyes blink every few seconds (off with reduced motion).
- Clear space: at least half the mark's width on every side.
- Don't add color, stretch it, rotate the square, or put it on busy photos.

The mark and wordmark were drawn for this repo. They don't copy any other product's logo or icon.

## Color

| Token | Light | Dark | Role |
|---|---|---|---|
| `--sw-bg` | `#FFFFFF` | `#0E0E0E` | Page background |
| `--sw-surface` | `#F4F4F4` | `#1A1A1A` | Panels, cards, ghost buttons, chips |
| `--sw-surface-2` | `#EBEBEB` | `#242424` | Hover on a surface |
| `--sw-line` | `#E3E3E3` | `#2B2B2B` | 1px borders and dividers |
| `--sw-ink` | `#141414` | `#F2F2F2` | Text, primary buttons, the mark |
| `--sw-ink-2` | `#3D3D3D` | `#CFCFCF` | Secondary text |
| `--sw-muted` | `#6B6B6B` | `#9A9A9A` | Leads, captions, labels |
| `--sw-quiet` | `#ADADAD` | `#5C5C5C` | Decoration and very large text only |
| `--sw-inverse` | `#141414` | `#F2F2F2` | Inverse panels |

There is no accent color. Emphasis comes from swapping ink and background (a black pill, an inverse panel) and from size.

Contrast (WCAG 2.1): ink on bg 18:1, ink-2 on bg 11:1, muted on bg 5.3:1, muted on surface 4.9:1, dark muted on dark bg 6.9:1. `--sw-quiet` is 2.3:1 on white, so never use it for body text.

## Type

| Role | Font | Size | Weight · line-height · tracking |
|---|---|---|---|
| Hero (h1) | Bricolage Grotesque | 44 / 60 / 80px at 0 / 768 / 1200px | 652 · 1 · −0.6px |
| Section (h2) | Bricolage Grotesque | 32 / 44px | 652 · 1.05 · −0.6px |
| CTA | Bricolage Grotesque | 32 / 44 / 60px | 652 · 1 · −0.6px |
| Card title (h3) | Bricolage Grotesque | 20px | 652 · 1.3 |
| Lead | Geist | 18px | 456 · 1.38 |
| Body | Geist | 16px | 456 · 1.38 |
| Small / labels | Geist | 14 / 12px | 500–600 |
| Code | Geist Mono | 0.86em | 400–500 |

Bricolage Grotesque is a variable grotesque with an optical-size axis: at display sizes its letters tighten and get a bit of character, which gives the headlines their own voice. Geist keeps body text plain and even. All three are open-source (SIL OFL) and load from Google Fonts.

The source design used a commercial typeface (Saans). It isn't used or bundled here; Bricolage Grotesque at weight 652 with optical sizing is the open stand-in.

## Layout and shape

- 4px grid. Spacing steps: 4, 8, 12, 16, 20, 24, 40, 80, 120.
- Content width 1264px with a 24px gutter (32px from 768px).
- Breakpoints: 560, 768, 900, 1200px.
- Radii: 6 inputs, 12 code blocks and small tiles, 18 icon chips, 24 cards, 32 panels, 9999 buttons and badges.
- Flat: no shadows. Separation comes from surface contrast and, where needed, a 1px line.
- Inline icon chips in the hero headline: rounded squares at 0.86em, slightly tilted, that straighten on hover.

## Components

- **Button**: pill, 44px tall (36px small), weight 600. Primary is ink with white text; secondary is surface with ink text. Arrow nudges 3px on hover; press scales to 0.97.
- **Card**: 24px radius on surface, or white with a 1px line.
- **Panel**: 32px radius on surface (the hero stage, the showcase) or inverse (the motion section).
- **Badge**: pill, 24px tall, 12px text.
- **Segmented control**: pill track on white, selected item in ink.
- **Focus ring**: 2px solid currentColor, 4px offset, everywhere.

## Motion

- Durations 150ms (hover, press) and 300ms (theme, toggles); reveals 600ms.
- Easing `cubic-bezier(0.2, 0, 0, 1)`.
- Reveal on scroll: fade + 16px rise, fired once by IntersectionObserver, staggered 70ms within a group.
- `prefers-reduced-motion: reduce` shows everything at once and stops the marquee and the blinking mark.

## Dark mode

Follows the system until the visitor uses the theme button, then remembers the choice. Every color above has a dark value; the mark inverts with it.

## Voice

Plain, specific, honest about limits. Say what it does ("captures the page while scrolling and rebuilds it in Next.js") and where it stops ("not for logged-in apps"). Show measured numbers only, and say where each one comes from.
