import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkSkill, namedSkillPaths, bareGuideNames } from '../tools/check_skill_refs.mjs'
import { SKILL_DIR, skillPath, readNextLines } from '../skills/sitewright/scripts/lib/guides.mjs'
import { summarizeDesignRules } from '../skills/sitewright/scripts/lib/design-rules.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skill = path.join(root, 'skills', 'sitewright')

describe('skill references', () => {
  it('every path SKILL.md and the guides name ships in the skill folder', () => {
    const { problems, checked } = checkSkill(skill)
    assert.deepEqual(problems, [])
    assert.ok(checked > 100)
  })

  it('fails on a missing guide, a bare guide name and a guide SKILL.md never names', async () => {
    const dir = path.join(await mkdtemp(path.join(tmpdir(), 'sw-refs-')), 'sitewright')
    await cp(skill, dir, { recursive: true, filter: (src) => !src.includes('node_modules') && !src.includes(`${path.sep}assets${path.sep}templates`) })
    const md = await readFile(path.join(dir, 'SKILL.md'), 'utf8')
    await writeFile(path.join(dir, 'SKILL.md'), md.replace('`references/scene.md`,', '`references/scene-old.md`,').replaceAll('`references/vite-build.md`', '`vite-build.md`'))
    const { problems } = checkSkill(dir, { readme: null })
    assert.ok(problems.some((p) => p.includes('references/scene-old.md') && p.includes('not in the skill folder')), problems.join('\n'))
    assert.ok(problems.some((p) => p.includes('`vite-build.md` without its path')), problems.join('\n'))
    assert.ok(problems.some((p) => p.includes('never names `references/vite-build.md`')), problems.join('\n'))
    await rm(path.dirname(dir), { recursive: true, force: true })
  })

  it('reads paths and bare names', () => {
    assert.deepEqual(namedSkillPaths('read `references/scene.md` then $SKILL/references/x.md and app/scripts/a.mjs and `references/frameworks/<target>.md`').map((x) => x.path), ['references/scene.md'])
    assert.deepEqual(bareGuideNames('see `scene.md`, `threejs/loaders.md` and `SCENE.md`', new Set(['scene.md', 'loaders.md'])), ['scene.md', 'threejs/loaders.md'])
  })

  it('SKILL.md requires the 3D guides when a capture has WebGL, and the design rules in adapt mode', async () => {
    const md = await readFile(path.join(skill, 'SKILL.md'), 'utf8')
    assert.match(md, /Every `references\/…`, `scripts\/…` and `assets\/…` path in this file and in the guides is relative to `\$SKILL`/)
    assert.match(md, /`references\/scene\.md`, `references\/threejs\/README\.md` \| the capture printed `3D:`/)
    assert.match(md, /3\. \*\*Pick list\*\* ✋: first read `references\/adapt\.md`, `references\/design-guide\.md` and `references\/design-rules\.md`/)
    assert.match(md, /In rebuild mode the source site's design wins/)
    assert.match(md, /the user's own brand tokens and design system override these rules/)
    const rules = await readFile(path.join(skill, 'references/design-rules.md'), 'utf8')
    for (const words of ['No eyebrows', 'Declutter the hero', "A typeface that isn't the default", 'Three font sizes, four at most', 'Full-screen imagery and video', 'Spread the layout', 'A simple header', 'Reveal the text after the preloader', 'A media switch', 'Icons: not Lucide', 'Accessibility first', 'No gradients', 'Hover changes colour, not position', 'No fully rounded corners unless the tokens say so', 'Rebuild mode: the source site wins', "The user's own brand wins next"]) {
      assert.ok(rules.includes(words), `design-rules.md covers "${words}"`)
    }
  })
})

describe('guides helper', () => {
  it('names guides by full path inside the skill folder', () => {
    assert.equal(SKILL_DIR, skill)
    assert.equal(skillPath('references/scene.md'), path.join(skill, 'references', 'scene.md'))
    const lines = readNextLines([{ guide: 'references/scene.md', why: '3D found' }, null])
    assert.equal(lines.length, 2)
    assert.ok(lines[1].includes(path.join(skill, 'references', 'scene.md')) && lines[1].includes('3D found'))
    assert.deepEqual(readNextLines([]), [])
  })
})

describe('design rules advice', () => {
  it('reports sizes, eyebrows, gradients, hover movement, radius and Lucide', () => {
    const rules = {
      sizes: { 72: {}, 40: {}, 24: {}, 18: {}, 16: {}, 13: {} },
      eyebrows: [{ selector: 'p.kicker', text: 'FEATURES', heading: 'Ship faster' }],
      gradients: [{ selector: 'a.btn', kind: 'button' }],
      hoverMotion: [{ selector: '.card:hover', property: 'transform', value: 'translateY(-4px)' }],
      fullRadius: [{ selector: 'button.cta', size: [140, 44], text: 'Start' }],
      lucide: 3,
    }
    const out = summarizeDesignRules([{ path: '/', width: 1440, rules }, { path: '/', width: 390, rules: { ...rules, sizes: { 40: {}, 16: {}, 13: {} } } }])
    const kinds = out.map((f) => f.rule)
    assert.deepEqual(kinds, ['font-sizes', 'eyebrow', 'gradient', 'hover', 'radius', 'icons'])
    assert.match(out[0].message, /1440px uses 6 font sizes/)
    assert.deepEqual(summarizeDesignRules([{ path: '/', width: 390, rules: { sizes: { 40: {}, 16: {}, 13: {} }, eyebrows: [], gradients: [], hoverMotion: [], fullRadius: [], lucide: 0 } }]), [])
  })
})
