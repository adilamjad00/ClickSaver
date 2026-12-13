import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { delay, launchBrowser, openExtension, performChore, startFixture } from './helpers.mjs';

test('three repeats become a saved shortcut that runs, survives restart and deletes', { timeout: 180_000 }, async (context) => {
  const baseUrl = await startFixture(context);
  const profile = await mkdtemp(join(tmpdir(), 'clicksaver-loop-'));
  let browser = await launchBrowser(context, { userDataDir: profile });
  let session = await openExtension(context, browser, baseUrl);
  let { page } = session;
  await session.enableSite();
  const suggestions = () => session.storage('session', 'suggestionsV1');

  await test('CS-02 two repeats produce no suggestion and the third produces one', async () => {
    await performChore(page);
    await performChore(page);
    await delay(500);
    assert.equal((await suggestions())?.length ?? 0, 0);
    assert.equal((await session.inPageUi()).visible ?? false, false);

    await performChore(page);
    const [suggestion] = await session.waitFor(suggestions, (items) => items?.length === 1, 'one suggestion');
    assert.equal(suggestion.status, 'pending');
    assert.equal(suggestion.name, 'Reports: Last 7 days, Support');
    const ui = await session.waitFor(() => session.inPageUi(), (value) => value.visible, 'in-page prompt');
    assert.match(ui.text, /You did this 3 times/);
    assert.match(ui.text, /5 steps on 127\.0\.0\.1/);
    assert.match(ui.text, /Set Date range to “Last 7 days”/);
    assert.doesNotMatch(ui.text, /Return to workspace/);
    assert.notEqual(await page.evaluate(() => document.activeElement?.localName), 'clicksaver-ui',
      'the prompt does not take focus from the page');
  });

  await test('CS-03 Save stores one durable shortcut even when repeated', async () => {
    await session.clickInPage('Save shortcut');
    await session.waitFor(() => session.inPageUi(), (value) => /One click from now on/.test(value.text), 'saved confirmation');
    const [suggestion] = await suggestions();
    const popup = await session.openPopup();
    const again = await popup.evaluate((id) => chrome.runtime.sendMessage({ type: 'SAVE_CANDIDATE', id }), suggestion.id);
    assert.equal(again, true);
    const stored = await session.storage('local', 'shortcutsV1');
    assert.equal(stored.length, 1);
    assert.equal(stored[0].steps.length, 5);
    assert.doesNotMatch(JSON.stringify(stored), /canary|token|password/);
    await popup.waitForFunction(() => document.body.textContent.includes('Reports: Last 7 days, Support'), { timeout: 5_000 });
    assert.equal(await popup.evaluate(() => document.body.textContent.includes('Save this as a shortcut?')), false);
    await popup.close();
    // A fourth manual repeat cannot create a second suggestion for a saved workflow.
    await performChore(page);
    await delay(300);
    assert.equal((await suggestions()).length, 1);
  });

  await test('CS-04 Run replays the saved steps without feeding detection', async () => {
    const traceBefore = await session.storage('session', 'captureTraceV1');
    const actionsBefore = traceBefore.filter(({ kind }) => kind === 'click' || kind === 'input').length;
    const popup = await session.openPopup();
    await popup.waitForFunction(() => [...document.querySelectorAll('button')].some((node) => node.textContent === 'Run'),
      { timeout: 5_000 });
    const started = Date.now();
    await popup.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent === 'Run').click());
    await popup.close();
    const run = await session.waitFor(() => session.run(), (value) => value?.stage === 'completed', 'completed run');
    context.diagnostic(`fixture replay: 5 steps completed in about ${Date.now() - started} ms including 100 ms status polling`);
    assert.equal(run.completed, 5);
    assert.equal(await page.$eval('#summary', (node) => node.textContent), '1 matching report');
    const traceAfter = await session.storage('session', 'captureTraceV1');
    assert.equal(traceAfter.filter(({ kind }) => kind === 'click' || kind === 'input').length, actionsBefore,
      'replayed actions are not recorded as user activity');
    await session.clickInPage('Done');
    await session.waitFor(() => session.run(), (value) => value === undefined, 'closed run status');
  });

  await test('CS-03 Escape dismisses a new suggestion, restores focus and saves nothing', async () => {
    // The run ended on Reports; return to the workspace to start fresh repeats.
    await Promise.all([page.waitForNavigation(), page.click('#return-to-workspace')]);
    // A different workflow shape: the date range is left alone. A saved shape is not offered again.
    for (let repeat = 0; repeat < 3; repeat += 1) await performChore(page, { queuePresses: 2, range: false });
    const items = await session.waitFor(suggestions, (list) => list?.length === 2, 'second suggestion');
    assert.equal(items[1].name, 'Reports: Operations');
    await session.waitFor(() => session.inPageUi(), (value) => value.visible && /Operations/.test(value.text), 'prompt');
    await page.focus('#open-reports');
    await session.focusInPage('Save shortcut');
    await page.keyboard.press('Escape');
    await session.waitFor(() => session.inPageUi(), (value) => !value.visible, 'dismissed prompt');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'open-reports');
    assert.equal((await suggestions())[1].status, 'dismissed');
    assert.equal((await session.storage('local', 'shortcutsV1')).length, 1);
    await performChore(page, { queuePresses: 2, range: false });
    await delay(300);
    assert.notEqual((await session.inPageUi()).visible, true, 'a dismissed workflow is not offered again this session');
    assert.equal((await suggestions()).length, 2);
  });

  await test('CS-03 and CS-06 the shortcut survives a browser restart and deletion persists', async () => {
    await browser.close();
    browser = await launchBrowser(context, { userDataDir: profile });
    // The relaunched test browser needs the same unpacked build loaded again; its ID is path-derived.
    session = await openExtension(context, browser, baseUrl);
    ({ page } = session);
    assert.equal((await session.storage('session', 'captureTraceV1'))?.length ?? 0, 0, 'session data cleared');
    const popup = await session.openPopup();
    await popup.waitForFunction(() => document.body.textContent.includes('Reports: Last 7 days, Support'), { timeout: 5_000 });
    const click = (label) => popup.evaluate((text) =>
      [...document.querySelectorAll('button')].find((node) => node.textContent === text).click(), label);
    await click('Delete');
    await popup.waitForFunction(() => document.body.textContent.includes('Confirm delete'), { timeout: 2_000 });
    await click('Confirm delete');
    await popup.waitForFunction(() => document.body.textContent.includes('None yet'), { timeout: 5_000 });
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
});
