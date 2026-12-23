import assert from 'node:assert/strict';
import { test } from 'node:test';
import { delay, launchBrowser, openExtension, performChore, startFixture } from './helpers.mjs';

test('after an extension update, sites stay on and open tabs keep learning without a reload', { timeout: 60_000 }, async (context) => {
  const baseUrl = await startFixture(context);
  const browser = await launchBrowser(context);
  const session = await openExtension(context, browser, baseUrl);
  const { page } = session;
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  // Chrome disables an unpacked extension that reloads while Developer mode is off.
  const settings = await browser.newPage();
  await settings.goto('chrome://extensions/');
  await settings.evaluate(() => new Promise((resolve) => {
    chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }, resolve);
  }));
  await settings.close();
  await session.enableSite();

  // Reloading an unpacked extension takes the same path as an update: a new worker, and old page scripts cut off.
  await (await session.worker()).evaluate(() => { setTimeout(() => chrome.runtime.reload(), 50); });
  await delay(2_500);
  // DevTools keeps the old worker's handle, so read state through an extension page.
  const app = await session.openApp('settings');
  const read = (key) => app.evaluate(async (name) => (await chrome.storage.session.get(name))[name], key);
  assert.equal(await app.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length), 1);
  await page.bringToFront();
  await session.waitFor(() => read('captureTraceV1'), (trace) => trace?.some(({ kind }) => kind === 'navigation'), 'open tab reconnected');

  // The first action happens on the document that was open during the update.
  for (let repeat = 0; repeat < 3; repeat += 1) await performChore(page);
  const ui = await session.waitFor(() => session.inPageUi(), (value) => value.visible, 'suggestion after the update');
  assert.match(ui.text, /You did this 3 times/);
  const [suggestion] = await read('suggestionsV1');
  assert.equal(suggestion.steps.length, 5, 'actions are recorded once, not by the old and the new script');
  assert.deepEqual(errors, [], 'the old page script goes quiet');
});
