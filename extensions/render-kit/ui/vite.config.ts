import { defineConfig } from 'vite'
export default defineConfig(({ mode }) => ({
  base: './',
  esbuild: { jsx: 'automatic' },
  publicDir: false,
  build: { target: 'es2022', outDir: mode === 'web' ? '../dist-web' : 'dist', emptyOutDir: true },
}))
