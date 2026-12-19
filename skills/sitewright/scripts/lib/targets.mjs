/**
 * Rebuild targets. Every target shares the same layers (app → screens →
 * modules / features → components/ui) and differs only in where they live
 * and how routes are declared.
 */
export const TARGETS = {
  'react-vite': {
    label: 'React + Vite + React Router',
    template: 'react-vite',
    srcDir: 'src',
    publicDir: 'public',
    stylesDir: 'src/styles',
    buildDir: 'dist',
    spaFallback: true,
    guide: 'references/frameworks/react-vite.md',
    routes: 'src/app/router.tsx (one child route per page, lazy screens)',
    screen: 'src/screens/<name>/<Name>Screen.tsx',
    htmlFile: 'index.html',
  },
  next: {
    label: 'Next.js 16 App Router (static export)',
    template: 'next',
    srcDir: 'src',
    publicDir: 'public',
    stylesDir: 'src/styles',
    buildDir: 'out',
    spaFallback: false,
    guide: 'references/frameworks/next.md',
    routes: 'src/app/<path>/page.tsx (thin files that render a screen)',
    screen: 'src/screens/<name>/<Name>Screen.tsx',
    htmlFile: 'src/app/layout.tsx',
  },
  'vue-vite': {
    label: 'Vue 3 + Vite + Vue Router',
    template: 'vue-vite',
    srcDir: 'src',
    publicDir: 'public',
    stylesDir: 'src/styles',
    buildDir: 'dist',
    spaFallback: true,
    guide: 'references/frameworks/vue-vite.md',
    routes: 'src/app/router.ts (children of RootLayout, lazy screens)',
    screen: 'src/screens/<name>/<Name>Screen.vue',
    htmlFile: 'index.html',
  },
  sveltekit: {
    label: 'SvelteKit 3 + Svelte 5 (prerendered)',
    template: 'sveltekit',
    srcDir: 'src/lib',
    publicDir: 'static',
    stylesDir: 'src/lib/styles',
    buildDir: 'build',
    spaFallback: false,
    guide: 'references/frameworks/sveltekit.md',
    routes: 'src/routes/<path>/+page.svelte (thin files that render a screen)',
    screen: 'src/lib/screens/<name>/<Name>Screen.svelte',
    htmlFile: 'src/app.html',
  },
}

const ALIASES = {
  react: 'react-vite',
  vite: 'react-vite',
  'react-vite': 'react-vite',
  'react-router': 'react-vite',
  next: 'next',
  nextjs: 'next',
  'next.js': 'next',
  vue: 'vue-vite',
  'vue-vite': 'vue-vite',
  svelte: 'sveltekit',
  sveltekit: 'sveltekit',
  'svelte-kit': 'sveltekit',
}

/** Resolve a user-facing target name ("nextjs", "vue", "svelte") to a TARGETS key, or null. */
export function resolveTarget(name = 'react-vite') {
  return ALIASES[String(name).toLowerCase().trim()] ?? null
}

export const TARGET_NAMES = Object.keys(TARGETS)
