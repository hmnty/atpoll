import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'

// Tests run against the packages' sources, so nothing needs building first.
export default defineConfig({
  plugins: [svelte()],
  resolve: {
    // Svelte's browser build, for tests that mount components in a DOM
    // (*.svelte.test.ts); server-rendering tests import svelte/server.
    conditions: ['browser'],
    alias: {
      '@atpoll/lexicons': new URL('./packages/lexicons/src/index.ts', import.meta.url).pathname,
    },
  },
  test: { include: ['packages/*/test/**/*.test.ts'] },
})
