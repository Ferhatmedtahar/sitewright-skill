#!/usr/bin/env node
// Usage (from the app root): node <skill>/scripts/verify.mjs [--app .] [--capture <app>/.sitewright/capture]
//   [--report <app>/.sitewright/verify-report] [--widths 390,768,1440] [--motion-widths 390,1024,1440]
//   [--mode adapt|rebuild] [--url http://localhost:3000] [--paths 1=/,2=/pricing] [--strict]
//   [--design-rules | --no-design-rules]
//
// Verification for a sitewright build, new project or the user's existing one (any framework):
//   1. the app's own checks that exist: typecheck, tests, check:arch, build (missing scripts are skipped)
//   2. serve the static build (dist/, out/ or build/ from package.json "sitewright"), or use --url
//      for a server the user started (an existing Next.js app, a dev server)
//   3. at every screen size (screenshot widths + the motion widths capture tested at the site's own
//      breakpoints): scroll like a visitor, record what reveals and animates, screenshot
//   4. compare: motion per screen size against the capture; pixel diff against the capture's
//      screenshots (a target in rebuild mode, reference only in adapt mode)
//   5. design checks per screen size: sideways scrolling, text contrast (WCAG AA), tap targets
//      under 44 px on phones, images and buttons without a text alternative, console errors
//   6. design rules (adapt mode, or --design-rules): eyebrows, more than 4 font sizes, gradients,
//      hover that moves or adds shadow, fully rounded corners, Lucide icons (references/design-rules.md)
// Writes VERIFY.md + verify.json and exits non-zero on hard failures (and on warnings with --strict).
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import { launchOptions } from './lib/browser.mjs'
import { installProbes, sampleAnimations } from './lib/probes.mjs'
import { summarizeReveals, mergeAnimationSamples } from './lib/motion.mjs'
import { designChecks, designRuleChecks } from './lib/page-checks.mjs'
import { summarizeDesignRules } from './lib/design-rules.mjs'
import { lowContrast } from './lib/color.mjs'
import { projectConfig } from './lib/arch.mjs'
import { startStaticServer } from './lib/serve.mjs'
import { WORKSPACE, ensureWorkspace } from './lib/workspace.mjs'
import { skillPath } from './lib/guides.mjs'

const execFileAsync = promisify(execFile)
const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(name)
  return i > -1 ? args[i + 1] : fallback
}
const appDir = path.resolve(opt('--app', '.'))
const captureDir = path.resolve(opt('--capture', path.join(appDir, WORKSPACE, 'capture')))
const reportDir = path.resolve(opt('--report', path.join(appDir, WORKSPACE, 'verify-report')))
const widths = opt('--widths', '390,768,1440').split(',').map((s) => Number(s.trim())).filter(Boolean)
const motionWidthsOpt = opt('--motion-widths', null)
const serverUrl = opt('--url', null)?.replace(/\/$/, '') ?? null
const pathsOpt = opt('--paths', null)
const strict = args.includes('--strict')
const maxDiff = Number(opt('--max-diff', '0.2'))
const maxHeightDelta = Number(opt('--max-height-delta', '0.1'))

async function readText(p, fallback = '') {
  try { return await readFile(p, 'utf8') } catch { return fallback }
}
async function exists(p) {
  try { await stat(p); return true } catch { return false }
}

async function run(cmd, cmdArgs, cwd) {
  const started = Date.now()
  try {
    const { stdout, stderr } = await execFileAsync(cmd, cmdArgs, { cwd, maxBuffer: 20 * 1024 * 1024, timeout: 5 * 60 * 1000 })
    return { ok: true, ms: Date.now() - started, output: `${stdout}\n${stderr}`.trim() }
  } catch (e) {
    return { ok: false, ms: Date.now() - started, output: `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message ?? ''}`.trim() }
  }
}

async function waitForHttp(url, timeoutMs = 40000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return true
    } catch { /* not ready yet */ }
    await new Promise((r) => setTimeout(r, 300))
  }
  return false
}

function pad(img, W, H) {
  const out = Buffer.alloc(W * H * 4, 0xff) // white opaque background
  for (let y = 0; y < img.height; y++) {
    img.data.copy(out, y * W * 4, y * img.width * 4, (y + 1) * img.width * 4)
  }
  return out
}

async function comparePngs(capturePath, actualPath, diffPath) {
  const a = PNG.sync.read(await readFile(capturePath))
  const b = PNG.sync.read(await readFile(actualPath))
  const W = Math.max(a.width, b.width)
  const H = Math.max(a.height, b.height)
  const imgA = pad(a, W, H)
  const imgB = pad(b, W, H)
  const diff = new PNG({ width: W, height: H })
  const diffPixels = pixelmatch(imgA, imgB, diff.data, W, H, { threshold: 0.12 })
  await writeFile(diffPath, PNG.sync.write(diff))
  return {
    diffPixels,
    totalPixels: W * H,
    diffRatio: diffPixels / (W * H),
    heightDelta: Math.abs(a.height - b.height) / Math.max(a.height, b.height),
    capture: [a.width, a.height],
    actual: [b.width, b.height],
  }
}

await ensureWorkspace(reportDir)
await mkdir(reportDir, { recursive: true })

const steps = []
const cfg = projectConfig(appDir)
const mode = opt('--mode', null) ?? cfg.mode ?? 'rebuild'
// references/design-rules.md applies in adapt mode; in rebuild mode the source's design wins.
const checkDesignRules = process.argv.includes('--design-rules') || (mode !== 'rebuild' && !process.argv.includes('--no-design-rules'))
let appPkg = {}
try { appPkg = JSON.parse(await readFile(path.join(appDir, 'package.json'), 'utf8')) } catch { /* no package.json */ }
const appScripts = appPkg.scripts ?? {}
const hasModules = existsSync(path.join(appDir, 'node_modules'))

async function record(name, script) {
  if (!appScripts[script]) {
    steps.push({ name, ok: true, skipped: true, ms: 0, output: `No "${script}" script in package.json.` })
    console.log(`SKIP ${name} (no "${script}" script)`)
    return null
  }
  const r = await run('npm', ['run', '--silent', script], appDir)
  steps.push({ name, ok: r.ok, ms: r.ms, output: r.output.slice(-4000) })
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${name} (${(r.ms / 1000).toFixed(1)}s)`)
  return r.ok
}

let buildOk = false
if (!hasModules) {
  steps.push({ name: 'npm install', ok: false, ms: 0, output: `Missing ${path.join(appDir, 'node_modules')} — run npm install in the app first.` })
} else {
  await record('typecheck', 'typecheck')
  await record('tests', 'test')
  await record('architecture', 'check:arch')
  buildOk = serverUrl ? true : (await record('build', 'build')) === true
}

// ---------- routes: captured pages, mapped to the app's paths ----------
const routes = []
const routesRoot = path.join(captureDir, 'routes')
const mapped = { ...cfg.routes }
const appOnlyPaths = []
if (pathsOpt) {
  for (const part of pathsOpt.split(',').map((x) => x.trim()).filter(Boolean)) {
    const eq = part.indexOf('=')
    if (eq > 0) mapped[part.slice(0, eq)] = part.slice(eq + 1)
    else appOnlyPaths.push(part)
  }
}
async function readJson(p) {
  try { return JSON.parse(await readFile(p, 'utf8')) } catch { return null }
}
if (existsSync(routesRoot)) {
  for (const dirName of (await readdir(routesRoot)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    const dir = path.join(routesRoot, dirName)
    const url = (await readText(path.join(dir, 'url.txt'))).trim()
    if (!url) continue
    let pathname = '/'
    try { pathname = new URL(url).pathname + new URL(url).search } catch { /* keep root */ }
    if (mapped[dirName]) pathname = mapped[dirName]
    if (appOnlyPaths.length && !mapped[dirName]) continue
    const shots = {}
    for (const w of widths) {
      const p = path.join(dir, `${w}.png`)
      if (await exists(p)) shots[w] = p
    }
    const bp = await readJson(path.join(dir, 'breakpoints.json'))
    const motionByWidth = {}
    for (const w of bp?.tested ?? []) {
      const m = await readJson(path.join(dir, 'motion', `${w}.json`))
      if (m) motionByWidth[w] = m
    }
    const main = await readJson(path.join(dir, 'motion.json'))
    if (main && !motionByWidth[main.frameWidth]) motionByWidth[main.frameWidth] = main
    const section = await readJson(path.join(dir, 'section', 'section.json'))
    routes.push({ index: dirName, url, pathname, shots, motionByWidth, testedWidths: bp?.tested ?? [], section: section?.selector ?? null })
  }
}
for (const [i, p] of appOnlyPaths.entries()) routes.push({ index: `app-${i + 1}`, url: null, pathname: p, shots: {}, motionByWidth: {}, testedWidths: [], section: null })

const motionWidthsFor = (route) => {
  if (motionWidthsOpt) return motionWidthsOpt.split(',').map((x) => Number(x.trim())).filter(Boolean)
  return route.testedWidths
}

const visual = []
const sizes = []
const pageProblems = []
let preview
try {
  if (buildOk && routes.length) {
    let origin = serverUrl
    if (!origin) {
      const buildDir = path.join(appDir, cfg.buildDir)
      if (!existsSync(buildDir)) {
        steps.push({ name: 'serve build', ok: false, ms: 0, output: `Build output ${buildDir} not found (target ${cfg.target}). For a server-rendered app, start it and pass --url.` })
      } else {
        preview = await startStaticServer(buildDir, { spa: cfg.spaFallback })
        origin = preview.origin
      }
    }
    const ready = origin ? await waitForHttp(origin) : false
    if (origin) steps.push({ name: serverUrl ? 'reach app' : 'serve build', ok: ready, ms: 0, output: ready ? `${origin}${serverUrl ? '' : ` (${cfg.target}, ${cfg.buildDir}/)`}` : `${origin} did not answer` })
    if (ready) {
      const browser = await chromium.launch(launchOptions())
      const context = await browser.newContext({ reducedMotion: 'no-preference' })
      await context.addInitScript(installProbes)
      const page = await context.newPage()
      const shotDir = path.join(reportDir, 'shots')
      const diffDir = path.join(reportDir, 'diff')
      await mkdir(shotDir, { recursive: true })
      await mkdir(diffDir, { recursive: true })
      for (const route of routes) {
        const errors = []
        const onConsole = (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`) }
        const onPageError = (err) => errors.push(`pageerror: ${err.message}`)
        const onRequestFailed = (req) => errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText ?? 'failed'})`)
        const onResponse = (res) => {
          if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) errors.push(`http ${res.status()}: ${res.url()}`)
        }
        page.on('console', onConsole)
        page.on('pageerror', onPageError)
        page.on('requestfailed', onRequestFailed)
        page.on('response', onResponse)
        const routeWidths = [...new Set([...widths, ...motionWidthsFor(route)])].sort((a, b) => a - b)
        for (const width of routeWidths) {
          await page.setViewportSize({ width, height: 900 })
          const target = origin + route.pathname
          try {
            await page.goto(target, { waitUntil: 'load', timeout: 45000 })
            await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
            await page.evaluate(() => window.__sitewrightTrack?.())
            await page.waitForTimeout(500)
            await page.mouse.move(Math.min(720, width / 2), 450)
            // Scroll like capture.mjs does so scroll reveals fire, sampling animations on the way.
            const samples = [await page.evaluate(sampleAnimations)]
            let last = -1
            for (let s = 0; s < 80; s++) {
              await page.mouse.wheel(0, 900)
              await page.waitForTimeout(150)
              if (s % 2 === 0) samples.push(await page.evaluate(sampleAnimations))
              const y = await page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4 ? -2 : window.scrollY)
              if (y === -2 || y === last) break
              last = y
            }
            samples.push(await page.evaluate(sampleAnimations))
            const report = await page.evaluate(() => window.__sitewrightReport?.() ?? null)
            const reveals = summarizeReveals(report?.changes)
            const animations = mergeAnimationSamples(samples)
            await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }))
            await page.evaluate(() => document.fonts?.ready).catch(() => {})
            await page.waitForTimeout(500)
            const checks = await page.evaluate(designChecks, { narrow: width <= 480 })
            const contrast = lowContrast(checks.texts)
            const rules = checkDesignRules ? await page.evaluate(designRuleChecks, {}).catch((e) => ({ error: String(e?.message ?? e).split('\n')[0] })) : null
            const captured = route.motionByWidth[width]
            const revealed = (list) => (list ?? []).reduce((n, r) => n + (r.count ?? 0), 0)
            const entry = {
              route: route.index,
              path: route.pathname,
              width,
              overflowX: checks.overflowX,
              wide: checks.wide,
              app: { revealed: revealed(reveals), animations: animations.length, patterns: reveals.slice(0, 8).map((r) => `${r.trigger} · ${r.change}`) },
              capture: captured ? { revealed: revealed(captured.reveals), animations: (captured.animations ?? []).length, section: captured.section ?? null } : null,
              contrast,
              smallTargets: checks.smallTargets,
              missingAlt: checks.missingAlt,
              unlabeled: checks.unlabeled,
              rules,
            }
            entry.motionMissing = Boolean(entry.capture && entry.capture.revealed > 0 && entry.app.revealed === 0 && !entry.capture.section)
            sizes.push(entry)
            const bodyText = await page.evaluate(() => (document.body.innerText || '').trim())
            if (bodyText.length < 20) pageProblems.push(`Route ${route.index} (${route.pathname}) at ${width}px looks blank (${bodyText.length} chars of text).`)
            if (widths.includes(width)) {
              const actualPath = path.join(shotDir, `route-${route.index}-${width}.png`)
              await page.screenshot({ path: actualPath, fullPage: true })
              const capturePath = route.shots[width]
              if (capturePath) {
                const diffPath = path.join(diffDir, `route-${route.index}-${width}.png`)
                const cmp = await comparePngs(capturePath, actualPath, diffPath)
                visual.push({ route: route.index, path: route.pathname, width, ...cmp, diffFile: diffPath, actualFile: actualPath })
                console.log(`route ${route.index} @${width}px: diff ${(cmp.diffRatio * 100).toFixed(2)}% (${cmp.actual.join('x')} vs ${cmp.capture.join('x')})`)
              }
            }
            console.log(`route ${route.index} @${width}px: ${entry.app.revealed} revealed${entry.capture ? ` (capture ${entry.capture.revealed})` : ''}, ${entry.app.animations} animation(s)${checks.overflowX > 1 ? `, scrolls sideways by ${checks.overflowX}px` : ''}${contrast.length ? `, ${contrast.length} low-contrast text(s)` : ''}`)
          } catch (e) {
            pageProblems.push(`Route ${route.index} (${route.pathname}) at ${width}px failed: ${e.message.split('\n')[0]}`)
          }
        }
        page.off('console', onConsole)
        page.off('pageerror', onPageError)
        page.off('requestfailed', onRequestFailed)
        page.off('response', onResponse)
        if (errors.length) pageProblems.push(`Route ${route.index} (${route.pathname}): ${[...new Set(errors)].slice(0, 8).join(' | ')}`)
      }
      await browser.close()
    }
  }
} finally {
  preview?.server.close()
}

const hardFail = steps.some((s) => !s.ok) || pageProblems.some((p) => /looks blank|failed:/.test(p))
const visualWarnings = mode === 'rebuild' ? visual.filter((v) => v.diffRatio > maxDiff || v.heightDelta > maxHeightDelta) : []
const overflowWarnings = sizes.filter((x) => x.overflowX > 1)
const motionWarnings = mode === 'rebuild' ? sizes.filter((x) => x.motionMissing) : []
const passed = !hardFail && !visualWarnings.length && !overflowWarnings.length && !motionWarnings.length

// ---------- report ----------
const md = []
md.push('# Verification report', '')
md.push(`App: \`${appDir}\` · Capture: \`${captureDir}\` · Mode: **${mode}**`, '')
md.push(`Verdict: **${passed ? 'PASS' : hardFail ? 'FAIL' : 'WARN'}**`, '')
md.push('## Checks', '')
md.push('| Step | Result | Time |', '|---|---|---|')
for (const s of steps) md.push(`| ${s.name} | ${s.skipped ? 'SKIP' : s.ok ? 'PASS' : 'FAIL'} | ${(s.ms / 1000).toFixed(1)}s |`)
md.push('')
for (const s of steps.filter((s) => !s.ok)) {
  md.push(`### ${s.name} output (tail)`, '', '```', s.output.slice(-2500), '```', '')
}
md.push('## Every screen size', '')
if (!sizes.length) md.push('_No pages checked (build failed or no routes)._', '')
else {
  md.push('Each width was scrolled top to bottom like a visitor. "Revealed" counts elements that changed while scrolling (reveals, toggles); "Capture" is the same count on the original site at that width.', '')
  md.push('| Route | Width | Sideways scroll | Revealed (app / capture) | Animations (app / capture) | Low contrast | Small tap targets |', '|---|---|---|---|---|---|---|')
  for (const x of sizes) {
    md.push(`| ${x.path} | ${x.width}px | ${x.overflowX > 1 ? `**${x.overflowX}px**` : 'no'} | ${x.app.revealed} / ${x.capture ? x.capture.revealed : '—'}${x.motionMissing ? ' **missing**' : ''} | ${x.app.animations} / ${x.capture ? x.capture.animations : '—'} | ${x.contrast.length || '—'} | ${x.width <= 480 ? x.smallTargets.length || '—' : 'n/a'} |`)
  }
  md.push('')
  if (overflowWarnings.length) {
    md.push('### Sideways scrolling', '')
    for (const x of overflowWarnings) md.push(`- ${x.path} at ${x.width}px scrolls sideways by ${x.overflowX}px. Widest: ${x.wide.map((w) => `\`${w.selector}\` (edges ${w.left}px to ${w.right}px)`).join(', ') || 'not found (check transforms and 100vw widths)'}.`)
    md.push('')
  }
  const motionGaps = sizes.filter((x) => x.motionMissing)
  if (motionGaps.length) {
    md.push('### Motion that the original has at a size and the app does not', '')
    for (const x of motionGaps) md.push(`- ${x.path} at ${x.width}px: the capture revealed ${x.capture.revealed} element(s) while scrolling; the app revealed none. Compare \`routes/${x.route}/motion/${x.width}.json\` and its frames.`)
    md.push(mode === 'adapt' ? '\nAdapt mode: a warning only when the plan kept that motion.\n' : '')
  }
}
md.push('## Design checks', '')
const contrastAll = sizes.flatMap((x) => x.contrast.map((c) => ({ ...c, at: `${x.path} @${x.width}px` })))
const targetsAll = sizes.filter((x) => x.width <= 480).flatMap((x) => x.smallTargets.map((t) => ({ ...t, at: `${x.path} @${x.width}px` })))
const altAll = [...new Set(sizes.flatMap((x) => x.missingAlt))]
const unlabeledAll = [...new Set(sizes.flatMap((x) => x.unlabeled))]
if (!contrastAll.length && !targetsAll.length && !altAll.length && !unlabeledAll.length) md.push('_No contrast, tap target or text alternative problems found._', '')
else {
  md.push('Advice from `' + skillPath('references/design-guide.md') + '`; these do not change the verdict. Fix them unless the user decided otherwise.', '')
  if (contrastAll.length) {
    md.push('**Text contrast below WCAG AA** (4.5:1, or 3:1 for large text):', '')
    const seen = new Set()
    for (const c of contrastAll) {
      const k = `${c.selector}|${c.ratio}`
      if (seen.has(k) || seen.size >= 12) continue
      seen.add(k)
      md.push(`- \`${c.selector}\` "${c.text}": ${c.ratio}:1, needs ${c.need}:1 (${c.at})`)
    }
    md.push('')
  }
  if (targetsAll.length) {
    md.push('**Tap targets under 44×44 px on phones:**', '')
    for (const t of targetsAll.slice(0, 12)) md.push(`- \`${t.selector}\`${t.label ? ` "${t.label}"` : ''}: ${t.size.join('×')} px (${t.at})`)
    md.push('')
  }
  if (altAll.length) md.push(`**Images without alt:** ${altAll.map((s) => `\`${s}\``).join(', ')}`, '')
  if (unlabeledAll.length) md.push(`**Buttons or links with no text or aria-label:** ${unlabeledAll.map((s) => `\`${s}\``).join(', ')}`, '')
}
md.push('## Design rules', '')
if (!checkDesignRules) md.push('_Not checked: rebuild mode keeps the source site\'s design. Pass `--design-rules` to check anything you designed new._', '')
else {
  const ruleFindings = summarizeDesignRules(sizes.filter((x) => x.rules).map((x) => ({ path: x.path, width: x.width, rules: x.rules })))
  if (!ruleFindings.length) md.push('_No eyebrows, extra font sizes, gradients, hover movement, fully rounded corners or Lucide icons found._', '')
  else {
    md.push('From `' + skillPath('references/design-rules.md') + '`. Advice only: the verdict does not change, and the user\'s own brand tokens override these rules. Fix the rest, or say in your report why it stays.', '')
    for (const f of ruleFindings) md.push(`- **${f.rule}**: ${f.message}`)
    md.push('')
  }
}
md.push('## Visual comparison', '')
if (!visual.length) md.push('_No screenshots compared (build failed, no captured screenshots, or app-only paths)._', '')
else {
  md.push(mode === 'adapt'
    ? 'Adapt mode: the app is meant to differ from the original (brand, copy, dropped sections), so these numbers are for reference and do not change the verdict.'
    : `Pixel diff uses pixelmatch (threshold 0.12) on full-page screenshots padded to the larger size. Warning thresholds: pixel diff ${(maxDiff * 100).toFixed(0)}%, height delta ${(maxHeightDelta * 100).toFixed(0)}%.`, '')
  md.push(`Diff images are in \`${path.join(reportDir, 'diff')}\`.`, '')
  md.push('| Route | Width | Pixel diff | Height Δ | Capture size | App size |', '|---|---|---|---|---|---|')
  for (const v of visual) md.push(`| ${v.path} | ${v.width}px | ${(v.diffRatio * 100).toFixed(2)}% | ${(v.heightDelta * 100).toFixed(1)}% | ${v.capture.join('×')} | ${v.actual.join('×')} |`)
  md.push('')
  if (visualWarnings.length) {
    md.push(`Above threshold: ${visualWarnings.map((v) => `${v.path}@${v.width} (diff ${(v.diffRatio * 100).toFixed(1)}%, height Δ ${(v.heightDelta * 100).toFixed(1)}%)`).join(', ')}`, '')
    md.push('Look at the screenshots and diff images, fix the largest visual gaps first (font loading, reset/preflight, missing sections, height differences), then rerun.', '')
  }
}
md.push('## Page problems', '')
md.push(pageProblems.length ? pageProblems.map((p) => `- ${p}`).join('\n') : '_None._', '')
md.push('')
md.push('## Next pass', '')
md.push('- Fix all FAIL checks first, then sideways scrolling, then motion missing at a size.', '')
md.push('- Scroll the dev server at each width in the table and compare with `capture/routes/N/frames/<width>-*.jpg`: layouts and their animations change at breakpoints.', '')
md.push('- Hover, focus and click states are not in full-page screenshots; cover them with component tests.', '')

const report = { generatedAt: new Date().toISOString(), appDir, captureDir, mode, passed, hardFail, steps, sizes, visual, pageProblems }
await writeFile(path.join(reportDir, 'VERIFY.md'), md.join('\n'))
await writeFile(path.join(reportDir, 'verify.json'), JSON.stringify(report, null, 2))
console.log(`Report: ${path.join(reportDir, 'VERIFY.md')}`)
console.log(`Verdict: ${passed ? 'PASS' : hardFail ? 'FAIL' : 'WARN'}`)
process.exit(passed || !strict && !hardFail ? 0 : 1)
