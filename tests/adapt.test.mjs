import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const lib = (name) => import(path.join(root, 'skills/sitewright/scripts/lib', name))

describe('breakpoints', async () => {
  const bp = await lib('breakpoints.mjs')

  it('reads @media preludes from CSS text, nested ones included', () => {
    const css = '.a{}@media (min-width:768px){.b{}}@supports (display:grid){@media screen and (max-width: 47.99em){.c{}}}@media print{.d{}}'
    assert.deepEqual(bp.mediaConditionsFromCss(css), ['(min-width:768px)', 'screen and (max-width: 47.99em)', 'print'])
  })

  it('turns min, max and range conditions into change points', () => {
    assert.deepEqual(bp.breakpointsFrom(['(min-width: 768px)', '(max-width: 1023px)', '(min-width: 80em)', 'print and (min-width: 2000px)']), [768, 1024, 1280])
    assert.deepEqual(bp.breakpointsFrom(['(width >= 640px)', '(width > 900px)', '(width < 1200px)', '(width <= 1500px)', '(400px <= width)']), [400, 640, 901, 1200, 1501])
    assert.deepEqual(bp.breakpointsFrom(['(min-device-width: 500px)', '(min-height: 600px)']), [])
  })

  it('picks one width per layout range, preferring common device widths', () => {
    const conds = ['(max-width: 767px)', '(min-width: 768px) and (max-width: 1023px)', '(min-width: 1024px)', '(min-width: 1280px)']
    assert.deepEqual(bp.pickWidths(conds, { include: [1440] }), [390, 768, 1024, 1440])
  })

  it('falls back to phone, tablet and desktop when the CSS has no breakpoints', () => {
    assert.deepEqual(bp.pickWidths([]), [390, 768, 1440])
  })

  it('caps the number of widths and keeps the forced ones', () => {
    const many = [480, 600, 700, 768, 900, 1024, 1100, 1280, 1440, 1600].map((w) => `(min-width: ${w}px)`)
    const picked = bp.pickWidths(many, { limit: 6, include: [1440] })
    assert.ok(picked.length <= 6, `got ${picked}`)
    assert.ok(picked.includes(1440) && picked.includes(390) && picked.includes(768))
  })

  it('parses the --motion-widths option', () => {
    assert.equal(bp.parseWidthsOption('auto'), 'auto')
    assert.equal(bp.parseWidthsOption(undefined), 'auto')
    assert.deepEqual(bp.parseWidthsOption('none'), [])
    assert.deepEqual(bp.parseWidthsOption('1440, 390,768,390,50'), [390, 768, 1440])
  })
})

describe('sections', async () => {
  const s = await lib('sections.mjs')

  it('parses --section queries', () => {
    assert.deepEqual(s.parseSectionQuery('#pricing'), { type: 'selector', value: '#pricing' })
    assert.deepEqual(s.parseSectionQuery('main > section:nth-of-type(3)'), { type: 'selector', value: 'main > section:nth-of-type(3)' })
    assert.deepEqual(s.parseSectionQuery('section.features'), { type: 'selector', value: 'section.features' })
    assert.deepEqual(s.parseSectionQuery('footer'), { type: 'selector', value: 'footer' })
    assert.deepEqual(s.parseSectionQuery('text:Pricing'), { type: 'text', value: 'Pricing' })
    assert.deepEqual(s.parseSectionQuery('Our work'), { type: 'text', value: 'Our work' })
    assert.deepEqual(s.parseSectionQuery('band:3'), { type: 'index', value: 3 })
    assert.equal(s.parseSectionQuery(''), null)
  })

  it('writes a pick list with a decision column per section', () => {
    const md = s.sectionsMarkdown([{
      index: 1,
      url: 'https://example.test/',
      sections: [
        { index: 1, selector: 'body > header', tag: 'header', role: 'banner', heading: null, height: 80, counts: { links: 5 }, crop: 'routes/1/sections/1.png' },
        { index: 2, selector: '#pricing', tag: 'section', id: 'pricing', heading: 'Simple pricing', height: 900, counts: { buttons: 3 } },
      ],
      reveals: [{ count: 3, examples: ['#pricing > div.card:nth-of-type(1)', '#pricing > div.card:nth-of-type(2)'] }],
    }])
    assert.match(md, /\| # \| Section \| Holds \| Height \| Crop \| Recommend \| Why \| Decision \|/)
    assert.match(md, /Header/)
    assert.match(md, /Simple pricing `#pricing` \| 3 buttons, 2 animated elements \| 900px/)
    assert.match(md, /--section "text:Pricing"/)
  })

  it('compares motion across widths and flags what only some sizes have', () => {
    const cmp = s.compareMotionByWidth({
      390: { reveals: [{ trigger: 'on-enter-viewport', change: 'class: -[a] +[b]', count: 4 }], animations: [], sticky: [] },
      1440: { reveals: [{ trigger: 'on-enter-viewport', change: 'class: -[a] +[b]', count: 6 }], animations: [{ name: 'marquee' }], sticky: [{}] },
    })
    assert.deepEqual(cmp.widths, [390, 1440])
    assert.equal(cmp.differs, true)
    assert.equal(cmp.reveals[0].everywhere, true)
    assert.deepEqual(cmp.animations[0], { key: 'marquee', counts: { 390: 0, 1440: 1 }, everywhere: false })
    assert.deepEqual(cmp.totals[1440], { revealed: 6, animations: 1, sticky: 1 })
    const md = s.motionByWidthMarkdown(cmp)
    assert.match(md, /\| Motion \| 390px \| 1440px \|/)
    assert.match(md, /only some sizes: marquee \| — \| 1 \|/)
  })
})

describe('colour and contrast', async () => {
  const c = await lib('color.mjs')

  it('parses the colour formats browsers return', () => {
    assert.deepEqual(c.parseColor('rgb(255, 0, 0)'), { r: 255, g: 0, b: 0, a: 1 })
    assert.deepEqual(c.parseColor('rgba(0, 0, 0, 0.5)'), { r: 0, g: 0, b: 0, a: 0.5 })
    assert.deepEqual(c.parseColor('rgb(255 0 0 / 50%)'), { r: 255, g: 0, b: 0, a: 0.5 })
    assert.deepEqual(c.parseColor('#abc'), { r: 170, g: 187, b: 204, a: 1 })
    assert.deepEqual(c.parseColor('oklch(1 0 0)'), { r: 255, g: 255, b: 255, a: 1 })
    assert.deepEqual(c.parseColor('oklch(0 0 0)'), { r: 0, g: 0, b: 0, a: 1 })
    assert.deepEqual(c.parseColor('transparent'), { r: 0, g: 0, b: 0, a: 0 })
    assert.equal(c.parseColor('color-mix(in srgb, red, blue)'), null)
  })

  it('computes WCAG contrast', () => {
    assert.equal(Math.round(c.contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })), 21)
    assert.equal(c.contrastRatio(c.parseColor('#777'), c.parseColor('#fff')).toFixed(2), '4.48')
  })

  it('paints translucent backgrounds over the layers below', () => {
    assert.deepEqual(c.effectiveBackground(['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.5)', 'rgb(255, 255, 255)']), { r: 128, g: 128, b: 128, a: 1 })
    assert.deepEqual(c.effectiveBackground([]), { r: 255, g: 255, b: 255, a: 1 })
  })

  it('lists text below AA, with the large-text exception', () => {
    const grey = { color: 'rgb(136, 136, 136)', backgrounds: ['rgb(255, 255, 255)'] }
    const low = c.lowContrast([
      { selector: 'p', text: 'small', fontSize: 16, fontWeight: '400', ...grey },
      { selector: 'h1', text: 'large', fontSize: 32, fontWeight: '700', ...grey },
      { selector: 'b', text: 'black', fontSize: 16, fontWeight: '400', color: 'rgb(0,0,0)', backgrounds: [] },
    ])
    assert.deepEqual(low.map((x) => x.selector), ['p'])
    assert.equal(low[0].need, 4.5)
  })
})

describe('project scan', async () => {
  const p = await lib('project.mjs')

  async function project(files) {
    const dir = await mkdtemp(path.join(tmpdir(), 'sitewright-scan-'))
    for (const [rel, body] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(dir, rel)), { recursive: true })
      await writeFile(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body, null, 2))
    }
    return dir
  }

  it('detects frameworks and routers from dependencies and files', () => {
    assert.deepEqual(p.detectFramework({ dependencies: { next: '16.0.0', react: '19' } }, ['src/app/page.tsx']), { id: 'next', label: 'Next.js', version: '16.0.0', router: 'app' })
    assert.equal(p.detectFramework({ dependencies: { next: '14' } }, ['pages/index.tsx']).router, 'pages')
    assert.equal(p.detectFramework({ dependencies: { vue: '3', 'vue-router': '5' }, devDependencies: { vite: '7' } }, []).id, 'vue-vite')
    assert.equal(p.detectFramework({ devDependencies: { '@sveltejs/kit': '3', svelte: '5' } }, []).id, 'sveltekit')
    assert.equal(p.detectFramework({ dependencies: { astro: '5' } }, []).id, 'astro')
    assert.equal(p.detectFramework(null, ['index.html']).id, 'static-html')
    assert.equal(p.detectFramework(null, []).id, 'none')
    assert.equal(p.matchingTarget('react'), 'react-vite')
    assert.equal(p.matchingTarget('astro'), null)
  })

  it('detects Tailwind 3 and 4, CSS modules and CSS-in-JS', () => {
    assert.deepEqual(p.detectStyling({ devDependencies: { tailwindcss: '^4.1.0', '@tailwindcss/vite': '^4' } }, []), ['tailwind-4'])
    assert.deepEqual(p.detectStyling({ devDependencies: { tailwindcss: '^3.4.0' } }, ['src/a.module.css']), ['tailwind-3', 'css-modules'])
    assert.deepEqual(p.detectStyling({}, [], '@import "tailwindcss";'), ['tailwind-4'])
    assert.deepEqual(p.detectStyling({ dependencies: { 'styled-components': '6' } }, ['src/x.css']), ['styled-components'])
    assert.deepEqual(p.detectStyling({}, ['src/index.css']), ['plain-css'])
  })

  it('reads path aliases from a tsconfig with comments and trailing commas', () => {
    const ts = `{
      // comment
      "compilerOptions": { "baseUrl": ".", /* block */ "paths": { "@/*": ["./src/*"], "~ui/*": ["src/components/ui/*"], }, },
    }`
    assert.deepEqual(p.pathAliases(ts), [{ alias: '@/', target: 'src/' }, { alias: '~ui/', target: 'src/components/ui/' }])
    assert.deepEqual(p.pathAliases('not json'), [])
  })

  it('reads CSS variables and Tailwind 4 @theme tokens', () => {
    const tokens = p.cssTokens(':root{--background: oklch(1 0 0); --primary:#4f46e5}\n.dark{--background:#0a0a0a}\n@theme inline{--color-brand: var(--primary);}')
    assert.deepEqual(tokens.map((t) => `${t.scope} ${t.name}`), [':root --background', ':root --primary', '.dark --background', '@theme inline --color-brand'])
  })

  it('finds fonts from next/font, fontsource and @font-face', () => {
    const fonts = p.detectFonts({ dependencies: { '@fontsource-variable/inter': '5' } }, `import { Geist_Mono, Bricolage_Grotesque } from 'next/font/google'\n@font-face { font-family: "Brand Sans"; src: url(x) }`)
    assert.deepEqual(fonts.sort(), ['Brand Sans', 'Bricolage Grotesque', 'Geist Mono', 'inter'].sort())
  })

  it('tells empty, starter and existing projects apart', () => {
    assert.equal(p.repoState({ pkg: null, codeFiles: [] }), 'empty')
    assert.equal(p.repoState({ pkg: {}, codeFiles: ['src/main.tsx', 'src/App.tsx'], starterHints: 1 }), 'starter')
    assert.equal(p.repoState({ pkg: {}, codeFiles: Array.from({ length: 30 }, (_, i) => `src/c${i}.tsx`) }), 'existing')
  })

  it('scans an existing Next.js + Tailwind 4 + shadcn project and places new code in its layout', async () => {
    const dir = await project({
      'package.json': { name: 'acme-web', scripts: { dev: 'next dev', build: 'next build', lint: 'eslint' }, dependencies: { next: '16.1.0', react: '19.2.0', 'lucide-react': '1', motion: '12', '@radix-ui/react-slot': '1' }, devDependencies: { tailwindcss: '^4.1.0', '@tailwindcss/postcss': '^4', typescript: '5' } },
      'pnpm-lock.yaml': '',
      'tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      'components.json': { style: 'new-york' },
      'src/app/layout.tsx': "import { Geist } from 'next/font/google'\nexport default function L({ children }) { return children }",
      'src/app/page.tsx': 'export default function P() { return null }',
      'src/app/about/page.tsx': 'export default function A() { return null }',
      'src/app/globals.css': '@import "tailwindcss";\n:root { --background: oklch(1 0 0); --primary: oklch(0.6 0.2 260); }\n@theme inline { --color-primary: var(--primary); }',
      'src/components/ui/button.tsx': 'export function Button() {}',
      'src/components/ui/card.tsx': 'export function Card() {}',
      'src/components/sections/Hero.tsx': 'export function Hero() {}',
      'src/components/site-header.tsx': 'export function SiteHeader() {}',
      'src/lib/utils.ts': 'export const cn = () => {}',
      'src/hooks/use-mobile.ts': 'export const x = 1',
      ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`src/components/blocks/b${i}.tsx`, 'export {}'])),
      'public/logo.svg': '<svg/>',
      'node_modules/ignored/index.js': 'x',
    })
    try {
      const scan = p.scanProject(dir)
      assert.equal(scan.state, 'existing')
      assert.equal(scan.name, 'acme-web')
      assert.equal(scan.framework.id, 'next')
      assert.equal(scan.framework.router, 'app')
      assert.equal(scan.target, 'next')
      assert.equal(scan.packageManager, 'pnpm')
      assert.ok(scan.typescript)
      assert.deepEqual(scan.styling, ['tailwind-4'])
      assert.deepEqual(scan.libraries.ui, ['shadcn', 'radix'])
      assert.deepEqual(scan.libraries.motion, ['motion'])
      assert.deepEqual(scan.libraries.icons, ['lucide'])
      assert.deepEqual(scan.fonts, ['Geist'])
      assert.deepEqual(scan.aliases, [{ alias: '@/', target: 'src/' }])
      assert.ok(scan.tokens.some((t) => t.name === '--primary'))
      assert.ok(scan.components.some((c) => c.name === 'button') && scan.components.some((c) => c.name === 'Hero'))
      assert.deepEqual(scan.routes.sort(), ['src/app/about/page.tsx', 'src/app/page.tsx'])
      assert.deepEqual(scan.brandAssets, ['public/logo.svg'])
      assert.ok(!scan.directories.some((d) => d.path.startsWith('node_modules')))
      assert.equal(scan.placement.sections, 'src/components/sections')
      assert.equal(scan.placement.ui, 'src/components/ui')
      assert.equal(scan.placement.hooks, 'src/hooks')
      assert.equal(scan.placement.styles, 'src/app/globals.css')
      const md = p.projectMarkdown(scan)
      assert.match(md, /State: \*\*existing\*\*/)
      assert.match(md, /Styling: tailwind-4/)
      assert.match(md, /`--primary`/)
      assert.match(md, /\*\*sections:\*\* src\/components\/sections/)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('treats an untouched Vite starter as a starter and an empty folder as empty', async () => {
    const starter = await project({
      'package.json': { name: 'my-app', dependencies: { react: '19' }, devDependencies: { vite: '7' } },
      'index.html': '<div id="root"></div>',
      'src/main.tsx': "import App from './App'",
      'src/App.tsx': '<h1>Vite + React</h1><button>count is {count}</button>',
      'src/App.css': '',
      'src/index.css': ':root { --x: 1px }',
    })
    const empty = await project({ 'README.md': '# hi' })
    try {
      const a = p.scanProject(starter)
      assert.equal(a.state, 'starter')
      assert.equal(a.framework.id, 'react-vite')
      assert.equal(a.target, 'react-vite')
      const b = p.scanProject(empty)
      assert.equal(b.state, 'empty')
      assert.equal(b.framework.id, 'none')
      assert.match(p.projectMarkdown(b), /scaffold a new project/)
    } finally {
      await rm(starter, { recursive: true, force: true })
      await rm(empty, { recursive: true, force: true })
    }
  })
})

describe('adapt guidance', () => {
  it('links the adapt and design guides from SKILL.md and credits UI UX Pro Max', async () => {
    const skill = await readFile(path.join(root, 'skills/sitewright/SKILL.md'), 'utf8')
    for (const ref of ['references/adapt.md', 'references/design-guide.md']) assert.ok(skill.includes(ref), `SKILL.md links ${ref}`)
    assert.match(skill, /\*\*adapt\*\* \(default\)/)
    const guide = await readFile(path.join(root, 'skills/sitewright/references/design-guide.md'), 'utf8')
    assert.match(guide, /github\.com\/nextlevelbuilder\/ui-ux-pro-max-skill/)
    assert.ok(guide.length < 15000, 'the design guide stays short')
  })
})

describe('README diagram', () => {
  it('is generated from tools/flow_diagram.mjs and shown in both GitHub themes', async () => {
    const { flowSvg } = await import(path.join(root, 'tools/flow_diagram.mjs'))
    for (const theme of ['light', 'dark']) {
      const file = await readFile(path.join(root, `docs/images/flow-${theme}.svg`), 'utf8')
      assert.equal(file, flowSvg(theme), `flow-${theme}.svg is out of date: run node tools/flow_diagram.mjs`)
      assert.ok(!/#CF6A43|#F5F1EA/i.test(file), 'no colours from the old brand')
    }
    const readme = await readFile(path.join(root, 'README.md'), 'utf8')
    assert.match(readme, /<source media="\(prefers-color-scheme: dark\)" srcset="docs\/images\/flow-dark\.svg">/)
    assert.match(readme, /<img src="docs\/images\/flow-light\.svg"/)
  })
})
