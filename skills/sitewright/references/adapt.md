# Adapting into the user's project

How to run sitewright as a loop with the user in charge: scan both sides, let them choose, plan, build in parallel where you can, check every screen size, and stop at the points where only they can decide.

## Modes

| Mode | When | What you build | How verify judges it |
|---|---|---|---|
| **adapt** (default) | A URL with no other instruction, "something like this", "use this for my site", "take their pricing section". | The parts the user picks, in their brand, in their project's structure. | Motion and layout at every screen size, design checks; pixel diff is reference only. |
| **section** | "Just the hero", "only the testimonials carousel", a selector or a heading. | One section, captured on its own with `--section`, fitted into their page. | Same as adapt, for the page that holds it. |
| **rebuild** | They own the site and want it moved to another stack, or say "exact copy", "pixel perfect", "migrate". | The whole site, faithful. Their brand is the original's. | Pixel diff against the capture is a target. |

Set the mode in the app's `package.json` → `"sitewright": { "mode": "adapt" }` (scaffold does it with `--mode`), or pass `--mode` to `verify.mjs`.

## The loop

```
1 understand ──▶ 2 scan both ──▶ 3 pick list ──▶ ✋ user decides
                                                   │
          7 report ◀── 6 verify every size ◀── 5 build ◀── ✋ user approves plan ◀── 4 plan
```

Keep a task list in `.sitewright/TASKS.md` (and in your own todo tool if you have one) from step 4 on: one task per section plus shared work (tokens, fonts, shell, motion helpers). Tick tasks as they finish so the user can see where things stand.

### Checkpoint rules

You stop and ask at exactly these points. Everywhere else, choose the reasonable default, say which, and keep going.

1. **After the pick list** (step 3): every section needs a decision (keep, change, drop, and for "change" what changes), plus the brand brief questions you couldn't answer from their repo. Ask everything in one message.
2. **After the plan** (step 4): show the plan's summary: new files, existing files you will change and why, anything you'll add to their dependencies. Don't edit any existing file of theirs before they say yes. New files under folders the plan names are fine once approved.
3. **Before anything outside the plan**: a new dependency, a refactor of their code, a change to their config, deleting anything. Ask, with the reason.

Report at the end (step 7) with what changed, what verify found, and what's left.

### 1. Understand the request

Work out the mode, the source (URL, pages, one section), the target project (their repo, or a new one), and what "done" means to them. Read what they wrote twice: "make my landing like stripe.com" is adapt, not rebuild.

### 2. Scan both sides

Run these in parallel when you can (they don't depend on each other):

```bash
node $SKILL/scripts/scan-project.mjs                      # their project → .sitewright/REPO.md
node $SKILL/scripts/capture.mjs <url> [more pages]        # the site → .sitewright/capture
node $SKILL/scripts/capture.mjs <url> --section "text:Pricing"   # section mode
node $SKILL/scripts/mirror.mjs <url>                      # rebuild mode, or when you need original fonts/CSS files
node $SKILL/scripts/inventory.mjs                         # → INVENTORY.md + SECTIONS.md
```

`REPO.md` tells you the project state (empty, starter, existing), the framework and router, styling (Tailwind 3 or 4, CSS modules…), the UI kit, motion and icon libraries, tokens, fonts, path aliases, folders, reusable components and where new code would go.

### 3. The pick list

`SECTIONS.md` has one row per band of each page, with a crop of each. Read `references/design-guide.md` and `references/design-rules.md` first. Fill **Recommend** and **Why** using `references/design-guide.md` (section 2) and say what the design rules change in each kept section, then send the user the list in plain words: section name, your recommendation, the one-line reason. Put the brand questions in the same message. Wait for their answers.

### 4. The plan

Write `ARCHITECTURE.md` at the project root (the one sitewright file to commit). In adapt and section mode it holds:

- **Brand brief** (`references/design-guide.md` section 3) and the **token mapping** (section 4).
- **Design rules** block (`references/design-rules.md` → "Put them in the plan"): fonts, the three or four sizes, icon set, radius, header, hero layouts tried.
- **Sections**: for each kept or changed section, its new name, where it goes (file path in *their* layout), which of their components it reuses, what changes from the original, its motion per screen size, and its data shape.
- **Existing files to change**: path, what changes, why. Keep this list short.
- **New shared pieces**: tokens, a motion helper, a font. Prefer what they already have: their animation library over a new one, their `Button` over a new one.
- **Replaced content**: every logo, image, illustration, video, copy block, testimonial, model or sound from the original, and what replaces it (theirs, or a marked placeholder).
- **Tasks**: the task list for step 5, marking which tasks can run in parallel.
- **Open questions and guesses**, marked.

### 5. Build

- **Shared first**: tokens, fonts, any motion helper, the shell if it changes. Sections depend on them.
- **Then sections, in parallel where your tools allow**: when you can start subagents (Claude Code's Task/Agent tool, or similar), give each one section with a brief that stands alone: the section's evidence paths (crops, `motion/<width>.json`, `section/styles-<width>.json`), the brand brief and token mapping, the target file path, the components to reuse, the full paths of this file, `references/design-guide.md` and `references/design-rules.md` (plus `references/motion.md` or `references/scene.md` when the section moves or has 3D) to read before starting, and "don't edit files outside your section; report back what you changed". Without subagents, do the sections one by one, hardest (most motion) first.
- **Integrate**: you put the sections on the page, wire navigation and anchors, and run their checks after each section.

### 6. Verify at every screen size

Layouts change at breakpoints and motion changes with them: a grid that staggers in on desktop may be a swipe carousel on phones, a sticky panel may stop sticking under 1024px. Capture records motion at one width per layout range in the site's own CSS (`breakpoints.json`, `motion/<width>.json`, `frames/<width>-NN.jpg`). Build each size, then:

```bash
node $SKILL/scripts/verify.mjs                       # static build (new projects, Vite, Next with output: 'export')
node $SKILL/scripts/verify.mjs --url http://localhost:3000 --paths 1=/   # a server you started
```

`verify.mjs` scrolls the app at the same widths, compares what reveals and animates with the capture, and checks sideways scrolling, contrast, tap targets and text alternatives at each size. In their dev server, resize through each width in the table and watch each animation once.

## Fitting their codebase

The goal is code that looks like they wrote it.

- **Their layout wins.** Put files where `REPO.md` → "Where new code would go" says, in their naming style (`HeroSection.tsx` vs `hero-section.tsx`, `components/sections` vs `features/landing`). sitewright's layers (`references/architecture.md`) are for new projects and for projects that already use them.
- **Reuse before adding.** Use their UI kit and components, their icon set, their animation library, their class-merging helper (`cn`), their image component (`next/image`), their path aliases.
- **Their styling system.** Tailwind project: utility classes and theme tokens (Tailwind 4: `@theme` variables; Tailwind 3: `tailwind.config`). CSS modules: one module per section. Plain CSS: their file structure and naming. Don't add a second styling system.
- **Their checks.** Run their lint, typecheck, tests and build. Add a test per interactive section in their test setup if they have one.
- **No surprise dependencies.** A new package (an animation or carousel library) needs a line in the plan and the user's yes.
- **Small diffs to existing files.** Adding a section to a page should be an import and a line, not a rewrite of the page.

### By project state

| State (`REPO.md`) | What to do |
|---|---|
| **empty** | Scaffold with `scaffold.mjs --target <…> --mode <…>`. sitewright's layers. |
| **starter** (untouched create-app) | Ask once: replace it with sitewright's template (same framework) or build into it. Default: build into it when it already has their framework and styling choice. |
| **existing** | Never scaffold. Build into their structure. Copy `features/motion` helpers from `assets/templates/<target>/` only when they have no motion approach of their own and the plan says so. |

### Framework notes

- **Next.js (app router)**: sections are server components unless they animate or handle input; put `'use client'` on the smallest piece that needs it. Images with `next/image`, fonts with `next/font`. For verify, use `--url` with `next start`, or `output: 'export'` builds.
- **Vite + React/Vue/Svelte**: sections under their components folder; motion with their library or the template's `features/motion`.
- **SvelteKit**: sections in `src/lib/…`, pages in `src/routes`. Static adapter for verify, or `--url`.
- **Other frameworks** (Astro, Nuxt, Remix, Angular): there is no template; build into their structure directly with the same evidence and verify with `--url`.

## One section

1. `capture.mjs <url> --section "<selector, text:Heading or band:N>"`. If the first run has no match, read `routes/1/sections.json` and pick a band.
2. Read `routes/1/section/`: `section.html`, `<width>.png`, `styles-<width>.json` (layout per width), and `motion/<width>.json` (motion limited to the section).
3. Ask: keep its design or use theirs (or a mix: their colours and type, its layout and motion). Put the answer in the plan.
4. Build it as one component in their structure, then verify the page it lives on with `--paths`.
