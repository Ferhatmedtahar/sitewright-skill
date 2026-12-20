import path from 'node:path'

export const TARGETS = ['next', 'react-vite', 'vue-vite', 'sveltekit']

export function workspaceCandidates(dir) {
  return [dir, path.join(dir, '.sitewright')]
}

export function checksFrom(verify) {
  return (verify.steps ?? [])
    .filter((step) => step.name !== 'preview server')
    .map((step) => ({ name: step.name, ok: Boolean(step.ok) }))
}

export function routesFrom(verify) {
  return [...new Set((verify.visual ?? []).map((row) => String(row.route)))]
}

export function buildEntry(verify, opts) {
  const slot = Number(opts.slot)
  if (!Number.isInteger(slot) || slot < 1) throw new Error('--slot must be a whole number from 1')

  const routes = routesFrom(verify)
  if (!routes.length) throw new Error('verify.json has no visual comparison. Run verify.mjs with screenshots first.')

  const route = opts.route ? String(opts.route) : routes[0]
  if (!routes.includes(route)) throw new Error(`route ${route} is not in verify.json (has ${routes.join(', ')})`)

  const rows = verify.visual.filter((row) => String(row.route) === route && typeof row.diffRatio === 'number')
  if (!rows.length) throw new Error(`route ${route} has no measured pixel diff in verify.json`)
  if (opts.target && !TARGETS.includes(opts.target)) {
    throw new Error(`--target must be one of ${TARGETS.join(', ')}`)
  }

  const num = (value, name) => {
    if (value == null || value === '') return null
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`${name} must be a positive number`)
    return parsed
  }

  const images = rows.flatMap((row) => {
    const width = Number(row.width)
    return [
      { kind: 'original', width, from: path.join('capture', 'routes', route, `${width}.png`) },
      {
        kind: 'rebuild',
        width,
        from: path.join(
          'verify-report',
          'shots',
          row.actualFile ? path.basename(row.actualFile) : `route-${route}-${width}.png`,
        ),
      },
      {
        kind: 'diff',
        width,
        from: path.join(
          'verify-report',
          'diff',
          row.diffFile ? path.basename(row.diffFile) : `route-${route}-${width}.png`,
        ),
      },
    ]
  })

  const entry = {
    slot,
    title: opts.title || null,
    url: opts.url || null,
    target: opts.target || null,
    route: rows[0].path ?? route,
    verdict: verify.passed ? 'pass' : 'fail',
    verifiedAt: verify.generatedAt ?? null,
    widths: rows.map((row) => Number(row.width)),
    visual: rows.map((row) => ({
      width: Number(row.width),
      diffRatio: round(row.diffRatio),
      heightDelta: round(row.heightDelta ?? 0),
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

export function placeEntry(data, entry) {
  const examples = [...(data.examples ?? [])].filter((example) => example.slot !== entry.slot)
  examples.push(entry)
  examples.sort((a, b) => a.slot - b.slot)
  return { ...data, examples }
}

export function emptyEntry(slot) {
  return {
    slot,
    title: null,
    url: null,
    target: null,
    route: null,
    verdict: null,
    verifiedAt: null,
    widths: [],
    visual: [],
    checks: [],
    agent: { tokens: null, minutes: null, model: null },
  }
}

function round(number) {
  return Math.round(Number(number) * 1e6) / 1e6
}
