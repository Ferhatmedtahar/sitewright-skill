#!/usr/bin/env node
// Screenshots of the README diagram as GitHub shows it, in light and dark:
// the <picture> on GitHub's page colours, at the README's 860px width.
//
//   node tools/readme_shots.mjs [out-dir]     # default site/.shots
//
// Uses the Playwright copy installed for the skill (skills/sitewright/node_modules).
import { mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.resolve(process.argv[2] ?? path.join(root, 'site', '.shots'))
const { chromium } = createRequire(path.join(root, 'skills/sitewright/package.json'))('playwright')

const themes = [
  { name: 'light', bg: '#ffffff', file: 'docs/images/flow-light.svg' },
  { name: 'dark', bg: '#0d1117', file: 'docs/images/flow-dark.svg' },
]
await mkdir(out, { recursive: true })
const browser = await chromium.launch()
try {
  for (const t of themes) {
    const svg = await readFile(path.join(root, t.file), 'utf8')
    const page = await browser.newPage({ viewport: { width: 940, height: 600 }, colorScheme: t.name, deviceScaleFactor: 2 })
    await page.setContent(`<!doctype html><html><body style="margin:0;padding:40px;background:${t.bg}"><img id="d" width="860" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body></html>`)
    await page.waitForFunction(() => document.getElementById('d').complete)
    await page.locator('body').screenshot({ path: path.join(out, `readme-flow-${t.name}.png`) })
    await page.close()
    console.log(`saved readme-flow-${t.name}.png`)
  }
} finally {
  await browser.close()
}
