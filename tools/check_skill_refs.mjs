#!/usr/bin/env node
// Checks that the skill points agents at files that ship with it.
//
//   node tools/check_skill_refs.mjs [skills/sitewright]
//
// Fails (exit 1) when:
//   - SKILL.md, a guide in references/, a script or the repository README names a
//     `references/…`, `scripts/…` or `assets/…` path that is not inside the skill folder
//   - a guide names another guide by a bare or folder-relative name (`scene.md`,
//     `threejs/loaders.md`, `../scene.md`) instead of its path from the skill folder:
//     agents run in the user's project, where only the skill-relative path can be resolved
//   - a guide in references/ is not named in SKILL.md (agents would never be sent to it)
//   - SKILL.md's front matter has the wrong name or a description over 1024 characters
//   - a named file sits in a folder that tools/package_skill.py leaves out of the zip
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE_SKIPS = ['node_modules', 'dist', 'coverage', '.vite', '__pycache__', 'results']

function walk(dir, skip = new Set(['node_modules', '.git'])) {
  const out = []
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full, skip))
    else out.push(full)
  }
  return out
}

const posix = (p) => p.split(path.sep).join('/')

/** Paths like `references/scene.md`, `scripts/capture.mjs`, `assets/scene/` named in a text. */
export function namedSkillPaths(text) {
  const found = []
  const re = /(?<![\w/.$-])((?:references|scripts|assets)\/[\w./-]*[\w/])/g
  for (const m of text.matchAll(re)) {
    let p = m[1]
    // Placeholders (`frameworks/<target>.md`) and globs are templates, not files.
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 1)
    if (after === '<' || after === '*' || after === '{' || after === '-' || after === '[') continue
    p = p.replace(/\.$/, '')
    found.push({ path: p, index: m.index })
  }
  return found
}

/** Guide names written without their path from the skill folder. */
export function bareGuideNames(text, guideNames) {
  const bad = []
  for (const m of text.matchAll(/`((?:\.\.\/|\.\/|threejs\/|frameworks\/)?([a-z0-9-]+\.md))`/g)) {
    if (guideNames.has(m[2])) bad.push(m[1])
  }
  return bad
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length
}

/**
 * @returns {{ problems: string[], checked: number }}
 */
export function checkSkill(skillDir = path.join(ROOT, 'skills', 'sitewright'), { readme = path.join(ROOT, 'README.md') } = {}) {
  const problems = []
  const files = walk(skillDir).map((f) => posix(path.relative(skillDir, f)))
  const fileSet = new Set(files)
  const dirSet = new Set(files.flatMap((f) => f.split('/').slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join('/'))))
  const guides = files.filter((f) => f.startsWith('references/') && f.endsWith('.md'))
  const guideNames = new Set(guides.map((g) => path.posix.basename(g)).filter((n) => n !== 'README.md'))
  let checked = 0

  const exists = (p) => fileSet.has(p) || dirSet.has(p.replace(/\/$/, ''))
  const checkText = (label, text, { bare = true } = {}) => {
    // Code samples in fenced blocks show the user's own paths (`assets/models/…`), not the skill's.
    const prose = text.replace(/^```[\s\S]*?^```/gm, (block) => block.replace(/[^\n]/g, ' '))
    for (const { path: p, index } of namedSkillPaths(prose)) {
      checked++
      if (!exists(p)) problems.push(`${label}:${lineOf(text, index)} names \`${p}\`, which is not in the skill folder`)
      else if (PACKAGE_SKIPS.some((s) => p.split('/').includes(s))) problems.push(`${label}:${lineOf(text, index)} names \`${p}\`, which package_skill.py leaves out`)
    }
    if (bare) for (const b of bareGuideNames(text, guideNames)) problems.push(`${label} names the guide \`${b}\` without its path from the skill folder (write \`references/…\`)`)
  }

  const skillMdPath = path.join(skillDir, 'SKILL.md')
  if (!existsSync(skillMdPath)) return { problems: ['SKILL.md is missing'], checked }
  const skillMd = readFileSync(skillMdPath, 'utf8')
  checkText('SKILL.md', skillMd)

  const fm = /^---\n([\s\S]*?)\n---/.exec(skillMd)
  if (!fm) problems.push('SKILL.md has no front matter')
  else {
    const name = /^name:\s*(.+)$/m.exec(fm[1])?.[1]?.trim()
    const description = /^description:\s*(.+)$/m.exec(fm[1])?.[1]?.trim() ?? ''
    if (name !== path.basename(skillDir)) problems.push(`SKILL.md name is "${name}", the folder is "${path.basename(skillDir)}"`)
    if (!description) problems.push('SKILL.md has no description')
    if (description.length > 1024) problems.push(`SKILL.md description is ${description.length} characters (1024 at most)`)
  }

  for (const g of guides) {
    if (!skillMd.includes(`\`${g}\``)) problems.push(`SKILL.md never names \`${g}\`, so agents are never sent to it`)
    checkText(g, readFileSync(path.join(skillDir, g), 'utf8'))
  }
  for (const f of files.filter((f) => f.startsWith('scripts/') && f.endsWith('.mjs'))) {
    const text = readFileSync(path.join(skillDir, f), 'utf8')
    // Scripts name guides in strings; folder names in code (path.join('assets', …)) are not paths.
    for (const m of text.matchAll(/['"`](references\/[\w./-]+\.md)['"`]/g)) {
      checked++
      if (!fileSet.has(m[1])) problems.push(`${f}:${lineOf(text, m.index)} names \`${m[1]}\`, which is not in the skill folder`)
    }
  }
  for (const f of files.filter((f) => f.startsWith('assets/') && f.endsWith('README.md'))) checkText(f, readFileSync(path.join(skillDir, f), 'utf8'), { bare: false })

  if (readme && existsSync(readme)) {
    const text = readFileSync(readme, 'utf8')
    const prefix = posix(path.relative(path.dirname(readme), skillDir)) + '/'
    for (const m of text.matchAll(new RegExp(`${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([\\w./-]*[\\w/])`, 'g'))) {
      checked++
      const p = m[1]
      if (p && !exists(p)) problems.push(`README.md:${lineOf(text, m.index)} links \`${prefix}${p}\`, which is not in the skill folder`)
    }
  }
  return { problems, checked }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ? path.resolve(process.argv[2]) : undefined
  const { problems, checked } = checkSkill(dir)
  if (problems.length) {
    console.error(`Skill references: ${problems.length} problem(s)`)
    for (const p of problems) console.error(`  - ${p}`)
    process.exit(1)
  }
  console.log(`Skill references: ${checked} path(s) checked, all inside the skill folder; every guide is named in SKILL.md.`)
}
