import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skill = path.join(root, 'skills/sitewright')

async function walk(dir) {
  const out = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...(await walk(full)))
    else out.push(full)
  }
  return out
}

function parseFrontmatter(md) {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
  assert.ok(m, 'frontmatter block must exist at the top of SKILL.md')
  const data = {}
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(':')
    if (idx === -1) continue
    data[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
  }
  return data
}

describe('skill package', () => {
  it('has a valid SKILL.md frontmatter', async () => {
    const md = await readFile(path.join(skill, 'SKILL.md'), 'utf8')
    const fm = parseFrontmatter(md)
    assert.equal(fm.name, 'sitewright')
    assert.ok(fm.description.length > 100, 'description must tell the agent when to use the skill')
    assert.ok(fm.description.length <= 1024, 'description should fit skill frontmatter best practice')
  })

  it('references every skill file it links to', async () => {
    const md = await readFile(path.join(skill, 'SKILL.md'), 'utf8')
    const refs = [...md.matchAll(/`(references\/[a-z/-]+\.md)`/g)].map((m) => m[1])
    assert.ok(refs.length >= 9)
    for (const t of ['next', 'react-vite', 'vue-vite', 'sveltekit']) assert.ok(refs.includes(`references/frameworks/${t}.md`), `SKILL.md links the ${t} guide`)
    assert.ok(refs.includes('references/motion.md'))
    for (const r of new Set(refs)) assert.ok(existsSync(path.join(skill, r)), `missing ${r}`)
  })

  it('contains the expected skill layout', async () => {
    for (const p of ['scripts/mirror.mjs', 'scripts/capture.mjs', 'scripts/inventory.mjs', 'scripts/scaffold.mjs', 'scripts/verify.mjs', 'scripts/lib/probes.mjs', 'scripts/lib/stack.mjs', 'scripts/lib/motion.mjs', 'scripts/lib/targets.mjs', 'assets/shared/motion.css', 'assets/shared/preview.mjs']) {
      assert.ok(existsSync(path.join(skill, p)), `missing ${p}`)
    }
    for (const p of ['.claude-plugin/marketplace.json', '.claude-plugin/plugin.json', '.github/workflows/test.yml', 'evals/evals.json', 'tools/package_skill.py', 'tools/smoke_test.mjs', 'README.md', 'LICENSE']) {
      assert.ok(existsSync(path.join(root, p)), `missing ${p}`)
    }
  })

  it('ships a complete template for every target, free of node_modules and build output', async () => {
    const expected = {
      'react-vite': ['package.json', 'index.html', 'src/main.tsx', 'src/app/router.tsx', 'src/features/motion/index.ts', 'src/features/media/index.ts'],
      next: ['package.json', 'next.config.ts', 'src/app/layout.tsx', 'src/app/page.tsx', 'src/screens/home/index.ts', 'src/features/motion/Reveal.tsx'],
      'vue-vite': ['package.json', 'index.html', 'src/main.ts', 'src/app/router.ts', 'src/features/motion/Reveal.vue'],
      sveltekit: ['package.json', 'vite.config.ts', 'src/app.html', 'src/routes/+layout.svelte', 'src/routes/+page.svelte', 'src/lib/features/motion/reveal.ts'],
    }
    for (const [target, required] of Object.entries(expected)) {
      const dir = path.join(skill, 'assets/templates', target)
      for (const rel of required) assert.ok(existsSync(path.join(dir, rel)), `${target}: missing ${rel}`)
      const files = await walk(dir)
      assert.ok(!files.some((f) => /[\\/](node_modules|dist|out|build|\.next|\.svelte-kit)[\\/]/.test(f)), `${target}: no build output`)
      assert.ok(!existsSync(path.join(dir, 'sitewright.json')), `${target}: settings live in package.json`)
      const pkg = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'))
      assert.equal(pkg.sitewright.target, target)
      assert.match(await readFile(path.join(dir, '.gitignore'), 'utf8'), /^\.sitewright\/$/m, `${target}: .gitignore covers .sitewright/`)
      for (const script of ['dev', 'build', 'typecheck', 'test', 'check:arch']) assert.ok(pkg.scripts[script], `${target}: npm script ${script}`)
      // Every template ships the same reveal CSS.
      const motionCss = (await walk(dir)).find((f) => f.endsWith('motion.css'))
      assert.equal(await readFile(motionCss, 'utf8'), await readFile(path.join(skill, 'assets/shared/motion.css'), 'utf8'))
    }
  })

  it('pins Next.js 16 in the next template', async () => {
    const pkg = JSON.parse(await readFile(path.join(skill, 'assets/templates/next/package.json'), 'utf8'))
    assert.match(pkg.dependencies.next, /^\^?16\./)
    assert.match(await readFile(path.join(skill, 'assets/templates/next/next.config.ts'), 'utf8'), /output: 'export'/)
  })
})

describe('evals and plugin metadata', () => {
  it('declares valid eval cases with expected results', async () => {
    const raw = JSON.parse(await readFile(path.join(root, 'evals/evals.json'), 'utf8'))
    assert.equal(raw.skill_name, 'sitewright')
    assert.ok(Array.isArray(raw.evals) && raw.evals.length >= 4)
    const ids = new Set()
    for (const e of raw.evals) {
      assert.ok(e.id != null && !ids.has(e.id))
      ids.add(e.id)
      assert.equal(typeof e.prompt, 'string')
      assert.ok(e.prompt.length > 40, `eval ${e.id} prompt is too short`)
      assert.ok(typeof e.expected_output === 'string' && e.expected_output.length > 40)
      assert.ok(Array.isArray(e.files))
      assert.ok(Array.isArray(e.expectations) && e.expectations.length >= 2)
    }
    // At least one eval must cover safety/untrusted content.
    assert.ok(raw.evals.some((e) => /untrusted|injection|permission|placeholder/i.test(`${e.prompt} ${e.expected_output}`)))
  })

  it('keeps plugin manifests consistent', async () => {
    const market = JSON.parse(await readFile(path.join(root, '.claude-plugin/marketplace.json'), 'utf8'))
    const plugin = JSON.parse(await readFile(path.join(root, '.claude-plugin/plugin.json'), 'utf8'))
    assert.equal(market.plugins[0].name, 'sitewright')
    assert.equal(plugin.name, 'sitewright')
    assert.equal(market.plugins[0].version, plugin.version)
    assert.equal(market.metadata.version, plugin.version)
  })
})
