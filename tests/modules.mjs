import { fileURLToPath } from 'node:url';
import { after, before } from 'node:test';
import { createServer } from 'vite';

/** Loads TypeScript modules from src for unit tests. The returned object fills in before the first test. */
export function modules(...names) {
  const loaded = {};
  let server;
  before(async () => {
    server = await createServer({ configFile: false, root: fileURLToPath(new URL('..', import.meta.url)),
      server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
    for (const name of names) loaded[name.split('/').at(-1).replace('-', '')] = await server.ssrLoadModule(`/src/${name}.ts`);
  });
  after(() => server?.close());
  return loaded;
}
