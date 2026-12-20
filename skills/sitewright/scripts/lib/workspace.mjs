import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * All of sitewright's working files live in one folder next to the app:
 *
 *   .sitewright/
 *     capture/         rendered evidence (screenshots, frames, motion, media…)
 *     mirror/          original static files
 *     analysis/        formatted bundles and other scratch files
 *     REPO.md          the user's project scan (+ .json)
 *     INVENTORY.md     generated evidence report (+ .json)
 *     SECTIONS.md      the keep / change / drop pick list
 *     TASKS.md         the build task list
 *     CAPTURE_NOTES.md evidence map written by scaffold
 *     verify-report/   latest verification run
 *
 * The folder carries its own `.gitignore` (`*`), so none of it is committed
 * or shown in `git status`, but it stays on disk for the next page, a re-run
 * or a new verify. ARCHITECTURE.md (the plan) lives at the app root and is
 * meant to be committed.
 */
export const WORKSPACE = '.sitewright'

const IGNORE = `# sitewright working files (capture, mirror, reports). Local only, never committed.
# Delete this folder whenever you like; re-run capture.mjs to get it back.
*
`

/** If `target` is inside a .sitewright folder, create that folder and its .gitignore. */
export async function ensureWorkspace(target) {
  const parts = path.resolve(target).split(path.sep)
  const i = parts.lastIndexOf(WORKSPACE)
  if (i === -1) return null
  const root = parts.slice(0, i + 1).join(path.sep) || path.sep
  await mkdir(root, { recursive: true })
  const ignore = path.join(root, '.gitignore')
  if (!existsSync(ignore)) await writeFile(ignore, IGNORE)
  return root
}

/** Default paths, relative to the directory the command runs in (the project root). */
export const DEFAULTS = {
  capture: path.join(WORKSPACE, 'capture'),
  mirror: path.join(WORKSPACE, 'mirror'),
  inventory: path.join(WORKSPACE, 'INVENTORY.md'),
  report: path.join(WORKSPACE, 'verify-report'),
}
