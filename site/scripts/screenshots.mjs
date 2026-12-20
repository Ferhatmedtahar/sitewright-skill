#!/usr/bin/env node
// Screenshot the built site (site/dist) in light and dark, desktop and phone.
//
//   npm run build && npm run shots            # pictures land in site/.shots/
//
// Needs Playwright with Chromium. It uses the copy installed for the skill
// (skills/sitewright/node_modules) when this folder has none of its own.
import { createReadStream } from 'node:fs'
import { mkdir, stat } from 'node:fs/promises'
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(siteDir, 'dist')
const out = path.resolve(process.argv[2] ?? path.join(siteDir, '.shots'))

let chromium
for (const base of [path.join(siteDir, 'package.json'), path.join(siteDir, '..', 'skills', 'sitewright', 'package.json')]) {
  try {
    ;({ chromium } = createRequire(base)('playwright'))
    break
  } catch {}
}
if (!chromium) {
  console.error('Playwright is not installed. Run `npm install` in skills/sitewright (or add playwright here) and `npx playwright install chromium`.')
  process.exit(1)
}
try {
  await stat(path.join(dist, 'index.html'))
} catch {
  console.error('No site/dist yet. Run `npm run build` first.')
  process.exit(1)
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x')
  let file = path.join(dist, decodeURIComponent(url.pathname))
  if (!file.startsWith(dist)) return res.writeHead(403).end()
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html')
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}/`

await mkdir(out, { recursive: true })
const browser = await chromium.launch()
const shots = [
  { name: 'desktop-light', width: 1440, height: 900, scheme: 'light' },
  { name: 'desktop-dark', width: 1440, height: 900, scheme: 'dark' },
  { name: 'phone-light', width: 390, height: 844, scheme: 'light' },
]
try {
  for (const s of shots) {
    // Reduced motion shows every reveal at once and holds the marquee still.
    const page = await browser.newPage({ viewport: { width: s.width, height: s.height }, colorScheme: s.scheme, reducedMotion: 'reduce', deviceScaleFactor: 1 })
    await page.goto(base, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    // Showcase pictures sit in scroll boxes; wait until every image has loaded.
    await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 30_000 })
    await page.screenshot({ path: path.join(out, `${s.name}-hero.png`) })
    await page.screenshot({ path: path.join(out, `${s.name}-full.png`), fullPage: true })
    // The sticky nav would cover the top of a section shot, so let it scroll away.
    await page.addStyleTag({ content: '.nav { position: static !important; }' })
    for (const id of ['why', 'agents', 'how', 'showcase', 'install']) {
      const section = page.locator(`#${id}`)
      await section.scrollIntoViewIfNeeded()
      await page.waitForTimeout(300)
      await section.screenshot({ path: path.join(out, `${s.name}-${id}.png`) })
    }
    await page.close()
    console.log(`saved ${s.name}`)
  }
  // One frame halfway through the theme switch, where dark spreads from the button.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', deviceScaleFactor: 1 })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(800)
  await page.click('[data-theme-toggle]')
  await page.waitForTimeout(280)
  await page.screenshot({ path: path.join(out, 'theme-switch-midway.png') })
  await page.close()
  console.log('saved theme-switch-midway')
} finally {
  await browser.close()
  server.close()
}
console.log(`Screenshots in ${out}`)
