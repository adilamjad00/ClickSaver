import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { launchBrowser, openExtension, performChore, startFixture } from './helpers.mjs';

// These restarts are real shutdowns, which can take Chrome half a minute each.
test('CS-03 and CS-06 the shortcut survives a browser restart and deletion persists', { timeout: 240_000 }, async (context) => {
  const baseUrl = await startFixture(context);
  const profile = await mkdtemp(join(tmpdir(), 'clicksaver-restart-'));
  let browser = await launchBrowser(context, { userDataDir: profile });
  let session = await openExtension(context, browser, baseUrl);
  await session.enableSite();
  for (let repeat = 0; repeat < 3; repeat += 1) await performChore(session.page);
  await session.clickInPage('Save shortcut');
  await session.waitFor(() => session.storage('local', 'shortcutsV1'), (items) => items?.length === 1, 'saved shortcut');
  const saver = await session.openPopup();
  await saver.waitForSelector('li.shortcut button.run');
  await saver.click('li.shortcut button.run');
  await session.waitFor(() => session.run(), (run) => run?.stage === 'completed', 'completed run');

  await browser.close();
  browser = await launchBrowser(context, { userDataDir: profile });
  // The relaunched test browser needs the same unpacked build loaded again; its ID is path-derived.
  session = await openExtension(context, browser, baseUrl);
    assert.equal((await session.storage('session', 'captureTraceV1'))?.length ?? 0, 0, 'session data cleared');
  const popup = await session.openPopup();
  await popup.waitForFunction(() => document.body.textContent.includes('Reports: Last 7 days, Support'), { timeout: 5_000 });
  const click = (label) => popup.evaluate((text) =>
    [...document.querySelectorAll('button')].find((node) => node.textContent === text).click(), label);
  const empty = () => popup.waitForFunction(() => document.body.textContent.includes('None yet'), { timeout: 5_000 });
  await click('Delete');
  await empty();
  assert.deepEqual(await session.storage('local', 'shortcutsV1'), [], 'nothing deleted stays on disk while Undo is offered');
  await click('Undo');
  await popup.waitForFunction(() => [...document.querySelectorAll('li.shortcut')].length === 1, { timeout: 5_000 });
  const [restored] = await session.storage('local', 'shortcutsV1');
  assert.equal(restored.name, 'Reports: Last 7 days, Support');
  assert.equal(restored.runs, 1, 'the run count comes back with it');
  await click('Delete');
  await empty();
  await popup.close();
  assert.deepEqual(await session.storage('local', 'shortcutsV1'), []);

  await browser.close();
  browser = await launchBrowser(context, { userDataDir: profile });
  session = await openExtension(context, browser, baseUrl);
  assert.deepEqual(await session.storage('local', 'shortcutsV1'), []);
  const reopened = await session.openPopup();
  await reopened.waitForFunction(() => document.body.textContent.includes('None yet'), { timeout: 5_000 });
  await reopened.close();
});
