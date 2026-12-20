/**
 * Sections of a captured page: parsing `--section` queries, the pick list the
 * user decides from, and motion compared across screen sizes. Pure functions.
 */

import { skillPath } from './guides.mjs'

/**
 * `--section` value → query.
 *   "#pricing", ".hero", "main > section:nth-of-type(3)"  → CSS selector
 *   "text:Pricing" or plain words ("Our work")             → heading / label text
 *   "band:3"                                               → third band in sections.json
 */
export function parseSectionQuery(raw) {
  const v = String(raw ?? '').trim()
  if (!v) return null
  if (/^text:/i.test(v)) return { type: 'text', value: v.slice(5).trim() }
  if (/^band:\d+$/i.test(v)) return { type: 'index', value: Number(v.slice(5)) }
  if (/^selector:/i.test(v)) return { type: 'selector', value: v.slice(9).trim() }
  // Looks like CSS: starts with # . [, uses a combinator or pseudo-class, is tag.class, or a landmark tag.
  if (/^[#.[]/.test(v) || /[>:[]/.test(v) || /^[a-z][a-z0-9-]*(\.[\w-]+)+$/i.test(v) || /^(header|footer|nav|main|section|aside|article)$/i.test(v)) {
    return { type: 'selector', value: v }
  }
  return { type: 'text', value: v }
}

/** Short label for a band: its heading, aria-label, id or tag. */
export function sectionLabel(s) {
  if (s.role === 'banner' || s.tag === 'header') return s.heading ? `Header (${s.heading})` : 'Header'
  if (s.role === 'contentinfo' || s.tag === 'footer') return 'Footer'
  if (s.role === 'navigation' || s.tag === 'nav') return 'Navigation'
  return s.heading || s.ariaLabel || (s.id ? `#${s.id}` : null) || s.excerpt?.slice(0, 50) || s.tag
}

/** What a band holds, in a few words: "3 headings, 6 images, 2 reveals". */
export function sectionContents(s, revealCount = 0) {
  const c = s.counts ?? {}
  const parts = []
  const add = (n, one, many) => { if (n) parts.push(`${n} ${n === 1 ? one : many}`) }
  add(c.images, 'image', 'images')
  add(c.videos, 'video', 'videos')
  add(c.canvases, 'canvas', 'canvases')
  add(c.buttons, 'button', 'buttons')
  add(c.links, 'link', 'links')
  add(c.inputs, 'field', 'fields')
  add(revealCount, 'animated element', 'animated elements')
  return parts.join(', ') || 'text only'
}

/** Count reveal records whose example selectors start inside a band's selector. */
export function revealsInSection(reveals = [], selector = '') {
  if (!selector) return 0
  let n = 0
  for (const r of reveals) for (const ex of r.examples ?? []) if (String(ex).startsWith(selector) || String(ex).includes(selector.replace(/^body > /, ''))) n++
  return n
}

/**
 * The pick list (SECTIONS.md): one table per route the user decides from.
 * The agent fills the "Recommend" and "Why" columns; the user fills "Decision".
 * @param {Array<{ index, url, sections, reveals }>} routes
 */
export function sectionsMarkdown(routes = [], { mode = 'adapt' } = {}) {
  const md = []
  md.push('# Sections to keep, change or drop', '')
  md.push(`Mode: **${mode}**. One row per band of each captured page, top to bottom. Crops are in \`capture/routes/N/sections/\`.`, '')
  md.push('How to use this file:', '')
  md.push(`1. The agent fills **Recommend** (keep, change, drop) and **Why**, after reading \`${skillPath('references/design-guide.md')}\` and, in adapt and section mode, \`${skillPath('references/design-rules.md')}\` (say in **Why** what the rules change: an eyebrow dropped, a gradient made flat), and what it knows about the user's project.`)
  md.push('2. The user fills **Decision** and, for "change", what to change (copy, colours, layout, motion, or "use my design").')
  md.push('3. Nothing gets built until every row has a decision. Rows marked drop are left out of the plan.', '')
  for (const r of routes) {
    md.push(`## Route ${r.index}: ${r.url}`, '')
    if (!r.sections?.length) {
      md.push('_No sections found (the page may render into a canvas or an iframe). Pick parts by screenshot instead._', '')
      continue
    }
    md.push('| # | Section | Holds | Height | Crop | Recommend | Why | Decision |', '|---|---|---|---|---|---|---|---|')
    for (const s of r.sections) {
      const reveals = revealsInSection(r.reveals, s.selector)
      md.push(`| ${s.index} | ${escapeCell(sectionLabel(s))} \`${escapeCell(s.selector)}\` | ${sectionContents(s, reveals)} | ${s.height}px | ${s.crop ? `\`${s.crop}\`` : '—'} |  |  |  |`)
    }
    md.push('')
  }
  md.push('To capture one section on its own (screenshots at every screen size, layout per size, its motion only):', '')
  md.push('```bash', 'node $SKILL/scripts/capture.mjs <url> --section "text:Pricing"   # or a CSS selector, or band:3', '```', '')
  return md.join('\n')
}

const escapeCell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')

/**
 * Compare motion recorded at several widths: which reveal patterns and
 * animations exist at every width, and which only at some.
 * @param {Record<number, { reveals: Array, animations: Array, sticky?: Array }>} byWidth
 */
export function compareMotionByWidth(byWidth = {}) {
  const widths = Object.keys(byWidth).map(Number).sort((a, b) => a - b)
  const revealKeys = new Map()
  const animKeys = new Map()
  for (const w of widths) {
    const m = byWidth[w] ?? {}
    for (const r of m.reveals ?? []) {
      const k = `${r.trigger} · ${r.change}`
      if (!revealKeys.has(k)) revealKeys.set(k, {})
      revealKeys.get(k)[w] = r.count
    }
    for (const a of m.animations ?? []) {
      const k = a.name ?? a.kind ?? 'animation'
      if (!animKeys.has(k)) animKeys.set(k, {})
      animKeys.get(k)[w] = (animKeys.get(k)[w] ?? 0) + 1
    }
  }
  const rows = (map) => [...map.entries()].map(([key, counts]) => ({
    key,
    counts: Object.fromEntries(widths.map((w) => [w, counts[w] ?? 0])),
    everywhere: widths.every((w) => (counts[w] ?? 0) > 0),
  }))
  const reveals = rows(revealKeys)
  const animations = rows(animKeys)
  return {
    widths,
    reveals,
    animations,
    differs: [...reveals, ...animations].some((r) => !r.everywhere),
    totals: Object.fromEntries(widths.map((w) => [w, {
      revealed: (byWidth[w]?.reveals ?? []).reduce((n, r) => n + (r.count ?? 0), 0),
      animations: (byWidth[w]?.animations ?? []).length,
      sticky: (byWidth[w]?.sticky ?? []).length,
    }])),
  }
}

/** Markdown table for compareMotionByWidth(). */
export function motionByWidthMarkdown(cmp) {
  if (!cmp?.widths?.length) return ''
  const head = `| Motion | ${cmp.widths.map((w) => `${w}px`).join(' | ')} |`
  const sep = `|---|${cmp.widths.map(() => '---').join('|')}|`
  const md = [head, sep]
  md.push(`| Elements revealed while scrolling | ${cmp.widths.map((w) => cmp.totals[w].revealed).join(' | ')} |`)
  md.push(`| Running animations | ${cmp.widths.map((w) => cmp.totals[w].animations).join(' | ')} |`)
  md.push(`| Sticky elements | ${cmp.widths.map((w) => cmp.totals[w].sticky).join(' | ')} |`)
  for (const r of [...cmp.reveals, ...cmp.animations].filter((x) => !x.everywhere).slice(0, 12)) {
    md.push(`| only some sizes: ${escapeCell(r.key).slice(0, 90)} | ${cmp.widths.map((w) => r.counts[w] || '—').join(' | ')} |`)
  }
  return md.join('\n')
}
