import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'

const workspace = ['@atpoll/lexicons', '@atpoll/engine', '@atpoll/svelte']

export default defineConfig({
  plugins: [sveltekit()],
  // PGlite ships its own WebAssembly; let it load it. The workspace packages
  // go through Vite, not Node, so a rebuild of one reaches the running console
  // instead of a cached copy.
  optimizeDeps: { exclude: ['@electric-sql/pglite', ...workspace] },
  ssr: { external: ['@electric-sql/pglite'], noExternal: workspace },
})
