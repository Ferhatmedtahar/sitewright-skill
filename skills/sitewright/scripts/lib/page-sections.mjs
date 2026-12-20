// In-page functions for sections. Each one is self-contained because Playwright
// serializes it into the page: no imports, no outside variables.

/**
 * The page's top-level bands (header, hero, features, pricing, footer…) in
 * visual order, with what each holds. Used for the pick list and for
 * `--section` lookups.
 */
export function extractSections() {
  const sel = (el) => {
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id)) return `#${el.id}`
    const parts = []
    let node = el
    for (let depth = 0; node && node.nodeType === 1 && node !== document.body && depth < 5; depth++) {
      let part = node.tagName.toLowerCase()
      const cls = (node.getAttribute('class') || '').trim().split(/\s+/).filter((c) => c && /^[A-Za-z_-][\w-]*$/.test(c)).slice(0, 2)
      if (cls.length) part += '.' + cls.join('.')
      const parent = node.parentElement
      if (parent) {
        const same = [...parent.children].filter((c) => c.tagName === node.tagName)
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`
      }
      parts.unshift(part)
      if (node.id && /^[A-Za-z][\w-]*$/.test(node.id)) { parts[0] = `#${node.id}`; break }
      node = parent
    }
    return (node === document.body ? 'body > ' : '') + parts.join(' > ')
  }
  const vw = window.innerWidth
  const visible = (el) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return false
    const r = el.getBoundingClientRect()
    return r.height >= 40 && r.width >= vw * 0.4
  }
  const top = (el) => el.getBoundingClientRect().top + window.scrollY
  // Descend through wrappers that hold a single band-sized child (div#root, div#__next, main > div…).
  const bandsOf = (root, depth = 0) => {
    const kids = [...root.children].filter((c) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META'].includes(c.tagName) && visible(c))
    if (depth < 6 && kids.length === 1 && !/^(HEADER|FOOTER|NAV|SECTION|ARTICLE|ASIDE)$/.test(kids[0].tagName)) return bandsOf(kids[0], depth + 1)
    if (depth < 6 && kids.length === 1 && kids[0].tagName === 'MAIN') return bandsOf(kids[0], depth + 1)
    const out = []
    for (const k of kids) {
      // A <main> among siblings (header, main, footer) is split into its own bands.
      if (k.tagName === 'MAIN' && depth < 6) out.push(...bandsOf(k, depth + 1))
      else out.push(k)
    }
    return out
  }
  const bands = bandsOf(document.body).sort((a, b) => top(a) - top(b))
  const text = (el) => (el.innerText || '').replace(/\s+/g, ' ').trim()
  return bands.slice(0, 60).map((el, i) => {
    const r = el.getBoundingClientRect()
    const heading = el.querySelector('h1,h2,h3,h4,[role=heading]')
    const tag = el.tagName.toLowerCase()
    const role = el.getAttribute('role') || ({ header: 'banner', footer: 'contentinfo', nav: 'navigation' }[tag] ?? null)
    return {
      index: i + 1,
      selector: sel(el),
      tag,
      id: el.id || null,
      role,
      ariaLabel: el.getAttribute('aria-label'),
      heading: heading ? text(heading).slice(0, 120) : null,
      excerpt: text(el).slice(0, 160),
      top: Math.round(top(el)),
      height: Math.round(r.height),
      width: Math.round(r.width),
      counts: {
        headings: el.querySelectorAll('h1,h2,h3,h4,h5,h6').length,
        links: el.querySelectorAll('a[href]').length,
        buttons: el.querySelectorAll('button,[role=button],input[type=submit]').length,
        images: el.querySelectorAll('img,picture,svg image').length,
        svgs: el.querySelectorAll('svg').length,
        videos: el.querySelectorAll('video,iframe').length,
        canvases: el.querySelectorAll('canvas').length,
        inputs: el.querySelectorAll('input:not([type=hidden]),textarea,select').length,
      },
    }
  })
}

/**
 * Find the element for a `--section` query ({ type: 'selector' | 'text' | 'index', value })
 * among the bands extractSections() returned.
 * A text query matches a heading (then climbs to its band) or a band's aria-label or id.
 * Returns { selector, how } or null.
 */
export function findSection({ query, bands = [] }) {
  if (query.type === 'selector') {
    try {
      const el = document.querySelector(query.value)
      return el ? { selector: query.value, how: 'selector' } : null
    } catch {
      return null
    }
  }
  if (query.type === 'index') {
    const b = bands[Number(query.value) - 1]
    return b ? { selector: b.selector, how: `band ${query.value}` } : null
  }
  const needle = String(query.value).toLowerCase().replace(/\s+/g, ' ').trim()
  const bandEls = bands.map((b) => { try { return document.querySelector(b.selector) } catch { return null } })
  const climb = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const i = bandEls.indexOf(n)
      if (i > -1) return bands[i].selector
    }
    return null
  }
  for (const [i, el] of bandEls.entries()) {
    if (!el) continue
    const label = `${el.getAttribute('aria-label') ?? ''} ${el.id ?? ''}`.toLowerCase()
    if (needle && label.includes(needle)) return { selector: bands[i].selector, how: 'band label or id' }
  }
  for (const h of document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')) {
    if ((h.innerText || '').toLowerCase().replace(/\s+/g, ' ').includes(needle)) {
      const s = climb(h)
      if (s) return { selector: s, how: `heading "${(h.innerText || '').trim().slice(0, 60)}"` }
      const box = h.closest('section, article, header, footer, aside')
      if (box) {
        box.setAttribute('data-sitewright-section', '1')
        return { selector: '[data-sitewright-section="1"]', how: `heading "${(h.innerText || '').trim().slice(0, 60)}"` }
      }
    }
  }
  return null
}

/**
 * Layout and type of a section and its descendants at the current width:
 * display, grid/flex, gaps, spacing, type, colours, radii, shadows. Enough to
 * rebuild the section in another design system without reading its CSS.
 */
export function sectionStyles({ selector, max = 160 }) {
  const root = document.querySelector(selector)
  if (!root) return null
  const PROPS = ['display', 'position', 'grid-template-columns', 'grid-template-rows', 'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'gap', 'padding', 'margin', 'width', 'max-width', 'height', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'color', 'background-color', 'background-image', 'border', 'border-radius', 'box-shadow', 'opacity', 'transform', 'overflow', 'z-index']
  const DEFAULTS = { position: 'static', 'flex-direction': 'row', 'flex-wrap': 'nowrap', 'justify-content': 'normal', 'align-items': 'normal', gap: 'normal', padding: '0px', margin: '0px', 'max-width': 'none', 'letter-spacing': 'normal', 'text-transform': 'none', 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'border-radius': '0px', 'box-shadow': 'none', opacity: '1', transform: 'none', overflow: 'visible', 'z-index': 'auto', 'grid-template-columns': 'none', 'grid-template-rows': 'none' }
  const nodes = []
  const walk = (el, depth) => {
    if (nodes.length >= max || depth > 8) return
    const cs = getComputedStyle(el)
    if (cs.display === 'none') return
    const r = el.getBoundingClientRect()
    const style = {}
    for (const p of PROPS) {
      const v = cs.getPropertyValue(p)
      if (!v || DEFAULTS[p] === v) continue
      if (p === 'border' && /^0px/.test(v)) continue
      if ((p === 'width' || p === 'height') && depth > 0) continue
      style[p] = v.length > 160 ? v.slice(0, 160) + '…' : v
    }
    const ownText = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()
    nodes.push({
      depth,
      tag: el.tagName.toLowerCase(),
      class: (el.getAttribute('class') || '').slice(0, 120) || undefined,
      text: ownText ? ownText.slice(0, 80) : undefined,
      box: [Math.round(r.left), Math.round(r.top + window.scrollY), Math.round(r.width), Math.round(r.height)],
      style,
    })
    for (const c of el.children) walk(c, depth + 1)
  }
  walk(root, 0)
  const r = root.getBoundingClientRect()
  return { width: window.innerWidth, rect: [Math.round(r.left), Math.round(r.top + window.scrollY), Math.round(r.width), Math.round(r.height)], nodes }
}

/** Every @media condition the page's stylesheets use (same-origin and inline sheets). */
export function mediaConditions() {
  const out = []
  const visit = (rules) => {
    for (const r of rules) {
      if (r.type === 4) out.push(r.conditionText ?? r.media?.mediaText ?? '')
      if (r.cssRules) try { visit(r.cssRules) } catch { /* ignore */ }
    }
  }
  for (const s of document.styleSheets) {
    try { visit(s.cssRules) } catch { /* cross-origin sheet: read from the downloaded CSS instead */ }
  }
  return [...new Set(out)]
}
