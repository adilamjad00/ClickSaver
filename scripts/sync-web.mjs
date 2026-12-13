// Copies the packaged extension into the website so the download button always serves the release build.
// Run `npm run package` first. Writes web/public/downloads/ and web/src/release.json.
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const info = JSON.parse(await readFile(join(root, 'release', 'RELEASE.json'), 'utf8'));
const file = `clicksaver-${info.version}.zip`;
const entry = info.files?.[file];
if (!entry) throw new Error(`release/RELEASE.json has no ${file}; run npm run package`);

const downloads = join(root, 'web', 'public', 'downloads');
await mkdir(downloads, { recursive: true });
// Only the current build is served; older ZIPs would otherwise linger on the site.
for (const name of await readdir(downloads)) {
  if (name.endsWith('.zip') && name !== file) await rm(join(downloads, name));
}
await copyFile(join(root, 'release', file), join(downloads, file));
const site = { version: info.version, buildId: info.buildId, file, bytes: entry.bytes, sha256: entry.sha256 };
await writeFile(join(root, 'web', 'src', 'release.json'), `${JSON.stringify(site, null, 2)}\n`);
console.log(`web: serving ${file} (${info.buildId})`);
