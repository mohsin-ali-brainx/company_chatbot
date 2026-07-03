import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// Builds the embeddable widget as a standalone bundle with STABLE filenames
// (widget.js / widget.css) so the NestJS /embed shell can reference them by a
// fixed path. base ensures font url()s resolve under /widget-assets/.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  base: '/widget-assets/',
  build: {
    outDir: 'widget-dist',
    emptyOutDir: true,
    rollupOptions: {
      input: fileURLToPath(new URL('./src/widget-entry.tsx', import.meta.url)),
      output: {
        entryFileNames: 'widget.js',
        chunkFileNames: 'widget-[name].js',
        assetFileNames: (asset) => {
          if (asset.name && asset.name.endsWith('.css')) return 'widget.css';
          // Fonts etc. keep hashed names to avoid collisions.
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
});