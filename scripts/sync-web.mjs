// Copies the packaged extension into the website so the download button always serves the release build.
// Run `npm run package` first. Writes web/public/downloads/, web/public/version.json,
// web/src/release.json and web/src/billing.json.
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
// The extension's "Check for updates" button reads this file.
await writeFile(join(root, 'web', 'public', 'version.json'), `${JSON.stringify({ version: info.version })}\n`);
await copyFile(join(root, 'billing.config.json'), join(root, 'web', 'src', 'billing.json'));
console.log(`web: serving ${file} (${info.buildId})`);
