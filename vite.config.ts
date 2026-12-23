import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'chrome127',
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        popup: fileURLToPath(new URL('./popup.html', import.meta.url)),
        app: fileURLToPath(new URL('./app.html', import.meta.url)),
        background: fileURLToPath(new URL('./src/background/index.ts', import.meta.url)),
      },
      output: {
        entryFileNames: (chunk) => chunk.name === 'background'
          ? 'background.js'
          : 'assets/[name]-[hash].js',
      },
    },
  },
});
