#!/usr/bin/env node
// Fill a showcase slot from a real sitewright run.
//
//   npm run showcase:add -- <app>/.sitewright --slot 1 --title "My portfolio" \
//     --url https://my-site.example --target react-vite --tokens 182000 --minutes 34
//
// Reads <workspace>/verify-report/verify.json, copies the original capture, the
// rebuild screenshot and the pixel diff for each width into public/showcase/example-N/,
// and writes the measured numbers into src/showcase.json.
// Tokens, minutes and model are optional: take them from your agent session (for
// example /cost in Claude Code). Use --clear to empty a slot again.
import { access, copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildEntry, emptyEntry, placeEntry, workspaceCandidates } from './showcase-lib.mjs'

const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataFile = path.join(siteDir, 'src', 'showcase.json')
const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(name)
  return i === -1 ? undefined : args[i + 1]
}
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--clear'))

const slot = Number(flag('--slot'))
const slotDir = path.join(siteDir, 'public', 'showcase', `example-${slot}`)
const data = JSON.parse(await readFile(dataFile, 'utf8'))

if (args.includes('--clear')) {
  if (!Number.isInteger(slot) || slot < 1) fail('--slot must be a whole number from 1')
  await rm(slotDir, { recursive: true, force: true })
  await save(placeEntry(data, emptyEntry(slot)))
  console.log(`Emptied example ${slot}.`)
  process.exit(0)
}

const input = positional[0]
if (!input) fail('Give the run folder: the app\'s .sitewright/ folder, or a folder with capture/ and verify-report/.')

let workspace
for (const dir of workspaceCandidates(path.resolve(input))) {
  if (await exists(path.join(dir, 'verify-report', 'verify.json'))) {
    workspace = dir
    break
  }
}
if (!workspace) fail(`No verify-report/verify.json in ${input} or ${path.join(input, '.sitewright')}. Run verify.mjs first.`)

const verify = JSON.parse(await readFile(path.join(workspace, 'verify-report', 'verify.json'), 'utf8'))
let target = flag('--target')
if (!target) {
  // The app's package.json says which target it is, when the app sits next to the workspace.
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
    route: flag('--route'),
    title: flag('--title'),
    url: flag('--url'),
    target,
    tokens: flag('--tokens'),
    minutes: flag('--minutes'),
    model: flag('--model'),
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
  // Keep only widths that have all three pictures.
  const broken = new Set(built.images.filter((i) => missing.includes(i.from)).map((i) => i.width))
  built.entry.widths = built.entry.widths.filter((w) => !broken.has(w))
  built.entry.visual = built.entry.visual.filter((v) => !broken.has(v.width))
  for (const w of broken) for (const k of ['original', 'rebuild', 'diff']) await rm(path.join(slotDir, `${k}-${w}.png`), { force: true })
  console.warn(`Missing, so those widths were left out:\n  ${missing.join('\n  ')}`)
  if (!built.entry.widths.length) fail('No width had all three pictures, so the slot was not filled.')
}

await save(placeEntry(data, built.entry))
const m = built.entry.visual.map((v) => `${v.width}px ${((1 - v.diffRatio) * 100).toFixed(2)}%`).join(' · ')
console.log(`Filled example ${slot}${built.entry.title ? ` (${built.entry.title})` : ''}: ${m}. Verify ${built.entry.verdict}.`)
console.log('Only show pages you own or have permission to show.')

async function save(next) {
  await writeFile(dataFile, JSON.stringify(next, null, 2) + '\n')
}
async function exists(p) {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}
function fail(message) {
  console.error(message)
  process.exit(1)
}
