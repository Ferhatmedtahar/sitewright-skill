/**
 * Architecture rules for a sitewright rebuild, shared by every target
 * (React + Vite, Next.js, Vue + Vite, SvelteKit).
 *
 * Layers (dependency direction points downward):
 *   app         router, route files, providers (may import anything)
 *   screens     route-level screens -> own sections -> modules / features / ui
 *   layout      root shell (header/footer) -> modules / features / ui
 *   modules     domain modules: types + data + components (navigation, projects, pricing…)
 *   features    reusable behaviour with no domain data (motion/reveal, marquee, video, parallax)
 *   ui          generic primitives (Button, Container, Icon)
 *   shared      hooks (hooks/, composables/, actions/) -> lib (lib/, utils/) -> types
 *
 * Cross-owner imports are forbidden: a screen never imports another screen, a
 * module never imports another module, a feature never imports another
 * feature. Outside a module or feature only its barrel may be imported
 * (`@/modules/<name>`, `#lib/modules/<name>/index.js`).
 *
 * Paths are classified relative to the source root: `src/` for React, Next and
 * Vue; `src/lib/` for SvelteKit (whose `src/routes/` is the app layer).
 *
 * In a rebuilt app this file is `scripts/check-architecture.mjs` and runs on its
 * own (`npm run check:arch`); its settings are the "sitewright" field of package.json.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CODE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.vue', '.svelte'])
const STRIP_EXT = /\.(?:svelte\.)?(?:[mc]?[tj]sx?)$|\.vue$|\.svelte$/
export const DEFAULT_ALIASES = ['@/', '#lib/', '$lib/', '~/']

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

const SHARED = {
  hooks: 'hooks',
  composables: 'hooks',
  actions: 'hooks',
  lib: 'lib',
  utils: 'lib',
  types: 'types',
  styles: 'styles',
  assets: 'assets',
  test: 'test',
  tests: 'test',
}

/** Classify a source-root-relative posix path into a layer + owner. */
export function classify(rel) {
  const clean = rel.replace(/\\/g, '/').replace(/^src\//, '')
  const parts = clean.split('/')
  const owned = (layer) => ({ layer, owner: parts[1].replace(STRIP_EXT, ''), path: clean })
  if (parts[0] === 'screens' && parts.length >= 2) return owned('screens')
  if (parts[0] === 'modules' && parts.length >= 2) return owned('modules')
  if (parts[0] === 'features' && parts.length >= 2) return owned('features')
  if (parts[0] === 'components' && parts[1] === 'ui') return { layer: 'ui', owner: null, path: clean }
  if (parts[0] === 'components' && parts[1] === 'layout') return { layer: 'layout', owner: null, path: clean }
  if (SHARED[parts[0]] && parts.length >= 2) return { layer: SHARED[parts[0]], owner: null, path: clean }
  if (parts[0] === 'app' || parts[0] === 'routes' || /^(main|App|app|index)\.[\w.]+$/.test(parts[0])) return { layer: 'app', owner: null, path: clean }
  return { layer: 'unknown', owner: null, path: clean }
}

/** Strip an alias + extension so `@/modules/header` compares equal to `modules/header/index`. */
export function resolveSpecifier(fromRel, spec, aliases = DEFAULT_ALIASES) {
  let target
  const alias = aliases.find((a) => spec.startsWith(a))
  if (alias) target = spec.slice(alias.length)
  else if (spec.startsWith('./') || spec.startsWith('../')) target = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec))
  else return null // bare package, $app/…, or CSS side-effect outside src
  return target.replace(STRIP_EXT, '')
}

const ALLOWED = {
  // from layer -> layers it may import
  app: null, // anything
  test: null,
  screens: new Set(['screens', 'modules', 'features', 'ui', 'layout', 'hooks', 'lib', 'types', 'assets', 'styles']),
  layout: new Set(['layout', 'ui', 'modules', 'features', 'hooks', 'lib', 'types', 'assets', 'styles']),
  modules: new Set(['modules', 'features', 'ui', 'hooks', 'lib', 'types', 'assets', 'styles']),
  features: new Set(['features', 'ui', 'hooks', 'lib', 'types', 'assets', 'styles']),
  ui: new Set(['ui', 'hooks', 'lib', 'types', 'assets', 'styles']),
  hooks: new Set(['hooks', 'lib', 'types', 'assets', 'styles']),
  lib: new Set(['lib', 'types']),
  types: new Set(['types']),
  styles: new Set(['styles', 'assets']),
  assets: new Set(['assets']),
  unknown: new Set(),
}

const OWNED = new Set(['modules', 'features'])
const ASSET_SPEC = /\.(?:css|scss|sass|less|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|json|mp4|webm)(?:\?.*)?$/

/** Is `target` (path without extension) a legal barrel specifier for `layer/owner`? */
function isBarrel(layer, owner, target) {
  return target === `${layer}/${owner}` || target === `${layer}/${owner}/index`
}

/** Extract import specifiers (static, re-export, dynamic) from JS/TS/Vue/Svelte source. */
export function importSpecifiers(source) {
  const specs = []
  for (const m of source.matchAll(/\b(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g)) specs.push(m[1])
  for (const m of source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) specs.push(m[1])
  return specs
}

/**
 * Lint one file's imports. Returns [{ file, spec, reason }] violations.
 * @param {string} fileRel - path relative to the source root
 * @param {string} source
 * @param {(target: string) => string|null} [readTarget] - resolves extension-less/dir targets
 * @param {{ aliases?: string[], forceLayer?: string }} [options]
 */
export function lintImports(fileRel, source, readTarget = null, options = {}) {
  const aliases = options.aliases ?? DEFAULT_ALIASES
  const from = options.forceLayer ? { layer: options.forceLayer, owner: null, path: fileRel } : classify(fileRel)
  const isTestFile = /\.(test|spec)\.[tj]sx?$/.test(fileRel)
  const violations = []

  for (const spec of importSpecifiers(source)) {
    const isAlias = aliases.some((a) => spec.startsWith(a))
    if (!isAlias && !spec.startsWith('.')) continue
    if (options.forceLayer && !isAlias) continue // relative imports inside route folders stay local
    if (ASSET_SPEC.test(spec)) continue // stylesheets, images and fonts are not layer dependencies
    let targetRel = resolveSpecifier(fileRel, spec, aliases)
    if (targetRel == null) continue
    let to = classify(targetRel)
    if (to.layer === 'unknown' && readTarget) {
      const resolved = readTarget(targetRel)
      if (resolved) {
        targetRel = resolved
        to = classify(resolved)
      }
    }

    if (to.layer === 'unknown' || to.layer === 'assets' || to.layer === 'styles') continue
    if (to.layer === 'test' && isTestFile) continue // tests may use test helpers
    const barrelRule = OWNED.has(to.layer) && to.owner && !isBarrel(to.layer, to.owner, targetRel)
    if (from.layer === 'app' || from.layer === 'test') {
      // The app shell and test helpers may wire anything together, but outside code still uses barrels.
      if (barrelRule) violations.push({ file: fileRel, spec, reason: `import ${to.layer} through their barrel @/${to.layer}/${to.owner}` })
      continue
    }

    const allowed = ALLOWED[from.layer]
    if (!allowed || !allowed.has(to.layer)) {
      violations.push({ file: fileRel, spec, reason: `${from.layer} must not import ${to.layer}${to.owner ? ` (${to.owner})` : ''}` })
      continue
    }

    if (from.layer === 'screens' && to.layer === 'screens' && from.owner !== to.owner) {
      violations.push({ file: fileRel, spec, reason: `screen "${from.owner}" must not import screen "${to.owner}"; share code via modules/, features/ or components/ui` })
      continue
    }
    if (OWNED.has(from.layer) && to.layer === from.layer) {
      if (from.owner !== to.owner) {
        const noun = from.layer === 'modules' ? 'module' : 'feature'
        violations.push({ file: fileRel, spec, reason: `${noun} "${from.owner}" must not import ${noun} "${to.owner}"; lift shared code into components/ui, features/ or lib` })
      }
      continue
    }
    if (barrelRule) {
      const noun = to.layer === 'modules' ? 'module' : 'feature'
      violations.push({ file: fileRel, spec, reason: `import ${noun} "${to.owner}" through its barrel @/${to.layer}/${to.owner}` })
    }
  }
  return violations
}

function makeReader(rootDir) {
  return (target) => {
    for (const candidate of [`${target}.ts`, `${target}.tsx`, `${target}.js`, `${target}.vue`, `${target}.svelte`, `${target}/index.ts`, `${target}/index.tsx`, `${target}/index.js`]) {
      try {
        if (statSync(path.join(rootDir, candidate)).isFile()) return candidate.replace(STRIP_EXT, '')
      } catch { /* keep trying */ }
    }
    return null
  }
}

/**
 * Lint a whole source tree on disk.
 * @param {string} srcDir - absolute path to the source root (`src`, or `src/lib` for SvelteKit)
 * @param {{ aliases?: string[], appDirs?: string[] }} [options] - appDirs: extra folders whose files are the app layer (SvelteKit `src/routes`)
 */
export function lintProject(srcDir, options = {}) {
  const aliases = options.aliases ?? DEFAULT_ALIASES
  const readTarget = makeReader(srcDir)
  const violations = []
  const files = walk(srcDir).filter((f) => CODE_EXT.has(path.extname(f)) && !f.endsWith('.d.ts'))
  for (const full of files) {
    const rel = path.relative(srcDir, full).split(path.sep).join('/')
    for (const v of lintImports(rel, readFileSync(full, 'utf8'), readTarget, { aliases })) violations.push({ ...v, file: rel })
  }
  for (const dir of options.appDirs ?? []) {
    if (!existsSync(dir)) continue
    for (const full of walk(dir).filter((f) => CODE_EXT.has(path.extname(f)) && !f.endsWith('.d.ts'))) {
      const shown = path.relative(path.dirname(srcDir), full).split(path.sep).join('/')
      for (const v of lintImports(shown, readFileSync(full, 'utf8'), readTarget, { aliases, forceLayer: 'app' })) violations.push({ ...v, file: shown })
    }
  }
  return violations
}

/**
 * Settings for an app: the "sitewright" field of its package.json (older apps:
 * a sitewright.json file). Defaults to the React + Vite layout.
 */
export function projectConfig(appDir) {
  let cfg = {}
  try { cfg = JSON.parse(readFileSync(path.join(appDir, 'package.json'), 'utf8')).sitewright ?? {} } catch { /* no package.json */ }
  if (!Object.keys(cfg).length) {
    try { cfg = JSON.parse(readFileSync(path.join(appDir, 'sitewright.json'), 'utf8')) } catch { /* default layout */ }
  }
  return {
    target: cfg.target ?? 'react-vite',
    srcDir: path.resolve(appDir, cfg.srcDir ?? 'src'),
    appDirs: (cfg.appDirs ?? []).map((d) => path.resolve(appDir, d)),
    aliases: cfg.aliases ?? DEFAULT_ALIASES,
    buildDir: cfg.buildDir ?? 'dist',
    spaFallback: cfg.spaFallback ?? true,
    // adapt: the app takes parts of the captured site and changes them, so pixel diffs are
    // reference only; rebuild: the app should match the capture.
    mode: cfg.mode === 'rebuild' ? 'rebuild' : cfg.mode === 'adapt' ? 'adapt' : null,
    // Captured route number → path in the app, when they differ: { "1": "/", "2": "/pricing" }.
    routes: cfg.routes ?? {},
  }
}

/** CLI: node check-architecture.mjs [--src dir]. Exits 1 on violations. */
export function runCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  const at = argv.indexOf('--src')
  const cfg = projectConfig(cwd)
  const srcDir = at > -1 ? path.resolve(argv[at + 1]) : cfg.srcDir
  const violations = lintProject(srcDir, { aliases: cfg.aliases, appDirs: at > -1 ? [] : cfg.appDirs })
  if (!violations.length) {
    console.log(`Architecture OK (${cfg.target}: ${path.relative(cwd, srcDir) || '.'})`)
    return 0
  }
  console.error(`Architecture violations: ${violations.length}`)
  for (const v of violations) console.error(`- ${v.file}\n    import "${v.spec}": ${v.reason}`)
  return 1
}

// Run when executed directly (this is how rebuilt apps use it).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(runCli())
