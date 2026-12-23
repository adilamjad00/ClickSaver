import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root));

test('the website serves exactly the packaged release build', async () => {
  const release = JSON.parse(await read('release/RELEASE.json'));
  const site = JSON.parse(await read('web/src/release.json'));
  assert.equal(site.version, release.version);
  assert.equal(site.buildId, release.buildId);
  assert.deepEqual(await readdir(new URL('web/public/downloads/', root)), [site.file], 'only the current ZIP is served');
  const zip = await read(`web/public/downloads/${site.file}`);
  const sha256 = createHash('sha256').update(zip).digest('hex');
  assert.equal(sha256, release.files[site.file].sha256);
  assert.equal(sha256, site.sha256);
  assert.equal(zip.length, site.bytes);
});

test('the website states no claim the extension does not back', async () => {
  const html = String(await read('web/index.html'));
  const manifest = JSON.parse(await read('public/manifest.json'));
  const keys = manifest.commands._execute_action.suggested_key.default.split('+').map((key) => `<kbd>${key}</kbd>`);
  assert.ok(html.includes(keys.join('<span>+</span>')), 'the page shows the real shortcut key');
  assert.doesNotMatch(html, /<form|https?:\/\/(?!openapi)[^"' ]*(analytics|gtag|segment|hotjar)/i, 'no tracking or data collection');
  const billing = JSON.parse(await read('billing.config.json'));
  assert.deepEqual(JSON.parse(await read('web/src/billing.json')), billing, 'site and extension share one billing config');
  // The page as written sells nothing. A checkout link is added only from the billing config.
  assert.match(html, /Open to everyone during early access/);
  assert.doesNotMatch(html, /href="https?:[^"]*(checkout|polar\.sh)/i);
  assert.doesNotMatch(html, /[A-Z]+_CLAIM|TODO|lorem ipsum/i, 'no placeholders');
});
