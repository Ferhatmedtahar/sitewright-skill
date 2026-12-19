/**
 * Turn raw page fingerprints (probes.mjs → detectStackSignals) and the text of
 * captured JS bundles into a stack verdict the agent can plan from.
 *
 * Pure functions: safe to unit test without a browser.
 */

/** Library signatures that survive minification (string literals, attribute names, class names). */
const CODE_SIGNATURES = [
  ['gsap', /\bgsap\b|GreenSock|_gsScope/],
  ['gsap-scrolltrigger', /ScrollTrigger/],
  ['framer-motion', /framer-motion|data-framer-appear-id|motion\/react|useScroll\(|"whileInView"|whileInView:/],
  ['lenis', /\blenis\b|lenis-smooth|lenis-scrolling/],
  ['locomotive-scroll', /LocomotiveScroll|data-scroll-container/],
  ['aos', /\bdata-aos\b|aos-animate|aos-init/],
  ['swiper', /swiper-wrapper|swiper-slide|Swiper/],
  ['embla-carousel', /embla__|EmblaCarousel|embla-carousel/],
  ['splide', /splide__|Splide/],
  ['lottie', /lottie|bodymovin|dotlottie/i],
  ['three', /WebGLRenderer|THREE\.|three\.module/],
  ['react-three-fiber', /@react-three\/fiber|useFrame\(/],
  ['spline', /@splinetool|spline-viewer/],
  ['rive', /@rive-app|rive\.wasm/],
  ['anime', /\banime\.timeline|animejs/],
  ['motion-one', /@motionone|motion\.dev/],
  ['typed.js', /Typed\(|typed\.js/],
  ['react-intersection-observer', /react-intersection-observer|useInView/],
  ['vueuse', /@vueuse|useIntersectionObserver/],
  ['svelte-transitions', /svelte\/transition|svelte\/animate/],
  ['intersection-observer', /IntersectionObserver/],
  ['mutation-observer', /MutationObserver/],
  ['radix-ui', /data-radix-|@radix-ui/],
  ['headlessui', /headlessui|data-headlessui-state/],
  ['shadcn', /data-slot=|cva\(/],
  ['tailwind', /--tw-|tailwindcss/],
  ['react-router', /react-router|createBrowserRouter|useNavigate/],
  ['vue-router', /vue-router|createWebHistory|RouterView/],
  ['next-router', /next\/navigation|next\/router|__NEXT_DATA__|_next\/static/],
]

/** Return the sorted names of libraries whose signature appears in the code. */
export function detectLibrariesFromCode(code) {
  const text = String(code ?? '')
  const found = []
  for (const [name, re] of CODE_SIGNATURES) if (re.test(text)) found.push(name)
  return found
}

/**
 * @param {object} s - signals from detectStackSignals (missing keys are treated as false)
 * @param {string[]} codeLibraries - names from detectLibrariesFromCode
 * @param {object} runtimeLibraries - libraries found on window (extractMotionStatic().libraries)
 */
export function classifyStack(s = {}, codeLibraries = [], runtimeLibraries = {}) {
  const evidence = []
  let framework = 'static-html'
  let meta = null
  let router = null
  let confidence = 'low'

  const pick = (fw, m, why, conf = 'high') => {
    framework = fw
    meta = m
    confidence = conf
    evidence.push(why)
  }

  if (s.nextData || s.nextFlight || s.nextAssets) {
    router = s.nextFlight ? 'app-router' : s.nextData ? 'pages-router' : 'unknown'
    pick('react', 'next', `Next.js: ${[s.nextFlight && 'self.__next_f (App Router flight data)', s.nextData && '#__NEXT_DATA__ (Pages Router)', s.nextAssets && '/_next/ assets'].filter(Boolean).join(', ')}`)
  } else if (s.nuxt) {
    pick('vue', 'nuxt', 'Nuxt: __NUXT__ payload, #__nuxt root or /_nuxt/ assets')
  } else if (s.sveltekit) {
    pick('svelte', 'sveltekit', 'SvelteKit: __sveltekit_* globals, data-sveltekit-* attributes or /_app/immutable/ assets')
  } else if (s.astro) {
    pick('astro', 'astro', 'Astro: <astro-island>, data-astro-cid-* or /_astro/ assets')
  } else if (s.gatsby) {
    pick('react', 'gatsby', 'Gatsby: #___gatsby root')
  } else if (s.remix || s.reactRouterFramework) {
    pick('react', s.remix ? 'remix' : 'react-router-framework', 'Remix / React Router framework context on window')
  } else if (s.angular) {
    pick('angular', null, `Angular: ng-version="${s.angular}"`)
  } else if (s.qwik) {
    pick('qwik', null, 'Qwik: q:container attribute')
  } else if (s.solid) {
    pick('solid', null, 'Solid: _$HY hydration global')
  } else if (s.vueApp || s.vueAppAttr || s.vueScoped > 0) {
    pick('vue', s.viteModules ? 'vite' : null, `Vue: ${[s.vueApp && '__vue_app__ on root', s.vueAppAttr && 'data-v-app', s.vueScoped && `${s.vueScoped} scoped data-v-* attributes`].filter(Boolean).join(', ')}`)
  } else if (s.svelteClasses > 0) {
    pick('svelte', s.viteModules ? 'vite' : null, `Svelte: ${s.svelteClasses} svelte-xxxx scoped classes`)
  } else if (s.reactRoot) {
    pick('react', s.viteModules ? 'vite' : null, 'React: __reactContainer$ fiber root on a DOM node')
  } else if (s.framer) {
    pick('framer', 'framer-sites', 'Framer site builder markup', 'medium')
  } else if (s.webflow) {
    pick('webflow', 'webflow', 'Webflow: data-wf-page on <html>', 'medium')
  } else if (s.wix) {
    pick('wix', 'wix', 'Wix static hosts', 'medium')
  } else if (s.squarespace) {
    pick('squarespace', 'squarespace', 'Squarespace assets', 'medium')
  } else if (s.wordpress) {
    pick('wordpress', 'wordpress', '/wp-content/ assets', 'medium')
  } else {
    evidence.push('No framework runtime found: treat as server-rendered or static HTML')
  }
  if (s.generator) evidence.push(`meta generator: ${s.generator}`)
  if (s.shopify) evidence.push('Shopify storefront globals')
  if (framework === 'vue' && codeLibraries.includes('vue-router')) router = 'vue-router'
  if (framework === 'react' && !meta && codeLibraries.includes('react-router')) router = 'react-router'

  const styling = []
  if ((s.tailwindRatio ?? 0) >= 0.25 || codeLibraries.includes('tailwind')) styling.push('tailwind')
  if (s.styledComponents > 5) styling.push('styled-components')
  if (s.emotion) styling.push('emotion')
  if (s.cssModules > 5) styling.push('css-modules')
  if (s.svelteClasses > 0) styling.push('svelte-scoped')
  if (s.vueScoped > 0) styling.push('vue-scoped')
  if (!styling.length) styling.push('plain-css')

  const libraries = new Set(codeLibraries.filter((l) => !['intersection-observer', 'mutation-observer', 'tailwind', 'react-router', 'vue-router', 'next-router'].includes(l)))
  for (const k of Object.keys(runtimeLibraries || {})) libraries.add(k === 'gsap' ? 'gsap' : k)

  return {
    framework,
    meta,
    router,
    confidence,
    styling,
    libraries: [...libraries].sort(),
    usesIntersectionObserver: codeLibraries.includes('intersection-observer'),
    usesMutationObserver: codeLibraries.includes('mutation-observer'),
    evidence,
    readingTips: readingTips(framework, meta),
  }
}

/** Where the useful evidence lives for each source stack. */
export function readingTips(framework, meta) {
  const tips = []
  if (meta === 'next') tips.push('Next.js: routes/N/payload.json holds __NEXT_DATA__ (Pages Router props) or the App Router flight data (self.__next_f) — copy, ids, image URLs and props usually live there. Images often go through /_next/image?url=…: take the original url param.')
  if (meta === 'nuxt') tips.push('Nuxt: routes/N/payload.json holds the __NUXT__ / __NUXT_DATA__ payload with page data.')
  if (framework === 'vue') tips.push('Vue: tree.txt comes from the __vue_app__ vnode tree when available; component names survive via __name in many builds. Scoped styles show as [data-v-xxxxxxxx] selectors in CSS.')
  if (framework === 'svelte') tips.push('Svelte: component boundaries are not visible at runtime; use svelte-xxxx class hashes in dom.html and the CSS to group elements into components.')
  if (framework === 'react' && meta !== 'next') tips.push('React: tree.txt is the fiber tree with minified component ids; repeated ids = list items, ids shared across routes = layout or shared modules.')
  if (framework === 'astro') tips.push('Astro: most of the page is static HTML in dom.html; <astro-island> marks the interactive parts (props are JSON in its props attribute).')
  if (['webflow', 'framer', 'wix', 'squarespace', 'wordpress'].includes(framework)) tips.push('Site builder: the DOM is generated and class names are noisy. Use screenshots, frames and motion.json as truth; rebuild the structure from scratch with clean components and keep only the values (colors, spacing, timings).')
  if (framework === 'static-html') tips.push('Static HTML: dom.html is close to the source. Split it into sections by landmarks and headings.')
  return tips
}
