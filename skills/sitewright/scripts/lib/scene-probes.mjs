// In-page probes for 3D (WebGL, WebGPU, three.js) and sound, used by capture.mjs.
//
// Like probes.mjs, every exported function is serialized and run inside the
// captured page, so each one must be self-contained: no imports, no module
// scope. Everything they return is untrusted data from a third-party page.

/**
 * Installed before any page script runs (register it before installProbes so
 * its own listeners use the browser's native addEventListener and are not
 * counted as page listeners).
 *
 * Records:
 *   - every WebGL / WebGL2 / WebGPU context a canvas asks for, and whether it worked
 *   - three.js scenes and renderers, through the official devtools hook
 *     (window.__THREE_DEVTOOLS__), and the camera each renderer draws with
 *   - Web Audio contexts, decoded sounds, buffer sources that start,
 *     audio elements that play, and the last user gesture before each play
 */
export function installSceneProbes() {
  if (window.__sitewrightScene) return
  const S = (window.__sitewrightScene = {
    contexts: [],
    scenes: [],
    renderers: [],
    cameras: new Map(),
    frames: 0,
    firstFrameAt: null,
    audio: { contexts: 0, contextStates: [], decodes: [], plays: [], elements: 0 },
    gesture: null,
  })
  const nativeAdd = EventTarget.prototype.addEventListener
  const now = () => Math.round(performance.now())
  for (const type of ['pointerdown', 'click', 'keydown', 'touchstart', 'wheel']) {
    try {
      nativeAdd.call(window, type, () => { S.gesture = { type, t: performance.now(), scrollY: Math.round(window.scrollY) } }, { capture: true, passive: true })
    } catch { /* never break the page */ }
  }
  const trigger = () => {
    try {
      const active = navigator.userActivation ? navigator.userActivation.hasBeenActive : Boolean(S.gesture)
      const g = S.gesture
      if (!active && !g) return 'on-load'
      if (g && performance.now() - g.t < 2000) return g.type === 'wheel' ? 'scroll' : g.type === 'keydown' ? 'key' : 'click'
      return 'after-first-gesture'
    } catch { return 'unknown' }
  }
  S.trigger = trigger

  // --- canvases ---
  const wrapGetContext = (proto, offscreen) => {
    const native = proto && proto.getContext
    if (!native) return
    proto.getContext = function (type, attrs) {
      const ctx = native.call(this, type, attrs)
      try {
        const t = String(type)
        if (/webgl|webgpu/i.test(t) && !this.__swContext) {
          this.__swContext = true
          let gpu = null
          if (ctx && /webgl/i.test(t)) {
            try {
              const ext = ctx.getExtension('WEBGL_debug_renderer_info')
              gpu = ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER)
            } catch { /* ignore */ }
          }
          if (S.contexts.length < 30) {
            S.contexts.push({
              canvas: offscreen ? null : this,
              offscreen,
              type: t,
              ok: Boolean(ctx),
              gpu: gpu ? String(gpu).slice(0, 120) : null,
              attributes: attrs && typeof attrs === 'object'
                ? { alpha: attrs.alpha, antialias: attrs.antialias, premultipliedAlpha: attrs.premultipliedAlpha, preserveDrawingBuffer: attrs.preserveDrawingBuffer, powerPreference: attrs.powerPreference }
                : null,
              at: now(),
            })
          }
        }
      } catch { /* ignore */ }
      return ctx
    }
  }
  try { wrapGetContext(window.HTMLCanvasElement && HTMLCanvasElement.prototype, false) } catch { /* ignore */ }
  try { wrapGetContext(window.OffscreenCanvas && OffscreenCanvas.prototype, true) } catch { /* ignore */ }

  // --- three.js devtools hook ---
  // three.js dispatches an 'observe' event on window.__THREE_DEVTOOLS__ for every
  // Scene and WebGLRenderer it creates (r124 and later), if that object exists.
  try {
    if (typeof window.__THREE_DEVTOOLS__ === 'undefined' && window.EventTarget) {
      const hook = new EventTarget()
      nativeAdd.call(hook, 'observe', (e) => {
        try {
          const o = e.detail
          if (!o) return
          if (o.isScene) {
            if (!S.scenes.includes(o) && S.scenes.length < 20) S.scenes.push(o)
          } else if (typeof o.render === 'function' && o.domElement) {
            if (S.renderers.length >= 10 || S.renderers.includes(o)) return
            S.renderers.push(o)
            const render = o.render
            o.render = function (scene, camera) {
              try {
                S.frames++
                if (S.firstFrameAt == null) S.firstFrameAt = now()
                if (scene && scene.isScene && !S.scenes.includes(scene) && S.scenes.length < 20) S.scenes.push(scene)
                if (camera && camera.isCamera) S.cameras.set(camera, (S.cameras.get(camera) || 0) + 1)
                if (scene && camera) { scene.__swCamera = camera; o.__swLast = { scene, camera } }
              } catch { /* ignore */ }
              return render.apply(this, arguments)
            }
          }
        } catch { /* ignore */ }
      })
      Object.defineProperty(window, '__THREE_DEVTOOLS__', { value: hook, configurable: true, writable: true })
    }
  } catch { /* ignore */ }

  // --- sound ---
  const A = S.audio
  const wrapAudioContext = (name) => {
    const Native = window[name]
    if (!Native) return
    try {
      window[name] = class extends Native {
        constructor(...args) {
          super(...args)
          try {
            A.contexts++
            if (A.contextStates.length < 10) A.contextStates.push({ state: this.state, sampleRate: this.sampleRate, trigger: trigger(), at: now() })
          } catch { /* ignore */ }
        }
      }
    } catch { /* ignore */ }
  }
  wrapAudioContext('AudioContext')
  wrapAudioContext('webkitAudioContext')
  try {
    const BA = window.BaseAudioContext || window.AudioContext
    const nativeDecode = BA && BA.prototype.decodeAudioData
    if (nativeDecode) {
      BA.prototype.decodeAudioData = function (buffer, ...rest) {
        try { if (A.decodes.length < 200) A.decodes.push({ bytes: buffer ? buffer.byteLength : null, trigger: trigger(), at: now() }) } catch { /* ignore */ }
        return nativeDecode.call(this, buffer, ...rest)
      }
    }
  } catch { /* ignore */ }
  try {
    const nativeStart = window.AudioBufferSourceNode && AudioBufferSourceNode.prototype.start
    if (nativeStart) {
      AudioBufferSourceNode.prototype.start = function (...args) {
        try {
          if (A.plays.length < 200) A.plays.push({ kind: 'web-audio', src: null, duration: this.buffer ? Math.round(this.buffer.duration * 100) / 100 : null, loop: this.loop, trigger: trigger(), scrollY: Math.round(window.scrollY), at: now() })
        } catch { /* ignore */ }
        return nativeStart.apply(this, args)
      }
    }
  } catch { /* ignore */ }
  try {
    const nativePlay = window.HTMLMediaElement && HTMLMediaElement.prototype.play
    if (nativePlay) {
      HTMLMediaElement.prototype.play = function (...args) {
        try {
          const isVideo = window.HTMLVideoElement && this instanceof HTMLVideoElement
          if (!isVideo && A.plays.length < 200) {
            A.plays.push({ kind: this.isConnected ? 'audio-element' : 'audio-object', src: this.currentSrc || this.src || null, loop: this.loop, volume: this.volume, muted: this.muted, trigger: trigger(), scrollY: Math.round(window.scrollY), at: now() })
          }
        } catch { /* ignore */ }
        return nativePlay.apply(this, args)
      }
    }
  } catch { /* ignore */ }
}

/** True once the main scene has drawn a few frames (used by capture to wait for 3D). */
export function sceneStatus() {
  const S = window.__sitewrightScene
  if (!S) return { contexts: 0, ok: 0, frames: 0, scenes: 0 }
  return { contexts: S.contexts.length, ok: S.contexts.filter((c) => c.ok).length, frames: S.frames, scenes: S.scenes.length, three: window.__THREE__ || (window.THREE && window.THREE.REVISION) || null }
}

/**
 * Summary of every WebGL canvas and three.js scene on the page: canvas
 * placement, renderer settings, camera, lights, meshes (geometry type and
 * parameters, material colours), textures and environment. Numbers and short
 * strings only; nothing is executed.
 */
export function extractScene() {
  const S = window.__sitewrightScene || { contexts: [], scenes: [], renderers: [], cameras: new Map(), frames: 0 }
  const sel = window.__sitewright?.sel || ((el) => (el && el.tagName ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') : '?'))
  const r3 = (n) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null)
  const vec = (v) => (v && typeof v.x === 'number' ? [r3(v.x), r3(v.y), r3(v.z)] : null)
  const hex = (c) => { try { return c && c.isColor ? '#' + c.getHexString() : null } catch { return null } }
  const texInfo = (t) => {
    if (!t || !t.isTexture) return null
    const img = t.image || t.source?.data
    let src = null
    try { src = img && (img.currentSrc || img.src) ? String(img.currentSrc || img.src).slice(0, 300) : null } catch { /* ignore */ }
    if (src && src.startsWith('data:')) src = 'data-url'
    return {
      name: t.name || null,
      kind: t.isCubeTexture ? 'cube' : t.isDataTexture ? 'data' : t.isCompressedTexture ? 'compressed' : t.isVideoTexture ? 'video' : t.isCanvasTexture ? 'canvas' : t.isRenderTargetTexture ? 'render-target' : 'image',
      src,
      size: img && img.width ? [img.width, img.height] : null,
      mapping: t.mapping ?? null,
    }
  }
  const viewport = [window.innerWidth, window.innerHeight]

  const contexts = S.contexts.map((c) => {
    const el = c.canvas
    let rect = null
    let position = null
    let zIndex = null
    let pointerEvents = null
    if (el && el.isConnected) {
      const r = el.getBoundingClientRect()
      rect = { width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top + window.scrollY), left: Math.round(r.left), viewport }
      let node = el
      for (let i = 0; node && node.nodeType === 1 && i < 6; i++, node = node.parentElement) {
        const cs = getComputedStyle(node)
        if (position == null || position === 'static' || position === 'relative') {
          if (cs.position === 'fixed' || cs.position === 'sticky') position = cs.position
          else if (position == null) position = cs.position
        }
        if (zIndex == null && cs.zIndex !== 'auto') zIndex = cs.zIndex
      }
      pointerEvents = getComputedStyle(el).pointerEvents
    }
    return {
      selector: el ? sel(el) : null,
      offscreen: c.offscreen,
      attached: Boolean(el && el.isConnected),
      type: c.type,
      ok: c.ok,
      gpu: c.gpu,
      attributes: c.attributes,
      size: el ? [el.width, el.height] : null,
      rect,
      position,
      zIndex,
      pointerEvents,
      createdAtMs: c.at,
    }
  })

  const renderers = S.renderers.map((r) => {
    let pixelRatio = null
    try { pixelRatio = r.getPixelRatio ? r.getPixelRatio() : null } catch { /* ignore */ }
    return {
      canvas: r.domElement ? sel(r.domElement) : null,
      type: r.isWebGPURenderer ? 'WebGPURenderer' : r.isWebGLRenderer ? 'WebGLRenderer' : r.constructor?.name || 'renderer',
      size: r.domElement ? [r.domElement.width, r.domElement.height] : null,
      pixelRatio,
      toneMapping: r.toneMapping ?? null,
      toneMappingExposure: r3(r.toneMappingExposure),
      outputColorSpace: r.outputColorSpace ?? null,
      shadows: r.shadowMap ? { enabled: Boolean(r.shadowMap.enabled), type: r.shadowMap.type ?? null } : null,
      autoClear: r.autoClear ?? null,
      programs: r.info?.programs?.length ?? null,
      calls: r.info?.render?.calls ?? null,
      triangles: r.info?.render?.triangles ?? null,
    }
  })

  const cameras = [...S.cameras.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, n]) => {
    try { c.updateMatrixWorld?.() } catch { /* ignore */ }
    const rot = c.rotation
    return {
      type: c.type,
      renders: n,
      fov: r3(c.fov),
      aspect: r3(c.aspect),
      near: r3(c.near),
      far: r3(c.far),
      zoom: r3(c.zoom),
      position: vec(c.position),
      rotation: rot ? [r3(rot.x), r3(rot.y), r3(rot.z)] : null,
      ortho: c.isOrthographicCamera ? [r3(c.left), r3(c.right), r3(c.top), r3(c.bottom)] : null,
    }
  })

  let postprocessing = false
  const scenes = S.scenes.slice(0, 6).map((scene) => {
    const counts = {}
    const meshes = []
    const lights = []
    const textures = new Map()
    let total = 0
    let vertices = 0
    const addTex = (t, slot) => { const info = texInfo(t); if (info) textures.set(t.uuid || `${slot}-${textures.size}`, { ...info, slot }) }
    try {
      scene.traverse((o) => {
        if (total++ > 5000) return
        counts[o.type] = (counts[o.type] || 0) + 1
        if (o.isLight && lights.length < 20) {
          lights.push({ type: o.type, color: hex(o.color), intensity: r3(o.intensity), position: vec(o.position), castShadow: Boolean(o.castShadow), distance: r3(o.distance), angle: r3(o.angle), groundColor: hex(o.groundColor) })
        }
        if ((o.isMesh || o.isPoints || o.isLine) && o.geometry) {
          const g = o.geometry
          const pos = g.attributes?.position
          vertices += pos ? pos.count : 0
          if (o.isMesh && o.material && (o.material.isShaderMaterial) && o.geometry?.parameters?.width === 2 && o.geometry?.parameters?.height === 2) postprocessing = true
          if (meshes.length < 80) {
            const mats = Array.isArray(o.material) ? o.material : [o.material]
            const m = mats[0] || {}
            for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'envMap', 'alphaMap', 'matcap']) if (m[slot]) addTex(m[slot], slot)
            if (m.uniforms) for (const [k, u] of Object.entries(m.uniforms).slice(0, 40)) if (u && u.value && u.value.isTexture) addTex(u.value, `uniform ${k}`)
            const params = {}
            if (g.parameters) for (const [k, v] of Object.entries(g.parameters)) if (typeof v === 'number' || typeof v === 'boolean') params[k] = r3(v)
            meshes.push({
              name: o.name || null,
              type: o.type,
              visible: o.visible !== false,
              instances: o.isInstancedMesh ? o.count : null,
              skinned: Boolean(o.isSkinnedMesh),
              morphTargets: g.morphAttributes ? Object.keys(g.morphAttributes).length : 0,
              position: vec(o.position),
              rotation: o.rotation ? [r3(o.rotation.x), r3(o.rotation.y), r3(o.rotation.z)] : null,
              scale: vec(o.scale),
              geometry: {
                type: g.type,
                parameters: Object.keys(params).length ? params : null,
                vertices: pos ? pos.count : 0,
                indexed: Boolean(g.index),
                attributes: Object.keys(g.attributes || {}).slice(0, 12),
              },
              material: {
                type: m.type || null,
                count: mats.length,
                color: hex(m.color),
                emissive: hex(m.emissive),
                roughness: r3(m.roughness),
                metalness: r3(m.metalness),
                transmission: r3(m.transmission),
                opacity: r3(m.opacity),
                transparent: Boolean(m.transparent),
                wireframe: Boolean(m.wireframe),
                side: m.side ?? null,
                shader: Boolean(m.isShaderMaterial || Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')),
                uniforms: m.uniforms ? Object.keys(m.uniforms).slice(0, 30) : null,
                shaderSize: m.isShaderMaterial ? (String(m.vertexShader || '').length + String(m.fragmentShader || '').length) : null,
              },
            })
          }
        }
      })
    } catch { /* partial is fine */ }
    if (scene.background) {
      if (scene.background.isColor) { /* handled below */ } else addTex(scene.background, 'background')
    }
    if (scene.environment) addTex(scene.environment, 'environment')
    return {
      name: scene.name || null,
      background: scene.background?.isColor ? hex(scene.background) : scene.background ? 'texture' : null,
      environment: scene.environment ? 'texture' : null,
      fog: scene.fog ? { type: scene.fog.isFogExp2 ? 'FogExp2' : 'Fog', color: hex(scene.fog.color), near: r3(scene.fog.near), far: r3(scene.fog.far), density: r3(scene.fog.density) } : null,
      objects: total,
      vertices,
      counts,
      lights,
      meshes,
      textures: [...textures.values()].slice(0, 60),
      animations: Array.isArray(scene.animations) ? scene.animations.length : 0,
      camera: scene.__swCamera ? scene.__swCamera.type : null,
    }
  })
  // Main scene first: the one with the most geometry.
  scenes.sort((a, b) => b.vertices - a.vertices)

  const three = S.renderers.length || S.scenes.length || window.__THREE__ || window.THREE
    ? { revision: window.__THREE__ || (window.THREE && window.THREE.REVISION) || null, renderers, cameras, scenes, postprocessing, frames: S.frames, firstFrameAtMs: S.firstFrameAt }
    : null

  const other = {}
  if (window.BABYLON) other.babylon = window.BABYLON.Engine?.Version || true
  if (window.pc && window.pc.Application) other.playcanvas = window.pc.version || true
  if (window.PIXI) other.pixi = window.PIXI.VERSION || true
  if (window.OGL) other.ogl = true
  if (document.querySelector('spline-viewer')) other.spline = true
  if (document.querySelector('model-viewer')) other.modelViewer = [...document.querySelectorAll('model-viewer')].slice(0, 5).map((m) => m.getAttribute('src'))

  return {
    contexts,
    three,
    otherEngines: other,
    webglAvailable: (() => { try { const c = document.createElement('canvas'); c.__swContext = true; return Boolean(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false } })(),
  }
}

/**
 * Rebuild the main three.js scene's shapes as three.js JSON (ObjectLoader
 * format): geometries as raw vertex data, materials reduced to standard
 * materials with the captured colours, objects with their world transforms.
 * No textures, shaders or images. Returns { json, meshes, bytes } or { error }.
 * Works for shapes generated in code, which have no model file to download.
 */
export function dumpSceneShapes(maxBytes) {
  const S = window.__sitewrightScene
  if (!S || !S.scenes.length) return { error: 'no three.js scene observed' }
  const vertexCount = (s) => { let n = 0; try { s.traverse((o) => { n += o.geometry?.attributes?.position?.count || 0 }) } catch { /* ignore */ } return n }
  const scene = [...S.scenes].sort((a, b) => vertexCount(b) - vertexCount(a))[0]
  const geometries = []
  const materials = []
  const children = []
  const seenGeo = new Map()
  const seenMat = new Map()
  let bytes = 0
  let skipped = 0
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).toUpperCase()
  try {
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints) || !o.geometry || o.visible === false) return
      const g = o.geometry
      // Full-screen quads used for post-processing are not shapes.
      if (g.parameters && g.parameters.width === 2 && g.parameters.height === 2 && o.material?.isShaderMaterial) return
      let gid = seenGeo.get(g)
      if (!gid) {
        let gj
        try { gj = g.toJSON() } catch { skipped++; return }
        // Keep only position/normal/uv: enough for the shape, smaller to store.
        if (gj.data && gj.data.attributes) {
          for (const k of Object.keys(gj.data.attributes)) if (!['position', 'normal', 'uv'].includes(k)) delete gj.data.attributes[k]
          delete gj.data.morphAttributes
        }
        const size = JSON.stringify(gj).length
        if (bytes + size > maxBytes) { skipped++; return }
        bytes += size
        gid = gj.uuid || uuid()
        gj.uuid = gid
        seenGeo.set(g, gid)
        geometries.push(gj)
      }
      const m = Array.isArray(o.material) ? o.material[0] : o.material
      let mid = seenMat.get(m)
      if (!mid) {
        mid = uuid()
        seenMat.set(m, mid)
        const color = m && m.color && m.color.isColor ? m.color.getHex() : 0xcccccc
        materials.push(o.isPoints
          ? { uuid: mid, type: 'PointsMaterial', color, size: typeof m?.size === 'number' ? m.size : 0.02, sizeAttenuation: true }
          : {
              uuid: mid,
              type: 'MeshStandardMaterial',
              color,
              emissive: m && m.emissive && m.emissive.isColor ? m.emissive.getHex() : 0,
              roughness: typeof m?.roughness === 'number' ? m.roughness : 0.5,
              metalness: typeof m?.metalness === 'number' ? m.metalness : 0,
              opacity: typeof m?.opacity === 'number' ? m.opacity : 1,
              transparent: Boolean(m?.transparent),
              side: typeof m?.side === 'number' ? m.side : 0,
              wireframe: Boolean(m?.wireframe),
            })
      }
      children.push({ uuid: uuid(), type: o.isPoints ? 'Points' : 'Mesh', name: o.name || '', geometry: gid, material: mid, matrix: Array.from(o.matrixWorld.elements) })
    })
  } catch (e) {
    return { error: String(e && e.message ? e.message : e).slice(0, 200) }
  }
  if (!children.length) return { error: 'no visible meshes', skipped }
  const json = {
    metadata: { version: 4.6, type: 'Object', generator: 'sitewright shape dump' },
    geometries,
    materials,
    object: { uuid: uuid(), type: 'Group', name: 'captured-shapes', layers: 1, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], children },
  }
  return { json: JSON.stringify(json), meshes: children.length, geometries: geometries.length, skipped, bytes }
}

/**
 * Sound evidence: audio elements, Howler.js sounds, plays recorded by the
 * probes, and buttons that look like sound toggles.
 */
export function extractAudio() {
  const S = window.__sitewrightScene
  const A = S ? S.audio : { contexts: 0, contextStates: [], decodes: [], plays: [] }
  const sel = window.__sitewright?.sel || ((el) => (el && el.tagName ? el.tagName.toLowerCase() : '?'))
  const abs = (u) => { try { return u ? new URL(u, location.href).href : null } catch { return null } }
  const elements = [...document.querySelectorAll('audio')].slice(0, 40).map((a) => ({ selector: sel(a), src: abs(a.currentSrc || a.getAttribute('src')), sources: [...a.querySelectorAll('source')].map((s) => abs(s.getAttribute('src'))), autoplay: a.autoplay, loop: a.loop, muted: a.muted, preload: a.getAttribute('preload') }))
  let howler = []
  try {
    if (window.Howler && Array.isArray(window.Howler._howls)) {
      howler = window.Howler._howls.slice(0, 60).map((h) => ({ src: [].concat(h._src || []).map(abs), loop: Boolean(h._loop), volume: h._volume, sprites: h._sprite ? Object.keys(h._sprite).slice(0, 30) : [], autoplay: Boolean(h._autoplay) }))
    }
  } catch { /* ignore */ }
  const SOUND_WORDS = /\b(sound|sounds|audio|music|mute|unmute|volume|sfx)\b/i
  const toggles = []
  for (const el of document.querySelectorAll('button, [role="button"], [aria-pressed], a[href="#"], [class*="sound" i], [class*="audio" i], [class*="mute" i]')) {
    if (toggles.length >= 8) break
    const label = [el.getAttribute('aria-label'), el.getAttribute('title'), (el.textContent || '').trim().slice(0, 60), el.getAttribute('class')].filter(Boolean).join(' | ')
    if (!SOUND_WORDS.test(label)) continue
    const r = el.getBoundingClientRect()
    toggles.push({ selector: sel(el), label: label.slice(0, 160), ariaPressed: el.getAttribute('aria-pressed'), visible: r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden', rect: [Math.round(r.left), Math.round(r.top + window.scrollY), Math.round(r.width), Math.round(r.height)] })
  }
  return {
    contexts: A.contexts,
    contextStates: A.contextStates,
    decodes: A.decodes.slice(0, 100),
    plays: A.plays.slice(0, 100).map((p) => ({ ...p, src: abs(p.src) })),
    elements,
    howler,
    toggles,
  }
}
