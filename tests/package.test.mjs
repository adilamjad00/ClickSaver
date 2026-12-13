import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { readZip } from '../scripts/zip.mjs';
import { fromRoot, launchBrowser, openExtension, performChore } from './helpers.mjs';

async function extract(archive, target) {
  for (const { name, data } of readZip(await readFile(archive))) {
    const path = join(target, ...name.split('/'));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }
}

test('the frozen archives install and complete the loop in a clean profile', { timeout: 120_000 }, async (context) => {
  const info = JSON.parse(await readFile(fromRoot('../release/RELEASE.json'), 'utf8'));
  const workspace = await mkdtemp(join(tmpdir(), 'clicksaver-release-'));
  const extensionDir = join(workspace, 'extension');
  const fixtureDir = join(workspace, 'fixture');
  for (const [name, { sha256 }] of Object.entries(info.files)) {
    const bytes = await readFile(fromRoot(`../release/${name}`));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, `${name} matches RELEASE.json`);
  }
  await extract(fromRoot(`../release/clicksaver-${info.version}.zip`), extensionDir);
  await extract(fromRoot(`../release/clicksaver-fixture-${info.version}.zip`), fixtureDir);
  const manifest = JSON.parse(await readFile(join(extensionDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, info.version);
  assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*']);
  assert.deepEqual(manifest.host_permissions ?? [], [], 'no site access until the user enables a site');
  for (const size of [16, 32, 48, 128]) await readFile(join(extensionDir, `icons/icon-${size}.png`));

  // The reviewer fixture server ships in the archive and needs only Node.
  const server = spawn(process.execPath, [join(fixtureDir, 'serve-fixture.mjs'), '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
  context.after(() => server.kill());
  const baseUrl = await new Promise((resolve, reject) => {
    server.stdout.on('data', (chunk) => {
      const match = /http:\/\/127\.0\.0\.1:(\d+)\//.exec(String(chunk));
      if (match) resolve(`http://127.0.0.1:${match[1]}`);
    });
    server.once('exit', () => reject(new Error('Fixture server exited')));
  });
  const traversal = await fetch(`${baseUrl}/..%2f..%2fpackage.json`);
  assert.equal(traversal.status, 404);

  const browser = await launchBrowser(context);
  const session = await openExtension(context, browser, baseUrl, extensionDir);
  const popup = await session.openPopup();
  assert.equal(await popup.$eval('[role="status"]', (node) => node.textContent), `Extension ready · v${info.version}`);
  await popup.close();
  await session.enableSite();
  for (let repeat = 0; repeat < 3; repeat += 1) await performChore(session.page);
  await session.waitFor(() => session.inPageUi(), (ui) => /You did this 3 times/.test(ui.text), 'suggestion');
  await session.clickInPage('Save shortcut');
  await session.waitFor(() => session.storage('local', 'shortcutsV1'), (items) => items?.length === 1, 'saved shortcut');
  const runPopup = await session.openPopup();
  await runPopup.waitForFunction(() => [...document.querySelectorAll('button')].some((node) => node.textContent === 'Run'),
    { timeout: 5_000 });
  await runPopup.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent === 'Run').click());
  await runPopup.close();
  const run = await session.waitFor(() => session.run(), (value) => value?.stage === 'completed', 'completed run');
  assert.equal(run.completed, 5);
  assert.equal(await session.page.$eval('#summary', (node) => node.textContent), '1 matching report');
  context.diagnostic(`${info.buildId} on ${await browser.version()}`);
});
