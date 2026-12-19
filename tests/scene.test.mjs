import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildScenePlan, classifySceneAsset, describeCanvasPlacement, mainCanvas, sceneConfigSource, soundList, urlExtension } from '../skills/sitewright/scripts/lib/scene.mjs'

describe('3D and sound asset classification', () => {
  it('reads extensions from URLs with queries and hashes', () => {
    assert.equal(urlExtension('https://cdn.test/models/Robot.GLB?v=3#x'), 'glb')
    assert.equal(urlExtension('https://cdn.test/models/'), '')
    assert.equal(urlExtension('not a url at all'), '')
  })

  it('classifies by extension first', () => {
    assert.equal(classifySceneAsset('https://x.test/a/scene.glb'), 'model')
    assert.equal(classifySceneAsset('https://x.test/a/scene.gltf'), 'model')
    assert.equal(classifySceneAsset('https://x.test/env/studio.hdr'), 'environment')
    assert.equal(classifySceneAsset('https://x.test/env/studio.exr'), 'environment')
    assert.equal(classifySceneAsset('https://x.test/tex/wood.ktx2'), 'compressed-texture')
    assert.equal(classifySceneAsset('https://x.test/geo/mesh.drc'), 'geometry')
    assert.equal(classifySceneAsset('https://x.test/geo/hero.buf'), 'geometry')
    assert.equal(classifySceneAsset('https://x.test/sfx/click.mp3'), 'audio')
    assert.equal(classifySceneAsset('https://x.test/sfx/ambient.ogg'), 'audio')
    assert.equal(classifySceneAsset('https://x.test/shaders/noise.glsl'), 'shader')
  })

  it('only treats .bin as geometry when a script requested it', () => {
    assert.equal(classifySceneAsset('https://x.test/scene.bin', '', 'fetch'), 'geometry')
    assert.equal(classifySceneAsset('https://x.test/scene.bin', '', 'xhr'), 'geometry')
    assert.equal(classifySceneAsset('https://x.test/scene.bin', '', 'other'), null)
  })

  it('marks decoder libraries but never other wasm', () => {
    assert.equal(classifySceneAsset('https://x.test/draco/draco_decoder.wasm'), 'decoder')
    assert.equal(classifySceneAsset('https://x.test/basis/basis_transcoder.js'), 'decoder')
    assert.equal(classifySceneAsset('https://x.test/app/main.wasm'), null)
  })

  it('falls back to content type', () => {
    assert.equal(classifySceneAsset('https://x.test/api/asset?id=1', 'model/gltf-binary'), 'model')
    assert.equal(classifySceneAsset('https://x.test/api/stream?id=1', 'audio/mpeg; charset=binary'), 'audio')
    assert.equal(classifySceneAsset('https://x.test/api/tex?id=1', 'image/ktx2'), 'compressed-texture')
  })

  it('counts script-fetched images and binaries, not page images or scripts', () => {
    assert.equal(classifySceneAsset('https://x.test/api/tex?id=1', 'image/webp', 'fetch'), 'texture')
    assert.equal(classifySceneAsset('https://x.test/img/hero', 'image/webp', 'image'), null)
    assert.equal(classifySceneAsset('https://x.test/data/points', 'application/octet-stream', 'fetch'), 'binary')
    assert.equal(classifySceneAsset('https://x.test/app.js', 'text/javascript', 'script'), null)
    assert.equal(classifySceneAsset('https://x.test/style.css', 'text/css', 'stylesheet'), null)
  })
})

const WEBGL = {
  contexts: [
    { selector: 'canvas.tiny', type: 'webgl', ok: true, rect: { width: 40, height: 40, top: 0, viewport: [1440, 900] }, position: 'static' },
    { selector: '#gl', type: 'webgl2', ok: true, size: [2880, 1800], rect: { width: 1440, height: 900, top: 0, viewport: [1440, 900] }, position: 'fixed', zIndex: '-1', attributes: { alpha: true } },
  ],
  three: {
    revision: '187',
    renderers: [{ canvas: '#gl', pixelRatio: 2, toneMapping: 4, outputColorSpace: 'srgb' }],
    cameras: [{ type: 'PerspectiveCamera', fov: 35, near: 0.1, far: 100, zoom: 1, position: [0, 1.5, 8], rotation: [-0.1, 0, 0] }],
    scenes: [{
      background: null,
      lights: [{ type: 'DirectionalLight', color: '#ffeedd', intensity: 2.5, position: [3, 4, 5] }, { type: 'RectAreaLight', color: '#ffffff', intensity: 1, position: [0, 0, 0] }],
      meshes: [
        { type: 'Mesh', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], geometry: { type: 'IcosahedronGeometry', parameters: { radius: 1.2, detail: 4 } }, material: { type: 'MeshPhysicalMaterial', color: '#ff3366', roughness: 0.2, metalness: 0.1 } },
        { type: 'Mesh', position: [2, 0, 0], geometry: { type: 'BufferGeometry', parameters: null }, material: { type: 'ShaderMaterial', shader: true, color: null } },
      ],
    }],
  },
  rendering: { webglAvailable: true, frames: 120, blank: false },
  shapeDump: { file: 'routes/1/scene-shapes.json', meshes: 2 },
}

const AUDIO = {
  contexts: 1,
  plays: [
    { kind: 'audio-object', src: 'https://x.test/sfx/ambient.mp3', loop: true, trigger: 'click' },
    { kind: 'web-audio', src: null, trigger: 'click' },
  ],
  howler: [],
  toggles: [{ selector: 'button.sound', label: 'Sound on' }],
}

const ASSETS = [
  { url: 'https://x.test/models/robot.glb', kind: 'model', file: 'scene/assets/x.test/models/robot.glb', bytes: 1000 },
  { url: 'https://x.test/geo/hero.buf', kind: 'geometry', file: 'scene/assets/x.test/geo/hero.buf', bytes: 500 },
  { url: 'https://x.test/env/studio.hdr', kind: 'environment', file: 'scene/assets/x.test/env/studio.hdr' },
  { url: 'https://x.test/sfx/ambient.mp3', kind: 'audio', file: 'scene/assets/x.test/sfx/ambient.mp3', bytes: 2000 },
  { url: 'https://x.test/sfx/missing.mp3', kind: 'audio', skipped: 'HTTP 404' },
]

describe('scene plan', () => {
  it('picks the working, largest three.js canvas', () => {
    assert.equal(mainCanvas(WEBGL).selector, '#gl')
    assert.equal(mainCanvas({ contexts: [] }), null)
    assert.equal(mainCanvas(null), null)
  })

  it('describes canvas placement in plain words', () => {
    assert.match(describeCanvasPlacement(WEBGL.contexts[1]), /full-screen background \(fixed/)
    assert.match(describeCanvasPlacement(WEBGL.contexts[0]), /40×40 box/)
    assert.equal(describeCanvasPlacement({}), 'unknown placement')
  })

  it('combines canvas, camera, lights, files and sounds', () => {
    const plan = buildScenePlan({ webgl: WEBGL, audio: AUDIO, assets: ASSETS, route: 1 })
    assert.equal(plan.has3d, true)
    assert.equal(plan.renderer, 'three.js r187')
    assert.equal(plan.canvas.position, 'fixed')
    assert.equal(plan.camera.fov, 35)
    assert.deepEqual(plan.camera.position, [0, 1.5, 8])
    assert.equal(plan.lights.length, 2)
    assert.deepEqual(plan.models.map((m) => m.file), ['scene/assets/x.test/models/robot.glb'])
    assert.equal(plan.environments.length, 1)
    assert.equal(plan.customData.length, 1)
    assert.equal(plan.sounds.length, 1)
    assert.equal(plan.sounds[0].trigger, 'click')
    assert.equal(plan.sounds[0].loop, true)
    assert.equal(plan.soundToggle.selector, 'button.sound')
    assert.ok(plan.unmatched.some((u) => /custom shaders/.test(u)))
    assert.ok(plan.unmatched.some((u) => /format the scaffold cannot load/.test(u)))
    assert.ok(plan.unmatched.some((u) => /Motion is not ported/.test(u)))
  })

  it('explains code-generated shapes, missing WebGL and missing three.js', () => {
    const noFiles = buildScenePlan({ webgl: { ...WEBGL, shapeDump: null }, assets: [] })
    assert.ok(noFiles.unmatched.some((u) => /generated in code/.test(u)))
    const noGl = buildScenePlan({ webgl: { contexts: [{ selector: 'canvas', type: 'webgl', ok: false }], rendering: { webglAvailable: false } } })
    assert.equal(noGl.has3d, true)
    assert.ok(noGl.unmatched.some((u) => /WebGL was not available/.test(u)))
    assert.ok(noGl.unmatched.some((u) => /No three.js instance/.test(u)))
    assert.equal(noGl.camera.guessed, true)
  })

  it('returns a plan for sound-only pages and for nothing at all', () => {
    const soundOnly = buildScenePlan({ audio: AUDIO, assets: ASSETS.filter((a) => a.kind === 'audio') })
    assert.equal(soundOnly.has3d, false)
    assert.equal(soundOnly.sounds.length, 1)
    assert.deepEqual(soundOnly.unmatched, [])
    const empty = buildScenePlan()
    assert.equal(empty.has3d, false)
    assert.deepEqual(empty.sounds, [])
  })

  it('lists sounds that played even when the file was not saved', () => {
    const list = soundList({ plays: [{ src: 'https://x.test/a.mp3', trigger: 'on-load', loop: false }, { src: 'blob:abc' }] }, [])
    assert.deepEqual(list, [{ url: 'https://x.test/a.mp3', file: null, bytes: null, trigger: 'on-load', loop: false }])
  })
})

describe('scene config source', () => {
  it('writes numbers, colours and local paths only', () => {
    const src = sceneConfigSource(buildScenePlan({ webgl: WEBGL, audio: AUDIO, assets: ASSETS }))
    assert.match(src, /import type \{ SceneConfig \} from '\.\/types'/)
    assert.match(src, /export const sceneConfig: SceneConfig = /)
    const cfg = JSON.parse(src.slice(src.indexOf('= {') + 2))
    assert.deepEqual(cfg.models, ['/reference/x.test/models/robot.glb'])
    assert.equal(cfg.shapes, '/reference/scene-shapes.json')
    assert.deepEqual(cfg.sounds, [{ src: '/reference/x.test/sfx/ambient.mp3', loop: true }])
    assert.equal(cfg.camera.fov, 35)
    // RectAreaLight is not supported by the scaffold and is left out.
    assert.deepEqual(cfg.lights.map((l) => l.type), ['DirectionalLight'])
    assert.equal(cfg.placeholders[0].geometry, 'IcosahedronGeometry')
    assert.equal(cfg.placeholders[0].color, '#ff3366')
    assert.equal(cfg.placeholders[1].color, '#cccccc')
    assert.doesNotMatch(src, /x\.test\/sfx\/missing/)
  })

  it('adds default lights and a SvelteKit import extension', () => {
    const src = sceneConfigSource(buildScenePlan({ webgl: { contexts: [{ selector: 'canvas', type: 'webgl', ok: true }] } }), { typeImportExt: '.js' })
    assert.match(src, /from '\.\/types\.js'/)
    const cfg = JSON.parse(src.slice(src.indexOf('= {') + 2))
    assert.deepEqual(cfg.lights.map((l) => l.type), ['AmbientLight', 'DirectionalLight'])
    assert.deepEqual(cfg.camera.position, [0, 0, 5])
    assert.equal(cfg.shapes, null)
  })

  it('drops values that are not plain colours or numbers', () => {
    const plan = buildScenePlan({ webgl: { ...WEBGL, three: { ...WEBGL.three, scenes: [{ background: 'url(javascript:alert(1))', lights: [{ type: 'PointLight', color: '"; alert(1); "', intensity: 'x', position: ['a'] }], meshes: [] }] } } })
    const cfg = JSON.parse(sceneConfigSource(plan).split('= ').slice(1).join('= '))
    assert.equal(cfg.background, null)
    assert.deepEqual(cfg.lights[0], { type: 'PointLight', color: '#ffffff', intensity: 1, position: [0, 0, 0] })
  })
})
