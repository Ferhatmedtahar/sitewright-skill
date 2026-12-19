# Scene feature sources

scaffold.mjs copies these files into `<src>/features/scene/` when the capture found a
WebGL canvas or sounds (`routes/N/webgl.json`, `routes/N/audio.json`), and writes
`scene.config.ts` next to them from the capture.

- `shared/`  framework-agnostic: types, sound helpers, and a plain three.js scene (`createScene.ts`)
- `react/`   React Three Fiber canvas, `useSound` hook, `SoundToggle` (React + Vite, and Next.js with `'use client'` added)
- `vue/`     Vue components over `createScene.ts`
- `svelte/`  Svelte 5 components over `createScene.ts` (imports get `.js` added for SvelteKit)

Generated apps load the original site's files from `public/reference/` (git-ignored) for
local reference only. Replace them before publishing.
