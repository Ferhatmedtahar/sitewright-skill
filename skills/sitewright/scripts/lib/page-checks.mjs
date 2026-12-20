// In-page design checks for verify.mjs. Self-contained: Playwright serializes it
// into the page. Contrast is computed in Node (lib/color.mjs) from these samples.

/**
 * At the current viewport: horizontal overflow and what causes it, text samples
 * with their background chain (for contrast), and tap targets smaller than
 * 44×44 px (checked only on narrow screens), and images without alt text.
 */
export function designChecks({ narrow = false, maxText = 400 } = {}) {
  const sel = (el) => {
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id)) return `#${el.id}`
    const parts = []
    let node = el
    for (let d = 0; node && node.nodeType === 1 && node !== document.body && d < 4; d++) {
      let part = node.tagName.toLowerCase()
      const cls = (node.getAttribute('class') || '').trim().split(/\s+/).filter((c) => c && /^[A-Za-z_-][\w-]*$/.test(c)).slice(0, 2)
      if (cls.length) part += '.' + cls.join('.')
      parts.unshift(part)
      node = node.parentElement
    }
    return parts.join(' > ')
  }
  const vw = document.documentElement.clientWidth
  const shown = (el) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }

  // 1. Horizontal overflow: the page scrolls sideways. Name the widest offenders.
  const overflowX = Math.max(0, document.documentElement.scrollWidth - vw)
  const wide = []
  if (overflowX > 1) {
    for (const el of document.body.querySelectorAll('*')) {
      if (wide.length >= 5) break
      const r = el.getBoundingClientRect()
      // Past the right edge, or past the left edge on right-to-left pages.
      if ((r.right > vw + 1 || r.left < -1) && r.width > 0 && getComputedStyle(el).position !== 'fixed') {
        // Skip children of an element already listed, and anything inside a scroll container.
        if (wide.some((w) => w.el.contains(el))) continue
        let clipped = false
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX
          if (ox === 'hidden' || ox === 'auto' || ox === 'scroll' || ox === 'clip') { clipped = true; break }
        }
        if (!clipped) wide.push({ el, selector: sel(el), right: Math.round(r.right), left: Math.round(r.left) })
      }
    }
  }

  // 2. Text samples for contrast: elements with their own text.
  const texts = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const seen = new Set()
  for (let n = walker.nextNode(); n && texts.length < maxText; n = walker.nextNode()) {
    const t = n.textContent.trim()
    if (t.length < 2) continue
    const el = n.parentElement
    if (!el || seen.has(el) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName) || !shown(el)) continue
    seen.add(el)
    const cs = getComputedStyle(el)
    const backgrounds = []
    let overImage = false
    for (let p = el; p; p = p.parentElement) {
      const pcs = getComputedStyle(p)
      if (pcs.backgroundImage && pcs.backgroundImage !== 'none') { overImage = true; break }
      if (p.tagName === 'VIDEO' || p.tagName === 'CANVAS' || p.tagName === 'IMG') { overImage = true; break }
      // Node paints these layers bottom-up and stops at the first opaque one.
      backgrounds.push(pcs.backgroundColor)
    }
    // Text over a picture, video or gradient can't be checked from colours alone.
    if (overImage) continue
    texts.push({ selector: sel(el), text: t.slice(0, 40), color: cs.color, backgrounds, fontSize: parseFloat(cs.fontSize), fontWeight: cs.fontWeight })
  }

  // 3. Tap targets on narrow screens.
  const smallTargets = []
  if (narrow) {
    for (const el of document.querySelectorAll('button, [role=button], input:not([type=hidden]), select, textarea, summary, a[href]')) {
      if (smallTargets.length >= 15) break
      if (!shown(el)) continue
      const cs = getComputedStyle(el)
      // Links inside running text are exempt (WCAG 2.5.8 inline exception).
      if (el.tagName === 'A' && cs.display === 'inline' && el.parentElement && /^(P|LI|SPAN|TD|DD|BLOCKQUOTE|LABEL)$/.test(el.parentElement.tagName)) continue
      const r = el.getBoundingClientRect()
      if (r.width < 44 || r.height < 44) smallTargets.push({ selector: sel(el), size: [Math.round(r.width), Math.round(r.height)], label: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || '').trim().slice(0, 30) })
    }
  }

  // 4. Images and icon buttons without a text alternative.
  const missingAlt = [...document.querySelectorAll('img:not([alt])')].filter(shown).slice(0, 10).map(sel)
  const unlabeled = [...document.querySelectorAll('button, a[href], [role=button]')]
    .filter((el) => shown(el) && !(el.innerText || '').trim() && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.getAttribute('title') && !el.querySelector('img[alt]:not([alt=""]), svg title'))
    .slice(0, 10)
    .map(sel)

  return { width: vw, overflowX, wide: wide.map(({ selector, right, left }) => ({ selector, right, left })), texts, smallTargets, missingAlt, unlabeled }
}

/**
 * At the current viewport: what `references/design-rules.md` asks to avoid.
 * Raw findings; lib/design-rules.mjs turns them into advice. Self-contained.
 */
export function designRuleChecks({ max = 12 } = {}) {
  const sel = (el) => {
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id)) return `#${el.id}`
    const parts = []
    let node = el
    for (let d = 0; node && node.nodeType === 1 && node !== document.body && d < 3; d++) {
      let part = node.tagName.toLowerCase()
      const cls = (node.getAttribute('class') || '').trim().split(/\s+/).filter((c) => c && /^[A-Za-z_-][\w-]*$/.test(c)).slice(0, 2)
      if (cls.length) part += '.' + cls.join('.')
      parts.unshift(part)
      node = node.parentElement
    }
    return parts.join(' > ')
  }
  const shown = (el) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const textOf = (el) => (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ')

  // Font sizes used by visible text (code excluded).
  const sizes = {}
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const seen = new Set()
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.textContent.trim().length < 2) continue
    const el = n.parentElement
    if (!el || seen.has(el) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|CODE|PRE|KBD|SAMP)$/.test(el.tagName) || el.closest('pre, code, svg') || !shown(el)) continue
    seen.add(el)
    const px = Math.round(parseFloat(getComputedStyle(el).fontSize) * 2) / 2
    if (!sizes[px]) sizes[px] = { count: 0, example: sel(el), text: n.textContent.trim().slice(0, 30) }
    sizes[px].count++
  }

  // Eyebrows: a short, small label right before a heading.
  const eyebrows = []
  for (const h of document.querySelectorAll('h1, h2, h3')) {
    if (eyebrows.length >= max || !shown(h)) continue
    let prev = h.previousElementSibling
    if (!prev && h.parentElement && h.parentElement.firstElementChild === h) prev = h.parentElement.previousElementSibling
    if (!prev || !shown(prev) || /^(H[1-6]|IMG|PICTURE|VIDEO|SVG|CANVAS|NAV|UL|OL|FORM|BUTTON)$/.test(prev.tagName) || prev.querySelector('img, svg, video, h1, h2, h3, a, button')) continue
    const t = textOf(prev)
    if (!t || t.length > 40 || t.split(' ').length > 6) continue
    const hs = parseFloat(getComputedStyle(h).fontSize)
    const ps = getComputedStyle(prev)
    const small = parseFloat(ps.fontSize) <= hs * 0.6
    const styled = ps.textTransform === 'uppercase' || parseFloat(ps.letterSpacing) > 0.5 || (ps.backgroundColor !== 'rgba(0, 0, 0, 0)' && ps.backgroundColor !== 'transparent')
    if (small && (styled || t.length <= 24)) eyebrows.push({ selector: sel(prev), text: t, heading: textOf(h).slice(0, 40) })
  }

  // Gradients on visible elements.
  const gradients = []
  for (const el of document.querySelectorAll('body, body *')) {
    if (gradients.length >= max) break
    const cs = getComputedStyle(el)
    const bg = cs.backgroundImage || ''
    const border = cs.borderImageSource || ''
    if (!/gradient\(/.test(bg) && !/gradient\(/.test(border)) continue
    if (!shown(el)) continue
    const isText = (cs.webkitBackgroundClip || cs.backgroundClip) === 'text'
    const isButton = el.matches('button, [role=button], input[type=submit], input[type=button]') || (el.tagName === 'A' && /btn|button|cta/i.test(el.className || ''))
    gradients.push({ selector: sel(el), kind: isText ? 'text' : isButton ? 'button' : /gradient\(/.test(border) ? 'border' : 'background' })
  }

  // Fully rounded corners on controls, tags and cards.
  const fullRadius = []
  for (const el of document.querySelectorAll('button, [role=button], a[href], input:not([type=hidden]), select, textarea, span, div, li, img, figure, article')) {
    if (fullRadius.length >= max) break
    const cs = getComputedStyle(el)
    const radius = parseFloat(cs.borderTopLeftRadius)
    if (!radius) continue
    const r = el.getBoundingClientRect()
    if (r.width < 12 || r.height < 12) continue
    // A circle whose content is a picture (avatar) or a dot is fine.
    if (Math.abs(r.width - r.height) < 2 && (el.tagName === 'IMG' || r.width <= 16)) continue
    const painted = (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') || parseFloat(cs.borderTopWidth) > 0 || el.tagName === 'IMG'
    if (painted && radius >= Math.min(r.width, r.height) / 2 - 1) fullRadius.push({ selector: sel(el), size: [Math.round(r.width), Math.round(r.height)], text: textOf(el).slice(0, 30) })
  }

  // Hover rules that move, turn, scale or add a shadow (same-origin stylesheets).
  const hoverMotion = []
  const moving = ['transform', 'translate', 'rotate', 'scale', 'box-shadow']
  const visit = (rules) => {
    for (const rule of rules) {
      if (hoverMotion.length >= max) return
      if (rule.cssRules && !rule.selectorText) { visit(rule.cssRules); continue }
      if (!rule.selectorText || !/:hover/.test(rule.selectorText) || !rule.style) continue
      for (const prop of moving) {
        const v = rule.style.getPropertyValue(prop).trim()
        if (v && v !== 'none' && v !== 'initial' && v !== 'unset') { hoverMotion.push({ selector: rule.selectorText.slice(0, 80), property: prop, value: v.slice(0, 60) }); break }
      }
      if (rule.cssRules?.length) visit(rule.cssRules)
    }
  }
  for (const sheet of document.styleSheets) {
    try { visit(sheet.cssRules) } catch { /* cross-origin sheet */ }
  }

  // Lucide icons (lucide-react, lucide-vue-next and lucide-svelte add these classes).
  const lucide = document.querySelectorAll('svg.lucide, svg[class*="lucide-"]').length

  return { width: document.documentElement.clientWidth, sizes, eyebrows, gradients, fullRadius, hoverMotion, lucide }
}
