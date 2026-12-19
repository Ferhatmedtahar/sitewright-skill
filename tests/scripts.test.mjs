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

