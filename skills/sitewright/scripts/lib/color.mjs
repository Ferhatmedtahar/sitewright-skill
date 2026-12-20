/**
 * Colour parsing and WCAG contrast for the design checks in verify.mjs.
 * Accepts what getComputedStyle returns: rgb()/rgba(), hex, oklch(), oklab(),
 * color(srgb …). Pure functions.
 */

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const num = (s, scale = 1) => {
  const t = String(s).trim()
  if (t === 'none') return 0
  return t.endsWith('%') ? (parseFloat(t) / 100) * scale : parseFloat(t)
}
const alphaOf = (s) => (s == null ? 1 : clamp01(num(s, 1)))

/** OKLab → linear sRGB → gamma sRGB (0..1). */
function oklabToSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b
  const l = l_ ** 3
  const m = m_ ** 3
  const s = s_ ** 3
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  return lin.map((c) => clamp01(c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
}

/** Parse a CSS colour into { r, g, b, a } with r, g, b in 0..255. Returns null when unknown. */
export function parseColor(input) {
  const s = String(input ?? '').trim().toLowerCase()
  if (!s || s === 'currentcolor' || s === 'inherit') return null
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  let m = s.match(/^#([0-9a-f]{3,8})$/)
  if (m) {
    let h = m[1]
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('')
    if (h.length !== 6 && h.length !== 8) return null
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 }
  }
  const args = (body) => body.replace(/,/g, ' ').replace(/\s*\/\s*/, ' / ').split(/\s+/).filter(Boolean)
  const split = (body) => {
    const parts = args(body)
    const slash = parts.indexOf('/')
    return slash > -1 ? { c: parts.slice(0, slash), a: parts[slash + 1] } : { c: parts.slice(0, 3), a: parts[3] }
  }
  m = s.match(/^rgba?\((.*)\)$/)
  if (m) {
    const { c, a } = split(m[1])
    if (c.length < 3) return null
    return { r: Math.round(clamp01(num(c[0], 255) / 255) * 255), g: Math.round(clamp01(num(c[1], 255) / 255) * 255), b: Math.round(clamp01(num(c[2], 255) / 255) * 255), a: alphaOf(a) }
  }
  m = s.match(/^oklch\((.*)\)$/)
  if (m) {
    const { c, a } = split(m[1])
    const L = num(c[0], 1)
    const C = num(c[1], 0.4)
    const H = (num(c[2]) * Math.PI) / 180
    const [r, g, b] = oklabToSrgb(L, C * Math.cos(H), C * Math.sin(H))
    return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255), a: alphaOf(a) }
  }
  m = s.match(/^oklab\((.*)\)$/)
  if (m) {
    const { c, a } = split(m[1])
    const [r, g, b] = oklabToSrgb(num(c[0], 1), num(c[1], 0.4), num(c[2], 0.4))
    return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255), a: alphaOf(a) }
  }
  m = s.match(/^color\(srgb\s+(.*)\)$/)
  if (m) {
    const { c, a } = split(m[1])
    return { r: Math.round(clamp01(num(c[0], 1)) * 255), g: Math.round(clamp01(num(c[1], 1)) * 255), b: Math.round(clamp01(num(c[2], 1)) * 255), a: alphaOf(a) }
  }
  return null
}

/** Paint `top` over `bottom` (bottom is opaque). */
export function composite(top, bottom) {
  const a = top.a ?? 1
  return {
    r: Math.round(top.r * a + bottom.r * (1 - a)),
    g: Math.round(top.g * a + bottom.g * (1 - a)),
    b: Math.round(top.b * a + bottom.b * (1 - a)),
    a: 1,
  }
}

/**
 * The colour behind an element from its background chain (own background
 * first, then each ancestor's). Translucent layers are painted over the ones
 * below; the page canvas is white. Returns null when a layer can't be parsed.
 */
export function effectiveBackground(chain = []) {
  let base = { r: 255, g: 255, b: 255, a: 1 }
  const layers = []
  for (const c of chain) {
    const p = parseColor(c)
    if (!p) return null
    if (p.a === 0) continue
    layers.push(p)
    if (p.a >= 1) break
  }
  for (const layer of layers.reverse()) base = composite(layer, base)
  return base
}

/** WCAG 2 relative luminance. */
export function luminance({ r, g, b }) {
  const ch = (v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
}

/** WCAG 2 contrast ratio between two opaque colours (1..21). */
export function contrastRatio(a, b) {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Large text in WCAG terms: 24px+, or 18.66px+ bold. Needs 3:1 instead of 4.5:1. */
export function isLargeText(fontSizePx, weight) {
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && Number(weight) >= 700)
}

/**
 * Check text samples from the page: [{ selector, text, color, backgrounds, fontSize, fontWeight }].
 * Returns the ones below the WCAG AA minimum, worst first.
 */
export function lowContrast(samples = [], { limit = 15 } = {}) {
  const out = []
  for (const s of samples) {
    const fg = parseColor(s.color)
    const bg = effectiveBackground(s.backgrounds ?? [])
    if (!fg || !bg) continue
    const shown = fg.a < 1 ? composite(fg, bg) : fg
    const ratio = contrastRatio(shown, bg)
    const need = isLargeText(s.fontSize, s.fontWeight) ? 3 : 4.5
    if (ratio < need) out.push({ selector: s.selector, text: s.text, ratio: Math.round(ratio * 100) / 100, need })
  }
  return out.sort((a, b) => a.ratio - b.ratio).slice(0, limit)
}
