# Design rules: how sitewright designs

The house rules for everything sitewright designs: an adapted section, a page in the user's brand, a placeholder, a new project's look. They keep the result from looking like every other AI-made landing page.

Read this file in full before step 3 (the pick list) in adapt and section mode, and before you design anything new in any mode. `references/design-guide.md` says what to keep or drop and how to apply the user's brand; this file says what the design itself must look like.

## Who wins when rules disagree

1. **Rebuild mode: the source site wins.** An exact rebuild of a site the user owns copies its design as it is, eyebrows, gradients, pill buttons and hover lifts included. Don't "fix" its design to match these rules. Apply them only to things you add that the source doesn't have, and list in your report what the rules would change, so the user can ask for it.
2. **The user's own brand wins next.** Their design tokens, brand files and what they told you override these rules. A pill radius in their tokens, a gradient that is part of their brand, Lucide already used across their project: keep theirs. When one of their choices goes against a rule, follow theirs and say nothing, unless it hurts accessibility (rule 11), which you mention once.
3. **Everywhere else these rules apply**: adapt and section mode, new sections, new pages, placeholders, and the template's own look. They apply even when the captured site does the opposite: an original with eyebrow labels and gradient buttons gets neither in the adapted version.

## The rules

### 1. No eyebrows

An eyebrow is the little label above a headline: a few small words, often uppercase, letter-spaced, coloured or in a pill ("NEW", "FEATURES", "How it works"). Don't put one above any heading.

- Adapting a site that has them: drop them. The heading says it on its own.
- If the label carries real information (a date, a category, a step number), put it after the heading or in the item's metadata, in body or small text, not above the headline.

### 2. Declutter the hero

Keep only what tells people what the product is and lets them act:

- the headline (what it is),
- at most one short supporting sentence,
- one primary action (a second, quieter link at most),
- the product's image or video.

Take out everything else: badges ("Backed by…", "v2 is here"), rows of stats, logo strips squeezed in, a second paragraph, decorative words. Test each piece: if removing it doesn't make the product harder to understand or to start using, remove it.

### 3. A typeface that isn't the default

Don't settle for the font an AI or a starter picks by habit: Inter, Roboto, Open Sans, Poppins, Arial or Helvetica, the bare `system-ui` stack, or the starter's own font (Geist in `create-next-app`). Unless the user's brand already uses one of them, choose on purpose:

- One display face with character for headings, and one readable face for body text. Two families at most, plus a monospace face only for code.
- Good open-licence places to look: Google Fonts (for example Bricolage Grotesque, Instrument Sans, Instrument Serif, Fraunces, Schibsted Grotesk, Hanken Grotesk, Onest, Familjen Grotesk, Syne), Fontshare and Velvetyne. Check the licence allows web use.
- Self-host or load through the framework (`next/font`, `@fontsource/*`), only the weights you use, `font-display: swap`, preload the display face.
- Fonts change the brand: in the plan, name the pair you picked and one alternative, and let the user choose.

### 4. Three font sizes, four at most

The whole site uses three font sizes, four at most:

| Token | Used for |
|---|---|
| `--text-display` | the hero headline and section headings |
| `--text-body` | paragraphs, buttons, links, form fields |
| `--text-small` | captions, labels, nav, footer, legal |
| `--text-title` (optional fourth) | card and sub-section titles, when display is too big |

- Define them once as tokens and use only the tokens. A fluid size (`clamp(2.5rem, 6vw, 5.5rem)`) counts as one size.
- Make hierarchy with weight, colour, spacing and line length, not with a fifth size.
- Code blocks use the body or small size. `verify.mjs` lists the distinct sizes it finds at each width.

### 5. Full-screen imagery and video

When the site has good photos or video (the user's own, or for a site they own, the original's), show them big: full width and most or all of the viewport height (`min-height: 100svh`), `object-fit: cover`.

- Full width means `width: 100%` of a full-bleed container, never `100vw` inside padding (that scrolls sideways).
- Text on top of media sits on a solid translucent layer (for example `rgb(0 0 0 / 0.45)`), not a gradient, and still passes contrast (rule 11).
- Video: `muted`, `playsinline`, a `poster`, `preload="metadata"`, paused when `prefers-reduced-motion` is set, and a visible pause control (rule 10 can be that control).
- No stock photos to fill the space. No media yet: a marked placeholder at the final size.

### 6. Spread the layout

Don't stack the title, the text and the button in one centred block. Use the width of the screen:

- Place them on the grid: for example the headline across the top left, the supporting sentence low on the right, the action on its own line or column.
- Give sections room: generous spacing between sections and inside them, content spread over the grid instead of packed in a box.
- Try two or three layouts for the hero and each key section (in the plan, as one-line descriptions, or as quick variants in the dev server), pick the one that reads best at every width, and say which you chose.
- On phones, stack in reading order: headline, sentence, action, media.

### 7. A simple header

Logo and links. Nothing else unless the user asks for it.

- Five links at most. No announcement bar, search, mega menu or second row.
- On phones, one menu button that opens the same links: keyboard reachable, closes with Escape, focus returns to the button.
- Sticky only if the original or the user wants it, and then without growing or shrinking on scroll.

### 8. Reveal the text after the preloader

When a preloader (or the first loading state) finishes, animate the hero text in:

- Line or word reveal: each line in an `overflow: hidden` wrapper, the text moving up from `translateY(100%)` with opacity, staggered 60 to 90 ms, lasting 600 to 900 ms.
- A strong ease out: `cubic-bezier(0.16, 1, 0.3, 1)` or `cubic-bezier(0.22, 1, 0.36, 1)`. Never linear, never a bounce.
- The text is in the HTML from the start (search engines and screen readers read it); only its appearance is animated. With `prefers-reduced-motion`, show it at once.
- No preloader on the page: run the reveal once the fonts are ready (`document.fonts.ready`) so the text doesn't jump. Don't add a preloader just to have one.

### 9. A media switch, when there is video and photo

When the hero has both a video and a photo, offer a small switch that changes the hero's full background between them:

- Two buttons in a group with `aria-pressed` (or a radio group), labelled in words ("Video", "Photo"), 44 px tap targets.
- It doubles as the pause control for the video (WCAG 2.2.2). Start on the photo when `prefers-reduced-motion` is set.
- Optional: remember the choice in `localStorage`.
- Only with real media for both. No switch for one image and no video.

### 10. Icons: not Lucide

Use another icon library, one set for the whole site:

- Good options: Phosphor (MIT), Tabler Icons (MIT), Heroicons (MIT), Iconoir (MIT), Remix Icon (Apache 2.0), Radix Icons (MIT). Add it as a dependency in the plan, which needs the user's yes like any other.
- Icons next to text are decoration: `aria-hidden="true"`. An icon-only button has an `aria-label` in words. Never let an icon carry meaning alone.
- Size icons to the text they sit with (1em to 1.25em), one stroke weight across the set.
- The user's project already uses Lucide everywhere: keep it (their system wins), don't add a second set.

### 11. Accessibility first

The rules above never beat accessibility. Every page you make has:

- landmarks (`header`, `nav`, `main`, `footer`), one `h1`, headings in order, `lang` set,
- text contrast at least 4.5:1 (3:1 for large text), including text over images and video,
- a visible focus style on everything you can click or type in (`:focus-visible`), and everything reachable and usable with the keyboard,
- tap targets at least 44 × 44 px on phones, `alt` on images (empty for decoration), labels on form fields,
- `prefers-reduced-motion` respected for every reveal, video and scroll effect.

The full checklist is `references/design-guide.md` section 1. `verify.mjs` measures contrast, tap targets and text alternatives at every width.

### 12. No gradients

No gradient backgrounds, gradient text, gradient buttons or gradient borders. Use flat colours from the tokens. Make depth with surface colours, borders, spacing and type, and darken media with a solid translucent layer. A gradient that is part of the user's own brand tokens is theirs to keep.

### 13. Hover changes colour, not position

No hover effect that moves, turns or lifts: no `translate`, `rotate`, `scale` or added `box-shadow` on `:hover`, on cards, buttons or links.

- Hover may change colour, background, border colour, underline or opacity, over 150 to 200 ms.
- Every hover style also applies on `:focus-visible`.
- The pointer cursor on links and buttons is enough to show they can be clicked.

### 14. No fully rounded corners unless the tokens say so

No `border-radius: 9999px`, `50%` or `rounded-full` on buttons, inputs, tags, badges, cards or images, unless the design tokens define a pill radius. Use the tokens' radius steps (or, with no tokens, one small radius between 0 and 12 px used everywhere). A round avatar photo or a status dot, where the circle is the content, is fine.

## Put them in the plan

In `ARCHITECTURE.md`, under the brand brief, add a short **Design rules** block so the user sees the choices before you build:

```md
## Design rules (references/design-rules.md)
- Fonts: display …, body … (alternative: …)
- Sizes: display …, body …, small … (+ title …)
- Icons: … (not Lucide)
- Radius: … from tokens / … px everywhere
- Header: logo + … links
- Hero: kept … ; removed … ; layout tried: A …, B …, C … → chosen …
- Media: full-screen … ; media switch: yes / no
- Overridden by the user's brand: … (or none)
```

In `SECTIONS.md`, say in **Why** what the rules change in each kept section: "Keep: the layout works; drop the eyebrow and make the gradient button flat."

## Before you call it done

- [ ] No label above any heading.
- [ ] The hero holds the headline, one sentence at most, one action and the product's media; nothing else.
- [ ] A chosen display and body face (not the default), two families at most.
- [ ] Three font sizes, four at most, all from tokens (`verify.mjs` → "Design rules").
- [ ] Media full width and tall where the site has it; text over it passes contrast.
- [ ] Layout spread over the grid; two or three options tried for the hero.
- [ ] Header: logo and links only.
- [ ] Hero text reveals after the preloader or the fonts, with a strong ease out, and shows at once with reduced motion.
- [ ] Media switch when there is both video and photo, or none.
- [ ] No Lucide icons (unless the user's project already uses them), one icon set.
- [ ] No gradients, no hover movement or shadow, no fully rounded corners unless the tokens say so (`verify.mjs` → "Design rules").
- [ ] The accessibility checks in `references/design-guide.md` section 5 pass.
