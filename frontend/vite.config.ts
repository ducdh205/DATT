/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Dev server proxies the same paths nginx serves in production: /api → backend, /ai → ai-service,
// /uploads → backend (uploaded room photos).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', rewrite: (p) => p.replace(/^\/api/, '/api/v1') },
      '/ai': { target: 'http://localhost:8000', rewrite: (p) => p.replace(/^\/ai/, '') },
      '/uploads': { target: 'http://localhost:4000' },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
