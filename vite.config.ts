import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  // Served as a GitHub Pages project site at https://<user>.github.io/french-fun/
  base: '/french-fun/',
  plugins: [svelte()],
})
