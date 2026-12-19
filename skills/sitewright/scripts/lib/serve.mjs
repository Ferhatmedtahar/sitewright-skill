import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.hdr': 'image/vnd.radiance', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.txt': 'text/plain',
  '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
}

async function isFile(p) {
  try { return (await stat(p)).isFile() } catch { return false }
}

/**
 * Serve a production build: dir/path, dir/path.html, dir/path/index.html
 * (static exports from Next and SvelteKit); with `spa`, unknown routes fall back to index.html.
 */
export function startStaticServer(dir, { spa = true, host = '127.0.0.1', port = 0 } = {}) {
  const root = path.resolve(dir)
  const server = http.createServer(async (req, res) => {
    let pathname = '/'
    try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname) } catch { /* keep root */ }
    const base = path.resolve(root, '.' + path.posix.normalize(pathname))
    if (base !== root && !base.startsWith(root + path.sep)) return res.writeHead(403).end('Forbidden')
    let file = null
    for (const candidate of [base, `${base}.html`, path.join(base, 'index.html')]) {
      if (await isFile(candidate)) { file = candidate; break }
    }
    let status = 200
    if (!file && spa && !path.extname(pathname)) file = path.join(root, 'index.html')
    if (!file && (await isFile(path.join(root, '404.html')))) { file = path.join(root, '404.html'); status = 404 }
    if (!file) return res.writeHead(404).end('Not found')
    res.writeHead(status, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
    res.end(await readFile(file))
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => resolve({ server, origin: `http://${host}:${server.address().port}` }))
  })
}
