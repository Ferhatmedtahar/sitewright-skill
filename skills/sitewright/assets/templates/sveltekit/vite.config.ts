import adapter from '@sveltejs/adapter-static'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vitest/config'

// SvelteKit 3: options that used to live in svelte.config.js are passed to the plugin.
export default defineConfig({
  plugins: [
    sveltekit({
      compilerOptions: {
        runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true),
      },
      // Landing pages are static: prerender every route to build/ (see src/routes/+layout.ts).
      adapter: adapter({ pages: 'build', assets: 'build', fallback: undefined, strict: true }),
    }),
  ],
  // Component tests need Svelte's browser build.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/lib/test/setup.ts'],
    include: ['src/**/*.test.ts'],
  },
})
