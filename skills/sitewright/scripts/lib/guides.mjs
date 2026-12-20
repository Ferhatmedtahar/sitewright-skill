// Where the skill's guides live, so scripts can name the guide to read next by
// its full path. Agents run the scripts from the user's project, where a bare
// `references/scene.md` does not exist: the full path always opens.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** The skill folder: the one that holds SKILL.md, scripts/, references/ and assets/. */
export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

/** Full path of a file inside the skill, from its path relative to the skill folder. */
export function skillPath(rel) {
  return path.join(SKILL_DIR, ...String(rel).split('/'))
}

/** The guides the scripts point at, by what they are for. Paths relative to the skill folder. */
export const GUIDES = {
  adapt: 'references/adapt.md',
  designGuide: 'references/design-guide.md',
  designRules: 'references/design-rules.md',
  architecture: 'references/architecture.md',
  motion: 'references/motion.md',
  scene: 'references/scene.md',
  threejs: 'references/threejs/README.md',
  threeFundamentals: 'references/threejs/fundamentals.md',
  threeR3f: 'references/threejs/react-three-fiber.md',
  threePost: 'references/threejs/postprocessing.md',
  recovery: 'references/recovery.md',
  testing: 'references/testing.md',
  viteBuild: 'references/vite-build.md',
}

/**
 * Lines that tell the agent which guides to open before its next step.
 * items: [{ guide: 'references/scene.md', why: 'before filling SCENE.md' }]
 */
export function readNextLines(items, { label = 'Read next (required, open each file in full)' } = {}) {
  const list = items.filter((x) => x && x.guide)
  if (!list.length) return []
  return [`${label}:`, ...list.map((x) => `  ${skillPath(x.guide)}${x.why ? `  (${x.why})` : ''}`)]
}
