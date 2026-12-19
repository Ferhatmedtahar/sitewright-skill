import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { extractCssInfo, mergeCssInfo, stripComments, tokensCss } from '../skills/sitewright/scripts/lib/css.mjs'
import { routeSlug, safeJoin, safePath } from '../skills/sitewright/scripts/lib/fs-safe.mjs'
import { classify, lintImports, lintProject, resolveSpecifier } from '../skills/sitewright/scripts/lib/arch.mjs'

describe('css extraction', () => {
  it('strips comments without touching strings that look like comments', () => {
    assert.equal(stripComments('a{/* x */color:red}'), 'a{color:red}')
    assert.equal(stripComments('/* only */'), '')
  })

  it('extracts :root variables, font faces, files, media queries and keyframes', () => {
    const css = `
      /* :root { --fake: 1; } */
      :root{--color-primary:#0af;--font-body:'Inter',sans-serif;--space:4px}
      .other{--not-a-token:1}
      @font-face{font-family:'X';src:url("/fonts/x.woff2") format("woff2"),url('/fonts/x.ttf') format("truetype");font-weight:400}
      @font-face{font-family:Y;src:url(data:font/woff2;base64,AAAA)}
      @media (max-width: 768px){.a{color:red}}
      @media (min-width: 1200px) and (max-width: 1400px){.b{color:blue}}
      @keyframes fadeUp{to{opacity:1}}
      @-webkit-keyframes spin{to{transform:rotate(360deg)}}
      .a{animation:fadeUp .3s ease-in-out 1s both, spin 2s linear infinite}
      .b{animation-name:slide;animation-duration:.2s}
    `
    const info = extractCssInfo(css)
    assert.deepEqual(
      Object.fromEntries(info.variables.map((v) => [v.name, v.value])),
      { '--color-primary': '#0af', '--font-body': "'Inter',sans-serif", '--space': '4px' },
    )
    assert.equal(info.fontFaces.length, 2)
    assert.deepEqual(info.fontFiles, ['/fonts/x.woff2', '/fonts/x.ttf'])
    assert.deepEqual(info.keyframes.sort(), ['fadeUp', 'spin'])
    assert.deepEqual(info.animations.sort(), ['fadeUp', 'slide', 'spin'])
    assert.deepEqual(info.media, ['(max-width: 768px)', '(min-width: 1200px) and (max-width: 1400px)'])
  })

  it('collects variables from consecutive :root and html[data-theme] blocks', () => {
    const info = extractCssInfo(':root{--a:1}html[data-theme="dark"]{--b:2}html{--c:3}')
    assert.deepEqual(Object.fromEntries(info.variables.map((v) => [v.name, v.value])), {
      '--a': '1',
      '--b': '2',
      '--c': '3',
    })
  })

  it('collects Tailwind v4 theme variables from :root,:host inside @layer theme', () => {
    const css = '@layer theme{:root,:host{--color-primary:0 0 0;--animate-entrance:slide-up-fade 2.2s ease forwards}}@layer base{html{color:black}}'
    const info = extractCssInfo(css)
    assert.deepEqual(Object.fromEntries(info.variables.map((v) => [v.name, v.value])), {
      '--color-primary': '0 0 0',
      '--animate-entrance': 'slide-up-fade 2.2s ease forwards',
    })
  })

  it('builds tokens.css with the source label, variables and font faces', () => {
    const info = extractCssInfo(':root{--a:1}@font-face{font-family:X;src:url(/x.woff2)}')
    const out = tokensCss(info, '`assets/app.css`')
    assert.match(out, /Design tokens extracted from `assets\/app\.css`/)
    assert.match(out, /:root \{\n  --a: 1;\n\}/)
    assert.match(out, /@font-face\{font-family:X;src:url\(\/x\.woff2\)\}/)
  })

  it('merges multiple stylesheets with later variables winning', () => {
    const a = extractCssInfo(':root{--a:1;--b:2}.x{animation:one 1s}')
    const b = extractCssInfo(':root{--b:3;--c:4}.y{animation:two 1s}')
    const merged = mergeCssInfo([a, b])
    assert.deepEqual(Object.fromEntries(merged.variables.map((v) => [v.name, v.value])), {
      '--a': '1',
      '--b': '3',
      '--c': '4',
    })
    assert.deepEqual(merged.animations.sort(), ['one', 'two'])
  })
})

describe('safe paths', () => {
  it('keeps joins inside the root and blocks traversal', () => {
    const root = path.resolve('/tmp/sitewright-root')
    assert.equal(safeJoin(root, 'assets/app.css'), path.join(root, 'assets/app.css'))
    assert.equal(safeJoin(root, '../evil.txt'), null)
    assert.equal(safeJoin(root, 'a/../../evil.txt'), null)
    // Absolute-looking remote paths are treated as relative to the root.
    assert.equal(safeJoin(root, '/etc/passwd'), path.join(root, 'etc/passwd'))
  })

  it('sanitizes remote paths and source map names', () => {
    assert.equal(safePath('webpack:///./src/App.tsx'), 'src/App.tsx')
    assert.equal(safePath('../../etc/passwd'), 'etc/passwd')
    assert.equal(safePath('src/hello world.tsx'), 'src/hello_world.tsx')
    assert.equal(safePath('node_modules/pkg/index.js'), 'node_modules/pkg/index.js')
    assert.equal(safePath('https://cdn.example.com/a/b.png?x=1'), 'cdn.example.com/a/b.png_x_1')
  })

  it('turns URLs into predictable route slugs', () => {
    assert.equal(routeSlug('https://site.test/'), 'root')
    assert.equal(routeSlug('https://site.test/about/'), 'about')
    assert.equal(routeSlug('https://site.test/project/1'), 'project_1')
  })
})

describe('architecture lint', () => {
  it('classifies paths into layers and owners', () => {
    assert.deepEqual(classify('screens/home/sections/Hero/HeroSection.tsx'), {
      layer: 'screens',
      owner: 'home',
      path: 'screens/home/sections/Hero/HeroSection.tsx',
    })
    assert.equal(classify('modules/projects/components/Card/Card.tsx').owner, 'projects')
    assert.equal(classify('components/ui/Button/Button.tsx').layer, 'ui')
    assert.equal(classify('components/layout/RootLayout/RootLayout.tsx').layer, 'layout')
    assert.equal(classify('hooks/useThing.ts').layer, 'hooks')
    assert.equal(classify('test/render.tsx').layer, 'test')
  })

  it('resolves alias and relative specifiers', () => {
    assert.equal(resolveSpecifier('screens/home/HomeScreen.tsx', '@/modules/projects'), 'modules/projects')
    assert.equal(resolveSpecifier('modules/projects/components/X/X.tsx', '../../data'), 'modules/projects/data')
    assert.equal(resolveSpecifier('screens/home/HomeScreen.tsx', 'react'), null)
  })

  it('accepts a clean screen -> module barrel -> ui import graph', () => {
    assert.deepEqual(lintImports('screens/home/HomeScreen.tsx', `import { Button } from '@/components/ui/Button'\nimport { projects } from '@/modules/projects'\nimport type { Project } from '@/modules/projects'`), [])
    assert.deepEqual(lintImports('modules/projects/components/ProjectCard/ProjectCard.tsx', `import { cn } from '@/lib/cn'\nimport type { Project } from '../../types'`), [])
  })

  it('rejects screens importing other screens', () => {
    const v = lintImports('screens/home/HomeScreen.tsx', `import { AboutScreen } from '../about/AboutScreen'`)
    assert.equal(v.length, 1)
    assert.match(v[0].reason, /screen "home" must not import screen "about"/)
  })

  it('rejects deep imports into another module but allows a module to use its own files', () => {
    const deep = lintImports('screens/home/HomeScreen.tsx', `import { ProjectCard } from '@/modules/projects/components/ProjectCard'`)
    assert.equal(deep.length, 1)
    assert.match(deep[0].reason, /through its barrel @\/modules\/projects/)

    const own = lintImports('modules/projects/index.ts', `export { ProjectCard } from './components/ProjectCard'`)
    assert.deepEqual(own, [])

    const cross = lintImports('modules/projects/data.ts', `import { navItems } from '@/modules/navigation'`)
    assert.equal(cross.length, 1)
    assert.match(cross[0].reason, /module "projects" must not import module "navigation"/)
  })

  it('rejects upward imports from ui, hooks, lib and types', () => {
    assert.equal(lintImports('components/ui/Button/Button.tsx', `import { projects } from '@/modules/projects'`).length, 1)
    assert.equal(lintImports('components/ui/Button/Button.tsx', `import { RootLayout } from '@/components/layout/RootLayout'`).length, 1)
    assert.equal(lintImports('components/layout/RootLayout/RootLayout.tsx', `import { HomeScreen } from '@/screens/home'`).length, 1)
    assert.equal(lintImports('hooks/useX.ts', `import { projects } from '@/modules/projects'`).length, 1)
    assert.equal(lintImports('lib/cn.ts', `import { useX } from '@/hooks/useX'`).length, 1)
    assert.equal(lintImports('types/index.ts', `import { cn } from '@/lib/cn'`).length, 1)
  })

  it('allows test files to import test helpers, but not production files', () => {
    assert.deepEqual(lintImports('screens/home/HomeScreen.test.tsx', `import { renderWithRouter } from '@/test/render'`), [])
    const bad = lintImports('screens/home/HomeScreen.tsx', `import { renderWithRouter } from '@/test/render'`)
    assert.equal(bad.length, 1)
    assert.match(bad[0].reason, /screens must not import test/)
  })

  it('lints a whole src tree and skips declaration files', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'sitewright-arch-'))
    const src = path.join(root, 'src')
    await mkdir(path.join(src, 'screens/home'), { recursive: true })
    await mkdir(path.join(src, 'modules/projects'), { recursive: true })
    await mkdir(path.join(src, 'test'), { recursive: true })
    await writeFile(path.join(src, 'vite-env.d.ts'), `import type { X } from '@/screens/home'`)
    await writeFile(path.join(src, 'screens/home/HomeScreen.tsx'), `import { projects } from '@/modules/projects'`)
    await writeFile(path.join(src, 'modules/projects/data.ts'), `export const projects: string[] = []`)
    await writeFile(path.join(src, 'test/render.tsx'), `export const x = 1`)
    assert.deepEqual(lintProject(src), [])
    await writeFile(path.join(src, 'screens/home/HomeScreen.tsx'), `import { projects } from '@/modules/projects/data'`)
    const v = lintProject(src)
    assert.equal(v.length, 1)
    assert.equal(v[0].file, 'screens/home/HomeScreen.tsx')
  })
})

describe('architecture lint across targets', () => {
  it('treats features as a layer with barrels and no domain imports', () => {
    assert.equal(classify('features/motion/Reveal.tsx').layer, 'features')
    assert.equal(classify('features/motion/Reveal.tsx').owner, 'motion')
    assert.deepEqual(lintImports('screens/home/sections/Hero/Hero.tsx', `import { Reveal } from '@/features/motion'`), [])
    assert.deepEqual(lintImports('modules/product/components/Card.tsx', `import { Reveal } from '@/features/motion'`), [])
    assert.equal(lintImports('screens/home/HomeScreen.tsx', `import { Reveal } from '@/features/motion/Reveal'`).length, 1)
    assert.match(lintImports('features/motion/Reveal.tsx', `import { features } from '@/modules/product'`)[0].reason, /features must not import modules/)
    assert.match(lintImports('features/marquee/Marquee.tsx', `import { Reveal } from '@/features/motion'`)[0].reason, /feature "marquee" must not import feature "motion"/)
    assert.equal(lintImports('components/ui/Button/Button.tsx', `import { Reveal } from '@/features/motion'`).length, 1)
  })

  it('understands Vue composables and SFC imports', () => {
    assert.equal(classify('composables/useScroll.ts').layer, 'hooks')
    assert.deepEqual(lintImports('screens/home/HomeScreen.vue', `<script setup lang="ts">\nimport { HeroSection } from './sections/HeroSection'\nimport { Reveal } from '@/features/motion'\n</script>`), [])
    assert.equal(lintImports('modules/nav/components/Menu.vue', `<script setup>\nimport X from '@/modules/pricing/components/Table.vue'\n</script>`).length, 1)
  })

  it('understands SvelteKit #lib imports with explicit extensions', () => {
    assert.equal(classify('utils/cn.ts').layer, 'lib')
    assert.equal(resolveSpecifier('screens/home/HomeScreen.svelte', '#lib/modules/nav/index.js'), 'modules/nav/index')
    assert.deepEqual(lintImports('screens/home/sections/Hero/Hero.svelte', `<script lang="ts">\nimport { reveal } from '#lib/features/motion/index.js'\nimport { cn } from '#lib/utils/cn.js'\n</script>`), [])
    assert.equal(lintImports('screens/home/HomeScreen.svelte', `import Card from '#lib/modules/nav/components/Card.svelte'`).length, 1)
    // Route files are the app layer: anything goes, but modules still go through barrels.
    assert.deepEqual(lintImports('routes/+page.svelte', `import { HomeScreen } from '#lib/screens/home/index.js'`, null, { forceLayer: 'app' }), [])
    assert.equal(lintImports('routes/+page.svelte', `import Card from '#lib/modules/nav/components/Card.svelte'`, null, { forceLayer: 'app' }).length, 1)
  })

  it('ignores stylesheet and asset imports', () => {
    assert.deepEqual(lintImports('main.tsx', `import '@/features/motion/motion.css'`), [])
    assert.deepEqual(lintImports('components/ui/Logo/Logo.tsx', `import logo from '@/modules/brand/logo.svg'`), [])
  })
})
