#!/usr/bin/env node
// Static preview server for the production build.
// Usage: node scripts/preview.mjs [dir] [--port 4173] [--host 127.0.0.1] [--spa]
// Serves dir/path, dir/path.html and dir/path/index.html; with --spa, unknown routes get index.html.
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(name)
  return i > -1 ? args[i + 1] : fallback
}
const root = path.resolve(args.find((a, i) => !a.startsWith('--') && !['--port', '--host'].includes(args[i - 1])) ?? 'dist')
const port = Number(opt('--port', 4173))
const host = opt('--host', '127.0.0.1')
const spa = args.includes('--spa')
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
}

async function isFile(p) {
  try { return (await stat(p)).isFile() } catch { return false }
}

async function resolveFile(pathname) {
  const clean = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '')
  const base = path.join(root, clean)
  if (!base.startsWith(root)) return null
  for (const candidate of [base, `${base}.html`, path.join(base, 'index.html')]) if (await isFile(candidate)) return candidate
  if (spa && !path.extname(clean)) return path.join(root, 'index.html')
  const notFound = path.join(root, '404.html')
  return (await isFile(notFound)) ? notFound : null
}

http
  .createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost')
    const file = await resolveFile(pathname)
    if (!file) return res.writeHead(404).end('Not found')
    const status = file.endsWith('404.html') && !pathname.endsWith('404.html') ? 404 : 200
    res.writeHead(status, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
    res.end(await readFile(file))
  })
  .listen(port, host, () => console.log(`Serving ${root} at http://${host}:${port}`))
