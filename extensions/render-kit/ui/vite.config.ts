import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import { createAuthHandler } from '../src/auth-server.ts'
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'CARLO_')
  const handler = createAuthHandler({
    email: env.CARLO_LOGIN_EMAIL,
    salt: env.CARLO_PASSWORD_SALT,
    hash: env.CARLO_PASSWORD_HASH,
  })
  return {
    plugins:
      mode === 'web'
        ? [
            {
              name: 'carlo-local-login',
              configureServer(server) {
                server.middlewares.use('/api/auth', (req, res) => {
                  void handler(req, res)
                })
              },
              configurePreviewServer(server) {
                server.middlewares.use('/api/auth', (req, res) => {
                  void handler(req, res)
                })
              },
            },
          ]
        : [],
    worker: { format: 'es' },
    base: './',
    esbuild: { jsx: 'automatic' },
    publicDir: false,
    build: {
      target: 'es2022',
      outDir: ['web', 'hosted'].includes(mode) ? '../dist-web' : 'dist',
      emptyOutDir: true,
    },
  }
})
