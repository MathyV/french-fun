import { defineConfig, devices } from '@playwright/test'

// The app is served from dist-e2e/ by request interception (e2e/fixtures.ts), so there is no webServer.
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  projects: [
    {
      name: 'phone',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
})
