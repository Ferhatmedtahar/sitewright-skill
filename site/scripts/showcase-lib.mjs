// Pure helpers for the showcase: turn a sitewright verify.json into one showcase entry.
// No file access here, so it's easy to test. add-showcase.mjs does the copying.
import path from 'node:path'

export const TARGETS = ['next', 'react-vite', 'vue-vite', 'sveltekit']

/** Find the workspace that holds capture/ and verify-report/ for a given folder. */
export function workspaceCandidates(dir) {
  return [dir, path.join(dir, '.sitewright')]
}

/** The checks verify.json ran, without the preview server (that's plumbing, not a check). */
export function checksFrom(verify) {
  return (verify.steps ?? []).filter((s) => s.name !== 'preview server').map((s) => ({ name: s.name, ok: Boolean(s.ok) }))
}

/** Routes present in the visual comparison, in order. */
export function routesFrom(verify) {
  return [...new Set((verify.visual ?? []).map((v) => String(v.route)))]
}

/**
 * Build a showcase entry plus the list of images to copy.
 * Only numbers that verify.json measured are filled; agent figures come from flags.
 */
export function buildEntry(verify, opts) {
  const slot = Number(opts.slot)
  if (!Number.isInteger(slot) || slot < 1) throw new Error('--slot must be a whole number from 1')
  const routes = routesFrom(verify)
  if (!routes.length) throw new Error('verify.json has no visual comparison. Run verify.mjs with screenshots first.')
  const route = opts.route ? String(opts.route) : routes[0]
  if (!routes.includes(route)) throw new Error(`route ${route} is not in verify.json (has ${routes.join(', ')})`)
  const rows = verify.visual.filter((v) => String(v.route) === route && typeof v.diffRatio === 'number')
  if (!rows.length) throw new Error(`route ${route} has no measured pixel diff in verify.json`)
  if (opts.target && !TARGETS.includes(opts.target)) throw new Error(`--target must be one of ${TARGETS.join(', ')}`)

  const num = (v, name) => {
    if (v == null || v === '') return null
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a positive number`)
    return n
  }

  const images = []
  for (const r of rows) {
    const w = Number(r.width)
    images.push(
      { kind: 'original', width: w, from: path.join('capture', 'routes', route, `${w}.png`) },
      { kind: 'rebuild', width: w, from: path.join('verify-report', 'shots', r.actualFile ? path.basename(r.actualFile) : `route-${route}-${w}.png`) },
      { kind: 'diff', width: w, from: path.join('verify-report', 'diff', r.diffFile ? path.basename(r.diffFile) : `route-${route}-${w}.png`) },
    )
  }

  const entry = {
    slot,
    title: opts.title || null,
    url: opts.url || null,
    target: opts.target || null,
    route: rows[0].path ?? route,
    verdict: verify.passed ? 'pass' : 'fail',
    verifiedAt: verify.generatedAt ?? null,
    widths: rows.map((r) => Number(r.width)),
    visual: rows.map((r) => ({
      width: Number(r.width),
      diffRatio: round(r.diffRatio),
      heightDelta: round(r.heightDelta ?? 0),
    })),
    checks: checksFrom(verify),
    agent: {
      tokens: num(opts.tokens, '--tokens'),
      minutes: num(opts.minutes, '--minutes'),
      model: opts.model || null,
    },
  }
  return { entry, images }
}

/** Put an entry into the showcase data, replacing its slot. */
export function placeEntry(data, entry) {
  const examples = [...(data.examples ?? [])].filter((e) => e.slot !== entry.slot)
  examples.push(entry)
  examples.sort((a, b) => a.slot - b.slot)
  return { ...data, examples }
}

/** An empty slot, as the site expects it. */
export function emptyEntry(slot) {
  return { slot, title: null, url: null, target: null, route: null, verdict: null, verifiedAt: null, widths: [], visual: [], checks: [], agent: { tokens: null, minutes: null, model: null } }
}

function round(n) {
  return Math.round(Number(n) * 1e6) / 1e6
}
