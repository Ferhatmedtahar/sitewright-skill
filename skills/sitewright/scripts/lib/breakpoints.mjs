/**
 * Screen sizes to test a page at, taken from the page's own CSS.
 *
 * A layout (and its animations) can only change where a media query starts or
 * stops matching, so one viewport width inside each range between two
 * breakpoints covers every layout the page has. Pure functions: no browser.
 */

const PX_PER_EM = 16
// Widths people actually use, tried first inside each range.
export const PREFERRED_WIDTHS = [390, 768, 1024, 1440, 1280, 1920, 360, 414, 834, 1366, 1536, 600, 1100]
export const DEFAULT_WIDTHS = [390, 768, 1440]

/** Every `@media …` prelude in a stylesheet's text (nested ones included). */
export function mediaConditionsFromCss(css = '') {
  const out = []
  const re = /@media\s+([^{;]+)\{/gi
  let m
  while ((m = re.exec(String(css)))) out.push(m[1].trim())
  return out
}

const toPx = (value, unit) => {
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  if (unit === 'em' || unit === 'rem') return n * PX_PER_EM
  if (unit === 'px' || unit === '') return n
  return null
}

/**
 * Widths at which a layout can change, from media query conditions.
 * `min-width: X` changes at X; `max-width: X` changes at X + 1 (the first width
 * where it stops matching). Range syntax (`width >= 768px`, `600px < width`) too.
 */
export function breakpointsFrom(conditions = []) {
  const points = new Set()
  const add = (px, inclusiveUpper) => {
    if (px == null) return
    const p = Math.round(inclusiveUpper ? px + 1 : px)
    if (p > 0) points.add(p)
  }
  for (const raw of conditions) {
    const c = String(raw).toLowerCase()
    // Only viewport width matters here; skip print-only and height-only queries.
    if (/^\s*print\b/.test(c)) continue
    for (const m of c.matchAll(/(min|max)-width\s*:\s*([\d.]+)\s*(px|em|rem)?/g)) add(toPx(m[2], m[3] ?? 'px'), m[1] === 'max')
    // Range syntax: "width >= 768px", "width < 40em", "600px <= width".
    for (const m of c.matchAll(/(?<![-\w])width\s*(<=|>=|<|>)\s*([\d.]+)\s*(px|em|rem)?/g)) {
      const px = toPx(m[2], m[3] ?? 'px')
      // width >= X and width < X change at X; width > X and width <= X change at X + 1.
      add(px, m[1] === '>' || m[1] === '<=')
    }
    for (const m of c.matchAll(/([\d.]+)\s*(px|em|rem)?\s*(<=|>=|<|>)\s*width(?![-\w])/g)) {
      const px = toPx(m[1], m[2] ?? 'px')
      // X <= width and X > width change at X; X < width and X >= width change at X + 1.
      add(px, m[3] === '<' || m[3] === '>=')
    }
  }
  return [...points].sort((a, b) => a - b)
}

/** Split [min, max] at the breakpoints into ranges: [{ from, to }]. */
export function layoutRanges(points = [], { min = 320, max = 1920 } = {}) {
  const inside = points.filter((p) => p > min && p <= max)
  const ranges = []
  let from = min
  for (const p of inside) {
    if (p - 1 >= from) ranges.push({ from, to: p - 1 })
    from = p
  }
  if (from <= max) ranges.push({ from, to: max })
  return ranges
}

/** One representative width for a range: a common device width when one fits, else the middle. */
export function representativeWidth({ from, to }) {
  const preferred = PREFERRED_WIDTHS.find((w) => w >= from && w <= to)
  return preferred ?? Math.round((from + to) / 2)
}

/**
 * Widths that cover every layout the CSS defines, at most `limit`.
 * When there are more ranges than `limit`, keep the ones that hold the common
 * phone, tablet, laptop and desktop widths, then the widest of the rest.
 * Always includes the widths in `include` (e.g. the main capture width).
 */
export function pickWidths(conditions = [], { min = 320, max = 1920, limit = 6, include = [] } = {}) {
  const points = breakpointsFrom(conditions)
  if (!points.length) return [...new Set([...DEFAULT_WIDTHS, ...include])].sort((a, b) => a - b)
  const ranges = layoutRanges(points, { min, max }).map((r) => ({ ...r, width: representativeWidth(r), size: r.to - r.from }))
  const anchors = [390, 768, 1024, 1440]
  const score = (r) => (anchors.some((a) => a >= r.from && a <= r.to) ? 100000 : 0) + r.size
  const forced = include.filter(Boolean)
  const room = Math.max(1, limit - forced.filter((w) => !ranges.some((r) => r.width === w)).length)
  const chosen = [...ranges].sort((a, b) => score(b) - score(a)).slice(0, room).map((r) => r.width)
  // A forced width replaces the representative of the range it falls in.
  const out = new Set(chosen)
  for (const w of forced) {
    const r = ranges.find((x) => w >= x.from && w <= x.to)
    if (r) out.delete(r.width)
    out.add(w)
  }
  return [...out].sort((a, b) => a - b)
}

/** Parse a `--motion-widths` value: "auto", "none" or "390,768,1440". */
export function parseWidthsOption(value) {
  const v = String(value ?? 'auto').trim().toLowerCase()
  if (v === 'auto' || v === '') return 'auto'
  if (v === 'none' || v === 'off') return []
  return [...new Set(v.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n >= 200 && n <= 4000))].sort((a, b) => a - b)
}
