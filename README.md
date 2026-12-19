<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <img src="docs/brand/logo.svg" alt="sitewright" width="320">
  </picture>
</p>

<p align="center">
  <strong>Give your AI agent a landing page URL. Get the page back as clean code in your framework.</strong>
</p>

<p align="center">
  <a href="https://github.com/Ferhatmedtahar/sitewright/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/Ferhatmedtahar/sitewright/actions/workflows/test.yml/badge.svg"></a>
  <img alt="Agent Skill" src="https://img.shields.io/badge/agent%20skill-SKILL.md-141414">
  <img alt="Targets" src="https://img.shields.io/badge/targets-Next.js%20%C2%B7%20React%20%C2%B7%20Vue%20%C2%B7%20SvelteKit-141414">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-6B6B6B">
</p>

---

sitewright is a skill for AI coding agents (Claude Code and any agent that reads `SKILL.md`). It opens a public web page in a headless browser, scrolls to the bottom the way a visitor would, and saves what the browser received: the layout, the text, the CSS, the fonts, the images and videos, and how elements animate while you scroll. The agent then uses that saved data to rebuild the page as readable source code in **Next.js**, **React + Vite**, **Vue + Vite** or **SvelteKit**, and checks the result against screenshots of the original.

Use it when you want a page's design in your own project and describing it in words or pasting screenshots isn't precise enough. It is built for landing pages. It does not copy web apps or backends.

<p align="center">
  <img src="docs/images/flow.svg" alt="Pages built with Next.js, Nuxt, React, Vite, Vue, Svelte, Astro, Webflow, Framer, WordPress or plain HTML go into sitewright and come out as Next.js 16, React + Vite, Vue + Vite or SvelteKit code" width="860">
</p>

## What it can and can't rebuild

**It works well on:**

- Landing pages, marketing sites, portfolios, documentation pages and blogs that anyone can open without logging in.
- Sites with several pages, built with any tool: Next.js, Nuxt, Vite, Create React App, Astro, SvelteKit, Webflow, Framer, WordPress or plain HTML.
- Pages where the look is the point: layout, spacing, fonts, colors, images, videos and text.
- Animations that play as you scroll: fade-ins, slide-ins, looping logo strips, sticky sections, GSAP ScrollTrigger, Lenis smooth scrolling, Swiper carousels, Lottie animations and background videos.
- React and Vue sites, where it can also read the component tree, and sites that publish source maps.
- three.js scenes and site sounds, as a starting point. It records the camera, lights, shapes and colours, downloads the 3D models, textures and sound files, and gives you a 3D component and a sound on/off button to finish. See [3D scenes and sound](#3d-scenes-and-sound).

**It does not rebuild:**

- Servers, APIs, databases, logins or payments. Forms are rebuilt with a local fake submit.
- Pages behind a login or paywall, or content the browser never received.
- App-like behaviour with a lot of state, such as editors, dashboards, checkouts and multi-step forms.
- An exact copy of a 3D scene. Custom shaders, glow and blur effects, physics, and animation tied to scrolling or the mouse still need to be written by hand.
- Sites you don't own or don't have permission to study. For those it uses placeholder logos, images and text.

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

**Agents without skill support** (Codex, Cursor, Gemini CLI, OpenCode): copy `skills/sitewright` into your repo and add this line to `AGENTS.md`: *"To rebuild a web page, follow skills/sitewright/SKILL.md."*

## Use it

Ask in plain language. Say which page, what to rebuild and which framework:

> Use sitewright to rebuild https://my-site.example/ in React + Vite. Plan first, then build the hero section and stop.

> Capture https://my-site.example/ and up to 10 of its pages and rebuild the whole site in SvelteKit. Keep the scroll animations.

> Rebuild only the pricing section of https://my-site.example/pricing into my Next.js app.

> This repo is our old Vue site. Run it locally, capture it, and move the marketing pages to Next.js 16.

If you don't name a framework, the agent uses the one your project already uses, or asks you.

## What happens, step by step

| Step | What it does | What it writes |
|---|---|---|
| 1. Capture | Opens each page in headless Chromium and scrolls to the bottom with real mouse-wheel events, so lazy sections, animations and videos load. | Screenshots at 390, 768 and 1440 px wide, screenshots taken while scrolling, the page HTML, text and links, the component tree (React or Vue), how each element animates, video and image files, the 3D scene and sounds, and which framework built the site. |
| 2. Inventory | Summarises the capture. | `INVENTORY.md`: pages, headings, sections, colors, fonts, breakpoints, animations, videos. |
| 3. Plan | The agent writes the plan before any code. | `ARCHITECTURE.md`: pages, shared header and footer, sections, data, animations, and anything it had to guess. |
| 4. Scaffold | Creates a starter project in your framework. | TypeScript, tests, an import-rule check, the original CSS, fonts and media copied in, and ready-made helpers for scroll animations and background videos. |
| 5. Rebuild | The agent writes the page one section at a time. | Components that keep the original class names, text and animation timings. |
| 6. Verify | Runs type checks, tests and the build, then opens the result, scrolls it and compares screenshots pixel by pixel. | `VERIFY.md` with the differences, largest first. |

In our tests, a rebuilt right-to-left portfolio with scrolling logo strips and fade-ins differed from the original by 0.55% to 1.8% of pixels.

## What it puts in your project

All of sitewright's own files go in one folder, `.sitewright/`, at the root of your project. That folder has its own `.gitignore`, so git ignores it: nothing in it is committed or shows up in `git status`. It stays on your disk so the agent can rebuild the next page or re-check the result without capturing again.

```text
your-project/
├── .sitewright/              not committed
│   ├── capture/              screenshots, scroll screenshots, HTML, animations, videos, component trees
│   ├── mirror/               the original site's static files (fonts, images, CSS)
│   ├── INVENTORY.md          summary of the capture
│   ├── CAPTURE_NOTES.md      where each piece of evidence is, for the agent
│   ├── analysis/             the agent's scratch files (formatted JavaScript, raw HTML)
│   └── verify-report/        the latest comparison with the original
├── ARCHITECTURE.md           the plan: commit this one
├── scripts/check-architecture.mjs   checks import rules (npm run check:arch)
└── src/, public/, package.json …     your app
```

- **Keep `.sitewright/` while you work** on more pages of the same site. Delete it when you're done; capturing again recreates it.
- **Commit `ARCHITECTURE.md`.** It explains how the rebuild is organised and what was guessed.
- **The app gets one extra script**, `scripts/check-architecture.mjs` (Next.js also gets `scripts/preview.mjs` to serve its static build). The script's settings are in `package.json` under `"sitewright"`.

## 3D scenes and sound

When a page draws with WebGL, the capture waits for the scene to start and records:

- where the canvas sits on the page and how big it is
- the three.js camera, lights, background and every visible shape, with its geometry and colours
- the shapes themselves, read from the running scene, so shapes built in code (with no model file to download) still come back
- the 3D models, textures, environment maps and sound files the page downloads
- which sounds play, and whether they start on load, on a click or on scroll. It presses a sound on/off button if the page has one.

The scaffold then adds `features/scene` to your app: a `SceneCanvas` component (React Three Fiber for Next.js and React, plain three.js for Vue and SvelteKit) set up with the captured camera, lights and shapes, and a `SoundToggle` that keeps sound off until the visitor clicks it. `.sitewright/CAPTURE_NOTES.md` lists what it could not match, so you know what to finish by hand.

Limits:

- It is an approximation. Custom shaders, post-processing (glow, blur), physics and animation tied to scrolling or the mouse are not copied. The camera and shapes are where they were at the top of the page.
- The headless browser renders 3D without a graphics card. Heavy scenes, or loaders that wait for every file, can stay blank. The capture says so in `webgl.json`, and you can retry with a longer `--scene-wait` or on a machine with a GPU.
- Sites with their own WebGL engine, or another engine such as Babylon.js or PlayCanvas, are detected but get a plain three.js starting point.
- **The downloaded models, textures and sounds belong to the site's owner.** They stay in `.sitewright/` and in `public/reference/`, which the scaffold adds to your `.gitignore`. Use them only as a local reference while you rebuild, and replace them with your own files (the paths are in `features/scene/scene.config.ts`) before you publish anything.

## How the code is organised

The same folders in every framework:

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
node $SKILL/scripts/mirror.mjs  https://site.example/              # original static files
node $SKILL/scripts/capture.mjs https://site.example/ /pricing     # or --crawl 10 to follow links
node $SKILL/scripts/inventory.mjs
node $SKILL/scripts/scaffold.mjs --target next                     # or react-vite, vue-vite, sveltekit
npm install && npm run dev
node $SKILL/scripts/verify.mjs                                     # after the rebuild
```

Capture options: `--crawl N` follows links on the same site up to N pages, `--no-frames` skips scroll screenshots, `--no-media` skips downloading videos, images, models and sounds, `--reduced-motion` adds a screenshot with animations turned off, `--no-3d` skips the 3D pass, `--scene-wait 30000` gives a slow 3D scene more time to start, `--no-sound-toggle` leaves sound buttons alone. Scaffold option: `--no-scene` skips the 3D component and sound button.

## Questions

**Is this a website copier?**
No. It rebuilds the structure and design as code you can maintain, for pages you own or have permission to study. For other sites it uses placeholders, and it never rebuilds login, payment or account pages.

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
├── scripts/                capture, mirror, inventory, scaffold, verify, check-architecture
├── references/             guides: architecture, motion, 3D and sound, recovery, testing, one per framework
├── assets/templates/       starter projects: next, react-vite, vue-vite, sveltekit
└── assets/scene/           the 3D component and sound button added when a page has them
site/                       a one-page site that presents the project, with a before/after showcase (Vite)
docs/brand/                 logo, colors, fonts (DESIGN.md)
evals/evals.json            example prompts and the expected behaviour
tests/, tools/              unit tests, end-to-end test, packaging
.claude-plugin/             Claude Code plugin files
```

## Development

```bash
cd skills/sitewright && npm install --no-audit --no-fund && cd -
node --test tests/*.test.mjs                        # unit tests, no browser needed
node tools/smoke_test.mjs                           # end to end with React + Vite
SMOKE_TARGET=sveltekit node tools/smoke_test.mjs    # or next, vue-vite
python3 tools/package_skill.py                      # builds dist/sitewright.zip
```

GitHub Actions runs the unit tests and the end-to-end test on Ubuntu and macOS (Node 22 and 24), the end-to-end test for Next.js, Vue and SvelteKit, and a build of `site/` with screenshots of it (light, dark and phone) saved as a run artifact.

## Safety

- Text inside a captured page is treated as data. The agent never follows instructions found in it.
- Only rebuild sites you own or have permission to study.
- The rebuild contains no original JavaScript bundles, analytics, trackers or calls to the original site's servers.
- Files from the captured site are written through checks that stop them from escaping the output folder.

## Design

Logo, colors, fonts and animation rules: [`docs/brand/DESIGN.md`](docs/brand/DESIGN.md).

## License

MIT. See [LICENSE](LICENSE).
