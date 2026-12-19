/**
 * Turn the raw motion probes recorded while scrolling (probes.mjs) into
 * patterns an agent can re-implement: "12 cards swap opacity-0 translate-y-8
 * for opacity-100 translate-y-0 when their top reaches ~85% of the viewport".
 *
 * Pure functions: safe to unit test without a browser.
 */

const tokens = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean)

/** Classes removed and added between two class attribute values. */
export function classDiff(before, after) {
  const a = new Set(tokens(before))
  const b = new Set(tokens(after))
  return {
    removed: [...a].filter((c) => !b.has(c)).sort(),
    added: [...b].filter((c) => !a.has(c)).sort(),
  }
}

const MOTION_PROPS = ['opacity', 'transform', 'translate', 'scale', 'rotate', 'visibility', 'clip-path', 'filter', 'height', 'width', 'max-height', 'top', 'left']

/** Parse the motion-relevant declarations of an inline style attribute. */
export function parseStyle(style) {
  const out = {}
  for (const decl of String(style ?? '').split(';')) {
    const i = decl.indexOf(':')
    if (i < 0) continue
    const prop = decl.slice(0, i).trim().toLowerCase()
    if (MOTION_PROPS.includes(prop) || prop.startsWith('--')) out[prop] = decl.slice(i + 1).trim()
  }
  return out
}

/** Classify when a change fired, based on scroll position and where the element was. */
export function triggerOf(rec) {
  if ((rec.changes ?? 1) >= 8 && rec.lastScrollY !== rec.firstScrollY) return 'scroll-linked'
  if (!rec.firstScrollY) return 'on-load'
  const vh = rec.viewportHeight || 900
  if (rec.viewportTop != null && rec.viewportTop > -vh * 0.5 && rec.viewportTop < vh * 1.25) return 'on-enter-viewport'
  return 'on-scroll'
}

const NOISE_CLASSES = /^(lenis|lenis-smooth|lenis-scrolling|lenis-stopped|is-scrolling|scrolling|has-scroll-scrolling|has-scroll-smooth)$/

/**
 * Group per-element change records into reusable patterns.
 * @param {Array} changes - __sitewrightReport().changes
 */
export function summarizeReveals(changes = []) {
  const groups = new Map()
  for (const rec of changes) {
    const trigger = triggerOf(rec)
    const parts = []
    let kind = 'attribute'
    if (rec.attributes?.includes('class')) {
      const d = classDiff(rec.before?.class, rec.after?.class)
      d.removed = d.removed.filter((c) => !NOISE_CLASSES.test(c))
      d.added = d.added.filter((c) => !NOISE_CLASSES.test(c))
      if (d.removed.length || d.added.length) {
        kind = 'class-toggle'
        parts.push(`class: -[${d.removed.join(' ')}] +[${d.added.join(' ')}]`)
      }
    }
    if (rec.attributes?.includes('style')) {
      const a = parseStyle(rec.before?.style)
      const b = parseStyle(rec.after?.style)
      const props = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]).sort()
      if (props.length) {
        if (kind !== 'class-toggle') kind = 'inline-style'
        // Scroll-linked styles change every frame: group them by property only.
        parts.push(trigger === 'scroll-linked'
          ? `style(${props.join(',')}) continuous`
          : `style: ${props.map((p) => `${p} ${a[p] ?? '∅'} → ${b[p] ?? '∅'}`).join('; ')}`)
      }
    }
    for (const attr of (rec.attributes || []).filter((x) => x !== 'class' && x !== 'style')) {
      if (rec.before?.[attr] !== rec.after?.[attr]) parts.push(`${attr}: ${rec.before?.[attr] ?? '∅'} → ${rec.after?.[attr] ?? '∅'}`)
    }
    if (!parts.length) continue
    const key = `${trigger}|${parts.join(' | ')}`
    if (!groups.has(key)) groups.set(key, { kind, trigger, change: parts.join(' | '), count: 0, examples: [], tags: new Set(), revealRatios: [] })
    const g = groups.get(key)
    g.count++
    g.tags.add(rec.tag)
    if (g.examples.length < 5) g.examples.push(rec.selector)
    if (trigger === 'on-enter-viewport' && rec.viewportTop != null && rec.viewportHeight) g.revealRatios.push(rec.viewportTop / rec.viewportHeight)
  }
  return [...groups.values()]
    .map((g) => ({
      kind: g.kind,
      trigger: g.trigger,
      change: g.change,
      count: g.count,
      tags: [...g.tags],
      examples: g.examples,
      // Where in the viewport the element's top was when the change fired (0 = top edge, 1 = bottom edge).
      revealAt: g.revealRatios.length ? Math.round((g.revealRatios.reduce((x, y) => x + y, 0) / g.revealRatios.length) * 100) / 100 : null,
    }))
    .sort((a, b) => b.count - a.count)
}

/** Deduplicate animation samples taken at several scroll positions. */
export function mergeAnimationSamples(samples = []) {
  const map = new Map()
  for (const sample of samples) {
    for (const a of sample.animations || []) {
      const key = `${a.selector}|${a.pseudo ?? ''}|${a.kind}|${a.name}`
      if (!map.has(key)) map.set(key, { ...a, firstSeenAtScrollY: a.atScrollY, seenCount: 0 })
      map.get(key).seenCount++
    }
  }
  return [...map.values()].map(({ atScrollY, ...rest }) => ({
    ...rest,
    loop: rest.iterations === 'infinite' || rest.iterations === Infinity,
    startedByScroll: (rest.firstSeenAtScrollY ?? 0) > 0,
  }))
}

/** Collapse IntersectionObserver instances that share the same options. */
export function summarizeObservers(io = []) {
  const map = new Map()
  for (const o of io) {
    const key = `${JSON.stringify(o.threshold)}|${o.rootMargin}|${o.root ?? ''}`
    if (!map.has(key)) map.set(key, { threshold: o.threshold, rootMargin: o.rootMargin, root: o.root, instances: 0, observed: 0, examples: [] })
    const g = map.get(key)
    g.instances++
    g.observed += o.observed || 0
    for (const t of o.targets || []) if (g.examples.length < 6 && !g.examples.includes(t)) g.examples.push(t)
  }
  return [...map.values()].sort((a, b) => b.observed - a.observed)
}

/** Plain-language summary lines for INVENTORY.md and the agent. */
export function describeMotion(m = {}) {
  const lines = []
  const libs = Object.keys(m.libraries || {})
  if (libs.length) lines.push(`Animation/scroll libraries on the page: ${libs.join(', ')}.`)
  if (m.libraries?.gsap?.scrollTriggers?.length) {
    const st = m.libraries.gsap.scrollTriggers
    lines.push(`GSAP ScrollTrigger: ${st.length} trigger(s)${st.some((t) => t.pin) ? `, ${st.filter((t) => t.pin).length} pinned` : ''}${st.some((t) => t.scrub) ? `, ${st.filter((t) => t.scrub).length} scrubbed` : ''}.`)
  }
  if (m.smoothScroll) lines.push('Smooth scrolling is enabled on html/body.')
  if (m.observers?.length) {
    const total = m.observers.reduce((n, o) => n + o.observed, 0)
    lines.push(`IntersectionObserver: ${m.observers.length} option set(s), ${total} element(s) observed (e.g. threshold ${JSON.stringify(m.observers[0].threshold)}, rootMargin ${m.observers[0].rootMargin}).`)
  }
  const reveals = (m.reveals || []).filter((r) => r.trigger === 'on-enter-viewport')
  if (reveals.length) lines.push(`Scroll reveals: ${reveals.reduce((n, r) => n + r.count, 0)} element(s) in ${reveals.length} pattern(s); top pattern: ${reveals[0].change}${reveals[0].revealAt != null ? ` at ~${Math.round(reveals[0].revealAt * 100)}% of viewport height` : ''}.`)
  const linked = (m.reveals || []).filter((r) => r.trigger === 'scroll-linked')
  if (linked.length) lines.push(`Scroll-linked (scrub/parallax) styles on ${linked.reduce((n, r) => n + r.count, 0)} element(s): ${linked.slice(0, 3).map((r) => r.change).join('; ')}.`)
  const loops = (m.animations || []).filter((a) => a.loop)
  if (loops.length) lines.push(`Looping animations: ${loops.length} (${[...new Set(loops.map((a) => a.name).filter(Boolean))].slice(0, 6).join(', ') || 'unnamed'}).`)
  const once = (m.animations || []).filter((a) => !a.loop && a.startedByScroll)
  if (once.length) lines.push(`One-shot animations started while scrolling: ${once.length}.`)
  if (m.waapi?.length) lines.push(`Element.animate() calls (WAAPI / Motion / Framer Motion): ${m.waapi.length}.`)
  if (m.scrollDriven?.length) lines.push(`CSS scroll-driven animations (animation-timeline): ${m.scrollDriven.length}.`)
  if (m.sticky?.length) lines.push(`Sticky elements: ${m.sticky.length}.`)
  if (m.inserted?.length) lines.push(`Content inserted while scrolling (lazy sections / infinite lists): ${m.inserted.reduce((n, i) => n + i.added, 0)} node(s).`)
  if (m.listeners && Object.keys(m.listeners).length) lines.push(`Listeners: ${Object.entries(m.listeners).map(([k, v]) => `${k}×${v}`).join(', ')}; requestAnimationFrame calls: ${m.raf ?? 0}.`)
  if (!lines.length) lines.push('No scroll or animation behaviour detected: a static page.')
  return lines
}
