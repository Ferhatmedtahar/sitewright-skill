import path from 'node:path'

/**
 * Resolve a relative path inside a root directory, refusing anything
 * that would escape it (remote data is untrusted).
 */
export function safeJoin(root, relative) {
  const fullRoot = path.resolve(root)
  const full = path.resolve(fullRoot, '.' + path.sep + relative)
  return full === fullRoot || full.startsWith(fullRoot + path.sep) ? full : null
}

/**
 * Turn a remote path (source map source, URL pathname) into a safe
 * relative file path with no traversal segments and no unsafe characters.
 */
export function safePath(p) {
  return String(p)
    .replace(/^[a-z-]+:\/*/i, '')
    .split(/[\\/]+/)
    .filter((s) => s && s !== '.' && s !== '..')
    .map((s) => s.replace(/[^\w.@-]/g, '_').slice(0, 100))
    .join('/')
}

/** URL pathname -> predictable file name inside the capture folder. */
export function routeSlug(url) {
  const u = new URL(url)
  const clean = u.pathname.replace(/\/+$/, '') || '/'
  return clean === '/' ? 'root' : clean.slice(1).replace(/[^\w-]+/g, '_').slice(0, 60)
}
