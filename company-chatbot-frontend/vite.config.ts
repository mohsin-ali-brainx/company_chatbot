import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        // Split large, rarely-changing vendor code from app code so route-level
        // lazy chunks (see App.tsx) aren't dragged into one ~495KB bundle.
        manualChunks(id: string) {
          if (id.includes('node_modules')) {
            if (/react-router-dom|\/react\/|\/react-dom\//.test(id)) return 'vendor-react';
            if (/@reduxjs\/toolkit|react-redux/.test(id)) return 'vendor-redux';
            if (id.includes('socket.io-client')) return 'vendor-socket';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Node >=22's experimental global `localStorage` shadows jsdom's
    // window.localStorage, breaking any code/tests that read it as a bare
    // global. Disable Node's implementation in the test workers so jsdom's
    // wins (matches real browser behavior being tested).
    execArgv: ['--no-experimental-webstorage'],
  },
})