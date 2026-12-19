# sitewright showcase page

A one-page site that presents the skill and links to the repo. Plain Vite + TypeScript, no framework.

```bash
cd site
npm install
npm run dev       # http://localhost:5173
npm run build     # static files in site/dist — host on GitHub Pages, Netlify, Vercel, Cloudflare Pages…
```

Brand tokens are a copy of `docs/brand/tokens.css`; logos come from `docs/brand/`.
For GitHub Pages under `/<repo>/`, build with `npx vite build --base=/sitewright/`.
