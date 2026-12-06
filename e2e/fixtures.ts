// The test fixture of every end-to-end test: the app built by `npm run build:e2e` served from dist-e2e/ through
// request interception (no web server), a fixed clock so every round is drawn the same way, storage seeding, and a
// check that the page logged no error.
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test as base, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

export { expect }

const DIST = fileURLToPath(new URL('../dist-e2e/', import.meta.url))

/** Origin and base path the app is served under; the base path is Vite's `base`. */
export const APP_ORIGIN = 'http://app.test'
export const BASE_PATH = '/french-fun/'

/**
 * The moment every test runs at: the rng of a round is seeded with it, and "today" follows from it. An absolute
 * instant in Brussels time, the browser's timezone (playwright.config.ts), so every machine draws the same rounds.
 */
export const FIXED_NOW = new Date('2026-10-05T10:00:00+02:00')
export const TODAY = '2026-10-05'
export const YESTERDAY = '2026-10-04'

export const PROEFWERK = { schoolyear: '2026-2027', id: 'proefwerk-1' } as const
export const PW_KEY = `${PROEFWERK.schoolyear}/${PROEFWERK.id}`
export const GLOBAL_KEY = 'french-fun/global'
export const PROGRESS_KEY = `french-fun/progress/${PW_KEY}`

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

/** A stored progress document as the app writes it. */
export function stored(data: unknown, version = 2): string {
  return JSON.stringify({ version, data })
}

/**
 * Puts `entries` into localStorage before the app's first load. The seed is written once per tab, so a reload
 * shows what the app stored, not the seed again.
 */
export async function seedStorage(page: Page, entries: Readonly<Record<string, string>>): Promise<void> {
  await page.addInitScript((seed) => {
    if (sessionStorage.getItem('e2e-seeded') !== null) return
    for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value)
    sessionStorage.setItem('e2e-seeded', '1')
  }, entries)
}

/** Opens a hash route of the app, e.g. `#/p/2026-2027/proefwerk-1`. */
export async function open(page: Page, hash = ''): Promise<void> {
  await page.goto(`${APP_ORIGIN}${BASE_PATH}${hash}`)
}

export const test = base.extend<{ appErrors: string[] }>({
  appErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console: ${message.text()}`)
      })
      page.on('pageerror', (error) => errors.push(`page: ${error.message}`))

      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== APP_ORIGIN || !url.pathname.startsWith(BASE_PATH)) {
          errors.push(`unexpected request: ${url.href}`)
          await route.abort()
          return
        }
        const relativePath = decodeURIComponent(url.pathname.slice(BASE_PATH.length)) || 'index.html'
        const file = normalize(join(DIST, relativePath))
        if (!file.startsWith(DIST) || file.endsWith(sep)) {
          await route.fulfill({ status: 404 })
          return
        }
        let body: Buffer
        try {
          body = await readFile(file)
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
          errors.push(`missing file: ${url.pathname}`)
          await route.fulfill({ status: 404 })
          return
        }
        const contentType = CONTENT_TYPES[extname(file)]
        if (contentType === undefined) throw new Error(`no content type for ${file}`)
        await route.fulfill({ status: 200, body, contentType })
      })
      await page.clock.setFixedTime(FIXED_NOW)

      await use(errors)
      expect(errors, 'errors in the page').toEqual([])
    },
    { auto: true },
  ],
})
