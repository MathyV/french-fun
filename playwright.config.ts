import { defineConfig, devices } from '@playwright/test'

// The app is served from dist-e2e/ by request interception (e2e/fixtures.ts), so there is no webServer.
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // The users' timezone and locale, so "today" and the drawn rounds do not depend on the machine running the tests.
  use: { timezoneId: 'Europe/Brussels', locale: 'nl-BE' },
  projects: [
    {
      name: 'phone',
      use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
})
