/** Small, dependency-free CSS extraction helpers used by inventory + scaffold. */

export function stripComments(css) {
  return String(css).replace(/\/\*[\s\S]*?\*\//g, '')
}

/** Find every block whose selector/at-rule text matches `headRe`. Returns full text including braces. */
function findBlocks(css, headRe) {
  const blocks = []
  const re = new RegExp(headRe.source, headRe.flags.includes('g') ? headRe.flags : headRe.flags + 'g')
  let m
  while ((m = re.exec(css))) {
    const open = css.indexOf('{', m.index + m[0].length - 1)
    if (open === -1) break
    let depth = 0
    let end = open
    for (; end < css.length; end++) {
      const ch = css[end]
      if (ch === '{') depth++
      else if (ch === '}') {
        depth--
        if (depth === 0) {
          end++
          break
        }
      }
    }
    blocks.push({ selector: m[1] ?? m[0], text: css.slice(m.index, end) })
    re.lastIndex = end
  }
  return blocks
}

/** Split a declaration list on top-level semicolons (keeps url(...) / quotes intact). */
function splitDecls(body) {
  const out = []
  let depth = 0
  let quote = null
  let start = 0
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (quote) {
      if (ch === quote && body[i - 1] !== '\\') quote = null
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '(') depth++
    else if (ch === ')') depth = Math.max(0, depth - 1)
    else if (ch === ';' && depth === 0) {
      out.push(body.slice(start, i))
      start = i + 1
    }
  }
  out.push(body.slice(start))
  return out.map((s) => s.trim()).filter(Boolean)
}

/**
 * Extract design tokens and global CSS facts from a compiled stylesheet.
 * Works on minified or formatted CSS.
 */
export function extractCssInfo(rawCss) {
  const css = stripComments(rawCss)
  const vars = new Map()
  // Matches global root rules even when they are a selector list (`:root,:host{...}`,
  // as emitted by Tailwind v4 inside `@layer theme`) or `html[data-theme=...]`.
  const rootRe = /(?<=^|[{};])\s*((?::root\b|html(?=[\s,{[\])]))[^{};]*?)\s*\{/g
  for (const m of css.matchAll(rootRe)) {
    const open = css.indexOf('{', m.index + m[0].length - 1)
    if (open === -1) continue
    let depth = 0
    let end = open
    for (; end < css.length; end++) {
      const ch = css[end]
      if (ch === '{') depth++
      else if (ch === '}') {
        depth--
        if (depth === 0) {
          end++
          break
        }
      }
    }
    const body = css.slice(open + 1, Math.max(open + 1, end - 1))
    for (const decl of splitDecls(body)) {
      const dm = decl.match(/^(--[\w-]+)\s*:\s*([\s\S]+)$/)
      if (dm) vars.set(dm[1].trim(), dm[2].trim())
    }
  }

  const fontFaces = findBlocks(css, /@font-face\s*\{/).map((b) => b.text.trim())
  const fontFiles = []
  for (const face of fontFaces) {
    for (const m of face.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) {
      const file = m[2].trim()
      if (file && !file.startsWith('data:') && !fontFiles.includes(file)) fontFiles.push(file)
    }
  }

  const keyframes = []
  for (const m of css.matchAll(/@(?:-webkit-)?keyframes\s+([\w-]+)/g)) {
    if (!keyframes.includes(m[1])) keyframes.push(m[1])
  }

  const media = []
  for (const m of css.matchAll(/@media\s*([^{]+)\{/g)) {
    const q = m[1].replace(/\s+/g, ' ').trim()
    if (q && !media.includes(q)) media.push(q)
  }

  const animations = []
  for (const m of css.matchAll(/animation(?:-name)?\s*:\s*([^;{}]+)/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+/).find((t) => /^[a-zA-Z_-][\w-]*$/.test(t) && !/^(none|infinite|linear|ease|ease-in|ease-out|ease-in-out|normal|reverse|alternate|forwards|backwards|both|running|paused|steps)$/i.test(t))
      if (name && !animations.includes(name)) animations.push(name)
    }
  }

  return {
    variables: [...vars].map(([name, value]) => ({ name, value })),
    fontFaces,
    fontFiles,
    keyframes,
    animations,
    media,
  }
}

/** Build a standalone tokens.css holding the captured variables and @font-face rules. */
export function tokensCss(info, sourceLabel = 'captured stylesheet') {
  const lines = [
    `/* Design tokens extracted from ${sourceLabel}. */`,
    '/* Imported before captured.css so the same values exist in one named place. */',
    '',
  ]
  if (info.variables.length) {
    lines.push(':root {')
    for (const { name, value } of info.variables) lines.push(`  ${name}: ${value};`)
    lines.push('}', '')
  }
  for (const face of info.fontFaces) lines.push(face, '')
  return lines.join('\n')
}

export function mergeCssInfo(infos) {
  const variables = new Map()
  const fontFaces = new Set()
  const fontFiles = new Set()
  const keyframes = new Set()
  const animations = new Set()
  const media = new Set()
  for (const info of infos) {
    for (const v of info.variables) variables.set(v.name, v.value)
    info.fontFaces.forEach((f) => fontFaces.add(f))
    info.fontFiles.forEach((f) => fontFiles.add(f))
    info.keyframes.forEach((k) => keyframes.add(k))
    ;(info.animations ?? []).forEach((a) => animations.add(a))
    info.media.forEach((m) => media.add(m))
  }
  return {
    variables: [...variables].map(([name, value]) => ({ name, value })),
    fontFaces: [...fontFaces],
    fontFiles: [...fontFiles],
    keyframes: [...keyframes],
    animations: [...animations],
    media: [...media],
  }
}
