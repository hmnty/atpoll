import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [sveltekit()],
  // PGlite ships its own WebAssembly; let it load it.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  ssr: { external: ['@electric-sql/pglite'] },
})
