#!/usr/bin/env node
// Draws the README diagram in the brand's light and dark themes:
//   docs/images/flow-light.svg, docs/images/flow-dark.svg
// The README shows one or the other with <picture> and prefers-color-scheme,
// which follows GitHub's own theme setting.
//
//   node tools/flow_diagram.mjs          # write both files
//   node tools/flow_diagram.mjs --check  # exit 1 when the files are out of date
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Colours from docs/brand/tokens.css. No accent: contrast does the work.
const THEMES = {
  light: { panel: '#F4F4F4', chip: '#FFFFFF', line: '#E3E3E3', ink: '#141414', ink2: '#3D3D3D', muted: '#6B6B6B', wire: '#ADADAD', card: '#141414', cardInk: '#FFFFFF', cardMuted: '#A3A3A3', cardRing: '#5C5C5C', logo: 'logo-dark.svg' },
  dark: { panel: '#1A1A1A', chip: '#0E0E0E', line: '#2B2B2B', ink: '#F2F2F2', ink2: '#CFCFCF', muted: '#9A9A9A', wire: '#5C5C5C', card: '#F2F2F2', cardInk: '#141414', cardMuted: '#5C5C5C', cardRing: '#ADADAD', logo: 'logo.svg' },
}

const FONT = "'Geist', 'Inter', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"
const DISPLAY = "'Bricolage Grotesque', 'Geist', 'Inter', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The logo's shapes (mark + outlined wordmark), without its <svg> wrapper and <title>. */
function logoShapes(file) {
  const svg = readFileSync(path.join(root, 'docs/brand', file), 'utf8')
  return svg
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<title[^>]*>[\s\S]*?<\/title>/, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n    ')
}

// Small line icons, 20×20, drawn with the current stroke.
const ICONS = {
  site: '<rect x="2" y="3.5" width="16" height="13" rx="3"/><path d="M2 7.5h16"/>',
  page: '<rect x="4" y="2.5" width="12" height="15" rx="3"/><path d="M7 7h6M7 10h6M7 13h4"/>',
  section: '<rect x="2" y="3.5" width="16" height="13" rx="3" stroke-dasharray="2.5 2"/><rect x="5" y="7.5" width="10" height="5" rx="1.5"/>',
  repo: '<path d="M4 5.5a2 2 0 0 1 2-2h3.2l1.6 2H14a2 2 0 0 1 2 2V14.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M8 10.5l-1.6 1.5L8 13.5M12 10.5l1.6 1.5L12 13.5"/>',
}

const STEPS = [
  ['Scan', 'the site and your project'],
  ['Pick', 'keep, change or drop each section'],
  ['Plan', 'in your codebase and your brand'],
  ['Build', 'section by section, after your yes'],
  ['Check', 'motion and layout at every size'],
]

// Device outlines for "every screen size": phone, tablet, laptop, desktop.
const DEVICES = [
  { w: 14, h: 24, label: '390' },
  { w: 22, h: 28, label: '768' },
  { w: 32, h: 21, label: '1024' },
  { w: 40, h: 25, label: '1440' },
]

export function flowSvg(themeName) {
  const t = THEMES[themeName]
  const W = 960
  const H = 520
  const out = []
  const push = (s) => out.push(s)

  push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title desc">`)
  push('  <title id="title">sitewright: from any public site to your own project</title>')
  push('  <desc id="desc">A whole site, one page or one section of any public site goes into sitewright. It scans the site and your project, lets you keep, change or drop each section, plans in your codebase and your brand, builds section by section after your approval, and checks motion and layout at every screen size. The result goes into your existing codebase, or a new Next.js 16, React plus Vite, Vue plus Vite or SvelteKit project.</desc>')
  push(`  <rect width="${W}" height="${H}" rx="32" fill="${t.panel}"/>`)

  // ---------- left: what goes in ----------
  const leftX = 40
  push(`  <g font-family="${FONT}">`)
  push(`    <text x="${leftX}" y="62" font-size="12" font-weight="600" letter-spacing="1.4" fill="${t.muted}">ANY PUBLIC SITE</text>`)
  const inputs = [['site', 'A whole site'], ['page', 'One page'], ['section', 'One section']]
  const inY = [92, 148, 204]
  inputs.forEach(([icon, label], i) => {
    const y = inY[i]
    push(`    <rect x="${leftX}" y="${y}" width="230" height="44" rx="22" fill="${t.chip}" stroke="${t.line}"/>`)
    push(`    <g transform="translate(${leftX + 16} ${y + 12})" fill="none" stroke="${t.ink}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</g>`)
    push(`    <text x="${leftX + 46}" y="${y + 27.5}" font-size="15" font-weight="600" fill="${t.ink}">${esc(label)}</text>`)
  })
  push(`    <text x="${leftX}" y="300" font-size="12" font-weight="600" letter-spacing="1.4" fill="${t.muted}">BUILT WITH ANYTHING</text>`)
  ;['Next.js · Nuxt · React · Vite', 'Vue · Svelte · Astro', 'Webflow · Framer · WordPress'].forEach((line, i) => {
    push(`    <text x="${leftX}" y="${328 + i * 24}" font-size="14" fill="${t.ink2}">${esc(line)}</text>`)
  })
  push('  </g>')

  // ---------- centre: sitewright ----------
  const cardX = 322
  const cardY = 40
  const cardW = 316
  const cardH = 440
  // Wires from the inputs into the card, and from the card to the outputs.
  push(`  <g fill="none" stroke="${t.wire}" stroke-width="1.6" stroke-linecap="round">`)
  for (const y of inY) push(`    <path d="M${leftX + 230} ${y + 22} C ${leftX + 262} ${y + 22}, ${cardX - 30} 230, ${cardX} 230"/>`)
  push('  </g>')

  push(`  <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="28" fill="${t.card}"/>`)
  push(`  <g transform="translate(${cardX + 28} ${cardY + 28}) scale(0.5)">`)
  push(`    ${logoShapes(t.logo)}`)
  push('  </g>')
  push(`  <g font-family="${FONT}">`)
  STEPS.forEach(([title, sub], i) => {
    const y = cardY + 100 + i * 56
    const cx = cardX + 40
    push(`    <circle cx="${cx}" cy="${y + 8}" r="12" fill="none" stroke="${t.cardRing}" stroke-width="1.4"/>`)
    push(`    <text x="${cx}" y="${y + 12.5}" font-size="12" font-weight="600" text-anchor="middle" fill="${t.cardInk}">${i + 1}</text>`)
    push(`    <text x="${cx + 26}" y="${y + 8}" font-family="${DISPLAY}" font-size="16" font-weight="650" fill="${t.cardInk}">${esc(title)}</text>`)
    push(`    <text x="${cx + 26}" y="${y + 27}" font-size="13" fill="${t.cardMuted}">${esc(sub)}</text>`)
  })
  // Screen sizes row under step 5.
  let dx = cardX + 59
  const baseY = cardY + cardH - 30
  DEVICES.forEach((d) => {
    push(`    <rect x="${dx}" y="${baseY - d.h - 12}" width="${d.w}" height="${d.h}" rx="${d.w < 20 ? 3.5 : 3}" fill="none" stroke="${t.cardInk}" stroke-width="1.4"/>`)
    push(`    <text x="${dx + d.w / 2}" y="${baseY + 2}" font-size="11" text-anchor="middle" fill="${t.cardMuted}">${d.label}</text>`)
    dx += d.w + 30
  })
  push('  </g>')

  // ---------- right: where it goes ----------
  const rightX = 690
  const rightW = 230
  const outYs = [212, 260, 308, 356]
  push(`  <g fill="none" stroke="${t.wire}" stroke-width="1.6" stroke-linecap="round">`)
  push(`    <path d="M${cardX + cardW} 230 C ${cardX + cardW + 26} 230, ${rightX - 26} 124, ${rightX} 124"/>`)
  for (const y of outYs) push(`    <path d="M${cardX + cardW} 230 C ${cardX + cardW + 26} 230, ${rightX - 26} ${y + 18}, ${rightX} ${y + 18}"/>`)
  push('  </g>')
  push(`  <g font-family="${FONT}">`)
  push(`    <text x="${rightX}" y="62" font-size="12" font-weight="600" letter-spacing="1.4" fill="${t.muted}">YOUR PROJECT</text>`)
  push(`    <rect x="${rightX}" y="90" width="${rightW}" height="68" rx="22" fill="${t.chip}" stroke="${t.ink}" stroke-width="1.6"/>`)
  push(`    <g transform="translate(${rightX + 16} 104)" fill="none" stroke="${t.ink}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS.repo}</g>`)
  push(`    <text x="${rightX + 46}" y="120" font-size="15" font-weight="600" fill="${t.ink}">Your codebase</text>`)
  push(`    <text x="${rightX + 46}" y="140" font-size="12.5" fill="${t.muted}">your own folders and styles</text>`)
  push(`    <text x="${rightX}" y="196" font-size="12" font-weight="600" letter-spacing="1.4" fill="${t.muted}">OR A NEW ONE</text>`)
  ;['Next.js 16', 'React + Vite', 'Vue + Vite', 'SvelteKit'].forEach((name, i) => {
    const y = outYs[i]
    push(`    <rect x="${rightX}" y="${y}" width="${rightW}" height="36" rx="18" fill="${t.chip}" stroke="${t.line}"/>`)
    push(`    <text x="${rightX + 18}" y="${y + 23}" font-size="14" font-weight="600" fill="${t.ink}">${esc(name)}</text>`)
  })
  push('  </g>')

  // ---------- footer ----------
  push(`  <text x="${W / 2}" y="${H - 14}" font-family="${FONT}" font-size="13" text-anchor="middle" fill="${t.muted}">Adapts the parts you pick into your brand, or rebuilds a site you own.</text>`)
  push('</svg>')
  return out.join('\n') + '\n'
}

const files = { light: 'docs/images/flow-light.svg', dark: 'docs/images/flow-dark.svg' }
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  let stale = 0
  for (const [theme, rel] of Object.entries(files)) {
    const svg = flowSvg(theme)
    const file = path.join(root, rel)
    if (check) {
      let current = ''
      try { current = readFileSync(file, 'utf8') } catch { /* missing */ }
      if (current !== svg) { console.error(`${rel} is out of date: run node tools/flow_diagram.mjs`); stale++ }
    } else {
      writeFileSync(file, svg)
      console.log(`wrote ${rel}`)
    }
  }
  process.exit(stale ? 1 : 0)
}
