import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildEntry, checksFrom, emptyEntry, placeEntry } from '../site/scripts/showcase-lib.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const verify = {
  generatedAt: '2026-12-17T18:14:38.561Z',
  passed: true,
  steps: [
    { name: 'typecheck', ok: true },
    { name: 'tests', ok: true },
    { name: 'architecture', ok: true },
    { name: 'build', ok: false },
    { name: 'preview server', ok: true },
  ],
  visual: [
    { route: '1', path: '/', width: 390, diffRatio: 0.0182098732886944, heightDelta: 0.0005483, diffFile: '/x/diff/route-1-390.png', actualFile: '/x/shots/route-1-390.png' },
    { route: '1', path: '/', width: 1440, diffRatio: 0.00552, heightDelta: 0 },
    { route: '2', path: '/pricing', width: 1440, diffRatio: 0.03, heightDelta: 0.01 },
  ],
}

describe('showcase entry from verify.json', () => {
  it('keeps only measured numbers and leaves agent figures empty unless given', () => {
    const { entry, images } = buildEntry(verify, { slot: 1 })
    assert.equal(entry.slot, 1)
    assert.equal(entry.route, '/')
    assert.equal(entry.verdict, 'pass')
    assert.deepEqual(entry.widths, [390, 1440])
    assert.equal(entry.visual[0].diffRatio, 0.01821)
    assert.deepEqual(entry.agent, { tokens: null, minutes: null, model: null })
    assert.equal(images.length, 6)
    assert.deepEqual(images[0], { kind: 'original', width: 390, from: path.join('capture', 'routes', '1', '390.png') })
    assert.equal(images[1].from, path.join('verify-report', 'shots', 'route-1-390.png'))
    assert.equal(images[5].from, path.join('verify-report', 'diff', 'route-1-1440.png'))
  })

  it('drops the preview server from checks', () => {
    assert.deepEqual(checksFrom(verify).map((c) => c.name), ['typecheck', 'tests', 'architecture', 'build'])
  })

  it('takes a route, a target and agent figures', () => {
    const { entry } = buildEntry(verify, { slot: 3, route: '2', target: 'next', tokens: '182000', minutes: '34', model: 'any' })
    assert.equal(entry.route, '/pricing')
    assert.equal(entry.target, 'next')
    assert.deepEqual(entry.agent, { tokens: 182000, minutes: 34, model: 'any' })
  })

  it('refuses bad input instead of guessing', () => {
    assert.throws(() => buildEntry(verify, { slot: 0 }), /slot/)
    assert.throws(() => buildEntry(verify, { slot: 1, route: '9' }), /route 9/)
    assert.throws(() => buildEntry(verify, { slot: 1, target: 'angular' }), /target/)
    assert.throws(() => buildEntry(verify, { slot: 1, tokens: 'lots' }), /tokens/)
    assert.throws(() => buildEntry({ ...verify, visual: [] }, { slot: 1 }), /no visual/)
  })

  it('replaces a slot and keeps the order', () => {
    const data = { examples: [emptyEntry(1), emptyEntry(2)] }
    const next = placeEntry(data, { ...emptyEntry(2), title: 'Two' })
    assert.deepEqual(next.examples.map((e) => [e.slot, e.title]), [[1, null], [2, 'Two']])
  })

  it('ships with four slots and no made-up figures', async () => {
    const data = JSON.parse(await readFile(path.join(root, 'site/src/showcase.json'), 'utf8'))
    assert.equal(data.examples.length, 4)
    for (const e of data.examples) {
      // A slot either has measured pictures and numbers, or nothing at all.
      assert.equal(e.widths.length > 0, e.visual.length > 0, `example ${e.slot}`)
      if (!e.visual.length) assert.deepEqual([e.verdict, e.agent.tokens, e.agent.minutes], [null, null, null], `example ${e.slot}`)
    }
  })
})
