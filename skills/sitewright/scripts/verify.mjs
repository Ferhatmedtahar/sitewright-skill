#!/usr/bin/env node
// Usage (from the app root): node <skill>/scripts/verify.mjs [--app .] [--capture <app>/.sitewright/capture] [--report <app>/.sitewright/verify-report] [--widths 390,768,1440]
//
// Verification harness for a sitewright rebuild (any target: React + Vite, Next.js, Vue + Vite, SvelteKit):
//   1. typecheck, unit tests, architecture lint, production build
//   2. serve the production build (dist/, out/ or build/ — read from the app's sitewright.json)
//   3. screenshot every captured route at the captured widths
//   4. pixel-diff against the capture's screenshots and record console/page errors
// Writes VERIFY.md + verify.json and exits non-zero on hard failures.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import { launchOptions } from './lib/browser.mjs'
import { projectConfig } from './lib/arch.mjs'
import { startStaticServer } from './lib/serve.mjs'
import { WORKSPACE, ensureWorkspace } from './lib/workspace.mjs'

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
const hasModules = existsSync(path.join(appDir, 'node_modules'))

async function record(name, cmd, cmdArgs) {
  const r = await run(cmd, cmdArgs, appDir)
  steps.push({ name, ok: r.ok, ms: r.ms, output: r.output.slice(-4000) })
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${name} (${(r.ms / 1000).toFixed(1)}s)`)
  return r.ok
}

let buildOk = false
if (!hasModules) {
  steps.push({ name: 'npm install', ok: false, ms: 0, output: `Missing ${path.join(appDir, 'node_modules')} — run npm install in the app first.` })
} else {
  await record('typecheck', 'npm', ['run', '--silent', 'typecheck'])
  await record('tests', 'npm', ['test'])
  await record('architecture', 'npm', ['run', '--silent', 'check:arch'])
  buildOk = await record('build', 'npm', ['run', '--silent', 'build'])
}

const routes = []
const routesRoot = path.join(captureDir, 'routes')
if (existsSync(routesRoot)) {
  for (const dirName of (await readdir(routesRoot)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    const dir = path.join(routesRoot, dirName)
    const url = (await readText(path.join(dir, 'url.txt'))).trim()
    if (!url) continue
    let pathname = '/'
    try { pathname = new URL(url).pathname + new URL(url).search } catch { /* keep root */ }
    const shots = {}
    for (const w of widths) {
      const p = path.join(dir, `${w}.png`)
      if (await exists(p)) shots[w] = p
    }
    routes.push({ index: dirName, url, pathname, shots })
  }
}

const visual = []
const pageProblems = []
let preview
try {
  if (buildOk && routes.length) {
    const cfg = projectConfig(appDir)
    const buildDir = path.join(appDir, cfg.buildDir)
    if (!existsSync(buildDir)) {
      steps.push({ name: 'serve build', ok: false, ms: 0, output: `Build output ${buildDir} not found (target ${cfg.target}).` })
    } else {
      preview = await startStaticServer(buildDir, { spa: cfg.spaFallback })
      const { origin } = preview
      const ready = await waitForHttp(origin)
      steps.push({ name: 'serve build', ok: ready, ms: 0, output: ready ? `${origin} (${cfg.target}, ${cfg.buildDir}/)` : `${origin} did not answer` })
      if (ready) {
        const browser = await chromium.launch(launchOptions())
        const page = await browser.newPage()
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
          for (const width of widths) {
            await page.setViewportSize({ width, height: 900 })
            const target = origin + route.pathname
            try {
              await page.goto(target, { waitUntil: 'load', timeout: 45000 })
              await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
              await page.mouse.move(Math.min(720, width / 2), 450)
              // Scroll like capture.mjs does so scroll reveals fire before the full-page screenshot.
              let last = -1
              for (let s = 0; s < 80; s++) {
                await page.mouse.wheel(0, 900)
                await page.waitForTimeout(120)
                const y = await page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4 ? -2 : window.scrollY)
                if (y === -2 || y === last) break
                last = y
              }
              await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }))
              await page.evaluate(() => document.fonts?.ready).catch(() => {})
              await page.waitForTimeout(500)
              const actualPath = path.join(shotDir, `route-${route.index}-${width}.png`)
              await page.screenshot({ path: actualPath, fullPage: true })
              const bodyText = await page.evaluate(() => (document.body.innerText || '').trim())
              if (bodyText.length < 20) pageProblems.push(`Route ${route.index} (${route.pathname}) at ${width}px looks blank (${bodyText.length} chars of text).`)
              const capturePath = route.shots[width]
              if (capturePath) {
                const diffPath = path.join(diffDir, `route-${route.index}-${width}.png`)
                const cmp = await comparePngs(capturePath, actualPath, diffPath)
                visual.push({ route: route.index, path: route.pathname, width, ...cmp, diffFile: diffPath, actualFile: actualPath })
                console.log(`route ${route.index} @${width}px: diff ${(cmp.diffRatio * 100).toFixed(2)}% (${cmp.actual.join('x')} vs ${cmp.capture.join('x')})`)
              }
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
  }
} finally {
  preview?.server.close()
}

const hardFail = steps.some((s) => !s.ok) || pageProblems.some((p) => /looks blank|failed:/.test(p))
const visualWarnings = visual.filter((v) => v.diffRatio > maxDiff || v.heightDelta > maxHeightDelta)
const passed = !hardFail && !visualWarnings.length

// ---------- report ----------
const md = []
md.push('# Verification report', '')
md.push(`App: \`${appDir}\` · Capture: \`${captureDir}\``, '')
md.push(`Verdict: **${passed ? 'PASS' : hardFail ? 'FAIL' : 'WARN'}**`, '')
md.push('## Checks', '')
md.push('| Step | Result | Time |', '|---|---|---|')
for (const s of steps) md.push(`| ${s.name} | ${s.ok ? 'PASS' : 'FAIL'} | ${(s.ms / 1000).toFixed(1)}s |`)
md.push('')
for (const s of steps.filter((s) => !s.ok)) {
  md.push(`### ${s.name} output (tail)`, '', '```', s.output.slice(-2500), '```', '')
}
md.push('## Visual comparison', '')
if (!visual.length) md.push('_No screenshots compared (build failed or no captured routes)._', '')
else {
  md.push(`Pixel diff uses pixelmatch (threshold 0.12) on full-page screenshots padded to the larger size. Warning thresholds: pixel diff ${(maxDiff * 100).toFixed(0)}%, height delta ${(maxHeightDelta * 100).toFixed(0)}%. Diff images are in \`${path.join(reportDir, 'diff')}\`.`, '')
  md.push('| Route | Width | Pixel diff | Height Δ | Capture size | Rebuild size |', '|---|---|---|---|---|---|')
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
md.push('## Rebuild notes (human or AI next pass)', '')
md.push('- Fix all FAIL checks before tuning pixels.', '')
md.push('- In the visual table, height mismatches usually mean a missing/extra section, wrong spacing/padding, or unloaded fonts/images.', '')
md.push('- Hover/scroll/click states are not visible in full-page screenshots; cover them with component tests described in the capture.', '')

const report = { generatedAt: new Date().toISOString(), appDir, captureDir, passed, hardFail, steps, visual, pageProblems }
await writeFile(path.join(reportDir, 'VERIFY.md'), md.join('\n'))
await writeFile(path.join(reportDir, 'verify.json'), JSON.stringify(report, null, 2))
console.log(`Report: ${path.join(reportDir, 'VERIFY.md')}`)
console.log(`Verdict: ${passed ? 'PASS' : hardFail ? 'FAIL' : 'WARN'}`)
process.exit(passed || !strict && !hardFail ? 0 : 1)
