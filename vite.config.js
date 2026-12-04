import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { createAuthHandler } from './server/auth.js'

export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  const authHandler = createAuthHandler()

  return {
    plugins: [
      react(),
      {
        name: 'owner-auth-api',
        configureServer(server) {
          server.middlewares.use(authHandler)
        },
        configurePreviewServer(server) {
          server.middlewares.use(authHandler)
        },
      },
    ],
  }
})
