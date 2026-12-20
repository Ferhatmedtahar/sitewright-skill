#!/usr/bin/env node
// End-to-end smoke test for the skill, the way an agent runs it (used by CI).
//
//   node tools/smoke_test.mjs                # unit-style scripts + scaffold + install + build + verify
//   SKIP_INSTALL=1 node tools/smoke_test.mjs # reuse nothing; install is skipped only for debugging
//   SMOKE_TARGET=next node tools/smoke_test.mjs  # react-vite (default) | next | vue-vite | sveltekit
//
// Creates a tiny synthetic mirror/ + capture/ in a temp directory, then runs:
//   inventory -> scaffold -> npm install -> typecheck -> test -> check:arch -> build
// and, when a browser can be launched, verify.mjs in a real headless browser.
import { execFile, spawnSync } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SKILL = path.join(ROOT, 'skills', 'sitewright')
const NODE = process.execPath
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm'

const { TARGETS, resolveTarget } = await import(path.join(SKILL, 'scripts/lib/targets.mjs'))
const TARGET = resolveTarget(process.env.SMOKE_TARGET || 'react-vite')
if (!TARGET) throw new Error(`Unknown SMOKE_TARGET ${process.env.SMOKE_TARGET}`)
const T = TARGETS[TARGET]
console.log(`Smoke target: ${T.label}`)

const failures = []

function report(ok, name, details = '') {
  console.log(`[${ok ? 'ok  ' : 'FAIL'}] ${name}`)
  if (!ok) {
    failures.push(name)
    if (details) console.log('       ' + String(details).trim().split('\n').join('\n       ').slice(-3000))
  }
}

async function run(name, cmd, args, cwd, expect = []) {
  const started = Date.now()
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { cwd, maxBuffer: 20 * 1024 * 1024, timeout: 8 * 60 * 1000 })
    const out = `${stdout}\n${stderr}`
    const missing = expect.filter((e) => !out.includes(e) && !existsSync(e))
    report(missing.length === 0, `${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`, missing.length ? `missing: ${missing.join(', ')}\n${out}` : out)
    return { ok: missing.length === 0, out }
  } catch (e) {
    const out = `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message ?? ''}`
    report(false, name, out)
    return { ok: false, out }
  }
}

function canLaunchBrowser() {
  const probe = spawnSync(
    NODE,
    [
      '--input-type=module',
      '-e',
      `import { chromium } from 'playwright'; import { launchOptions } from './scripts/lib/browser.mjs'; const b = await chromium.launch(launchOptions()); await b.close(); console.log('browser-ok')`,
    ],
    { cwd: SKILL, encoding: 'utf8', timeout: 60000 },
  )
  return probe.status === 0 && probe.stdout.includes('browser-ok')
}

/** A tiny silent WAV file (valid PCM), so the browser can really play it. */
function silentWav(ms = 300, rate = 8000) {
  const samples = Math.round((rate * ms) / 1000)
  const buf = Buffer.alloc(44 + samples)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples, 4); buf.write('WAVE', 8)
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34)
  buf.write('data', 36); buf.writeUInt32LE(samples, 40); buf.fill(128, 44)
  return buf
}

/**
 * Serve a page that draws a real three.js scene (code-generated torus knot,
 * camera, lights), fetches a model and a custom binary file, and plays a sound
 * after a click on a sound button; then check what capture.mjs recorded.
 */
async function captureThreeFixture(tmp, app) {
  const site = path.join(tmp, 'three-site')
  await mkdir(path.join(site, 'models'), { recursive: true })
  await mkdir(path.join(site, 'geo'), { recursive: true })
  await mkdir(path.join(site, 'sfx'), { recursive: true })
  const build = path.join(app, 'node_modules/three/build')
  for (const f of ['three.module.js', 'three.core.js']) {
    if (existsSync(path.join(build, f))) await writeFile(path.join(site, f), await readFile(path.join(build, f)))
  }
  await writeFile(path.join(site, 'models/blob.glb'), Buffer.from('glTF\u0002\u0000\u0000\u0000fake-model-bytes'))
  await writeFile(path.join(site, 'geo/points.buf'), Buffer.alloc(64, 7))
  await writeFile(path.join(site, 'sfx/ambient.wav'), silentWav())
  await writeFile(path.join(site, 'index.html'), `<!doctype html><html lang="en"><head><title>Three fixture</title>
    <script type="importmap">{"imports":{"three":"/three.module.js"}}</script>
    <style>body{margin:0;color:#fff;background:#000;font-family:sans-serif} #gl{position:fixed;inset:0;width:100%;height:100%;z-index:-1} section{height:900px}</style></head>
    <body><canvas id="gl"></canvas><section><h1>Three fixture</h1><button type="button" class="sound-toggle" aria-label="Sound on">Sound</button></section><section></section>
    <script type="module">
      import * as THREE from 'three'
      const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true })
      renderer.setSize(innerWidth, innerHeight, false)
      const scene = new THREE.Scene()
      scene.background = new THREE.Color('#101018')
      const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100)
      camera.position.set(0, 0, 6)
      scene.add(new THREE.AmbientLight('#ffffff', 0.4))
      const sun = new THREE.DirectionalLight('#ffeedd', 2)
      sun.position.set(3, 4, 5)
      scene.add(sun)
      const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.3, 96, 12), new THREE.MeshStandardMaterial({ color: '#ff3366', roughness: 0.3, metalness: 0.2 }))
      scene.add(knot)
      fetch('/models/blob.glb').then((r) => r.arrayBuffer())
      fetch('/geo/points.buf').then((r) => r.arrayBuffer())
      renderer.setAnimationLoop((t) => { knot.rotation.y = t / 1000; renderer.render(scene, camera) })
      let audio
      document.querySelector('.sound-toggle').addEventListener('click', () => { audio ??= new Audio('/sfx/ambient.wav'); audio.loop = true; audio.play().catch(() => {}) })
    </script></body></html>`)
  const { startStaticServer } = await import(path.join(SKILL, 'scripts/lib/serve.mjs'))
  const server = await startStaticServer(site, { spa: false })
  const out = path.join(tmp, 'three-capture')
  try {
    await run('capture.mjs on a local three.js page', NODE, ['scripts/capture.mjs', `${server.origin}/`, '--out', out, '--widths', '1440', '--no-frames', '--scene-wait', '10000'], SKILL, ['Done: 1 route(s)', 'Read next (required', path.join(SKILL, 'references', 'scene.md'), path.join(SKILL, 'references', 'threejs', 'README.md')])
    const webglFile = path.join(out, 'routes/1/webgl.json')
    if (!existsSync(webglFile)) return report(false, 'capture wrote webgl.json')
    const webgl = JSON.parse(await readFile(webglFile, 'utf8'))
    report(webgl.contexts.some((c) => c.selector === '#gl' && /webgl/.test(c.type)), 'capture finds the WebGL canvas', JSON.stringify(webgl.contexts))
    if (webgl.rendering?.webglAvailable === false || !webgl.contexts.some((c) => c.ok)) {
      console.log('[skip] three.js scene checks (no WebGL in this headless browser)')
    } else {
      const three = webgl.three ?? {}
      const scene = three.scenes?.[0] ?? {}
      report(Boolean(three.revision) && three.frames > 0, 'capture reads the three.js revision and counts frames', JSON.stringify({ revision: three.revision, frames: three.frames }))
      report(three.cameras?.[0]?.fov === 35 && three.cameras[0].position?.[2] === 6, 'capture reads the camera', JSON.stringify(three.cameras))
      report(scene.background === '#101018' && scene.lights?.some((l) => l.type === 'DirectionalLight' && l.color === '#ffeedd'), 'capture reads background and lights', JSON.stringify({ background: scene.background, lights: scene.lights }))
      report(scene.meshes?.some((m) => m.geometry?.type === 'TorusKnotGeometry' && m.material?.color === '#ff3366'), 'capture reads code-generated meshes', JSON.stringify(scene.meshes?.slice(0, 3)))
      report(webgl.shapeDump?.meshes >= 1 && existsSync(path.join(out, 'routes/1/scene-shapes.json')), 'capture saves the shape dump', JSON.stringify(webgl.shapeDump))
      report(existsSync(path.join(out, 'routes/1/canvas-1.png')), 'capture saves a canvas screenshot', JSON.stringify(webgl.rendering))
    }
    const manifestFile = path.join(out, 'scene/manifest.json')
    const manifest = existsSync(manifestFile) ? JSON.parse(await readFile(manifestFile, 'utf8')) : []
    const saved = (kind, re) => manifest.some((m) => m.kind === kind && re.test(m.url) && m.file && existsSync(path.join(out, m.file)))
    report(saved('model', /blob\.glb$/), 'capture saves the model file', JSON.stringify(manifest))
    report(saved('geometry', /points\.buf$/), 'capture saves custom geometry data', JSON.stringify(manifest))
    report(saved('audio', /ambient\.wav$/), 'capture saves the sound file', JSON.stringify(manifest))
    report(!existsSync(path.join(out, 'media/manifest.json')) || !JSON.parse(await readFile(path.join(out, 'media/manifest.json'), 'utf8')).some((m) => /blob\.glb|ambient\.wav/.test(m.url)), 'capture keeps 3D and sound files out of media/')
    const audioFile = path.join(out, 'routes/1/audio.json')
    const audio = existsSync(audioFile) ? JSON.parse(await readFile(audioFile, 'utf8')) : null
    report(audio?.toggleClicked?.newPlays >= 1 && audio.plays.some((p) => /ambient\.wav$/.test(p.src ?? '') && p.trigger === 'click'), 'capture presses the sound toggle and records the click-triggered sound', JSON.stringify(audio))
  } finally {
    server.server.close()
  }
}

async function main() {
  const tmp = await mkdtemp(path.join(tmpdir(), 'sitewright-smoke-'))
  try {
    // ---------- fixture: a tiny Arabic RTL site ----------
    const mirror = path.join(tmp, 'mirror')
    const capture = path.join(tmp, 'capture')
    await mkdir(path.join(mirror, 'assets'), { recursive: true })
    await mkdir(path.join(mirror, 'images'), { recursive: true })
    await mkdir(path.join(capture, 'routes', '1'), { recursive: true })
    await mkdir(path.join(capture, 'assets'), { recursive: true })

    await writeFile(
      path.join(mirror, 'index.html'),
      `<!doctype html><html lang="ar" dir="rtl"><head><title>Smoke Site</title><link rel="stylesheet" href="/assets/site.css"></head><body><div id="root"></div><script type="module" src="/assets/site.js"></script></body></html>`,
    )
    await writeFile(path.join(mirror, 'assets/site.js'), `console.log("original bundle must not be shipped")`)
    await writeFile(path.join(mirror, 'assets/site.css'), `:root{--brand:#1f6feb;--font-body:'Demo',sans-serif}\n@font-face{font-family:Demo;src:url(/assets/demo.woff2) format("woff2")}\n@keyframes fadeUp{from{opacity:0}to{opacity:1}}\n@media (max-width:768px){.wide{display:none}}\n.hero{animation:fadeUp .4s ease both}`)
    await writeFile(path.join(mirror, 'assets/demo.woff2'), 'fake-font-bytes')
    await writeFile(path.join(mirror, 'images/hero.png'), 'fake-png-bytes')
    await writeFile(
      path.join(capture, 'routes/1/dom.html'),
      `<!doctype html><html lang="ar" dir="rtl"><head><title>Smoke Site</title></head><body><main><h1>مرحبًا</h1><h2 id="work">أعمالي</h2><a href="/about">حول</a><img src="/images/hero.png" alt="hero"><button type="button">إرسال</button></main></body></html>`,
    )
    await writeFile(path.join(capture, 'routes/1/url.txt'), 'https://smoke.test/')
    await writeFile(path.join(capture, 'routes/1/meta.json'), JSON.stringify({ url: 'https://smoke.test/', path: '/', title: 'Smoke Site', lang: 'ar', dir: 'rtl', scrollHeight: 1200 }, null, 2))
    // Deliberately no info.json: inventory must backfill headings/anchors from dom.html for older captures.
    await writeFile(path.join(capture, 'routes/1/components.json'), JSON.stringify([{ id: 'C1', name: 'Hero', count: 1, props: [] }], null, 2))
    await writeFile(path.join(capture, 'routes/1/tree.txt'), 'main\n  h1 "مرحبًا"\n')
    // A 3D scene and a sound, so every target is built with features/scene (three.js, R3F).
    await writeFile(path.join(capture, 'routes/1/webgl.json'), JSON.stringify({
      contexts: [{ selector: '#gl', attached: true, type: 'webgl2', ok: true, size: [1440, 900], rect: { width: 1440, height: 900, top: 0, left: 0, viewport: [1440, 900] }, position: 'fixed', zIndex: '-1' }],
      three: {
        revision: '187',
        renderers: [{ canvas: '#gl', pixelRatio: 1 }],
        cameras: [{ type: 'PerspectiveCamera', fov: 35, near: 0.1, far: 100, zoom: 1, position: [0, 0, 6], rotation: [0, 0, 0] }],
        scenes: [{ background: '#101018', lights: [{ type: 'DirectionalLight', color: '#ffeedd', intensity: 2, position: [3, 4, 5] }], meshes: [{ type: 'Mesh', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], geometry: { type: 'TorusKnotGeometry', parameters: { radius: 1, tube: 0.3 } }, material: { type: 'MeshStandardMaterial', color: '#ff3366', roughness: 0.3, metalness: 0.2 } }] }],
      },
      rendering: { webglAvailable: true, frames: 30, blank: false },
    }))
    await writeFile(path.join(capture, 'routes/1/audio.json'), JSON.stringify({ contexts: 0, plays: [{ kind: 'audio-object', src: 'https://smoke.test/sfx/ambient.mp3', loop: true, trigger: 'click' }], elements: [], howler: [], toggles: [] }))
    await mkdir(path.join(capture, 'scene/assets/smoke.test/sfx'), { recursive: true })
    await writeFile(path.join(capture, 'scene/assets/smoke.test/sfx/ambient.mp3'), 'fake-mp3')
    await writeFile(path.join(capture, 'scene/manifest.json'), JSON.stringify([{ url: 'https://smoke.test/sfx/ambient.mp3', kind: 'audio', route: 1, file: 'scene/assets/smoke.test/sfx/ambient.mp3', bytes: 8 }]))

    // ---------- capture.mjs against a local page with scroll reveals (needs a browser) ----------
    if (canLaunchBrowser()) {
      const site = path.join(tmp, 'site')
      await mkdir(site, { recursive: true })
      const cards = Array.from({ length: 6 }, (_, i) => `<li class="card hidden-state" style="height:420px">Card ${i + 1}</li>`).join('')
      await writeFile(path.join(site, 'index.html'), `<!doctype html><html lang="en"><head><title>Motion fixture</title><style>
        body{margin:0;font-family:sans-serif} .hero{height:900px;background:#eee} ul{list-style:none;margin:0;padding:0}
        .card{transition:opacity .3s ease,transform .3s ease} .hidden-state{opacity:0;transform:translateY(32px)} .shown-state{opacity:1;transform:none}
        .marquee{animation:slide 8s linear infinite} @keyframes slide{to{transform:translateX(-50%)}}
        @media (max-width: 767px){ .marquee{animation:none} .card{height:360px} }
      </style></head><body><section class="hero"><h1>Motion fixture</h1><div class="marquee">logos</div></section><ul id="cards">${cards}</ul>
      <script>
        const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.remove('hidden-state'); e.target.classList.add('shown-state'); io.unobserve(e.target) } }, { threshold: 0.15, rootMargin: '0px 0px -10% 0px' })
        document.querySelectorAll('.card').forEach((c) => io.observe(c))
      </script></body></html>`)
      const { startStaticServer } = await import(path.join(SKILL, 'scripts/lib/serve.mjs'))
      const server = await startStaticServer(site, { spa: false })
      const motionCapture = path.join(tmp, 'motion-capture')
      try {
        await run('capture.mjs on a local motion fixture', NODE, ['scripts/capture.mjs', `${server.origin}/`, '--out', motionCapture, '--no-media', '--widths', '390,1440'], SKILL, ['Done: 1 route(s)'])
        const motionFile = path.join(motionCapture, 'routes/1/motion.json')
        if (existsSync(motionFile)) {
          const motion = JSON.parse(await readFile(motionFile, 'utf8'))
          const reveal = motion.reveals.find((r) => r.kind === 'class-toggle' && /-\[hidden-state\] \+\[shown-state\]/.test(r.change))
          report(Boolean(reveal) && reveal.count >= 5 && reveal.trigger === 'on-enter-viewport', 'capture finds the scroll reveal pattern', JSON.stringify(motion.reveals, null, 2))
          report(motion.observers.some((o) => o.threshold === 0.15 && o.observed === 6), 'capture records IntersectionObserver options', JSON.stringify(motion.observers))
          report(motion.animations.some((a) => a.name === 'slide' && a.loop), 'capture records looping CSS animations', JSON.stringify(motion.animations.slice(0, 5)))
          const frames = JSON.parse(await readFile(path.join(motionCapture, 'routes/1/frames.json'), 'utf8'))
          report(frames.frames.length >= 3, 'capture saves scroll frames', JSON.stringify(frames))
          const stack = JSON.parse(await readFile(path.join(motionCapture, 'stack.json'), 'utf8'))
          report(stack.framework === 'static-html' && stack.usesIntersectionObserver, 'capture detects the stack', JSON.stringify(stack))
          // Sections and per-breakpoint motion.
          const sections = JSON.parse(await readFile(path.join(motionCapture, 'routes/1/sections.json'), 'utf8'))
          report(sections.sections.length === 2 && sections.sections[1].selector === '#cards' && existsSync(path.join(motionCapture, 'routes/1/sections/2.png')), 'capture lists the page sections with crops', JSON.stringify(sections, null, 2))
          const bp = JSON.parse(await readFile(path.join(motionCapture, 'routes/1/breakpoints.json'), 'utf8'))
          report(bp.tested.includes(390) && bp.tested.includes(1440) && bp.conditions.some((c) => /767px/.test(c)), 'capture tests the motion at the site breakpoints', JSON.stringify(bp))
          const m390 = JSON.parse(await readFile(path.join(motionCapture, 'routes/1/motion/390.json'), 'utf8'))
          report(m390.reveals.some((r) => r.kind === 'class-toggle' && r.count >= 5) && !m390.animations.some((a) => a.name === 'slide'), 'capture records phone motion separately (reveal yes, marquee off)', JSON.stringify({ reveals: m390.reveals, animations: m390.animations }, null, 2))
          const byWidth = JSON.parse(await readFile(path.join(motionCapture, 'routes/1/motion-by-width.json'), 'utf8'))
          report(byWidth.differs === true && byWidth.animations.some((a) => a.key === 'slide' && !a.everywhere), 'capture flags motion that differs by screen size', JSON.stringify(byWidth, null, 2))
          // The pick list.
          const invOut = path.join(tmp, 'motion-inventory', 'INVENTORY.md')
          await mkdir(path.dirname(invOut), { recursive: true })
          await run('inventory with the pick list', NODE, ['scripts/inventory.mjs', '--capture', motionCapture, '--mirror', path.join(tmp, 'no-mirror'), '--out', invOut], SKILL, ['SECTIONS.md'])
          const picks = path.join(tmp, 'motion-inventory', 'SECTIONS.md')
          if (existsSync(picks)) {
            const text = await readFile(picks, 'utf8')
            report(/\| Recommend \| Why \| Decision \|/.test(text) && text.includes('Motion fixture') && text.includes('#cards'), 'SECTIONS.md lists every section with a decision column', text)
          } else report(false, 'inventory wrote SECTIONS.md')
        } else {
          report(false, 'capture wrote motion.json')
        }
        // One section on its own.
        const sectionCapture = path.join(tmp, 'section-capture')
        await run('capture.mjs --section on the motion fixture', NODE, ['scripts/capture.mjs', `${server.origin}/`, '--out', sectionCapture, '--no-media', '--widths', '390,1440', '--motion-widths', '390,1440', '--section', '#cards'], SKILL, ['Done: 1 route(s)', 'section #cards'])
        const sectionFile = path.join(sectionCapture, 'routes/1/section/section.json')
        if (existsSync(sectionFile)) {
          const sec = JSON.parse(await readFile(sectionFile, 'utf8'))
          report(sec.selector === '#cards' && sec.widths.includes(390) && sec.widths.includes(1440) && existsSync(path.join(sectionCapture, 'routes/1/section/390.png')), 'section capture saves screenshots per width', JSON.stringify(sec))
          const styles = JSON.parse(await readFile(path.join(sectionCapture, 'routes/1/section/styles-1440.json'), 'utf8'))
          report(styles.nodes.length >= 7 && styles.nodes[0].tag === 'ul', 'section capture saves its layout per width', JSON.stringify(styles.nodes.slice(0, 3)))
          const smotion = JSON.parse(await readFile(path.join(sectionCapture, 'routes/1/motion.json'), 'utf8'))
          report(smotion.section === '#cards' && smotion.reveals.every((r) => r.examples.every((e) => /card/.test(e))), 'section capture limits motion to the section', JSON.stringify(smotion.reveals))
        } else report(false, 'capture wrote section/section.json')
      } finally {
        server.server.close()
      }
    }

    // ---------- inventory ----------
    const invMd = path.join(tmp, 'INVENTORY.md')
    await run('inventory', NODE, ['scripts/inventory.mjs', '--capture', capture, '--mirror', mirror, '--out', invMd], SKILL, [invMd, 'Inventory: 1 route(s)', 'Read next (required', path.join(SKILL, 'references', 'design-rules.md')])
    if (existsSync(invMd)) {
      const md = await readFile(invMd, 'utf8')
      const ok = ['Smoke Site', '--brand', 'مرحبًا', '/about'].every((s) => md.includes(s))
      report(ok, 'inventory contains captured content, tokens and links', md.slice(0, 800))
    }

    // ---------- scaffold ----------
    const app = path.join(tmp, 'app')
    await run('scaffold', NODE, ['scripts/scaffold.mjs', '--capture', capture, '--mirror', mirror, '--out', app, '--name', 'smoke-site', '--target', TARGET], SKILL, [app, 'Stylesheet: assets/site.css', 'Read next (required', path.join(SKILL, 'references', 'design-rules.md'), path.join(SKILL, 'references', 'frameworks', `${TARGET}.md`)])
    report(existsSync(path.join(app, T.publicDir, 'images/hero.png')) && !existsSync(path.join(app, T.publicDir, 'assets/site.js')), 'scaffold copies static files but not original JS bundle')
    report(existsSync(path.join(app, T.srcDir, 'features/scene/scene.config.ts')) && existsSync(path.join(app, T.publicDir, 'reference/smoke.test/sfx/ambient.mp3')), 'scaffold adds features/scene and reference files')
    if (existsSync(path.join(app, T.htmlFile))) {
      const html = await readFile(path.join(app, T.htmlFile), 'utf8')
      const titleSource = TARGET === 'sveltekit' ? await readFile(path.join(app, 'src/routes/+layout.svelte'), 'utf8') : html
      report(html.includes('lang="ar"') && html.includes('dir="rtl"') && titleSource.includes('Smoke Site'), `scaffold sets lang/dir/title (${T.htmlFile})`, html)
    }
    if (existsSync(path.join(app, T.stylesDir, 'tokens.css'))) {
      const tokens = await readFile(path.join(app, T.stylesDir, 'tokens.css'), 'utf8')
      report(tokens.includes('--brand: #1f6feb;') && tokens.includes('@font-face'), 'tokens.css has extracted variables and font-face', tokens)
    }

    // ---------- npm install + app checks ----------
    if (existsSync(path.join(app, 'package.json'))) {
      if (process.env.SKIP_INSTALL) {
        console.log('[skip] npm install (SKIP_INSTALL set)')
      } else {
        await run('npm install in scaffolded app', NPM, ['install', '--no-audit', '--no-fund'], app)
      }
      if (existsSync(path.join(app, 'node_modules'))) {
        await run('app typecheck', NPM, ['run', '--silent', 'typecheck'], app)
        await run('app tests', NPM, ['test'], app, ['Test Files'])
        await run('app architecture lint', NPM, ['run', '--silent', 'check:arch'], app, ['Architecture OK'])
        await run('app production build', NPM, ['run', '--silent', 'build'], app, [path.join(app, T.buildDir)])
        // Architecture lint must fail on a bad import.
        const homeFile = { 'react-vite': 'src/screens/home/HomeScreen.tsx', next: 'src/screens/home/HomeScreen.tsx', 'vue-vite': 'src/screens/home/HomeScreen.vue', sveltekit: 'src/lib/screens/home/HomeScreen.svelte' }[TARGET]
        const badImport = TARGET === 'sveltekit' ? `import { projects } from '#lib/modules/projects/data.js'` : `import { projects } from '@/modules/projects/data'`
        const home = path.join(app, homeFile)
        const original = await readFile(home, 'utf8')
        await writeFile(home, original.replace(/(<script[^>]*>\n)?/, (m) => `${m}${badImport}\n`))
        const bad = spawnSync(NODE, ['scripts/check-architecture.mjs'], { cwd: app, encoding: 'utf8' })
        report(bad.status !== 0 && /Architecture violations/.test(bad.stderr), 'architecture lint rejects deep module imports', bad.stderr || bad.stdout)
        await writeFile(home, original)

        // ---------- capture.mjs on a real three.js page (needs a browser and three from the app) ----------
        if (TARGET === 'react-vite' && canLaunchBrowser() && existsSync(path.join(app, 'node_modules/three/build/three.module.js'))) {
          await captureThreeFixture(tmp, app)
        }

        // ---------- scan-project on the new app ----------
        const repoMd = path.join(tmp, 'scan', 'REPO.md')
        await run('scan-project on the scaffolded app', NODE, ['scripts/scan-project.mjs', '--root', app, '--out', repoMd], SKILL, ['state: existing', `(target ${TARGET})`])

        // ---------- verify (needs a browser) ----------
        if (canLaunchBrowser()) {
          const reportDir = path.join(tmp, 'verify-report')
          await run('verify.mjs (typecheck, tests, arch, build, preview, browser)', NODE, ['scripts/verify.mjs', '--app', app, '--capture', capture, '--report', reportDir, '--strict'], SKILL, [path.join(reportDir, 'VERIFY.md')])
          const vmd = path.join(reportDir, 'VERIFY.md')
          if (existsSync(vmd)) {
            const text = await readFile(vmd, 'utf8')
            report(/Verdict: \*\*PASS\*\*/.test(text), 'verify report verdict is PASS', text)
            report(/## Every screen size/.test(text) && /## Design checks/.test(text) && /Mode: \*\*adapt\*\*/.test(text), 'verify reports every screen size and design checks', text)
            const rulesPart = text.split('## Design rules')[1]?.split('\n## ')[0] ?? ''
            report(Boolean(rulesPart) && !/failed/i.test(rulesPart), 'verify checks the design rules in adapt mode', text)
            console.log(`Design rules on the ${TARGET} template:${rulesPart.trimEnd()}`)
          }
        } else {
          console.log('[skip] verify browser run (no launchable Chromium; run "npx playwright install chromium" or set CHROME_PATH)')
        }
      }
    }
  } finally {
    if (!process.env.KEEP_SMOKE) await rm(tmp, { recursive: true, force: true }).catch(() => {})
    else console.log(`Kept ${tmp}`)
  }
}

await main()
if (failures.length) {
  console.error(`\n${failures.length} smoke check(s) failed: ${failures.join(', ')}`)
  process.exit(1)
}
console.log('\nAll smoke checks passed.')
