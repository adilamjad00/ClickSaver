import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    target: 'chrome127',
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('./src/content/index.ts', import.meta.url)),
      name: 'ClickSaverCapture',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
  },
});
