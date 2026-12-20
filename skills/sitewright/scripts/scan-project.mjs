#!/usr/bin/env node
// Usage (from the project root): node <skill>/scripts/scan-project.mjs [--root .] [--out .sitewright/REPO.md]
//
// Reads the user's own project before anything is adapted into it: framework and router,
// styling (Tailwind 3/4, CSS modules, Sass, CSS-in-JS), UI kit (shadcn, Radix, MUI…), motion
// and icon libraries, design tokens, fonts, path aliases, folders, reusable components,
// routes and brand files. Writes REPO.md + repo.json and prints the project state:
//   empty     nothing to reuse            → scaffold.mjs
//   starter   untouched create-app        → ask: scaffold here or build into it
//   existing  real code                   → adapt into it; scaffold nothing
// Only reads files. Never installs or runs anything.
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { scanProject, projectMarkdown } from './lib/project.mjs'
import { WORKSPACE, ensureWorkspace } from './lib/workspace.mjs'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(name)
  return i > -1 ? args[i + 1] : fallback
}
const root = path.resolve(opt('--root', '.'))
const outMd = path.resolve(opt('--out', path.join(root, WORKSPACE, 'REPO.md')))

await ensureWorkspace(path.dirname(outMd))
await mkdir(path.dirname(outMd), { recursive: true })
const scan = scanProject(root)
await writeFile(outMd, projectMarkdown(scan))
await writeFile(outMd.replace(/\.md$/i, '.json'), JSON.stringify(scan, null, 2))
console.log(`Project: ${scan.name} · state: ${scan.state} · ${scan.framework.label}${scan.target ? ` (target ${scan.target})` : ''} · styling: ${scan.styling.join(', ') || 'none'}${scan.libraries.ui.length ? ` · UI: ${scan.libraries.ui.join(', ')}` : ''}`)
console.log(`${scan.components.length} reusable component(s), ${scan.tokens.length} design token(s), ${scan.routes.length} route file(s)`)
console.log(`Report: ${outMd}`)
