import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skillDir = path.join(root, 'skills/sitewright')
const node = process.execPath

async function makeFixture() {
  const dir = await mkdtemp(path.join(tmpdir(), 'sitewright-fixture-'))
  const mirror = path.join(dir, 'mirror')
  const capture = path.join(dir, 'capture')
  await mkdir(path.join(mirror, 'assets'), { recursive: true })
  await mkdir(path.join(mirror, 'images'), { recursive: true })
  await mkdir(path.join(capture, 'routes/1'), { recursive: true })
  await mkdir(path.join(capture, 'assets'), { recursive: true })

  await writeFile(
    path.join(mirror, 'index.html'),
    `<!doctype html><html lang="ar" dir="rtl"><head><title>Fixture Site</title><link rel="stylesheet" href="/assets/site.css"></head><body><div id="root"></div><script type="module" src="/assets/site.js"></script></body></html>`,
  )
  await writeFile(path.join(mirror, 'assets/site.js'), `console.log("App-bundle-should-not-be-copied")`)
  await writeFile(path.join(mirror, 'images/hero.png'), 'fake-png')
  await writeFile(
    path.join(mirror, 'assets/site.css'),
    `:root{--brand:#123456;--font-body:'Demo',sans-serif}\n@font-face{font-family:Demo;src:url(/assets/demo.woff2) format("woff2")}\n@keyframes fadeUp{to{opacity:1}}\n@media (max-width:768px){.a{display:none}}\n.hero{animation:fadeUp .4s ease both}`,
  )
  await writeFile(path.join(mirror, 'assets/demo.woff2'), 'fake-font')

  await writeFile(path.join(capture, 'routes/1/url.txt'), 'https://fixture.test/')
  await writeFile(
    path.join(capture, 'routes/1/dom.html'),
    `<!doctype html><html lang="ar" dir="rtl"><head><title>Fixture Site</title></head><body><header><a href="/about">About</a></header><main><h1>Hello world</h1><h2 id="work">Work</h2><a href="#work">skip</a><img src="/images/hero.png" alt="hero"><button type="button">Go</button></main><a href="https://other.test/">External</a></body></html>`,
  )
  await writeFile(
    path.join(capture, 'routes/1/components.json'),
    JSON.stringify([
      { id: 'C1', name: 'Header', count: 1, props: ['links'] },
      { id: 'C2', name: 'Card', count: 3, props: ['title'] },
    ]),
  )
  return { dir, mirror, capture }
}

describe('inventory.mjs', () => {
  it('backfills route metadata from DOM for older captures and reports links, tokens and assets', async () => {
    const { dir, mirror, capture } = await makeFixture()
    const outMd = path.join(dir, 'INVENTORY.md')
    const { stdout } = await execFileAsync(node, ['scripts/inventory.mjs', '--capture', capture, '--mirror', mirror, '--out', outMd], { cwd: skillDir })
    assert.match(stdout, /Inventory: 1 route/)
    assert.ok(existsSync(outMd))
    const md = await readFile(outMd, 'utf8')
    assert.match(md, /Fixture Site/)
    assert.match(md, /Hello world/)
    assert.match(md, /--brand/)
    assert.match(md, /fadeUp/)
    assert.match(md, /\/about/)
    const json = JSON.parse(await readFile(path.join(dir, 'INVENTORY.json'), 'utf8'))
    assert.equal(json.routes[0].title, 'Fixture Site')
    assert.equal(json.routes[0].lang, 'ar')
    assert.equal(json.routes[0].dir, 'rtl')
    assert.equal(json.routes[0].headings.find((h) => h.text === 'Hello world').level, 'h1')
    assert.equal(json.css.variables.find((v) => v.name === '--brand').value, '#123456')
    assert.ok(json.css.fontFaces.length >= 1)
    assert.ok(json.internalLinks.some((l) => l.path === '/about'))
    assert.ok(json.internalLinks.some((l) => l.path === '/' && l.hash === '#work'))
    assert.ok(json.components.repeatedWithinRoute.some((c) => c.name === 'Card' && c.count === 3))
    // External links are not listed as internal.
    assert.ok(!json.internalLinks.some((l) => /other\.test/.test(l.path)))
  })
})

describe('scaffold.mjs', () => {
  it('creates a wired app with static assets, captured CSS, tokens and html attributes', async () => {
    const { dir, mirror, capture } = await makeFixture()
    const out = path.join(dir, 'app')
    const { stdout } = await execFileAsync(node, ['scripts/scaffold.mjs', '--capture', capture, '--mirror', mirror, '--out', out, '--name', 'Fixture App'], { cwd: skillDir })
    assert.match(stdout, /Stylesheet: assets\/site\.css/)
    const index = await readFile(path.join(out, 'index.html'), 'utf8')
    assert.match(index, /<html lang="ar" dir="rtl">/)
    assert.match(index, /<title>Fixture Site<\/title>/)
    assert.ok(existsSync(path.join(out, 'src/styles/captured.css')))
    assert.match(await readFile(path.join(out, 'src/styles/tokens.css'), 'utf8'), /--brand: #123456;/)
    assert.ok(existsSync(path.join(out, 'public/images/hero.png')))
    assert.ok(existsSync(path.join(out, 'public/assets/site.css')))
    assert.ok(existsSync(path.join(out, 'public/assets/demo.woff2')))
    // Original HTML and JS must not be shipped in public/.
    assert.ok(!existsSync(path.join(out, 'public/index.html')))
    assert.ok(!existsSync(path.join(out, 'public/assets/site.js')))
    assert.ok(existsSync(path.join(out, 'scripts/check-architecture.mjs')))
    const pkg = JSON.parse(await readFile(path.join(out, 'package.json'), 'utf8'))
    assert.equal(pkg.name, 'fixture-app')
    const notes = await readFile(path.join(out, '.sitewright/CAPTURE_NOTES.md'), 'utf8')
    assert.match(notes, /https:\/\/fixture\.test\//)
  })

  it('refuses to overwrite a non-empty output directory without --force', async () => {
    const { dir, mirror, capture } = await makeFixture()
    const out = path.join(dir, 'app')
    await mkdir(out, { recursive: true })
    await writeFile(path.join(out, 'keep.txt'), 'keep')
    await assert.rejects(
      execFileAsync(node, ['scripts/scaffold.mjs', '--capture', capture, '--mirror', mirror, '--out', out], { cwd: skillDir }),
      /Refusing to overwrite/,
    )
    assert.equal(await readFile(path.join(out, 'keep.txt'), 'utf8'), 'keep')
  })
})

describe('scaffold.mjs targets', () => {
  async function withMotion() {
    const fx = await makeFixture()
    await writeFile(path.join(fx.capture, 'routes/1/motion.json'), JSON.stringify({ summary: ['Scroll reveals: 6 element(s) in 1 pattern(s)'], reveals: [{ kind: 'class-toggle', trigger: 'on-enter-viewport', change: 'class: -[opacity-0] +[opacity-100]', count: 6, examples: ['li.card'], revealAt: 0.85 }] }))
    await writeFile(path.join(fx.capture, 'routes/1/media.json'), JSON.stringify({ videos: [{ src: 'https://cdn.test/hero.mp4', autoplay: true, loop: true, muted: true, sources: [] }], iframes: [], backgrounds: [], head: { description: 'Fixture description' } }))
    await writeFile(path.join(fx.capture, 'stack.json'), JSON.stringify({ framework: 'vue', meta: 'nuxt', confidence: 'high', styling: ['tailwind'], libraries: ['gsap'], evidence: ['Nuxt payload'], readingTips: ['Nuxt: payload.json'] }))
    await mkdir(path.join(fx.capture, 'media/cdn.test'), { recursive: true })
    await writeFile(path.join(fx.capture, 'media/cdn.test/hero.mp4'), 'fake-video')
    await writeFile(path.join(fx.capture, 'media/manifest.json'), JSON.stringify([{ url: 'https://cdn.test/hero.mp4', reason: 'video', file: 'media/cdn.test/hero.mp4', bytes: 10 }, { url: 'https://cdn.test/big.mp4', reason: 'video', skipped: 'larger than 50 MB' }]))
    return fx
  }

  const cases = [
    { target: 'nextjs', id: 'next', publicDir: 'public', styles: 'src/styles', head: 'src/app/layout.tsx', headRe: /<html lang="ar" dir="rtl">[\s\S]*|title: "Fixture Site"/ },
    { target: 'react', id: 'react-vite', publicDir: 'public', styles: 'src/styles', head: 'index.html', headRe: /<html lang="ar" dir="rtl">/ },
    { target: 'vue', id: 'vue-vite', publicDir: 'public', styles: 'src/styles', head: 'index.html', headRe: /<title>Fixture Site<\/title>/ },
    { target: 'svelte', id: 'sveltekit', publicDir: 'static', styles: 'src/lib/styles', head: 'src/app.html', headRe: /<html lang="ar" dir="rtl">/ },
  ]
  for (const c of cases) {
    it(`scaffolds ${c.id} with assets, media, tokens, head and a passing architecture lint`, async () => {
      const { dir, mirror, capture } = await withMotion()
      const out = path.join(dir, `app-${c.id}`)
      await execFileAsync(node, ['scripts/scaffold.mjs', '--capture', capture, '--mirror', mirror, '--out', out, '--target', c.target], { cwd: skillDir })
      assert.match(await readFile(path.join(out, c.head), 'utf8'), c.headRe)
      assert.match(await readFile(path.join(out, c.styles, 'tokens.css'), 'utf8'), /--brand: #123456;/)
      assert.ok(existsSync(path.join(out, c.styles, 'captured.css')))
      assert.ok(existsSync(path.join(out, c.publicDir, 'images/hero.png')))
      assert.ok(existsSync(path.join(out, c.publicDir, 'media/cdn.test/hero.mp4')))
      assert.ok(!existsSync(path.join(out, c.publicDir, 'assets/site.js')))
      // The app keeps only what it needs: one lint script (plus a preview server for Next's static export).
      assert.ok(existsSync(path.join(out, 'scripts/check-architecture.mjs')))
      assert.ok(!existsSync(path.join(out, 'scripts/lib')))
      assert.equal(existsSync(path.join(out, 'scripts/preview.mjs')), c.id === 'next')
      for (const f of ['sitewright.json', 'CAPTURE_NOTES.md']) assert.ok(!existsSync(path.join(out, f)), `${f} must not be in the app`)
      const pkg = JSON.parse(await readFile(path.join(out, 'package.json'), 'utf8'))
      assert.equal(pkg.sitewright.target, c.id)
      assert.ok(!JSON.stringify(pkg).includes(capture), 'no machine-specific capture path in package.json')
      // Working files go to the git-ignored .sitewright/ folder.
      assert.match(await readFile(path.join(out, '.sitewright/.gitignore'), 'utf8'), /^\*$/m)
      const notes = await readFile(path.join(out, '.sitewright/CAPTURE_NOTES.md'), 'utf8')
      assert.match(notes, /Scroll reveals: 6/)
      assert.match(notes, /\/media\/cdn\.test\/hero\.mp4/)
      assert.match(notes, /nuxt \(vue\)/)
      const { stdout } = await execFileAsync(node, ['scripts/check-architecture.mjs'], { cwd: out })
      assert.match(stdout, /Architecture OK/)
    })
  }

  it('sets Next.js metadata from the capture', async () => {
    const { dir, mirror, capture } = await withMotion()
    const out = path.join(dir, 'app-next-meta')
    await execFileAsync(node, ['scripts/scaffold.mjs', '--capture', capture, '--mirror', mirror, '--out', out, '--target', 'next'], { cwd: skillDir })
    const layout = await readFile(path.join(out, 'src/app/layout.tsx'), 'utf8')
    assert.match(layout, /title: "Fixture Site"/)
    assert.match(layout, /description: "Fixture description"/)
    assert.match(layout, /<html lang="ar" dir="rtl">/)
  })

  it('rejects unknown targets', async () => {
    const { dir, mirror, capture } = await makeFixture()
    await assert.rejects(
      execFileAsync(node, ['scripts/scaffold.mjs', '--capture', capture, '--mirror', mirror, '--out', path.join(dir, 'x'), '--target', 'angular'], { cwd: skillDir }),
      /Unknown --target/,
    )
  })
})

describe('inventory.mjs motion and stack', () => {
  it('reports the source stack, motion patterns, videos and downloaded media', async () => {
    const fx = await makeFixture()
    await writeFile(path.join(fx.capture, 'routes/1/motion.json'), JSON.stringify({ summary: ['IntersectionObserver: 1 option set(s), 6 element(s) observed'], reveals: [{ kind: 'class-toggle', trigger: 'on-enter-viewport', change: 'class: -[opacity-0] +[opacity-100]', count: 6, examples: ['li.card'], revealAt: 0.85 }], libraries: { aos: { elements: 6 } }, animations: [] }))
    await writeFile(path.join(fx.capture, 'routes/1/media.json'), JSON.stringify({ videos: [{ currentSrc: 'https://cdn.test/hero.mp4', autoplay: true, loop: true, muted: true, poster: 'p.jpg', sources: [] }], iframes: [{ src: 'https://www.youtube.com/embed/x' }], backgrounds: [], head: {} }))
    await writeFile(path.join(fx.capture, 'routes/1/frames.json'), JSON.stringify({ width: 1440, frames: [{ file: '1440-00.jpg', scrollY: 0 }, { file: '1440-01.jpg', scrollY: 810 }] }))
    await writeFile(path.join(fx.capture, 'stack.json'), JSON.stringify({ framework: 'react', meta: 'next', router: 'app-router', confidence: 'high', styling: ['tailwind'], libraries: ['gsap'], evidence: ['Next.js flight data'], readingTips: ['Next tip'] }))
    await mkdir(path.join(fx.capture, 'media'), { recursive: true })
    await writeFile(path.join(fx.capture, 'media/manifest.json'), JSON.stringify([{ url: 'https://cdn.test/hero.mp4', reason: 'video', file: 'media/cdn.test/hero.mp4', bytes: 10 }]))
    const outMd = path.join(fx.dir, 'INVENTORY.md')
    await execFileAsync(node, ['scripts/inventory.mjs', '--capture', fx.capture, '--mirror', fx.mirror, '--out', outMd], { cwd: skillDir })
    const md = await readFile(outMd, 'utf8')
    assert.match(md, /## Source stack/)
    assert.match(md, /next \(react\)/)
    assert.match(md, /Scroll frames: 2 at 1440px/)
    assert.match(md, /IntersectionObserver: 1 option set/)
    assert.match(md, /on-enter-viewport \| `class: -\[opacity-0\] \+\[opacity-100\]` \| 6 \| 85% vh/)
    assert.match(md, /Videos: hero\.mp4 autoplay loop muted \+poster/)
    assert.match(md, /youtube\.com\/embed/)
    assert.match(md, /## Downloaded media/)
    const json = JSON.parse(await readFile(path.join(fx.dir, 'INVENTORY.json'), 'utf8'))
    assert.equal(json.stack.meta, 'next')
    assert.equal(json.routes[0].frames, 2)
    assert.deepEqual(json.routes[0].motion.libraries, ['aos'])
  })
})

describe('working folder', () => {
  it('runs every step from the project root with .sitewright/ defaults', async () => {
    const fx = await makeFixture()
    const project = path.join(fx.dir, 'project')
    const ws = path.join(project, '.sitewright')
    await mkdir(ws, { recursive: true })
    const { cp } = await import('node:fs/promises')
    await cp(fx.capture, path.join(ws, 'capture'), { recursive: true })
    await cp(fx.mirror, path.join(ws, 'mirror'), { recursive: true })
    await writeFile(path.join(project, 'ARCHITECTURE.md'), '# plan')
    await execFileAsync(node, [path.join(skillDir, 'scripts/inventory.mjs')], { cwd: project })
    assert.ok(existsSync(path.join(ws, 'INVENTORY.md')))
    // Scaffolds into the project root even though .sitewright/ and ARCHITECTURE.md already exist.
    await execFileAsync(node, [path.join(skillDir, 'scripts/scaffold.mjs'), '--target', 'vue'], { cwd: project })
    assert.ok(existsSync(path.join(project, 'src/main.ts')))
    assert.equal(await readFile(path.join(project, 'ARCHITECTURE.md'), 'utf8'), '# plan')
    assert.ok(existsSync(path.join(ws, 'CAPTURE_NOTES.md')))
    assert.ok(existsSync(path.join(ws, '.gitignore')))
    const { stdout } = await execFileAsync(node, ['scripts/check-architecture.mjs'], { cwd: project })
    assert.match(stdout, /Architecture OK \(vue-vite: src\)/)
  })
})


describe('scaffold.mjs 3D scene and sound', () => {
  async function withScene() {
    const fx = await makeFixture()
    const webgl = {
      contexts: [{ selector: '#gl', attached: true, type: 'webgl2', ok: true, size: [2880, 1800], rect: { width: 1440, height: 900, top: 0, left: 0, viewport: [1440, 900] }, position: 'fixed', zIndex: '-1' }],
      three: {
        revision: '187',
        renderers: [{ canvas: '#gl', pixelRatio: 2 }],
        cameras: [{ type: 'PerspectiveCamera', fov: 35, near: 0.1, far: 100, zoom: 1, position: [0, 0, 6], rotation: [0, 0, 0] }],
        scenes: [{ background: '#0b0b0f', lights: [{ type: 'AmbientLight', color: '#ffffff', intensity: 0.5, position: [0, 0, 0] }], meshes: [{ type: 'Mesh', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], geometry: { type: 'TorusKnotGeometry', parameters: { radius: 1, tube: 0.3 } }, material: { type: 'MeshStandardMaterial', color: '#ff3366', roughness: 0.3, metalness: 0.2 } }] }],
      },
      rendering: { webglAvailable: true, frames: 40, blank: false },
      shapeDump: { file: 'routes/1/scene-shapes.json', meshes: 1 },
    }
    const audio = { contexts: 1, plays: [{ kind: 'audio-object', src: 'https://cdn.test/sfx/ambient.mp3', loop: true, trigger: 'click' }], elements: [], howler: [], toggles: [{ selector: 'button.sound', label: 'Sound' }] }
    await writeFile(path.join(fx.capture, 'routes/1/webgl.json'), JSON.stringify(webgl))
    await writeFile(path.join(fx.capture, 'routes/1/audio.json'), JSON.stringify(audio))
    await writeFile(path.join(fx.capture, 'routes/1/scene-shapes.json'), JSON.stringify({ metadata: { version: 4.6, type: 'Object' }, geometries: [], materials: [], object: { uuid: 'A', type: 'Group', children: [] } }))
    await mkdir(path.join(fx.capture, 'scene/assets/cdn.test/models'), { recursive: true })
    await mkdir(path.join(fx.capture, 'scene/assets/cdn.test/sfx'), { recursive: true })
    await writeFile(path.join(fx.capture, 'scene/assets/cdn.test/models/robot.glb'), 'glTF-fake')
    await writeFile(path.join(fx.capture, 'scene/assets/cdn.test/sfx/ambient.mp3'), 'ID3-fake')
    await writeFile(path.join(fx.capture, 'scene/manifest.json'), JSON.stringify([
      { url: 'https://cdn.test/models/robot.glb', kind: 'model', route: 1, file: 'scene/assets/cdn.test/models/robot.glb', bytes: 9 },
      { url: 'https://cdn.test/sfx/ambient.mp3', kind: 'audio', route: 1, file: 'scene/assets/cdn.test/sfx/ambient.mp3', bytes: 8 },
      { url: 'https://cdn.test/draco/draco_decoder.wasm', kind: 'decoder', route: 1, skipped: 'not downloaded (library file)' },
    ]))
    return fx
  }

  const cases = [
    { target: 'react', src: 'src', pub: 'public', flavor: 'react', fiber: true },
    { target: 'nextjs', src: 'src', pub: 'public', flavor: 'react', fiber: true },
    { target: 'vue', src: 'src', pub: 'public', flavor: 'vue', fiber: false },
    { target: 'svelte', src: 'src/lib', pub: 'static', flavor: 'svelte', fiber: false },
  ]
  for (const c of cases) {
    it(`adds features/scene, reference files and dependencies for ${c.target}`, async () => {
      const { dir, mirror, capture } = await withScene()
      const out = path.join(dir, `app-${c.target}`)
      const { stdout } = await execFileAsync(node, ['scripts/scaffold.mjs', '--capture', capture, '--mirror', mirror, '--out', out, '--target', c.target], { cwd: skillDir })
      assert.match(stdout, /3D\/sound: scene from route 1 \(three\.js r187\)/)
      const feature = path.join(out, c.src, 'features/scene')
      for (const f of ['types.ts', 'sound.ts', 'geometry.ts', 'scene.config.ts', 'index.ts']) assert.ok(existsSync(path.join(feature, f)), f)
      const ext = { react: 'tsx', vue: 'vue', svelte: 'svelte' }[c.flavor]
      assert.ok(existsSync(path.join(feature, `SceneCanvas.${ext}`)))
      assert.ok(existsSync(path.join(feature, `SoundToggle.${ext}`)))
      assert.equal(existsSync(path.join(feature, 'createScene.ts')), !c.fiber)
      const config = await readFile(path.join(feature, 'scene.config.ts'), 'utf8')
      assert.match(config, /"\/reference\/cdn\.test\/models\/robot\.glb"/)
      assert.match(config, /"\/reference\/cdn\.test\/sfx\/ambient\.mp3"/)
      assert.match(config, /"fov": 35/)
      assert.match(config, /"background": "#0b0b0f"/)
      // The original files are copied for local reference only, and git-ignored.
      assert.ok(existsSync(path.join(out, c.pub, 'reference/cdn.test/models/robot.glb')))
      assert.ok(existsSync(path.join(out, c.pub, 'reference/cdn.test/sfx/ambient.mp3')))
      assert.ok(existsSync(path.join(out, c.pub, 'reference/scene-shapes.json')))
      assert.ok(!existsSync(path.join(out, c.pub, 'media/cdn.test/models/robot.glb')))
      assert.match(await readFile(path.join(out, '.gitignore'), 'utf8'), new RegExp(`^/${c.pub}/reference/$`, 'm'))
      const pkg = JSON.parse(await readFile(path.join(out, 'package.json'), 'utf8'))
      const all = { ...pkg.dependencies, ...pkg.devDependencies }
      assert.ok(all.three && all['@types/three'])
      assert.equal(Boolean(all['@react-three/fiber']), c.fiber)
      if (c.target === 'svelte') {
        const canvas = await readFile(path.join(feature, 'SceneCanvas.svelte'), 'utf8')
        assert.match(canvas, /from '\.\/createScene\.js'/)
        assert.match(await readFile(path.join(feature, 'index.ts'), 'utf8'), /from '\.\/SceneCanvas\.svelte'/)
        assert.match(config, /from '\.\/types\.js'/)
      }
      if (c.target === 'nextjs') assert.match(await readFile(path.join(feature, 'SceneCanvas.tsx'), 'utf8'), /^'use client'/)
      if (c.target === 'react') assert.doesNotMatch(await readFile(path.join(feature, 'SceneCanvas.tsx'), 'utf8'), /use client/)
      const notes = await readFile(path.join(out, '.sitewright/CAPTURE_NOTES.md'), 'utf8')
      assert.match(notes, /## 3D scene and sound/)
      assert.match(notes, /git-ignored and for local reference only/)
      assert.match(notes, /full-screen background/)
      const lint = await execFileAsync(node, ['scripts/check-architecture.mjs'], { cwd: out })
      assert.match(lint.stdout, /Architecture OK/)
    })
  }

  it('skips the scene feature with --no-scene and when nothing was found', async () => {
    const { dir, mirror, capture } = await withScene()
    const out = path.join(dir, 'app-noscene')
    await execFileAsync(node, ['scripts/scaffold.mjs', '--capture', capture, '--mirror', mirror, '--out', out, '--no-scene'], { cwd: skillDir })
    assert.ok(!existsSync(path.join(out, 'src/features/scene')))
    assert.ok(!existsSync(path.join(out, 'public/reference')))
    const plain = await makeFixture()
    const out2 = path.join(plain.dir, 'app-plain')
    await execFileAsync(node, ['scripts/scaffold.mjs', '--capture', plain.capture, '--mirror', plain.mirror, '--out', out2], { cwd: skillDir })
    assert.ok(!existsSync(path.join(out2, 'src/features/scene')))
    assert.ok(!JSON.parse(await readFile(path.join(out2, 'package.json'), 'utf8')).dependencies.three)
  })

  it('reports the scene and sound in the inventory', async () => {
    const { dir, mirror, capture } = await withScene()
    const outMd = path.join(dir, 'INVENTORY.md')
    await execFileAsync(node, ['scripts/inventory.mjs', '--capture', capture, '--mirror', mirror, '--out', outMd], { cwd: skillDir })
    const md = await readFile(outMd, 'utf8')
    assert.match(md, /3D scene:/)
    assert.match(md, /three\.js r187 on `#gl`: full-screen background/)
    assert.match(md, /## 3D and sound files/)
    assert.match(md, /3D model: 1/)
    assert.match(md, /Sound: 1 Web Audio context/)
  })

  it('writes the 3D worksheet with effects named in the bundles', async () => {
    const { dir, mirror, capture } = await withScene()
    await mkdir(path.join(capture, 'assets'), { recursive: true })
    await writeFile(path.join(capture, 'assets/app.js'), 'const c=new EffectComposer(r);c.addPass(new UnrealBloomPass(v,1.2,.4,.8));var u={uFlareIntensity:{value:1}};')
    const outMd = path.join(dir, 'INVENTORY.md')
    const { stdout } = await execFileAsync(node, ['scripts/inventory.mjs', '--capture', capture, '--mirror', mirror, '--out', outMd], { cwd: skillDir })
    assert.match(stdout, /SCENE\.md/)
    const scene = await readFile(path.join(dir, 'SCENE.md'), 'utf8')
    assert.match(scene, /# 3D scene worksheet/)
    assert.match(scene, /capture\/routes\/1\/canvas-1\.png/)
    assert.match(scene, /PerspectiveCamera, fov 35/)
    assert.match(scene, /bloom \(glow around bright parts\): `UnrealBloomPass`/)
    assert.match(scene, /lens flare: `uFlareIntensity`/)
    assert.match(scene, /\| \? \| model `scene\/assets\/cdn\.test\/models\/robot\.glb`/)
    assert.match(scene, /### Your map/)
    assert.match(await readFile(outMd, 'utf8'), /## 3D worksheet/)
  })
})
