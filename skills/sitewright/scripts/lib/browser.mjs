import { existsSync } from 'node:fs'

/**
 * Prefer an explicit CHROME_PATH, then a system Chrome/Chromium, and finally
 * Playwright's own downloaded browser. The last case needs
 * `npx playwright install chromium` once.
 */
export function launchOptions({ args = [] } = {}) {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  const found = candidates.find((p) => existsSync(p))
  return { ...(found ? { executablePath: found } : {}), ...(args.length ? { args } : {}) }
}

export function browserLaunchHint(error) {
  return `${error?.message ?? error}\nTip: install a browser with "npx playwright install chromium" or set CHROME_PATH to an existing Chrome/Chromium binary.`
}
