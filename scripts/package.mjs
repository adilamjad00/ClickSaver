// Freezes the built extension and the synthetic fixture into versioned release archives.
// Run `npm run build` first. Output goes to release/.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { createZip } from './zip.mjs';

const fromRoot = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true, recursive: true });
  return entries.filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

async function archive(directory, prefix = '') {
  const files = await Promise.all((await listFiles(directory)).map(async (path) => ({
    name: prefix + relative(directory, path).split(sep).join('/'),
    data: await readFile(path),
  })));
  return files;
}

const manifest = JSON.parse(await readFile(fromRoot('dist/manifest.json'), 'utf8'));
const pkg = JSON.parse(await readFile(fromRoot('package.json'), 'utf8'));
if (manifest.version !== pkg.version) {
  throw new Error(`Version mismatch: manifest ${manifest.version}, package.json ${pkg.version}`);
}
const { version } = manifest;
const release = fromRoot('release');
const fixtureOut = join(release, 'fixture-build');
await rm(release, { recursive: true, force: true });
await mkdir(release, { recursive: true });

const extensionFiles = await archive(fromRoot('dist'));
if (!extensionFiles.some((file) => file.name === 'manifest.json')) throw new Error('manifest.json must be at the archive root');
const extensionZip = createZip(extensionFiles);

await build({
  configFile: false,
  root: fromRoot('tests/fixtures/reporting'),
  logLevel: 'warn',
  build: {
    outDir: fixtureOut,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: fromRoot('tests/fixtures/reporting/index.html'),
        reports: fromRoot('tests/fixtures/reporting/reports.html'),
      },
    },
  },
});
const fixtureZip = createZip([
  ...await archive(fixtureOut, 'site/'),
  { name: 'serve-fixture.mjs', data: await readFile(fromRoot('scripts/serve-fixture.mjs')) },
]);
await rm(fixtureOut, { recursive: true, force: true });

const digest = (data) => createHash('sha256').update(data).digest('hex');
const extensionName = `clicksaver-${version}.zip`;
const fixtureName = `clicksaver-fixture-${version}.zip`;
const buildId = `${version}+${digest(extensionZip).slice(0, 12)}`;
await writeFile(join(release, extensionName), extensionZip);
await writeFile(join(release, fixtureName), fixtureZip);
const info = {
  name: manifest.name,
  version,
  buildId,
  files: {
    [extensionName]: { sha256: digest(extensionZip), bytes: extensionZip.length },
    [fixtureName]: { sha256: digest(fixtureZip), bytes: fixtureZip.length },
  },
  node: process.version,
};
await writeFile(join(release, 'RELEASE.json'), `${JSON.stringify(info, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(info, null, 2)}\n`);
