/// <reference types="vitest/config" />
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import { contentPlugin, E2E_MODE, E2E_OUT_DIR } from './plugins/content.ts'

export default defineConfig(({ mode }) => ({
  // Served as a GitHub Pages project site at https://<user>.github.io/french-fun/
  base: '/french-fun/',
  // The end-to-end build (npm run build:e2e) includes hidden proefwerken, so it gets its own directory.
  build: mode === E2E_MODE ? { outDir: E2E_OUT_DIR } : {},
  plugins: [svelte(), contentPlugin()],
  // Unit tests live in tests/; e2e/ holds the Playwright tests.
  test: { dir: 'tests' },
}))
