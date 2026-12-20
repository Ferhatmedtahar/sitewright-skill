#!/usr/bin/env node
import { access, copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildEntry, emptyEntry, placeEntry, workspaceCandidates } from './showcase-lib.mjs'

const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataFile = path.join(siteDir, 'src', 'showcase.json')

function parseArgs(argv) {
  const flags = new Map()
  const positional = []
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--clear') {
      flags.set('clear', true)
    } else if (arg.startsWith('--')) {
      flags.set(arg.slice(2), argv[index + 1])
      index += 1
    } else {
      positional.push(arg)
    }
  }
  return { flags, positional }
}

const { flags, positional } = parseArgs(process.argv.slice(2))
const flag = (name) => flags.get(name)
const slot = Number(flag('slot'))
const slotDir = path.join(siteDir, 'public', 'showcase', `example-${slot}`)
const data = JSON.parse(await readFile(dataFile, 'utf8'))

if (flags.has('clear')) {
  if (!Number.isInteger(slot) || slot < 1) fail('--slot must be a whole number from 1')
  await rm(slotDir, { recursive: true, force: true })
  await save(placeEntry(data, emptyEntry(slot)))
  console.log(`Emptied example ${slot}.`)
  process.exit(0)
}

const input = positional[0]
if (!input) fail("Give the run folder: the app's .sitewright/ folder, or a folder with capture/ and verify-report/.")

let workspace
for (const dir of workspaceCandidates(path.resolve(input))) {
  if (await exists(path.join(dir, 'verify-report', 'verify.json'))) {
    workspace = dir
    break
  }
}
if (!workspace) fail(`No verify-report/verify.json in ${input} or ${path.join(input, '.sitewright')}. Run verify.mjs first.`)

const verify = JSON.parse(await readFile(path.join(workspace, 'verify-report', 'verify.json'), 'utf8'))
let target = flag('target')
if (!target) {
  for (const pkg of [path.join(workspace, '..', 'package.json'), path.join(workspace, 'app', 'package.json')]) {
    try {
      target = JSON.parse(await readFile(pkg, 'utf8')).sitewright?.target
      if (target) break
    } catch {}
  }
}

let built
try {
  built = buildEntry(verify, {
    slot,
    route: flag('route'),
    title: flag('title'),
    url: flag('url'),
    target,
    tokens: flag('tokens'),
    minutes: flag('minutes'),
    model: flag('model'),
  })
} catch (error) {
  fail(error.message)
}

await rm(slotDir, { recursive: true, force: true })
await mkdir(slotDir, { recursive: true })

const missing = []
for (const image of built.images) {
  const from = path.join(workspace, image.from)
  if (!(await exists(from))) {
    missing.push(image.from)
    continue
  }
  await copyFile(from, path.join(slotDir, `${image.kind}-${image.width}.png`))
}

if (missing.length) {
  const broken = new Set(built.images.filter((image) => missing.includes(image.from)).map((image) => image.width))
  built.entry.widths = built.entry.widths.filter((width) => !broken.has(width))
  built.entry.visual = built.entry.visual.filter((row) => !broken.has(row.width))
  for (const width of broken) {
    for (const kind of ['original', 'rebuild', 'diff']) {
      await rm(path.join(slotDir, `${kind}-${width}.png`), { force: true })
    }
  }
  console.warn(`Missing, so those widths were left out:\n  ${missing.join('\n  ')}`)
  if (!built.entry.widths.length) fail('No width had all three pictures, so the slot was not filled.')
}

await save(placeEntry(data, built.entry))
const measured = built.entry.visual
  .map((row) => `${row.width}px ${((1 - row.diffRatio) * 100).toFixed(2)}%`)
  .join(' · ')
console.log(`Filled example ${slot}${built.entry.title ? ` (${built.entry.title})` : ''}: ${measured}. Verify ${built.entry.verdict}.`)
console.log('Only show pages you own or have permission to show.')

async function save(next) {
  await writeFile(dataFile, JSON.stringify(next, null, 2) + '\n')
}

async function exists(target) {
  try {
    await access(target)
    return true
  } catch {
    return false
  }
}

function fail(message) {
  console.error(message)
  process.exit(1)
}
