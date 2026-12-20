# sitewright site

The one-page site that presents the skill. Plain Vite + TypeScript, no framework. Design system: [`docs/brand/DESIGN.md`](../docs/brand/DESIGN.md).

```bash
cd site
npm install
npm run dev       # http://localhost:5173
npm run build     # static files in site/dist — host on GitHub Pages, Netlify, Vercel, Cloudflare Pages…
npm run shots     # screenshots of dist/ in light, dark and phone sizes, into site/.shots/
```

Technology icons in the logo strip come from [Simple Icons](https://simpleicons.org) (CC0); each logo belongs to its owner. The Codex and Antigravity icons in the "works with" section come from [Lobe Icons](https://github.com/lobehub/lobe-icons) (MIT License).

`src/tokens.css` is a copy of `docs/brand/tokens.css`. For GitHub Pages under `/<repo>/`, build with `npx vite build --base=/sitewright/`.

## Showcase

The showcase puts the original page on top and the rebuild below, scrolling together, with a pixel-diff view and the run's numbers. It has four slots, empty until you fill them from real runs:

```bash
cd site
npm run showcase:add -- ~/code/my-site/.sitewright --slot 1 \
  --title "My portfolio" --url https://my-site.example \
  --tokens 182000 --minutes 34
```

- The folder is the rebuilt app's `.sitewright/` workspace (or any folder with `capture/` and `verify-report/`). Run `verify.mjs` first.
- It copies the original capture, the rebuild screenshot and the pixel diff for each width into `public/showcase/example-N/`, and writes the numbers into `src/showcase.json`.
- Pixel match, height difference and checks come from `verify-report/verify.json`. Nothing is rounded up.
- `--tokens`, `--minutes` and `--model` are optional. Take them from your agent session (for example `/cost` in Claude Code). Without them the site says "not reported".
- `--target next|react-vite|vue-vite|sveltekit` names the framework if it can't be read from the app's `package.json`. `--route 2` picks another page of the run.
- `--slot 2 --clear` empties a slot again.

Only show pages you own or have permission to show. Full-page screenshots can be a few MB each; that's fine for a showcase, but you can crop them before committing.
