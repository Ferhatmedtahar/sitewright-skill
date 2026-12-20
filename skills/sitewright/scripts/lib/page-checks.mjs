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
