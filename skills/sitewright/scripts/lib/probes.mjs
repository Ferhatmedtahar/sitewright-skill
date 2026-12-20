// In-page probes used by capture.mjs.
//
// Every function in this file is serialized and run inside the captured page
// (page.addInitScript / page.evaluate), so each one must be self-contained:
// no imports, no references to module scope. Helpers are re-declared inside.
//
// Everything they return is untrusted data from a third-party page.

/**
 * Installed before any page script runs. Wraps the browser APIs that drive
 * "it moves when you scroll" behaviour so the capture can say *how* a page
 * animates, not just what it looks like:
 *   IntersectionObserver, MutationObserver, ResizeObserver, Element.animate,
 *   scroll/wheel/pointer listeners and requestAnimationFrame.
 * Also exposes window.__sitewrightTrack() / __sitewrightReport() which record
 * class/style/attribute changes while capture.mjs scrolls the page.
 */
export function installProbes() {
  if (window.__sitewright) return
  const S = (window.__sitewright = {
    io: [],
    mo: [],
    ro: 0,
    waapi: [],
    listeners: {},
    listenerTargets: [],
    raf: 0,
    changes: [],
    inserted: [],
    tracking: false,
  })
  const sel = (el) => {
    try {
      if (!el || el.nodeType !== 1) return el === window ? 'window' : el === document ? 'document' : String(el && el.nodeName)
      if (el.id) return `#${el.id}`
      const parts = []
      let node = el
      for (let depth = 0; node && node.nodeType === 1 && depth < 4; depth++) {
        let part = node.tagName.toLowerCase()
        const cls = (node.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).slice(0, 3)
        if (cls.length) part += '.' + cls.map((c) => c.replace(/([^\w-])/g, '\\$1')).join('.')
        const parent = node.parentElement
        if (parent) {
          const same = [...parent.children].filter((c) => c.tagName === node.tagName)
          if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`
        }
        parts.unshift(part)
        if (node.id) { parts[0] = `#${node.id}`; break }
        node = parent
      }
      return parts.join(' > ')
    } catch {
      return '?'
    }
  }
  S.sel = sel

  const NativeIO = window.IntersectionObserver
  if (NativeIO) {
    window.IntersectionObserver = class extends NativeIO {
      constructor(cb, opts = {}) {
        super(cb, opts)
        this.__sw = {
          threshold: opts.threshold ?? 0,
          rootMargin: opts.rootMargin ?? '0px',
          root: opts.root ? sel(opts.root) : null,
          targets: [],
          observed: 0,
        }
        if (S.io.length < 300) S.io.push(this.__sw)
      }
      observe(el) {
        try {
          if (this.__sw) {
            this.__sw.observed++
            if (this.__sw.targets.length < 40) this.__sw.targets.push(sel(el))
          }
        } catch { /* never break the page */ }
        return super.observe(el)
      }
    }
  }

  const NativeMO = window.MutationObserver
  S.NativeMO = NativeMO
  if (NativeMO) {
    window.MutationObserver = class extends NativeMO {
      observe(target, options = {}) {
        try {
          if (S.mo.length < 200) S.mo.push({ target: sel(target), options: Object.keys(options).filter((k) => options[k]), filter: options.attributeFilter || null })
        } catch { /* ignore */ }
        return super.observe(target, options)
      }
    }
  }

  const NativeRO = window.ResizeObserver
  if (NativeRO) {
    window.ResizeObserver = class extends NativeRO {
      constructor(cb) { super(cb); S.ro++ }
    }
  }

  const nativeAnimate = Element.prototype.animate
  if (nativeAnimate) {
    Element.prototype.animate = function (keyframes, options) {
      try {
        if (S.waapi.length < 300) {
          let frames = ''
          try { frames = JSON.stringify(keyframes).slice(0, 400) } catch { frames = '[unserializable]' }
          const opts = typeof options === 'number' ? { duration: options } : options || {}
          S.waapi.push({
            target: sel(this),
            keyframes: frames,
            duration: opts.duration ?? null,
            delay: opts.delay ?? 0,
            easing: opts.easing ?? 'linear',
            iterations: opts.iterations ?? 1,
            fill: opts.fill ?? 'none',
            atScrollY: Math.round(window.scrollY),
          })
        }
      } catch { /* ignore */ }
      return nativeAnimate.call(this, keyframes, options)
    }
  }

  const WATCHED = new Set(['scroll', 'wheel', 'touchmove', 'mousemove', 'pointermove', 'resize'])
  const nativeAdd = EventTarget.prototype.addEventListener
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    try {
      if (WATCHED.has(type)) {
        S.listeners[type] = (S.listeners[type] || 0) + 1
        if (S.listenerTargets.length < 100) S.listenerTargets.push(`${type} on ${sel(this)}`)
      }
    } catch { /* ignore */ }
    return nativeAdd.call(this, type, listener, options)
  }

  const nativeRaf = window.requestAnimationFrame
  if (nativeRaf) {
    window.requestAnimationFrame = function (cb) {
      S.raf++
      return nativeRaf.call(window, cb)
    }
  }

  const ATTRS = ['class', 'style', 'data-aos', 'data-state', 'data-animate', 'data-inview', 'data-visible', 'aria-hidden', 'hidden']
  const records = new Map() // element -> record
  window.__sitewrightTrack = () => {
    if (S.tracking || !NativeMO) return
    S.tracking = true
    const mo = new NativeMO((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          if (m.addedNodes.length && S.inserted.length < 300) {
            const added = [...m.addedNodes].filter((n) => n.nodeType === 1).length
            if (added) S.inserted.push({ parent: sel(m.target), added, atScrollY: Math.round(window.scrollY) })
          }
          continue
        }
        const el = m.target
        if (!el || el.nodeType !== 1) continue
        let r = records.get(el)
        if (!r) {
          if (records.size > 3000) continue
          const rect = el.getBoundingClientRect()
          r = {
            el,
            selector: sel(el),
            tag: el.tagName.toLowerCase(),
            before: {},
            changes: 0,
            firstScrollY: Math.round(window.scrollY),
            viewportTop: Math.round(rect.top),
            viewportHeight: window.innerHeight,
            attributes: new Set(),
          }
          records.set(el, r)
        }
        if (!(m.attributeName in r.before)) r.before[m.attributeName] = m.oldValue
        r.attributes.add(m.attributeName)
        r.changes++
        r.lastScrollY = Math.round(window.scrollY)
      }
    })
    mo.observe(document.documentElement, { attributes: true, attributeOldValue: true, attributeFilter: ATTRS, subtree: true, childList: true })
    S.trackObserver = mo
  }
  // `within`: optional CSS selector; keep only changes inside that element (one-section capture).
  window.__sitewrightReport = (within) => {
    const out = []
    let scope = null
    if (within) try { scope = document.querySelector(within) } catch { scope = null }
    for (const r of records.values()) {
      if (scope && !scope.contains(r.el)) continue
      const after = {}
      for (const a of r.attributes) after[a] = r.el.getAttribute(a)
      out.push({
        selector: r.selector,
        tag: r.tag,
        attributes: [...r.attributes],
        before: r.before,
        after,
        changes: r.changes,
        firstScrollY: r.firstScrollY,
        lastScrollY: r.lastScrollY ?? r.firstScrollY,
        viewportTop: r.viewportTop,
        viewportHeight: r.viewportHeight,
      })
    }
    return {
      io: S.io,
      mo: S.mo,
      ro: S.ro,
      waapi: S.waapi,
      listeners: S.listeners,
      listenerTargets: S.listenerTargets,
      raf: S.raf,
      changes: out,
      inserted: S.inserted,
    }
  }
}

/** Snapshot of running Web Animations (CSS animations, CSS transitions, WAAPI) at the current scroll position. */
export function sampleAnimations() {
  const sel = window.__sitewright?.sel || ((el) => (el && el.tagName ? el.tagName.toLowerCase() : '?'))
  const list = []
  const anims = document.getAnimations ? document.getAnimations() : []
  for (const a of anims.slice(0, 400)) {
    try {
      const t = a.effect?.getTiming?.() || {}
      const target = a.effect?.target
      list.push({
        kind: a.constructor?.name || 'Animation',
        name: a.animationName || a.transitionProperty || a.id || '',
        selector: target ? sel(target) : null,
        pseudo: a.effect?.pseudoElement || null,
        duration: t.duration,
        delay: t.delay,
        easing: t.easing,
        iterations: t.iterations === Infinity ? 'infinite' : t.iterations,
        direction: t.direction,
        fill: t.fill,
        playState: a.playState,
        timeline: a.timeline && a.timeline.constructor ? a.timeline.constructor.name : null,
        atScrollY: Math.round(window.scrollY),
      })
    } catch { /* skip */ }
  }
  return { scrollY: Math.round(window.scrollY), scrollHeight: document.documentElement.scrollHeight, animations: list }
}

/**
 * One pass over the finished page: computed transitions, sticky/fixed
 * elements, scroll-driven CSS, smooth scrolling, and animation libraries
 * found on window (GSAP + ScrollTrigger, Lenis, AOS, Swiper, Lottie, three…).
 */
export function extractMotionStatic() {
  const sel = window.__sitewright?.sel || ((el) => (el && el.tagName ? el.tagName.toLowerCase() : '?'))
  const all = [...document.querySelectorAll('body *')].slice(0, 8000)
  const transitions = new Map()
  const sticky = []
  const fixed = []
  const scrollDriven = []
  const willChange = []
  for (const el of all) {
    const cs = getComputedStyle(el)
    const dur = cs.transitionDuration
    if (dur && dur.split(',').some((d) => parseFloat(d) > 0)) {
      const key = `${el.tagName}|${el.getAttribute('class') || ''}|${cs.transitionProperty}|${dur}`
      if (!transitions.has(key) && transitions.size < 300) {
        transitions.set(key, { selector: sel(el), property: cs.transitionProperty, duration: dur, easing: cs.transitionTimingFunction, delay: cs.transitionDelay })
      }
    }
    if (cs.position === 'sticky' && sticky.length < 50) sticky.push({ selector: sel(el), top: cs.top })
    if (cs.position === 'fixed' && fixed.length < 50) fixed.push({ selector: sel(el), top: cs.top, bottom: cs.bottom, zIndex: cs.zIndex })
    const tl = cs.animationTimeline
    if (tl && tl !== 'auto' && scrollDriven.length < 50) scrollDriven.push({ selector: sel(el), animationName: cs.animationName, timeline: tl, range: cs.animationRange || null })
    if (cs.willChange && cs.willChange !== 'auto' && willChange.length < 80) willChange.push({ selector: sel(el), willChange: cs.willChange })
  }
  const html = getComputedStyle(document.documentElement)
  const body = getComputedStyle(document.body)

  const libs = {}
  try {
    const g = window.gsap
    if (g) {
      libs.gsap = { version: g.version || null }
      const ST = window.ScrollTrigger || g.core?.globals?.()?.ScrollTrigger
      if (ST?.getAll) {
        libs.gsap.scrollTriggers = ST.getAll().slice(0, 100).map((t) => ({
          trigger: t.trigger ? sel(t.trigger) : null,
          start: typeof t.vars?.start === 'string' ? t.vars.start : null,
          end: typeof t.vars?.end === 'string' ? t.vars.end : null,
          scrub: t.vars?.scrub ?? null,
          pin: !!t.vars?.pin,
          toggleActions: t.vars?.toggleActions ?? null,
          snap: t.vars?.snap != null,
        }))
      }
      const pick = (v) => {
        const out = {}
        for (const k of ['duration', 'delay', 'ease', 'x', 'y', 'xPercent', 'yPercent', 'opacity', 'autoAlpha', 'scale', 'rotation', 'rotate', 'stagger', 'repeat', 'yoyo', 'clipPath', 'filter']) {
          const val = v?.[k]
          if (val == null) continue
          out[k] = typeof val === 'object' ? JSON.stringify(val).slice(0, 120) : typeof val === 'function' ? 'fn' : val
        }
        return out
      }
      if (g.globalTimeline?.getChildren) {
        libs.gsap.tweens = g.globalTimeline.getChildren(true, true, false).slice(0, 150).map((t) => ({
          targets: (t.targets?.() || []).slice(0, 3).map((x) => (x && x.nodeType === 1 ? sel(x) : typeof x)),
          vars: pick(t.vars),
        }))
      }
    }
  } catch { /* ignore */ }
  if (window.Lenis || window.lenis || document.documentElement.classList.contains('lenis')) libs.lenis = true
  if (window.LocomotiveScroll || document.querySelector('[data-scroll-container]')) libs.locomotive = true
  const aos = document.querySelectorAll('[data-aos]')
  if (aos.length || window.AOS) libs.aos = { elements: aos.length, effects: [...new Set([...aos].map((e) => e.getAttribute('data-aos')))].slice(0, 20) }
  const swipers = [...document.querySelectorAll('.swiper, .swiper-container')]
  if (swipers.length || window.Swiper) {
    libs.swiper = swipers.slice(0, 10).map((el) => {
      const p = el.swiper?.params || {}
      return { selector: sel(el), slidesPerView: p.slidesPerView ?? null, loop: p.loop ?? null, autoplay: p.autoplay ? (p.autoplay.delay ?? true) : false, effect: p.effect ?? null, speed: p.speed ?? null }
    })
  }
  if (document.querySelector('.embla')) libs.embla = true
  if (document.querySelector('.splide') || window.Splide) libs.splide = true
  if (document.querySelector('.slick-slider')) libs.slick = true
  if (document.querySelector('.keen-slider')) libs.keenSlider = true
  const lottieEls = [...document.querySelectorAll('lottie-player, dotlottie-player, dotlottie-wc')]
  if (lottieEls.length || window.lottie || window.bodymovin) libs.lottie = { players: lottieEls.slice(0, 20).map((e) => ({ selector: sel(e), src: e.getAttribute('src') })) }
  if (window.THREE || window.__THREE__) libs.three = { revision: window.THREE?.REVISION || window.__THREE__ || null }
  const splines = [...document.querySelectorAll('spline-viewer')]
  if (splines.length) libs.spline = splines.map((e) => e.getAttribute('url'))
  if (window.anime) libs.anime = true
  if (window.Typed) libs.typed = true
  if (window.barba || document.querySelector('[data-barba]')) libs.barba = true
  if (window.swup) libs.swup = true
  if (window.particlesJS || document.querySelector('#particles-js')) libs.particles = true
  if (window.VANTA) libs.vanta = true
  if (document.querySelector('[data-framer-appear-id], [data-framer-name]')) libs.framer = true
  if (document.querySelector('[data-rive], canvas.rive')) libs.rive = true

  return {
    transitions: [...transitions.values()],
    sticky,
    fixed,
    scrollDriven,
    willChange,
    smoothScroll: html.scrollBehavior === 'smooth' || body.scrollBehavior === 'smooth',
    scrollSnap: html.scrollSnapType !== 'none' ? html.scrollSnapType : body.scrollSnapType !== 'none' ? body.scrollSnapType : null,
    canvases: [...document.querySelectorAll('canvas')].slice(0, 20).map((c) => ({ selector: sel(c), size: [c.width, c.height] })),
    libraries: libs,
  }
}

/** Video, audio, iframes, background images, picture sources, canvases and social/meta tags. */
export function extractMedia() {
  const sel = window.__sitewright?.sel || ((el) => (el && el.tagName ? el.tagName.toLowerCase() : '?'))
  const abs = (u) => { try { return u ? new URL(u, location.href).href : null } catch { return null } }
  const rect = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] }
  const videos = [...document.querySelectorAll('video')].map((v) => ({
    selector: sel(v),
    src: abs(v.getAttribute('src')),
    currentSrc: v.currentSrc || null,
    sources: [...v.querySelectorAll('source')].map((s) => ({ src: abs(s.getAttribute('src')), type: s.getAttribute('type'), media: s.getAttribute('media') })),
    poster: abs(v.getAttribute('poster')),
    autoplay: v.autoplay,
    loop: v.loop,
    muted: v.muted || v.hasAttribute('muted'),
    playsInline: v.playsInline,
    controls: v.controls,
    preload: v.getAttribute('preload'),
    class: v.getAttribute('class') || '',
    rendered: rect(v),
    duration: Number.isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : null,
  }))
  const audio = [...document.querySelectorAll('audio')].map((a) => ({ selector: sel(a), src: abs(a.currentSrc || a.getAttribute('src')), autoplay: a.autoplay, loop: a.loop }))
  const iframes = [...document.querySelectorAll('iframe')].map((f) => ({ selector: sel(f), src: abs(f.getAttribute('src')), title: f.getAttribute('title'), rendered: rect(f), allow: f.getAttribute('allow') }))
  const pictures = [...document.querySelectorAll('picture')].map((p) => ({
    selector: sel(p),
    sources: [...p.querySelectorAll('source')].map((s) => ({ srcset: s.getAttribute('srcset'), type: s.getAttribute('type'), media: s.getAttribute('media') })),
  }))
  const backgrounds = []
  const seen = new Set()
  for (const el of [...document.querySelectorAll('body, body *')].slice(0, 8000)) {
    for (const pseudo of [null, '::before', '::after']) {
      const bg = getComputedStyle(el, pseudo).backgroundImage
      if (!bg || bg === 'none') continue
      for (const m of bg.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
        const url = abs(m[1])
        const key = `${url}|${pseudo}`
        if (!url || seen.has(key) || backgrounds.length >= 300) continue
        seen.add(key)
        backgrounds.push({ selector: sel(el), pseudo, url, size: getComputedStyle(el, pseudo).backgroundSize, attachment: getComputedStyle(el, pseudo).backgroundAttachment })
      }
      if (/gradient\(/.test(bg) && backgrounds.length < 300 && !seen.has(`${sel(el)}|grad|${pseudo}`)) {
        seen.add(`${sel(el)}|grad|${pseudo}`)
        backgrounds.push({ selector: sel(el), pseudo, gradient: bg.slice(0, 400) })
      }
    }
  }
  const svgs = document.querySelectorAll('svg').length
  const metaTag = (q) => document.querySelector(q)?.getAttribute('content') ?? null
  const head = {
    description: metaTag('meta[name="description"]'),
    themeColor: metaTag('meta[name="theme-color"]'),
    ogTitle: metaTag('meta[property="og:title"]'),
    ogDescription: metaTag('meta[property="og:description"]'),
    ogImage: abs(metaTag('meta[property="og:image"]')),
    twitterCard: metaTag('meta[name="twitter:card"]'),
    canonical: document.querySelector('link[rel="canonical"]')?.href ?? null,
    icons: [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((l) => ({ rel: l.getAttribute('rel'), href: l.href, sizes: l.getAttribute('sizes') })),
    fontLinks: [...document.querySelectorAll('link[href*="fonts.googleapis"], link[href*="use.typekit"], link[rel="preload"][as="font"]')].map((l) => l.href),
  }
  return { videos, audio, iframes, pictures, backgrounds, svgCount: svgs, head }
}

/** Raw stack fingerprints. lib/stack.mjs turns them into a verdict. */
export function detectStackSignals() {
  const has = (q) => { try { return !!document.querySelector(q) } catch { return false } }
  const els = [...document.querySelectorAll('*')].slice(0, 6000)
  let reactRoot = false
  let vueApp = false
  let vueScoped = 0
  let svelteClasses = 0
  let astroCid = 0
  let utilityClasses = 0
  let totalClasses = 0
  let hashedModuleClasses = 0
  let styledComponents = 0
  const UTIL = /^(?:[a-z]+:)*-?(?:flex|grid|block|hidden|inline|relative|absolute|fixed|sticky|container|items-|justify-|gap-|space-[xy]-|[mp][trblxy]?-|w-|h-|min-|max-|text-|font-|leading-|tracking-|bg-|from-|to-|via-|border|rounded|shadow|opacity-|z-|top-|left-|right-|bottom-|inset-|overflow-|object-|aspect-|col-|row-|order-|translate-|rotate-|scale-|transition|duration-|ease-|delay-|animate-)/
  for (const el of els) {
    if (!reactRoot && Object.keys(el).some((k) => k.startsWith('__reactContainer$') || k === '_reactRootContainer')) reactRoot = true
    if (el.__vue_app__) vueApp = true
    for (const a of el.getAttributeNames()) {
      if (/^data-v-[0-9a-f]{6,8}$/.test(a)) vueScoped++
      else if (a.startsWith('data-astro-cid')) astroCid++
    }
    const cls = el.getAttribute('class')
    if (cls) {
      for (const c of cls.split(/\s+/)) {
        if (!c) continue
        totalClasses++
        if (/^svelte-[a-z0-9]{4,}$/.test(c)) svelteClasses++
        else if (UTIL.test(c)) utilityClasses++
        else if (/^sc-[a-zA-Z]{5,}$/.test(c)) styledComponents++
        else if (/^[A-Za-z][\w-]*_[\w-]+__[A-Za-z0-9_-]{5}$|^_[a-z0-9]{5,7}$/.test(c)) hashedModuleClasses++
      }
    }
  }
  const scripts = [...document.scripts].map((s) => s.src).filter(Boolean)
  const links = [...document.querySelectorAll('link[href]')].map((l) => l.href)
  const urls = [...scripts, ...links]
  const globals = Object.keys(window)
  return {
    reactRoot,
    nextData: has('script#__NEXT_DATA__'),
    nextFlight: Array.isArray(window.__next_f),
    nextAssets: urls.some((u) => u.includes('/_next/')),
    nuxt: !!window.__NUXT__ || has('#__nuxt') || urls.some((u) => u.includes('/_nuxt/')),
    vueApp,
    vueAppAttr: has('[data-v-app]'),
    vueScoped,
    svelteClasses,
    sveltekit: globals.some((k) => k.startsWith('__sveltekit')) || has('[data-sveltekit-preload-data], [data-sveltekit-hydrate]') || urls.some((u) => u.includes('/_app/immutable/')),
    astro: has('astro-island') || astroCid > 0 || urls.some((u) => u.includes('/_astro/')),
    gatsby: has('#___gatsby'),
    remix: !!window.__remixContext,
    reactRouterFramework: !!window.__reactRouterContext,
    angular: document.querySelector('[ng-version]')?.getAttribute('ng-version') ?? null,
    solid: !!window._$HY,
    qwik: has('[q\\:container]'),
    webflow: has('html[data-wf-page]'),
    framer: has('[data-framer-hydrate-v2], #__framer-badge-container') || /framer/i.test(document.querySelector('meta[name="generator"]')?.content || ''),
    wix: urls.some((u) => /wixstatic|parastorage/.test(u)),
    squarespace: urls.some((u) => /squarespace/.test(u)),
    wordpress: urls.some((u) => u.includes('/wp-content/') || u.includes('/wp-includes/')),
    shopify: !!window.Shopify,
    generator: document.querySelector('meta[name="generator"]')?.getAttribute('content') ?? null,
    viteModules: scripts.some((u) => /\/assets\/[\w.-]+-[\w-]{8}\.js$/.test(u)) || has('link[rel="modulepreload"]'),
    tailwindRatio: totalClasses ? Math.round((utilityClasses / totalClasses) * 100) / 100 : 0,
    totalClasses,
    styledComponents,
    emotion: has('style[data-emotion]'),
    cssModules: hashedModuleClasses,
    scriptSample: scripts.slice(0, 15),
  }
}

/** Framework payloads that carry the page's data (Next pages router, Next app router flight data, Nuxt). */
export function extractPayloads() {
  const out = {}
  const nd = document.querySelector('script#__NEXT_DATA__')
  if (nd) out.nextData = nd.textContent.slice(0, 2_000_000)
  if (Array.isArray(window.__next_f)) {
    out.nextFlight = window.__next_f.map((x) => (Array.isArray(x) && typeof x[1] === 'string' ? x[1] : '')).join('').slice(0, 2_000_000)
  }
  try { if (window.__NUXT__) out.nuxt = JSON.stringify(window.__NUXT__).slice(0, 2_000_000) } catch { /* circular */ }
  const nuxtData = document.querySelector('script#__NUXT_DATA__')
  if (nuxtData) out.nuxtData = nuxtData.textContent.slice(0, 2_000_000)
  return out
}

/** Walk a Vue 3 app's component tree (names survive in dev builds and often via __name). */
export function extractVueTree() {
  const host = [...document.querySelectorAll('*')].find((el) => el.__vue_app__)
  const app = host?.__vue_app__
  const rootInstance = app?._instance
  if (!rootInstance) return null
  const comps = new Map()
  const lines = []
  const nameOf = (type) => type?.name || type?.__name || (type?.__file ? type.__file.split('/').pop().replace(/\.vue$/, '') : '') || 'Anonymous'
  const walkVNode = (vnode, depth) => {
    if (!vnode || depth > 60 || lines.length > 4000) return
    if (vnode.component) {
      const type = vnode.component.type
      if (!comps.has(type)) comps.set(type, { id: `C${comps.size + 1}`, name: nameOf(type), count: 0, props: new Set() })
      const c = comps.get(type)
      c.count++
      for (const p of Object.keys(vnode.component.props || {})) c.props.add(p)
      lines.push(`${'  '.repeat(depth)}<${c.id} ${c.name}>`)
      walkVNode(vnode.component.subTree, depth + 1)
      return
    }
    if (typeof vnode.type === 'string') {
      const cls = vnode.el?.getAttribute?.('class')
      lines.push(`${'  '.repeat(depth)}${vnode.type}${cls ? ` class=${JSON.stringify(cls)}` : ''}`)
      depth++
    }
    if (Array.isArray(vnode.children)) for (const child of vnode.children) walkVNode(child, depth)
    else if (typeof vnode.children === 'string' && vnode.children.trim()) lines.push(`${'  '.repeat(depth)}${JSON.stringify(vnode.children.trim().slice(0, 80))}`)
  }
  walkVNode(rootInstance.subTree, 0)
  return { tree: lines.join('\n'), components: [...comps.values()].map((c) => ({ ...c, props: [...c.props] })) }
}
