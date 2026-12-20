/**
 * Read the user's own project before adapting anything into it: framework,
 * router, styling, UI kit, motion libraries, design tokens, fonts, path
 * aliases, folder layout and existing components. The result decides where
 * new code goes and what gets reused, instead of forcing sitewright's layout.
 *
 * Detection functions are pure (they take package.json and a file list);
 * scanProject() does the file reading.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import path from 'node:path'

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', '.nuxt', '.svelte-kit', '.output', '.vercel', '.turbo', '.cache', 'dist', 'build', 'out', 'coverage', '.sitewright', 'storybook-static', '.astro'])
const SOURCE_RE = /\.(tsx?|jsx?|mjs|cjs|vue|svelte|astro|css|scss|sass|less|html|mdx?)$/i
const CODE_RE = /\.(tsx?|jsx?|vue|svelte|astro)$/i

/** All dependencies of a package.json, with versions. */
export function allDeps(pkg = {}) {
  return { ...(pkg.peerDependencies ?? {}), ...(pkg.devDependencies ?? {}), ...(pkg.dependencies ?? {}) }
}

const has = (deps, name) => Object.prototype.hasOwnProperty.call(deps, name)
const major = (v) => { const m = String(v ?? '').match(/(\d+)/); return m ? Number(m[1]) : null }
const anyFile = (files, re) => files.some((f) => re.test(f))

/** Framework and router: { id, label, router, version }. `files` are project-relative paths. */
export function detectFramework(pkg = null, files = []) {
  const d = allDeps(pkg ?? {})
  if (has(d, 'next')) {
    const app = anyFile(files, /^(src\/)?app\/(.*\/)?(page|layout)\.(t|j)sx?$/)
    const pages = anyFile(files, /^(src\/)?pages\/.*\.(t|j)sx?$/)
    return { id: 'next', label: 'Next.js', version: d.next, router: app ? 'app' : pages ? 'pages' : 'app' }
  }
  if (has(d, 'nuxt')) return { id: 'nuxt', label: 'Nuxt', version: d.nuxt, router: 'file' }
  if (has(d, '@sveltejs/kit')) return { id: 'sveltekit', label: 'SvelteKit', version: d['@sveltejs/kit'], router: 'file' }
  if (has(d, 'astro')) return { id: 'astro', label: 'Astro', version: d.astro, router: 'file' }
  if (has(d, '@remix-run/react')) return { id: 'remix', label: 'Remix', version: d['@remix-run/react'], router: 'file' }
  if (has(d, 'react-router') && anyFile(files, /^react-router\.config\.(t|j)s$/)) return { id: 'react-router', label: 'React Router (framework mode)', version: d['react-router'], router: 'file' }
  if (has(d, 'gatsby')) return { id: 'gatsby', label: 'Gatsby', version: d.gatsby, router: 'file' }
  if (has(d, '@angular/core')) return { id: 'angular', label: 'Angular', version: d['@angular/core'], router: has(d, '@angular/router') ? 'angular-router' : null }
  const vite = has(d, 'vite')
  if (has(d, 'vue')) return { id: vite ? 'vue-vite' : 'vue', label: vite ? 'Vue + Vite' : 'Vue', version: d.vue, router: has(d, 'vue-router') ? 'vue-router' : null }
  if (has(d, 'svelte')) return { id: vite ? 'svelte-vite' : 'svelte', label: vite ? 'Svelte + Vite' : 'Svelte', version: d.svelte, router: null }
  if (has(d, 'solid-js')) return { id: 'solid', label: 'Solid', version: d['solid-js'], router: has(d, '@solidjs/router') ? 'solid-router' : null }
  if (has(d, 'react')) {
    const router = has(d, 'react-router-dom') || has(d, 'react-router') ? 'react-router' : has(d, '@tanstack/react-router') ? 'tanstack-router' : null
    return { id: vite ? 'react-vite' : 'react', label: vite ? 'React + Vite' : 'React', version: d.react, router }
  }
  if (vite) return { id: 'vite', label: 'Vite (no framework)', version: d.vite, router: null }
  if (anyFile(files, /(^|\/)index\.html?$/)) return { id: 'static-html', label: 'Plain HTML/CSS/JS', version: null, router: null }
  return { id: 'none', label: 'No framework yet', version: null, router: null }
}

/** Which sitewright template matches the framework, if any. */
export function matchingTarget(frameworkId) {
  return { next: 'next', 'react-vite': 'react-vite', react: 'react-vite', 'vue-vite': 'vue-vite', vue: 'vue-vite', sveltekit: 'sveltekit' }[frameworkId] ?? null
}

/** Styling approach: tailwind (with major version), CSS modules, Sass, CSS-in-JS, utility engines. */
export function detectStyling(pkg = null, files = [], cssText = '') {
  const d = allDeps(pkg ?? {})
  const out = []
  if (has(d, 'tailwindcss') || has(d, '@tailwindcss/vite') || has(d, '@tailwindcss/postcss') || /@import\s+["']tailwindcss["']|@tailwind\s+base/.test(cssText)) {
    const v4 = has(d, '@tailwindcss/vite') || has(d, '@tailwindcss/postcss') || major(d.tailwindcss) >= 4 || /@import\s+["']tailwindcss["']/.test(cssText)
    out.push(v4 ? 'tailwind-4' : 'tailwind-3')
  }
  if (anyFile(files, /\.module\.(css|scss|sass)$/)) out.push('css-modules')
  if (has(d, 'sass') || has(d, 'sass-embedded') || anyFile(files, /\.s[ac]ss$/)) out.push('sass')
  if (has(d, 'styled-components')) out.push('styled-components')
  if (has(d, '@emotion/react') || has(d, '@emotion/styled')) out.push('emotion')
  if (has(d, '@vanilla-extract/css')) out.push('vanilla-extract')
  if (has(d, 'unocss')) out.push('unocss')
  if (has(d, '@pandacss/dev')) out.push('panda')
  if (has(d, 'less') || anyFile(files, /\.less$/)) out.push('less')
  if (!out.length && anyFile(files, /\.css$/)) out.push('plain-css')
  return out
}

const UI_KITS = [
  ['shadcn', null], ['@radix-ui/react-slot', 'radix'], ['@mui/material', 'mui'], ['@chakra-ui/react', 'chakra'], ['@mantine/core', 'mantine'],
  ['antd', 'ant-design'], ['daisyui', 'daisyui'], ['@headlessui/react', 'headless-ui'], ['@headlessui/vue', 'headless-ui'], ['bits-ui', 'bits-ui'],
  ['reka-ui', 'reka-ui'], ['radix-vue', 'radix-vue'], ['vuetify', 'vuetify'], ['primevue', 'primevue'], ['element-plus', 'element-plus'],
  ['@heroui/react', 'heroui'], ['@nextui-org/react', 'nextui'], ['@ark-ui/react', 'ark-ui'], ['react-aria-components', 'react-aria'],
]
const MOTION_LIBS = [['motion', 'motion'], ['framer-motion', 'framer-motion'], ['gsap', 'gsap'], ['lenis', 'lenis'], ['@studio-freight/lenis', 'lenis'], ['aos', 'aos'], ['swiper', 'swiper'], ['embla-carousel-react', 'embla'], ['embla-carousel', 'embla'], ['lottie-react', 'lottie'], ['lottie-web', 'lottie'], ['@lottiefiles/dotlottie-react', 'lottie'], ['three', 'three'], ['@react-three/fiber', 'react-three-fiber'], ['@vueuse/motion', 'vueuse-motion'], ['@formkit/auto-animate', 'auto-animate']]
const ICON_LIBS = [['lucide-react', 'lucide'], ['lucide-vue-next', 'lucide'], ['@lucide/svelte', 'lucide'], ['lucide-svelte', 'lucide'], ['@heroicons/react', 'heroicons'], ['react-icons', 'react-icons'], ['@phosphor-icons/react', 'phosphor'], ['@tabler/icons-react', 'tabler'], ['@iconify/react', 'iconify'], ['@iconify/vue', 'iconify']]
const TEST_LIBS = [['vitest', 'vitest'], ['jest', 'jest'], ['@playwright/test', 'playwright'], ['cypress', 'cypress'], ['@testing-library/react', 'testing-library'], ['@testing-library/vue', 'testing-library'], ['@testing-library/svelte', 'testing-library']]

const pick = (d, list) => [...new Set(list.filter(([name]) => has(d, name)).map(([, label]) => label))]

/** UI kit, motion, icons and test libraries the project already uses. */
export function detectLibraries(pkg = null, files = []) {
  const d = allDeps(pkg ?? {})
  const ui = pick(d, UI_KITS.filter(([n]) => n !== 'shadcn'))
  if (anyFile(files, /^components\.json$/)) ui.unshift('shadcn')
  return { ui: [...new Set(ui)], motion: pick(d, MOTION_LIBS), icons: pick(d, ICON_LIBS), tests: pick(d, TEST_LIBS) }
}

/** tsconfig/jsconfig `paths` → [{ alias: '@/', target: 'src/' }]. Tolerates comments and trailing commas. */
export function pathAliases(tsconfigText = '') {
  let cfg
  try {
    const clean = String(tsconfigText)
      .replace(/("(?:\\.|[^"\\])*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? '')
      .replace(/,\s*([}\]])/g, '$1')
    cfg = JSON.parse(clean)
  } catch {
    return []
  }
  const paths = cfg?.compilerOptions?.paths ?? {}
  const base = cfg?.compilerOptions?.baseUrl ?? '.'
  return Object.entries(paths).map(([alias, targets]) => ({
    alias: alias.replace(/\*$/, ''),
    target: path.posix.normalize(path.posix.join(base, String(targets?.[0] ?? '').replace(/\*$/, ''))).replace(/^\.\//, ''),
  }))
}

/** CSS custom properties and Tailwind v4 @theme tokens: [{ name, value, scope }]. */
export function cssTokens(css = '') {
  const out = []
  const text = String(css).replace(/\/\*[\s\S]*?\*\//g, '')
  const blockRe = /(:root|@theme(?:\s+inline)?|\.dark|\[data-theme[^\]]*\]|html(?:\.dark)?)\s*\{([^{}]*)\}/g
  let m
  while ((m = blockRe.exec(text))) {
    const scope = m[1].replace(/\s+/g, ' ')
    for (const decl of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);?/g)) out.push({ name: decl[1], value: decl[2].trim(), scope })
  }
  return out
}

/** Fonts the project loads: next/font imports, @fontsource packages, @font-face families. */
export function detectFonts(pkg = null, sources = '') {
  const d = allDeps(pkg ?? {})
  const fonts = new Set()
  for (const m of String(sources).matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/google['"]/g)) for (const f of m[1].split(',')) if (f.trim()) fonts.add(f.trim().replace(/_/g, ' '))
  for (const m of String(sources).matchAll(/from\s*['"]geist\/font\/(\w+)['"]/g)) fonts.add(`Geist ${m[1]}`)
  for (const name of Object.keys(d)) if (name.startsWith('@fontsource/') || name.startsWith('@fontsource-variable/')) fonts.add(name.split('/')[1].replace(/-/g, ' '))
  for (const m of String(sources).matchAll(/@font-face\s*\{[^}]*font-family\s*:\s*["']?([^;"']+)/g)) fonts.add(m[1].trim())
  return [...fonts]
}

/**
 * How much is already there:
 *   empty    no package.json and almost no files  → scaffold a fresh project
 *   starter  a fresh create-app template          → scaffold or build into it (ask)
 *   existing real code                            → adapt into it, reuse what's there
 */
export function repoState({ pkg = null, codeFiles = [], starterHints = 0 } = {}) {
  if (!pkg && codeFiles.length <= 2) return 'empty'
  if (codeFiles.length <= 12 && (starterHints > 0 || codeFiles.length <= 6)) return 'starter'
  return 'existing'
}

/** Text that only appears in untouched create-app templates. */
export const STARTER_MARKERS = [/Get started by editing/, /Vite \+ React/, /Vite \+ Vue/, /Welcome to SvelteKit/, /Edit <code>src\/App/, /count is \{count\}/, /Learn React/, /create-next-app/, /To get started, edit the page\.tsx file/]

/** Where things go in this project, as suggestions the plan confirms with the user. */
export function suggestPlacement(scan, allDirs = scan.directories.map((d) => d.path)) {
  const dirs = new Set(allDirs)
  const root = scan.sourceRoot ? `${scan.sourceRoot}/` : ''
  const fw = scan.framework.id
  const findDir = (...cands) => cands.find((c) => dirs.has(c))
  const lib = fw === 'sveltekit' ? `${root}lib/` : root
  const components = findDir(`${lib}components`, 'components', `${root}components`)
  const out = {}
  const sitewrightLayers = dirs.has(`${lib}screens`) || dirs.has(`${lib}modules`)
  if (sitewrightLayers) {
    out.layout = 'sitewright layers (screens/modules/features/components) already in use: follow references/architecture.md in the sitewright skill folder'
  } else if (components) {
    out.layout = `their own layout: components live in ${components}/`
  } else {
    out.layout = scan.state === 'existing' ? 'no components folder yet: propose one that fits the framework' : 'new project: sitewright layers'
  }
  out.sections = sitewrightLayers ? `${lib}screens/<page>/sections/` : findDir(`${components}/sections`, `${lib}sections`, `${components}/landing`, `${components}/home`, `${components}/marketing`) ?? (components ? `${components}/sections (new folder)` : `${lib}components/sections (new folder)`)
  out.ui = findDir(`${components}/ui`, `${lib}ui`) ?? (scan.libraries.ui.includes('shadcn') ? `${components ?? `${lib}components`}/ui (shadcn: add with its CLI)` : null)
  out.hooks = findDir(`${lib}hooks`, `${lib}composables`, `${lib}lib/hooks`, 'hooks') ?? null
  out.data = findDir(`${lib}data`, `${lib}content`, `${lib}lib/data`, 'data', 'content') ?? 'next to each section (data.ts)'
  out.styles = scan.globalCss[0] ?? null
  out.assets = findDir('public', 'static', `${root}assets`) ?? (fw === 'sveltekit' ? 'static' : 'public')
  out.routes = {
    next: scan.framework.router === 'pages' ? `${root}pages/` : `${root}app/ (page.tsx per route)`,
    sveltekit: 'src/routes/ (+page.svelte per route)',
    nuxt: 'pages/',
    astro: 'src/pages/',
    'react-vite': scan.framework.router ? 'their router file' : 'no router: one page, or add react-router',
    'vue-vite': scan.framework.router ? 'their router file' : 'no router: one page, or add vue-router',
  }[fw] ?? null
  return out
}

function walk(root, rel = '', out = { files: [], dirs: [] }, depth = 0) {
  if (depth > 7 || out.files.length > 6000) return out
  let entries
  try { entries = readdirSync(path.join(root, rel), { withFileTypes: true }) } catch { return out }
  for (const e of entries) {
    if (e.name.startsWith('.') && e.name !== '.storybook') continue
    const p = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue
      out.dirs.push(p)
      walk(root, p, out, depth + 1)
    } else if (e.isFile()) out.files.push(p)
  }
  return out
}

const readSafe = (file, max = 400_000) => {
  try {
    if (statSync(file).size > max) return ''
    return readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

/** Scan a project folder. Never runs anything; only reads files. */
export function scanProject(root) {
  const { files, dirs } = walk(root)
  const pkgText = readSafe(path.join(root, 'package.json'))
  let pkg = null
  try { pkg = pkgText ? JSON.parse(pkgText) : null } catch { pkg = null }
  const sourceFiles = files.filter((f) => SOURCE_RE.test(f) && !/^(public|static)\//.test(f))
  const codeFiles = sourceFiles.filter((f) => CODE_RE.test(f) && !/(^|\/)(vite|next|svelte|nuxt|astro|tailwind|postcss|eslint|vitest|playwright|jest)\.config\./.test(f) && !/\.d\.ts$/.test(f))
  const sourceRoot = existsSync(path.join(root, 'src')) ? 'src' : null
  const globalCss = files.filter((f) => /\.(css|scss)$/.test(f) && /(global|globals|index|app|main|base|styles|tailwind|theme)\.(css|scss)$/i.test(path.basename(f)) && !/\.module\./.test(f)).slice(0, 6)
  const cssText = globalCss.map((f) => readSafe(path.join(root, f))).join('\n')
  const layoutSources = files.filter((f) => /(^|\/)(layout|_app|app|main|root|\+layout)\.(t|j)sx?$|\+layout\.svelte$|App\.vue$/i.test(f)).slice(0, 8).map((f) => readSafe(path.join(root, f))).join('\n')
  const starterHints = codeFiles.slice(0, 15).map((f) => readSafe(path.join(root, f), 60_000)).filter((t) => STARTER_MARKERS.some((re) => re.test(t))).length
  const tsconfig = readSafe(path.join(root, 'tsconfig.json')) || readSafe(path.join(root, 'jsconfig.json'))
  const framework = detectFramework(pkg, files)
  const componentDirs = dirs.filter((d) => /(^|\/)(components|ui|sections|widgets|blocks)$/.test(d))
  const components = files
    .filter((f) => componentDirs.some((d) => f.startsWith(d + '/')) && /\.(tsx|jsx|vue|svelte|astro)$/.test(f))
    .map((f) => ({ name: path.basename(f).replace(/\.(tsx|jsx|vue|svelte|astro)$/, ''), file: f }))
    .filter((c) => !/^(index|\+page|\+layout)$/.test(c.name) && !/\.(test|spec|stories)$/.test(c.name))
  const routes = files
    .filter((f) => /^(src\/)?app\/(.*\/)?page\.(t|j)sx?$/.test(f) || /^src\/routes\/(.*\/)?\+page\.svelte$/.test(f) || /^(src\/)?pages\/.*\.(vue|astro|tsx|jsx)$/.test(f))
    .slice(0, 60)
  const scan = {
    root,
    state: repoState({ pkg, codeFiles, starterHints }),
    name: pkg?.name ?? path.basename(root),
    framework,
    target: matchingTarget(framework.id),
    typescript: Boolean(tsconfig) || files.some((f) => /\.tsx?$/.test(f)),
    packageManager: files.includes('pnpm-lock.yaml') ? 'pnpm' : files.includes('yarn.lock') ? 'yarn' : files.includes('bun.lockb') || files.includes('bun.lock') ? 'bun' : pkg ? 'npm' : null,
    scripts: Object.keys(pkg?.scripts ?? {}),
    styling: detectStyling(pkg, files, cssText),
    libraries: detectLibraries(pkg, files),
    fonts: detectFonts(pkg, `${layoutSources}\n${cssText}`),
    aliases: pathAliases(tsconfig),
    tokens: cssTokens(cssText).slice(0, 120),
    globalCss,
    tailwindConfig: files.find((f) => /^tailwind\.config\.(t|j|c|m)?[jt]s$/.test(f)) ?? null,
    sourceRoot,
    directories: dirs
      .filter((d) => d.split('/').length <= (sourceRoot ? 3 : 2))
      .map((d) => ({ path: d, files: files.filter((f) => f.startsWith(d + '/')).length }))
      .filter((d) => d.files > 0)
      .slice(0, 80),
    components: components.slice(0, 120),
    routes,
    brandAssets: files.filter((f) => /^(public|static|src\/assets|assets)\//.test(f) && /(logo|brand|favicon|icon|og[-_]?image|wordmark)/i.test(path.basename(f))).slice(0, 20),
    counts: { files: files.length, source: sourceFiles.length, code: codeFiles.length },
  }
  scan.placement = suggestPlacement(scan, dirs)
  return scan
}

/** REPO.md: what the agent and the user read before planning. */
export function projectMarkdown(scan) {
  const md = []
  const list = (xs) => (xs?.length ? xs.join(', ') : 'none found')
  md.push(`# Your project: ${scan.name}`, '')
  md.push(`State: **${scan.state}** (${scan.counts.code} code files). ${{
    empty: 'Nothing to reuse: scaffold a new project with sitewright\'s template.',
    starter: 'A fresh starter template: ask whether to scaffold sitewright\'s template here or build into this one.',
    existing: 'Real code: adapt into it. Reuse its components, styles and folders; scaffold nothing.',
  }[scan.state]}`, '')
  md.push('## Stack', '')
  md.push(`- Framework: ${scan.framework.label}${scan.framework.version ? ` ${scan.framework.version}` : ''}${scan.framework.router ? ` (router: ${scan.framework.router})` : ''}${scan.target ? ` · matching sitewright target: \`${scan.target}\`` : ''}`)
  md.push(`- Language: ${scan.typescript ? 'TypeScript' : 'JavaScript'} · package manager: ${scan.packageManager ?? 'none'}`)
  md.push(`- Styling: ${list(scan.styling)}${scan.tailwindConfig ? ` (config: \`${scan.tailwindConfig}\`)` : ''}`)
  md.push(`- UI kit: ${list(scan.libraries.ui)} · icons: ${list(scan.libraries.icons)}`)
  md.push(`- Motion: ${list(scan.libraries.motion)}`)
  md.push(`- Tests: ${list(scan.libraries.tests)} · scripts: ${list(scan.scripts)}`)
  md.push(`- Fonts: ${list(scan.fonts)}`)
  md.push(`- Path aliases: ${scan.aliases.length ? scan.aliases.map((a) => `\`${a.alias}\` → \`${a.target}\``).join(', ') : 'none'}`, '')
  md.push('## Design tokens already defined', '')
  if (!scan.tokens.length) md.push(`_None found in ${scan.globalCss.length ? scan.globalCss.map((f) => `\`${f}\``).join(', ') : 'the global stylesheets'}._${scan.tailwindConfig ? ` Read \`${scan.tailwindConfig}\` for theme colours.` : ''}`, '')
  else {
    md.push(`From ${scan.globalCss.map((f) => `\`${f}\``).join(', ')}:`, '')
    md.push('| Token | Value | Where |', '|---|---|---|')
    for (const t of scan.tokens.slice(0, 60)) md.push(`| \`${t.name}\` | \`${t.value.replace(/\|/g, '\\|').slice(0, 60)}\` | ${t.scope} |`)
    md.push('')
  }
  md.push('## Folders', '')
  md.push(scan.directories.length ? scan.directories.map((d) => `- \`${d.path}/\` (${d.files} files)`).join('\n') : '_No folders yet._', '')
  md.push('## Components you can reuse', '')
  md.push(scan.components.length ? scan.components.slice(0, 80).map((c) => `\`${c.name}\``).join(', ') : '_None yet._', '')
  if (scan.routes.length) md.push('## Routes', '', scan.routes.map((r) => `- \`${r}\``).join('\n'), '')
  if (scan.brandAssets.length) md.push('## Brand files', '', scan.brandAssets.map((f) => `- \`${f}\``).join('\n'), '')
  md.push('## Where new code would go (suggested; confirm in the plan)', '')
  for (const [k, v] of Object.entries(scan.placement)) if (v) md.push(`- **${k}:** ${v}`)
  md.push('')
  return md.join('\n')
}
