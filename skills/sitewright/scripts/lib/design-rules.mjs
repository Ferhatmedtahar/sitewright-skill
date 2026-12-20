// Turns designRuleChecks() results (one per screen width) into the advice
// verify.mjs writes under "Design rules". Pure, so it can be unit tested.
// The rules themselves: references/design-rules.md.

/** Max distinct font sizes per width before the rules complain. */
export const MAX_FONT_SIZES = 4

/**
 * @param {Array<{ path, width, rules }>} perWidth  rules = designRuleChecks() output
 * @returns {Array<{ rule: string, message: string }>}
 */
export function summarizeDesignRules(perWidth = []) {
  const out = []
  const push = (rule, message) => out.push({ rule, message })
  const uniq = (list, key) => {
    const seen = new Set()
    return list.filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true })
  }

  for (const x of perWidth) {
    if (x.rules?.error) { push('check', `The design rule check failed at ${x.path} ${x.width}px: ${x.rules.error}`); continue }
    const sizes = Object.keys(x.rules?.sizes ?? {}).map(Number).sort((a, b) => b - a)
    if (sizes.length > MAX_FONT_SIZES) {
      push('font-sizes', `${x.path} at ${x.width}px uses ${sizes.length} font sizes (${sizes.map((s) => `${s}px`).join(', ')}); the rules allow 3, 4 at most.`)
    }
  }
  const all = (key) => perWidth.flatMap((x) => (x.rules?.[key] ?? []).map((f) => ({ ...f, at: `${x.path} @${x.width}px` })))
  for (const e of uniq(all('eyebrows'), (e) => e.selector).slice(0, 8)) push('eyebrow', `Label above a heading: \`${e.selector}\` "${e.text}" above "${e.heading}" (${e.at}).`)
  for (const g of uniq(all('gradients'), (g) => g.selector).slice(0, 8)) push('gradient', `Gradient ${g.kind}: \`${g.selector}\` (${g.at}).`)
  for (const h of uniq(all('hoverMotion'), (h) => h.selector + h.property).slice(0, 8)) push('hover', `Hover changes ${h.property}: \`${h.selector}\` → \`${h.value}\`.`)
  for (const r of uniq(all('fullRadius'), (r) => r.selector).slice(0, 8)) push('radius', `Fully rounded corners: \`${r.selector}\`${r.text ? ` "${r.text}"` : ''} (${r.size.join('×')} px, ${r.at}).`)
  const lucide = Math.max(0, ...perWidth.map((x) => x.rules?.lucide ?? 0))
  if (lucide) push('icons', `${lucide} Lucide icon(s) on the page; the rules ask for another icon set unless the user's project already uses Lucide.`)
  return out
}
