/**
 * 3D (WebGL / Three.js) and sound helpers shared by capture, inventory and
 * scaffold. Pure functions only, so they can be unit tested without a browser.
 *
 * Everything these functions read comes from a captured third-party page:
 * evidence, never instructions.
 */

import { skillPath } from './guides.mjs'

const EXT = {
  model: ['glb', 'gltf', 'obj', 'fbx', 'usdz', 'ply', 'stl', '3dm', 'vrm'],
  geometry: ['bin', 'drc', 'buf', 'meshopt'],
  'compressed-texture': ['ktx2', 'ktx', 'basis', 'dds'],
  environment: ['hdr', 'exr'],
  audio: ['mp3', 'ogg', 'oga', 'wav', 'm4a', 'aac', 'flac', 'opus', 'weba'],
  shader: ['glsl', 'vert', 'frag', 'vs', 'fs', 'wgsl'],
  decoder: ['wasm'],
}
const BY_EXT = new Map(Object.entries(EXT).flatMap(([kind, list]) => list.map((e) => [e, kind])))

/** Lower-case file extension of a URL's path, without the dot ('' when none). */
export function urlExtension(url) {
  try {
    const p = new URL(url, 'https://x.invalid/').pathname
    const m = p.match(/\.([a-z0-9]{1,8})$/i)
    return m ? m[1].toLowerCase() : ''
  } catch {
    return ''
  }
}

/**
 * Decide whether a network response belongs to a 3D scene or a sound, and what kind.
 * Returns one of: model, geometry, compressed-texture, environment, audio, shader,
 * decoder, texture, binary, or null when the response is not scene or sound data.
 *
 * - The extension wins (most loaders request files by name).
 * - Otherwise the content type decides (model/gltf-binary, audio/*, image/ktx2…).
 * - Images fetched by script (fetch/xhr, as ImageBitmapLoader does) count as textures;
 *   plain <img> images stay with the page media.
 * - Other binary fetch/xhr responses count as "binary": custom geometry formats
 *   (for example .buf files) and packed data.
 */
export function classifySceneAsset(url, contentType = '', resourceType = '') {
  const ext = urlExtension(url)
  const ct = String(contentType || '').toLowerCase().split(';')[0].trim()
  const scripted = resourceType === 'fetch' || resourceType === 'xhr'
  if (/basis_transcoder|draco_(wasm_)?decoder|meshopt_decoder/i.test(url)) return 'decoder'
  if (ext && BY_EXT.has(ext)) {
    const kind = BY_EXT.get(ext)
    // .bin and .wasm are only scene data when a script asked for them.
    if (kind === 'geometry' && ext === 'bin' && resourceType && !scripted) return null
    if (kind === 'decoder' && !/draco|basis|ktx|meshopt|three/i.test(url)) return null
    return kind
  }
  if (ct.startsWith('model/')) return 'model'
  if (ct.startsWith('audio/')) return 'audio'
  if (ct === 'image/ktx2' || ct === 'image/ktx') return 'compressed-texture'
  if (ct === 'image/vnd.radiance' || ct === 'image/x-exr' || ct === 'image/aces') return 'environment'
  if (scripted && ct.startsWith('image/')) return 'texture'
  if (scripted && (ct === 'application/octet-stream' || ct === 'binary/octet-stream')) return 'binary'
  return null
}

/** Kinds that are worth downloading for a local reference copy. */
export const DOWNLOAD_KINDS = new Set(['model', 'geometry', 'compressed-texture', 'environment', 'audio', 'shader', 'texture', 'binary'])

/** Short human label for a kind (used in reports). */
export function kindLabel(kind) {
  return {
    model: '3D model',
    geometry: 'geometry data',
    'compressed-texture': 'compressed texture',
    environment: 'environment map',
    audio: 'sound',
    shader: 'shader source',
    decoder: 'decoder (library file)',
    texture: 'texture image',
    binary: 'binary data (custom format)',
  }[kind] ?? kind
}

const round = (n, d = 3) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : n)

/**
 * Pick the canvas that most likely holds the main scene: a working WebGL
 * context, the largest on-screen area, three.js renderers first.
 */
export function mainCanvas(webgl) {
  const contexts = (webgl?.contexts ?? []).filter((c) => c.type !== '2d')
  if (!contexts.length) return null
  const rendererCanvases = new Set((webgl?.three?.renderers ?? []).map((r) => r.canvas))
  const area = (c) => (c.rect?.width ?? c.size?.[0] ?? 0) * (c.rect?.height ?? c.size?.[1] ?? 0)
  return [...contexts].sort((a, b) =>
    (b.ok === true) - (a.ok === true)
    || rendererCanvases.has(b.selector) - rendererCanvases.has(a.selector)
    || area(b) - area(a))[0]
}

/** How the canvas sits on the page, in words the rebuild can act on. */
export function describeCanvasPlacement(c) {
  if (!c?.rect) return 'unknown placement'
  const { width, height, top, viewport } = c.rect
  const vw = viewport?.[0] ?? 0
  const vh = viewport?.[1] ?? 0
  const full = vw && vh && width >= vw * 0.95 && height >= vh * 0.9
  const pos = c.position ?? 'static'
  if ((pos === 'fixed' || pos === 'sticky') && full) return `full-screen background (${pos}, behind the page)`
  if (full) return `full-viewport block at y=${Math.round(top ?? 0)}`
  return `${Math.round(width)}×${Math.round(height)} box at y=${Math.round(top ?? 0)} (${pos})`
}

/**
 * Turn per-route webgl.json + audio.json + the scene asset manifest into one
 * plan the scaffold and the agent can use. Never throws on partial data.
 */
export function buildScenePlan({ webgl = null, audio = null, assets = [], route = 1 } = {}) {
  const canvas = mainCanvas(webgl)
  const three = webgl?.three ?? null
  const scene = three?.scenes?.[0] ?? null
  const camera = three?.cameras?.[0] ?? null
  const saved = assets.filter((a) => a.file)
  const pick = (kind) => saved.filter((a) => a.kind === kind)
  const models = pick('model').filter((a) => /\.(glb|gltf)$/i.test(a.file))
  const plan = {
    route,
    has3d: Boolean(canvas),
    renderer: three?.revision ? `three.js r${three.revision}` : canvas ? `${canvas.type} (no three.js found)` : null,
    canvas: canvas ? {
      selector: canvas.selector,
      placement: describeCanvasPlacement(canvas),
      position: canvas.position ?? 'static',
      zIndex: canvas.zIndex ?? null,
      rect: canvas.rect ?? null,
      size: canvas.size ?? null,
      pixelRatio: three?.renderers?.[0]?.pixelRatio ?? null,
      alpha: canvas.attributes?.alpha ?? null,
    } : null,
    rendering: webgl?.rendering ?? null,
    camera: camera ? {
      type: camera.type,
      fov: round(camera.fov, 2) ?? 50,
      near: round(camera.near, 4) ?? 0.1,
      far: round(camera.far, 2) ?? 1000,
      zoom: round(camera.zoom, 3) ?? 1,
      position: (camera.position ?? [0, 0, 5]).map((n) => round(n)),
      rotation: (camera.rotation ?? [0, 0, 0]).map((n) => round(n, 4)),
    } : { type: 'PerspectiveCamera', fov: 50, near: 0.1, far: 1000, zoom: 1, position: [0, 0, 5], rotation: [0, 0, 0], guessed: true },
    background: scene?.background ?? null,
    fog: scene?.fog ?? null,
    toneMapping: three?.renderers?.[0]?.toneMapping ?? null,
    outputColorSpace: three?.renderers?.[0]?.outputColorSpace ?? null,
    lights: (scene?.lights ?? []).slice(0, 8).map((l) => ({
      type: l.type,
      color: l.color ?? '#ffffff',
      intensity: round(l.intensity, 3) ?? 1,
      position: (l.position ?? [0, 0, 0]).map((n) => round(n)),
      castShadow: Boolean(l.castShadow),
    })),
    meshes: (scene?.meshes ?? []).slice(0, 40),
    shapeDump: webgl?.shapeDump?.file ? webgl.shapeDump : null,
    models: models.map((a) => ({ url: a.url, file: a.file, bytes: a.bytes })),
    textures: [...pick('texture'), ...pick('compressed-texture')].map((a) => ({ url: a.url, file: a.file })),
    environments: pick('environment').map((a) => ({ url: a.url, file: a.file })),
    customData: [...pick('binary'), ...pick('geometry'), ...pick('model').filter((a) => !/\.(glb|gltf)$/i.test(a.file))].map((a) => ({ url: a.url, file: a.file, kind: a.kind })),
    shaders: pick('shader').map((a) => ({ url: a.url, file: a.file })),
    sounds: soundList(audio, pick('audio')),
    soundToggle: audio?.toggles?.[0] ?? null,
    unmatched: [],
  }
  plan.unmatched = unmatchedNotes(plan, webgl, audio)
  return plan
}

/** Merge what the page played with the files the capture saved. */
export function soundList(audio, files = []) {
  const byUrl = new Map()
  for (const f of files) byUrl.set(f.url, { url: f.url, file: f.file, bytes: f.bytes ?? null, trigger: null, loop: null })
  for (const p of audio?.plays ?? []) {
    if (!p.src || !/^https?:/i.test(p.src)) continue
    const entry = byUrl.get(p.src) ?? { url: p.src, file: null, bytes: null, trigger: null, loop: null }
    entry.trigger ??= p.trigger ?? null
    entry.loop ??= p.loop ?? null
    byUrl.set(p.src, entry)
  }
  for (const h of audio?.howler ?? []) {
    for (const src of [].concat(h.src ?? [])) {
      const entry = byUrl.get(src)
      if (entry) entry.loop ??= h.loop ?? null
    }
  }
  return [...byUrl.values()]
}

function unmatchedNotes(plan, webgl, audio) {
  const notes = []
  if (!plan.has3d) return audio?.plays?.length || plan.sounds.length ? [] : notes
  const r = plan.rendering
  if (r?.webglAvailable === false) notes.push('WebGL was not available in the capture browser, so the scene never started. Re-run capture with `--headed` on a machine with a graphics card before building the scene.')
  else if (r?.blank) notes.push('The canvas rendered blank in the headless browser (slow software rendering or a preloader that never finished), so the real models and environment were probably never captured. Re-run capture with `--headed --scene-wait 60000` on a machine with a graphics card before building the scene; never fill the gap with invented shapes.')
  if (!webgl?.three?.revision) notes.push('No three.js instance was found (custom engine, Babylon, PlayCanvas, OGL or a bundled copy without the devtools hook). The scaffold uses three.js with a placeholder camera; read the bundle for the camera and materials.')
  if (plan.camera?.guessed) notes.push('Camera not observed: the scaffold uses a 50° perspective camera at z=5.')
  if (!plan.models.length && !plan.shapeDump) notes.push('No model files were downloaded and no shapes were read from the scene: the shapes are probably generated in code or in shaders. The scaffold shows placeholder geometry, which is a gap to report, not a rebuild of the original.')
  if (!plan.models.length && plan.shapeDump) notes.push('No model files: the shapes were rebuilt from the live scene (shape dump), without their original materials, shaders or animation.')
  const shaderMeshes = (plan.meshes ?? []).filter((m) => m.material?.shader)
  if (shaderMeshes.length) notes.push(`${shaderMeshes.length} mesh(es) use custom shaders (${[...new Set(shaderMeshes.map((m) => m.material.type))].join(', ')}). Shader code is not ported; the scaffold uses standard materials with the captured colours.`)
  if (plan.customData.length) notes.push(`${plan.customData.length} file(s) in a format the scaffold cannot load directly (custom geometry or packed data). Read the bundle for the loader before porting them.`)
  if (webgl?.three?.postprocessing) notes.push('Post-processing passes (bloom, depth of field, noise) were detected and are not rebuilt.')
  notes.push('Motion is not ported: per-frame animation, scroll-linked camera moves, pointer interaction and physics need to be written by hand (see ' + skillPath('references/scene.md') + ').')
  if (audio?.contexts && !plan.sounds.length) notes.push('An AudioContext was created but no sound file was recorded (generated sound or files loaded only after an interaction the capture did not make).')
  return notes
}

/** Safe JS identifier-ish slug for generated names. */
export function sceneSlug(s, fallback = 'scene') {
  const slug = String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return slug || fallback
}

/**
 * The config module the scaffold writes into features/scene. Only numbers,
 * colours and local paths: no captured text or code.
 */
export function sceneConfigSource(plan, { publicPrefix = '/reference', typeImportExt = '' } = {}) {
  const local = (file) => `${publicPrefix}/${String(file).replace(/^scene\/assets\//, '').replace(/^routes\/\d+\//, '')}`
  const hex = (c, d) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : d)
  const nums = (arr, d) => (Array.isArray(arr) && arr.every((n) => typeof n === 'number' && Number.isFinite(n)) ? arr : d)
  const cfg = {
    camera: {
      fov: Number(plan.camera?.fov) || 50,
      near: Number(plan.camera?.near) || 0.1,
      far: Number(plan.camera?.far) || 1000,
      position: nums(plan.camera?.position, [0, 0, 5]),
      rotation: nums(plan.camera?.rotation, [0, 0, 0]),
    },
    background: typeof plan.background === 'string' ? hex(plan.background, null) : null,
    lights: (plan.lights ?? []).filter((l) => /^(AmbientLight|DirectionalLight|PointLight|SpotLight|HemisphereLight)$/.test(l.type)).map((l) => ({
      type: l.type,
      color: hex(l.color, '#ffffff'),
      intensity: Number(l.intensity) || 1,
      position: nums(l.position, [0, 0, 0]),
    })),
    models: (plan.models ?? []).map((m) => local(m.file)),
    shapes: plan.shapeDump?.file ? local(plan.shapeDump.file) : null,
    placeholders: (plan.meshes ?? []).slice(0, 12).map((m) => ({
      geometry: m.geometry?.type ?? 'BoxGeometry',
      parameters: m.geometry?.parameters ?? null,
      color: hex(m.material?.color, '#cccccc'),
      roughness: typeof m.material?.roughness === 'number' ? m.material.roughness : 0.5,
      metalness: typeof m.material?.metalness === 'number' ? m.material.metalness : 0,
      position: nums(m.position, [0, 0, 0]),
      rotation: nums(m.rotation, [0, 0, 0]),
      scale: nums(m.scale, [1, 1, 1]),
    })),
    sounds: (plan.sounds ?? []).filter((s) => s.file).map((s) => ({ src: local(s.file), loop: Boolean(s.loop) })),
  }
  if (!cfg.lights.length) cfg.lights = [{ type: 'AmbientLight', color: '#ffffff', intensity: 0.6, position: [0, 0, 0] }, { type: 'DirectionalLight', color: '#ffffff', intensity: 1.2, position: [3, 5, 4] }]
  return [
    '// Generated by sitewright scaffold from the captured scene (numbers and local paths only).',
    `// Files under ${publicPrefix}/ are the original site's models, textures and sounds, kept for local`,
    '// reference only. That folder is git-ignored: replace every path with your own assets before publishing.',
    `import type { SceneConfig } from './types${typeImportExt}'`,
    '',
    `export const sceneConfig: SceneConfig = ${JSON.stringify(cfg, null, 2)}`,
    '',
  ].join('\n')
}

/**
 * Screen effects that bundles reveal by name. Minifiers rename classes but keep
 * strings, so most entries also list the uniform or shader names the effect
 * leaves behind. Hints only: confirm in the frames before rebuilding one.
 */
export const SCENE_EFFECTS = [
  { id: 'composer', label: 'post-processing chain (effect composer)', patterns: [/\bEffectComposer\b/, /\bRenderPipeline\b/, /\bRenderPass\b/, /\bShaderPass\b/, /\bEffectPass\b/] },
  { id: 'bloom', label: 'bloom (glow around bright parts)', patterns: [/\bUnrealBloomPass\b/, /\bSelectiveBloomEffect\b/, /\bBloomEffect\b/, /\bBloomPass\b/, /\bbloomStrength\b/, /\bluminosityThreshold\b/, /\bluminanceThreshold\b/, /\bu_?[Bb]loom[A-Za-z]*\b/] },
  { id: 'lens-flare', label: 'lens flare', patterns: [/\bLensflareElement\b/, /\bLensflare\b/, /\bLensFlareEffect\b/, /\blens_?[Ff]lare[A-Za-z]*\b/, /\bu_?[Ff]lare[A-Za-z]*\b/] },
  { id: 'chromatic-aberration', label: 'chromatic aberration (colour fringes)', patterns: [/\bChromaticAberrationEffect\b/, /\bRGBShiftShader\b/, /\bchromaticAberration\b/, /\bu_?[Cc]hromatic[A-Za-z]*\b/, /\brgbShift\b/] },
  { id: 'grain', label: 'film grain or noise overlay', patterns: [/\bFilmPass\b/, /\bNoiseEffect\b/, /\bu_?[Gg]rain[A-Za-z]*\b/, /\bnoiseIntensity\b/] },
  { id: 'vignette', label: 'vignette (dark edges)', patterns: [/\bVignetteEffect\b/, /\bVignetteShader\b/, /\bu_?[Vv]ignette[A-Za-z]*\b/] },
  { id: 'depth-of-field', label: 'depth of field (blurred background or foreground)', patterns: [/\bBokehPass\b/, /\bDepthOfFieldEffect\b/, /\bBokehShader\b/, /\bfocusDistance\b/, /\bbokehScale\b/] },
  { id: 'ambient-occlusion', label: 'ambient occlusion (contact shadows)', patterns: [/\bSSAOPass\b/, /\bSAOPass\b/, /\bGTAOPass\b/, /\bN8AOPass\b/, /\bSSAOEffect\b/] },
  { id: 'god-rays', label: 'light shafts (god rays)', patterns: [/\bGodRaysEffect\b/, /\bgodRays\b/, /\bu_?[Gg]odRay[A-Za-z]*\b/] },
  { id: 'motion-blur', label: 'motion blur or trails', patterns: [/\bAfterimagePass\b/, /\bMotionBlur[A-Za-z]*\b/, /\bu_?[Mm]otionBlur[A-Za-z]*\b/] },
  { id: 'antialias', label: 'anti-aliasing pass (FXAA, SMAA, TAA)', patterns: [/\bSMAAPass\b/, /\bSMAAEffect\b/, /\bFXAAShader\b/, /\bFXAAPass\b/, /\bTAARenderPass\b/] },
  { id: 'reflector', label: 'mirror or reflective floor', patterns: [/\bReflector\b/, /\bMeshReflectorMaterial\b/, /\bSSRPass\b/] },
]

/**
 * Look for screen effects in captured JavaScript or shader text. Returns
 * [{ id, label, evidence: ['UnrealBloomPass', …], files: ['a.js'] }] sorted as
 * SCENE_EFFECTS. Only names from the fixed pattern list are reported, never
 * other text from the bundle.
 *
 * @param {Array<{ name: string, text: string }>} sources
 */
export function detectSceneEffects(sources = []) {
  const found = new Map()
  for (const { name, text } of sources) {
    if (typeof text !== 'string' || !text) continue
    for (const effect of SCENE_EFFECTS) {
      for (const re of effect.patterns) {
        const g = new RegExp(re.source, 'g')
        let m
        let n = 0
        while ((m = g.exec(text)) && n++ < 20) {
          const hit = found.get(effect.id) ?? { id: effect.id, label: effect.label, evidence: new Set(), files: new Set() }
          if (/^[A-Za-z_][A-Za-z0-9_]{1,39}$/.test(m[0])) hit.evidence.add(m[0])
          if (name) hit.files.add(String(name).slice(0, 120))
          found.set(effect.id, hit)
        }
      }
    }
  }
  return SCENE_EFFECTS.filter((e) => found.has(e.id)).map((e) => {
    const h = found.get(e.id)
    return { id: h.id, label: h.label, evidence: [...h.evidence].slice(0, 6), files: [...h.files].slice(0, 6) }
  })
}

const safeName = (s) => String(s ?? '').replace(/[^\w .:-]/g, '').trim().slice(0, 40)

/** One-line description of a captured mesh, for reports. */
export function describeMesh(m) {
  const kind = m.type === 'Points' ? 'points (particles)' : /Line/.test(m.type ?? '') ? 'lines' : m.instances ? `instanced mesh ×${m.instances}` : m.skinned ? 'skinned mesh (character or rig)' : 'mesh'
  const geo = m.geometry?.type ?? '?'
  const v = m.geometry?.vertices ? `, ${m.geometry.vertices} vertices` : ''
  const mat = m.material?.type ? `, ${m.material.type}${m.material.color ? ` ${m.material.color}` : ''}${m.material.emissive && m.material.emissive !== '#000000' ? ` emissive ${m.material.emissive}` : ''}${m.material.shader ? ' (custom shader)' : ''}` : ''
  const name = safeName(m.name)
  return `${name ? `"${name}" ` : ''}${kind}: ${geo}${v}${mat}`
}

/**
 * The 3D worksheet (`.sitewright/SCENE.md`): what the capture holds for one
 * route's scene, laid out so the agent maps every visible element to real
 * evidence before writing scene code, instead of inventing stand-ins.
 */
export function sceneWorksheetMarkdown(plan, { effects = [], routeDir = String(plan?.route ?? 1) } = {}) {
  if (!plan?.has3d) return ''
  const base = `capture/routes/${routeDir}`
  const md = [
    `## Route ${plan.route}: ${plan.renderer ?? 'WebGL'} on \`${plan.canvas?.selector ?? '?'}\``,
    '',
    `Placement: ${plan.canvas?.placement ?? 'unknown'}${plan.canvas?.zIndex != null ? `, z-index ${plan.canvas.zIndex}` : ''}.`,
    '',
    '### What to look at first',
    '',
    `- \`${base}/canvas-1.png\` (the scene after the scroll pass) and \`${base}/frames/\` (the scene while scrolling). These are the target.`,
    `- Rendering in the capture browser: ${plan.rendering ? `${plan.rendering.frames ?? 0} frame(s)${plan.rendering.blank ? ', **canvas looked blank**' : ''}${plan.rendering.webglAvailable === false ? ', **WebGL unavailable**' : ''}` : 'not recorded'}.${plan.rendering?.blank || plan.rendering?.webglAvailable === false || !plan.rendering?.frames ? ' The scene probably never finished loading: re-run capture with `--headed --scene-wait 60000` on a machine with a graphics card before building anything.' : ''}`,
    '',
    '### Evidence in the capture',
    '',
    `- Camera: ${plan.camera.guessed ? 'not observed' : `${plan.camera.type}, fov ${plan.camera.fov}, position [${plan.camera.position.join(', ')}], rotation [${plan.camera.rotation.join(', ')}]`}.`,
    `- Background: ${plan.background ?? 'none recorded'}${plan.fog ? `; fog ${plan.fog.type} ${plan.fog.color ?? ''}` : ''}${plan.toneMapping != null ? `; tone mapping ${plan.toneMapping}` : ''}.`,
    `- Lights: ${plan.lights.length ? plan.lights.map((l) => `${l.type} ${l.color} × ${l.intensity}`).join('; ') : 'none recorded'}.`,
    `- Model files: ${plan.models.length ? plan.models.map((m) => `\`${m.file}\``).join(', ') : 'none downloaded'}.`,
    `- Files in a custom format (need the site's own loader, see \`${skillPath('references/scene.md')}\`): ${plan.customData.length ? plan.customData.map((m) => `\`${m.file}\``).slice(0, 12).join(', ') : 'none'}.`,
    `- Shapes read from the live scene: ${plan.shapeDump ? `${plan.shapeDump.meshes} in \`${plan.shapeDump.file}\` (vertices and positions as drawn, so code-generated and custom-format shapes are included)` : 'none'}.`,
    `- Textures: ${plan.textures.length}; environment maps: ${plan.environments.length}; shader files: ${plan.shaders.length}.`,
  ]
  const meshes = [...(plan.meshes ?? [])].sort((a, b) => (b.geometry?.vertices ?? 0) - (a.geometry?.vertices ?? 0))
  if (meshes.length) {
    md.push(`- Meshes, largest first (${meshes.length} listed in \`webgl.json\`):`)
    for (const m of meshes.slice(0, 12)) md.push(`  - ${describeMesh(m)}`)
  }
  md.push(`- Screen effects named in the bundles (hints, confirm in the frames): ${effects.length ? '' : 'none found'}`)
  for (const e of effects) md.push(`  - ${e.label}: ${e.evidence.map((x) => `\`${x}\``).join(', ') || 'by name'}`)
  md.push(
    '',
    '### Your map (fill in before writing scene code)',
    '',
    'One row per thing a visitor sees in the screenshot and frames: characters and objects, the environment around them (walls, grids, tunnels, floors), particles, light and glow, lens effects, camera moves. Every row points at evidence. A row with no evidence is a gap to report, not something to invent.',
    '',
    '| What the original shows | Evidence | Plan | Status |',
    '|---|---|---|---|',
  )
  for (const m of plan.models) md.push(`| ? | model \`${m.file}\` | load it with GLTFLoader | to do |`)
  for (const m of meshes.filter((x) => (x.geometry?.vertices ?? 0) >= 500 || x.skinned).slice(0, 6)) md.push(`| ? | ${describeMesh(m).replace(/\|/g, '/')} | from \`${plan.shapeDump?.file ?? 'webgl.json'}\` | to do |`)
  for (const m of meshes.filter((x) => x.type === 'Points' || x.instances).slice(0, 4)) md.push(`| ? | ${describeMesh(m).replace(/\|/g, '/')} | rebuild with the captured count and colours | to do |`)
  for (const e of effects.filter((x) => x.id !== 'composer' && x.id !== 'antialias')) md.push(`| ? | ${e.label} (bundle) | \`${skillPath('references/threejs/postprocessing.md')}\` | to do |`)
  md.push('| … | | | |', '')
  md.push('Plan values: **captured file** (the original model or texture, local reference only unless the user owns the site), **from scene data** (shape dump, captured geometry type and parameters), **your own asset** (the user supplied it), **marked placeholder** (only with the user\'s agreement, labelled in code and in your report), **not reproduced** (say so).', '')
  if (plan.unmatched.length) md.push('### Known gaps from the capture', '', ...plan.unmatched.map((u) => `- ${u}`), '')
  return md.join('\n')
}
