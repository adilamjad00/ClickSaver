import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const PAGES = ['', 'privacy/', 'terms/', 'changelog/', 'support/', 'recipes/', 'practice/', 'practice/reports/', 'practice/orders/', 'practice/invoices/'];

/** Every page shares one navigation bar and footer from src/partials. */
const partials = {
  name: 'site-partials',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/<!-- site:(nav|footer) -->/g, (_, name) => readFileSync(file(`./src/partials/${name}.html`), 'utf8').trim()),
  },
};

export default defineConfig({
  appType: 'mpa',
  plugins: [partials],
  build: { rollupOptions: { input: Object.fromEntries(PAGES.map((page) => [page.replaceAll('/', '-') || 'home', file(`./${page}index.html`)])) } },
});
