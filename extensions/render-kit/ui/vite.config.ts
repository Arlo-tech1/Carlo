import { defineConfig } from 'vite'
export default defineConfig(({ mode }) => ({
  worker: { format: 'es' },
  base: './',
  esbuild: { jsx: 'automatic' },
  publicDir: false,
  build: { target: 'es2022', outDir: mode === 'web' ? '../dist-web' : 'dist', emptyOutDir: true },
}))
