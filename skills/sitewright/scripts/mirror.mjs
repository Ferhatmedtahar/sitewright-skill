#!/usr/bin/env node
// Save:  node scripts/mirror.mjs <url> [more urls] [--out .sitewright/mirror]
// Serve: node scripts/mirror.mjs serve [.sitewright/mirror]
//
// Downloads every same-origin file the browser requests (HTML shell, hashed
// JS/CSS, fonts, images, media) plus files the code references. The saved
// folder is the raw source material for the rebuild and can be served locally.
import { chromium } from 'playwright'
import http from 'node:http'
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { safeJoin } from './lib/fs-safe.mjs'
import { launchOptions } from './lib/browser.mjs'
import { DEFAULTS, ensureWorkspace } from './lib/workspace.mjs'

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
}

async function save(urls, out) {
  await ensureWorkspace(out)
  const root = path.resolve(out)
  const files = new Map() // url without query -> { body, type }
  const pending = []
  const key = (u) => {
    const x = new URL(u)
    x.search = ''
    x.hash = ''
    return x.href
  }

  const browser = await chromium.launch(launchOptions())
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  page.on('response', (res) => {
    if (res.status() !== 200 || res.request().method() !== 'GET') return
    pending.push(
      res.body()
        .then((body) => files.set(key(res.url()), { body, type: res.headers()['content-type'] || '' }))
        .catch(() => {}),
    )
  })

  let origin
  for (const url of urls) {
    let res
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        res = await page.goto(url, { waitUntil: 'load', timeout: 45000 })
        if (res && res.status() < 400) break
      } catch (e) {
        console.warn(`Attempt ${attempt + 1} for ${url}: ${e.message.split('\n')[0]}`)
      }
      await page.waitForTimeout(1000)
    }
    if (!res || res.status() >= 400) {
      console.warn(`Skipped ${url}: ${res ? `HTTP ${res.status()}` : 'could not load'}`)
      continue
    }
    origin ??= new URL(page.url()).origin
    await page.mouse.move(720, 450)
    for (let i = 0; i < 40; i++) {
      // Scroll through the page to trigger lazy images/chunks.
      await page.mouse.wheel(0, 600)
      await page.waitForTimeout(150)
    }
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  }
  if (!origin) throw new Error('No page could be loaded')
  await Promise.all(pending)

  // Fetch files the code mentions but the browser never requested (unvisited chunks/images).
  const tried = new Set([...files.keys()])
  const grab = async (u) => {
    if (u.origin !== origin || tried.has(key(u))) return
    tried.add(key(u))
    const res = await context.request.get(key(u)).catch(() => null)
    const type = res?.headers()['content-type'] || ''
    const isPage = u.pathname === '/'
    if (res?.ok() && (isPage || !type.includes('text/html'))) files.set(key(u), { body: await res.body(), type })
  }
  await grab(new URL('/', origin))
  const ref = /["'`(=]\s*((?:\.{0,2}\/)?[\w@~\-.]+\.(?:m?js|css|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|mp4|webm|json|glb|gltf|riv|lottie|wasm))(?=["'`)?#\s>])/g
  for (const [url, { body, type }] of files) {
    // Map iteration includes entries added here.
    if (!url.startsWith(origin) || !/javascript|css|html|json/.test(type)) continue
    for (const [, found] of body.toString().matchAll(ref)) {
      await grab(new URL(found, url))
      await grab(new URL('/' + found.replace(/^(\.{0,2}\/)+/, ''), origin))
    }
  }
  await browser.close()

  let count = 0
  for (const [url, { body, type }] of files) {
    const u = new URL(url)
    if (u.origin !== origin) continue
    let name = u.pathname
    if (name.endsWith('/') || (type.includes('text/html') && !path.extname(name))) name = path.posix.join(name, 'index.html')
    const file = safeJoin(root, name)
    if (!file) continue
    try {
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, body)
      count++
    } catch (e) {
      console.warn(`Could not save ${name}: ${e.code}`)
    }
  }
  console.log(`Saved ${count} files to ${out}/\nServe the original: node scripts/mirror.mjs serve ${out}`)
}

function serve(dir) {
  const root = path.resolve(dir)
  http
    .createServer(async (req, res) => {
      const { pathname } = new URL(req.url, 'http://localhost')
      let file = safeJoin(root, pathname)
      try {
        if (file && (await stat(file)).isDirectory()) file = path.join(file, 'index.html')
        await stat(file)
      } catch {
        file = path.extname(pathname) ? null : path.join(root, 'index.html') // SPA routes
      }
      try {
        const body = await readFile(file)
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
        res.end(body)
      } catch {
        res.writeHead(404).end('Not found')
      }
    })
    .listen(4500, '127.0.0.1', () => console.log('http://localhost:4500'))
}

const args = process.argv.slice(2)
const at = args.indexOf('--out')
const out = at > -1 ? args.splice(at, 2)[1] : DEFAULTS.mirror
if (args[0] === 'serve') serve(args[1] || out)
else if (args.length && out) await save(args, out)
else console.error('Usage: node scripts/mirror.mjs <url...> [--out .sitewright/mirror] | serve [dir]')
