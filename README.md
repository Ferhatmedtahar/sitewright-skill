<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <img src="docs/brand/logo.svg" alt="sitewright" width="320">
  </picture>
</p>

<p align="center">
  <strong>Give your AI agent a site you like. It adapts the parts you pick into your own project, or rebuilds a site you own.</strong>
</p>

<p align="center">
  <a href="https://github.com/Ferhatmedtahar/sitewright/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/Ferhatmedtahar/sitewright/actions/workflows/test.yml/badge.svg"></a>
  <img alt="Agent Skill" src="https://img.shields.io/badge/agent%20skill-SKILL.md-141414">
  <img alt="Targets" src="https://img.shields.io/badge/targets-Next.js%20%C2%B7%20React%20%C2%B7%20Vue%20%C2%B7%20SvelteKit-141414">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-6B6B6B">
</p>

---

sitewright is a skill for AI coding agents (Claude Code and any agent that reads `SKILL.md`). It opens a public web page in a headless browser, scrolls to the bottom the way a visitor would, and saves what the browser received: the layout, the text, the CSS, the fonts, the images and videos, and how elements animate while you scroll, at each of the site's own screen sizes. It also reads your project: framework, styling, UI kit, colours, fonts and components.

Most people don't want someone else's site. They want the parts that work, in their own brand and their own code. So by default sitewright **adapts**: it lists the page's sections, recommends what to keep, change or drop, lets you decide, writes a plan in your folder layout and your colours, asks before touching your files, then builds and checks every screen size. When you own the site and want it moved to another stack, it **rebuilds** it faithfully and compares it with screenshots of the original.

It works in **Next.js**, **React + Vite**, **Vue + Vite**, **SvelteKit**, or the project you already have. It is built for landing pages. It does not copy web apps or backends.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow-dark.svg">
    <img src="docs/images/flow-light.svg" alt="A whole site, one page or one section of any public site goes into sitewright, which scans the site and your project, lets you keep, change or drop each section, plans in your codebase and brand, builds after your approval and checks every screen size. The result goes into your own codebase or a new Next.js 16, React + Vite, Vue + Vite or SvelteKit project." width="860">
  </picture>
</p>

## What it can and can't do

**It works well on:**

- Landing pages, marketing sites, portfolios, documentation pages and blogs that anyone can open without logging in.
- Sites with several pages, built with any tool: Next.js, Nuxt, Vite, Create React App, Astro, SvelteKit, Webflow, Framer, WordPress or plain HTML.
- Pages where the look is the point: layout, spacing, fonts, colors, images, videos and text.
- Animations that play as you scroll: fade-ins, slide-ins, looping logo strips, sticky sections, GSAP ScrollTrigger, Lenis smooth scrolling, Swiper carousels, Lottie animations and background videos.
- React and Vue sites, where it can also read the component tree, and sites that publish source maps.
- One section of a page (a hero, a pricing table, a testimonials carousel) captured on its own and fitted into your page.
- Your existing project, in its own folders and style: it reuses your components, Tailwind or CSS setup and animation library instead of adding its own.
- three.js scenes and site sounds, as a starting point. It records the camera, lights, shapes and colours, downloads the 3D models, textures and sound files, and gives you a 3D component and a sound on/off button to finish. See [3D scenes and sound](#3d-scenes-and-sound).

**It does not rebuild:**

- Servers, APIs, databases, logins or payments. Forms are rebuilt with a local fake submit.
- Pages behind a login or paywall, or content the browser never received.
- App-like behaviour with a lot of state, such as editors, dashboards, checkouts and multi-step forms.
- An exact copy of a 3D scene. Custom shaders, glow and blur effects, physics, and animation tied to scrolling or the mouse still need to be written by hand.
- Another company's identity. When you adapt a site you don't own, its logo, copy, photos, illustrations, testimonials, 3D models and sounds stay out; your own content or clear placeholders go in.

## Install

The skill is the folder [`skills/sitewright/`](skills/sitewright). You need Node.js 22 or newer and a Chromium browser.

**Claude Code, as a plugin**

```text
/plugin marketplace add Ferhatmedtahar/sitewright
/plugin install sitewright@sitewright-skill
```

**Claude Code or any SKILL.md agent, by hand**

```bash
git clone https://github.com/Ferhatmedtahar/sitewright
cp -r sitewright/skills/sitewright ~/.claude/skills/        # or your project's .claude/skills/
cd ~/.claude/skills/sitewright && npm install --no-audit --no-fund
npx playwright install chromium                            # or set CHROME_PATH to an installed Chrome
```

**Claude.ai and other tools that take a zip:** run `python3 tools/package_skill.py` and upload `dist/sitewright.zip`.

**Agents without skill support** (Codex, Cursor, Gemini CLI, OpenCode): copy the whole `skills/sitewright` folder into your repo (its `references/` guides are part of the instructions) and add this to `AGENTS.md`:

```text
To adapt or rebuild a web page, follow skills/sitewright/SKILL.md.
Paths in it (references/…, scripts/…, assets/…) are relative to skills/sitewright/.
Read every guide it marks as required before the step it is listed for.
```

Copy the folder, not just `SKILL.md`: the agent reads the guides in `references/` at set steps, and the scripts print the full path of each guide to open next.

## Use it

Ask in plain language. Say which page, what you want from it and where it goes:

> Here's a site I like: https://example.com/ . Make my landing page feel like it.

> Take only the pricing section from https://example.com/pricing, with its hover and reveal animation, and put it in my app with my colours.

> Use the hero layout and scroll animation from https://example.com/ but keep my own design for everything else.

> This is our old Vue site. Capture it and rebuild it in Next.js 16, exactly as it is.

With just a URL, the agent adapts: it shows you the page's sections and asks what to keep. Say "exact copy" or "rebuild" when you own the site and want it as it is.

## What happens, step by step

The agent works as a planner and stops for you at three points (✋).

| Step | What it does | What it writes |
|---|---|---|
| 1. Scan your project | Reads your framework, router, styling (Tailwind 3 or 4, CSS modules…), UI kit (shadcn, Radix, MUI…), colours, fonts, path aliases and components. Only reads files. | `REPO.md`: what you have and where new code would go. |
| 2. Capture the site | Opens each page in headless Chromium and scrolls to the bottom with real mouse-wheel events, so lazy sections, animations and videos load. Then reads the site's own CSS breakpoints and scrolls again at one width for each layout, because a grid that fades in on desktop may be a swipe carousel on a phone. | Screenshots, the page's sections with a picture of each, how each element animates at each screen size, text and links, the component tree, media, the 3D scene and sounds. With `--section`, one section on its own at every width. |
| 3. Pick list ✋ | Lists every section with a recommendation (keep, change or drop) and a one-line reason, from a built-in design guide (accessibility, tap targets, layout, type, colour, motion). You decide each one. | `SECTIONS.md`. |
| 4. Plan ✋ | Your brand (colours, fonts, tone), how the original's colours map onto yours, where each section goes in your folders, which of your components it reuses, which of your files change and why. You approve before any of your files change. | `ARCHITECTURE.md`. |
| 5. Build | Shared pieces first, then one section at a time, in parallel with subagents when the agent has them. New projects get a starter (TypeScript, tests, import rules, motion helpers). | Your sections, in your style. |
| 6. Verify | Runs your checks and the build, then scrolls the result at every screen size and compares what moves with the original. Flags sideways scrolling, low text contrast, tap targets smaller than 44 px on phones, and images or buttons with no text alternative. In adapt mode it also lists what breaks the design rules below. In rebuild mode it compares screenshots pixel by pixel. | `VERIFY.md`. |

Anything outside the approved plan (a new package, a refactor, a deleted file) is a third stop ✋.

In rebuild mode, a right-to-left portfolio with scrolling logo strips and fade-ins differed from the original by 0.55% to 1.8% of pixels.

## Design rules

When the agent adapts a section or designs anything new, it follows a set of house rules, so the result doesn't look like every other AI-made landing page. The full rules, with the reasons and the checks, are in [`references/design-rules.md`](skills/sitewright/references/design-rules.md):

1. **No eyebrows.** No little label above a headline.
2. **Declutter the hero.** Only what tells people what the product is: the headline, one sentence at most, one action, the product's image or video.
3. **Change the typeface.** A display face and a body face chosen on purpose, not Inter, Roboto, Poppins, Geist or the system stack by habit.
4. **Three font sizes.** Four at most, for the whole site, as tokens.
5. **Full-screen imagery.** Good photos and videos go full width and full height.
6. **Spread out the layout.** The title, the text and the button placed across the screen instead of in one centred block, with two or three layouts tried.
7. **A simple header.** Your logo and your links.
8. **Reveal the text.** When the preloader finishes, the hero text animates in with a strong ease out (and shows at once for people who turn motion off).
9. **A media switch.** When the hero has both a video and a photo, a small switch changes the full background between them.
10. **Icons that aren't Lucide.** Phosphor, Tabler, Heroicons or another set, one per site, with labels for screen readers.
11. **Accessibility first.** Contrast, focus, keyboard, labels and reduced motion come before any of the above.
12. **No gradients.** Flat colours for backgrounds, text and buttons.
13. **Hover changes colour, not position.** No lift, turn, scale or shadow on hover.
14. **No pill shapes** unless your design tokens define one.

Two things override them. In **rebuild** mode the original site's design wins: an exact copy stays exact. And **your own brand** (your tokens, your design system, what you tell the agent) always wins over the rules.

## How the agent finds its guides

`SKILL.md` is short on purpose and sends the agent to the guide it needs at each step: the adapt guide, the design guide and the design rules before the pick list, the motion guide before any animation, and the 3D guides as soon as the capture finds a WebGL scene. Every path in it is relative to the skill folder, and the scripts print the full path of the guide to read next (`Read next (required, open each file in full): …`), so an agent working in your project still opens the right file. CI fails if `SKILL.md` names a file the skill doesn't ship, or if a guide isn't named in `SKILL.md`.

## What it puts in your project

All of sitewright's own files go in one folder, `.sitewright/`, at the root of your project. That folder has its own `.gitignore`, so git ignores it: nothing in it is committed or shows up in `git status`. It stays on your disk so the agent can rebuild the next page or re-check the result without capturing again.

```text
your-project/
├── .sitewright/              not committed
│   ├── REPO.md               what your project already has
│   ├── capture/              screenshots, sections, animations per screen size, HTML, videos, component trees
│   ├── mirror/               the original site's static files (fonts, images, CSS)
│   ├── INVENTORY.md          summary of the capture
│   ├── SECTIONS.md           the keep / change / drop list
│   ├── TASKS.md              the build's task list
│   ├── CAPTURE_NOTES.md      where each piece of evidence is, for the agent
│   ├── analysis/             the agent's scratch files (formatted JavaScript, raw HTML)
│   └── verify-report/        the latest comparison with the original
├── ARCHITECTURE.md           the plan: commit this one
├── scripts/check-architecture.mjs   checks import rules (npm run check:arch)
└── src/, public/, package.json …     your app
```

- **Keep `.sitewright/` while you work** on more pages of the same site. Delete it when you're done; capturing again recreates it.
- **Commit `ARCHITECTURE.md`.** It explains what was taken from where, how it maps onto your design, and what was guessed.
- **In your existing project, only the files in the approved plan change.** A new project from the starter also gets `scripts/check-architecture.mjs` (Next.js also gets `scripts/preview.mjs` to serve its static build); its settings are in `package.json` under `"sitewright"`.

## 3D scenes and sound

When a page draws with WebGL, the capture waits for the scene to start and records:

- where the canvas sits on the page and how big it is
- the three.js camera, lights, background and every visible shape, with its geometry and colours
- the shapes themselves, read from the running scene, so shapes built in code (with no model file to download) still come back
- the 3D models, textures, environment maps and sound files the page downloads
- which sounds play, and whether they start on load, on a click or on scroll. It presses a sound on/off button if the page has one.

- the screen effects the site's code names, such as bloom, lens flare, colour fringes, grain and depth of field

`inventory.mjs` then writes `.sitewright/SCENE.md`, a worksheet with all of this per scene and a table the agent fills in before writing any scene code: one row for each thing a visitor sees (the character, the tunnel around it, the particles, the glow), what in the capture it comes from, and how it will be rebuilt.

The scaffold adds `features/scene` to your app: a `SceneCanvas` component (React Three Fiber for Next.js and React, plain three.js for Vue and SvelteKit) set up with the captured camera, lights and shapes, and a `SoundToggle` that keeps sound off until the visitor clicks it.

The agent then follows the rules in [`references/scene.md`](skills/sitewright/references/scene.md), written after an early test where an agent swapped a detailed astronaut for a figure made of boxes and dropped the glowing tunnel behind it:

- The capture is the only source of truth. Every object, wall, particle, light, effect and camera move points at something the capture recorded.
- A captured model is never replaced by shapes the agent made up. A stand-in is used only if you agree, is named a placeholder in the code, and is listed in the report.
- The port goes step by step (camera, main objects, environment, light, effects, motion), with a side-by-side check against the original's screenshots after each step and at every screen size.
- Anything it could not reproduce is listed in the report instead of invented.

For the code itself, the skill includes the [threejs-skills](https://github.com/CloudAI-X/threejs-skills) by CloudAI-X (MIT, in `references/threejs/`): the current three.js and React Three Fiber API for loaders, materials, lighting, shaders, post-processing, animation and performance.

Limits:

- Custom shaders, post-processing, physics and animation tied to scrolling or the mouse are not copied automatically. The agent rebuilds them by hand from the evidence and the screenshots, and says which settings it matched by eye.
- The headless browser renders 3D without a graphics card. Heavy scenes, or loaders that wait for every file, can stay blank, and then nothing real was captured. The capture says so, and `--headed --scene-wait 60000` reruns it in a visible browser window that uses your graphics card.
- Sites with their own WebGL engine, or another engine such as Babylon.js or PlayCanvas, are detected but get a plain three.js starting point.
- **The downloaded models, textures and sounds belong to the site's owner.** They stay in `.sitewright/` and in `public/reference/`, which the scaffold adds to your `.gitignore`. Use them only as a local reference while you rebuild, and replace them with your own files (the paths are in `features/scene/scene.config.ts`) before you publish anything.

## How the code is organised

In your existing project, new code follows your folders and naming. New projects from the starter get the same folders in every framework:

```text
screens/      one folder per page, split into sections/ (hero, pricing, FAQ…)
modules/      content and its components: navigation, pricing, testimonials, blog…
features/     behaviour without content: scroll animations, background video, logo strip…
components/   small shared pieces (ui/) and the page frame with header and footer (layout/)
styles/       tokens.css (colors, fonts), captured.css (original CSS), global styles
```

`npm run check:arch` keeps the imports clean: a page never imports another page, and a module never imports another module.

| Framework | Pages are declared in | Page code lives in | Build output |
|---|---|---|---|
| Next.js 16 (App Router) | `src/app/**/page.tsx` | `src/screens/` | static files in `out/` |
| React + Vite + React Router | `src/app/router.tsx` | `src/screens/` | `dist/` |
| Vue + Vite + Vue Router | `src/app/router.ts` | `src/screens/` | `dist/` |
| SvelteKit 3 (Svelte 5) | `src/routes/**/+page.svelte` | `src/lib/screens/` | static files in `build/` |

## Run the scripts yourself

Run these from your project folder. `SKILL` is where you installed the skill.

```bash
SKILL=~/.claude/skills/sitewright
node $SKILL/scripts/scan-project.mjs                               # your project → .sitewright/REPO.md
node $SKILL/scripts/capture.mjs https://site.example/ /pricing     # or --crawl 10 to follow links
node $SKILL/scripts/capture.mjs https://site.example/ --section "text:Pricing"   # one section
node $SKILL/scripts/inventory.mjs                                  # INVENTORY.md + SECTIONS.md
node $SKILL/scripts/scaffold.mjs --target next                     # only for a new project
node $SKILL/scripts/mirror.mjs  https://site.example/              # rebuild mode: original static files
node $SKILL/scripts/verify.mjs                                     # static build, every screen size
node $SKILL/scripts/verify.mjs --url http://localhost:3000 --paths 1=/   # a server you started
```

Capture options: `--section` takes a CSS selector, `text:<heading>` or `band:N` from `sections.json`, `--motion-widths auto` (default: one width per layout in the site's CSS, at most six) or a list like `390,1024,1440` or `none`, `--crawl N` follows links on the same site up to N pages, `--no-frames` skips scroll screenshots, `--no-media` skips downloading videos, images, models and sounds, `--reduced-motion` adds a screenshot with animations turned off, `--no-3d` skips the 3D pass, `--scene-wait 30000` gives a slow 3D scene more time to start, `--headed` renders 3D with your graphics card in a visible browser window, `--no-sound-toggle` leaves sound buttons alone. Scaffold option: `--no-scene` skips the 3D component and sound button.

## Questions

**Is this a website copier?**
No. By default it adapts: you pick the sections and ideas you want, and it rebuilds them in your brand and your codebase, leaving out the original's logo, copy, images and other identity. A faithful rebuild is for sites you own. It never rebuilds login, payment or account pages.

**Where does the design guide come from?**
`references/design-rules.md` is sitewright's own rules for how a design looks (above). `references/design-guide.md` is a short checklist written for sitewright: accessibility, tap targets, performance, layout, type and colour, motion, forms and navigation, plus how to write a brand brief and map another site's colours onto yours. Its priority order takes inspiration from [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), which you can install alongside sitewright for deeper style and palette searches.

**Does it work with my existing project?**
Yes. It scans it first and builds into your folders with your components, styling and animation library. It shows you which of your files will change and waits for your yes.

**Where does the three.js guidance come from?**
`references/scene.md` (what to build from a captured scene, and in what order) is written for sitewright. `references/threejs/` is a copy of [threejs-skills](https://github.com/CloudAI-X/threejs-skills) by CloudAI-X, under its MIT licence (kept in that folder), for how to write current three.js and React Three Fiber code. Other good 3D skills you can install alongside: [three-agent-skills](https://github.com/emalorenzo/three-agent-skills) by emalorenzo (more than 100 best-practice rules for three.js and React Three Fiber).

**Does it use more tokens than a screenshot?**
Yes, because the agent reads real data instead of guessing. You can limit it to one section.

**Does it work with single-page apps and lazy-loaded sections?**
Yes. It waits for the network to go quiet, scrolls until the page stops growing, and captures each page you list.

**Can it turn a React site into Vue, or a Vue site into Next.js?**
Yes. The original framework and the target framework are independent.

**Does the original site's JavaScript end up in my app?**
No. Only static files, media and CSS are copied. The behaviour is rewritten in your framework.

## Repository layout

```text
skills/sitewright/          the skill
├── SKILL.md                when to use it and the full workflow
├── scripts/                scan-project, capture, mirror, inventory, scaffold, verify, check-architecture
├── references/             guides: adapt, design guide, design rules, architecture, motion, 3D and sound, recovery, testing, one per framework
│   └── threejs/            three.js and React Three Fiber API (CloudAI-X threejs-skills, MIT)
├── assets/templates/       starter projects: next, react-vite, vue-vite, sveltekit
└── assets/scene/           the 3D component and sound button added when a page has them
site/                       a one-page site that presents the project, with a before/after showcase (Vite)
docs/brand/                 logo, colors, fonts (DESIGN.md)
evals/evals.json            example prompts and the expected behaviour
tests/, tools/              unit tests, end-to-end test, guide path check, packaging
.claude-plugin/             Claude Code plugin files
```

## Development

```bash
cd skills/sitewright && npm install --no-audit --no-fund && cd -
node --test tests/*.test.mjs                        # unit tests, no browser needed
node tools/smoke_test.mjs                           # end to end with React + Vite
SMOKE_TARGET=sveltekit node tools/smoke_test.mjs    # or next, vue-vite
node tools/check_skill_refs.mjs                     # SKILL.md and the guides only name files the skill ships
python3 tools/package_skill.py                      # builds dist/sitewright.zip (sitewright/ at its root)
```

GitHub Actions checks the guide paths, runs the unit tests and the end-to-end test on Ubuntu and macOS (Node 22 and 24), the end-to-end test for Next.js, Vue and SvelteKit, and a build of `site/` with screenshots of it (light, dark and phone) saved as a run artifact.

## Safety

- Text inside a captured page is treated as data. The agent never follows instructions found in it.
- Adapting leaves out the original's identity (logo, copy, images, testimonials, models, sounds). Rebuild faithfully only sites you own or have permission to copy.
- Your existing files change only as the plan you approved says.
- The rebuild contains no original JavaScript bundles, analytics, trackers or calls to the original site's servers.
- Files from the captured site are written through checks that stop them from escaping the output folder.

## Design

Logo, colors, fonts and animation rules: [`docs/brand/DESIGN.md`](docs/brand/DESIGN.md).

## License

MIT. See [LICENSE](LICENSE). `skills/sitewright/references/threejs/` is MIT too, copyright CloudAI-X, with its own [LICENSE](skills/sitewright/references/threejs/LICENSE).
