import assert from 'node:assert/strict';
import { test } from 'node:test';
import { delay, launchBrowser, openExtension, startFixture } from './helpers.mjs';

const finished = (run) => run && !['running', 'dispatching'].includes(run.stage);
const byText = (page, text, selector = 'button') => page.waitForFunction((wanted, query) =>
  [...document.querySelectorAll(query)].find((node) => node.textContent === wanted && !node.disabled), { timeout: 6_000 }, text, selector);
const press = async (page, text, selector) => (await byText(page, text, selector)).asElement().click();

test('offers, reminders, backup, settings and every dashboard page', { timeout: 200_000 }, async (context) => {
  const baseUrl = await startFixture(context, 'lab');
  const browser = await launchBrowser(context);
  const session = await openExtension(context, browser, baseUrl);
  const { page } = session;
  await session.enableSite();
  const stored = () => session.storage('local', 'shortcutsV1');
  const at = (route) => (kind, target, extra = {}) => ({ kind, route, target, ...extra });
  const home = at('/');
  const record = (name, steps, extra = {}) => ({ version: 3, id: name.replaceAll(' ', '-'), origin: baseUrl, startRoute: '/', name, autoName: `Auto ${name}`, steps,
    createdAt: 1, updatedAt: 1, fingerprint: name, sourceId: name, runs: 0, repairs: 0, savedMs: 0, ...extra });
  const LOOK = record('Look up order', [home('text', { role: 'textbox', name: 'Order', id: 'order' }),
    home('click', { role: 'button', name: 'Look up', id: 'look-up' }), home('click', { role: 'button', name: 'Mark as seen' })], { manualMs: 60_000 });
  const PAGES = record('Next and finish', [at('/rows.html')('click', { role: 'button', name: 'Next page', id: 'next' }),
    at('/rows.html')('click', { role: 'button', name: 'Finish up', id: 'finish' })], { startRoute: '/rows.html', manualMs: 30_000 });
  const ELSEWHERE = record('Elsewhere', PAGES.steps, { origin: 'https://other.example.com', startRoute: '/rows.html' });
  await session.seed(LOOK, PAGES, ELSEWHERE);

  await test('an offer appears on the start page, asks its question and runs only on Run', async () => {
    const app = await session.openApp(`shortcuts/${LOOK.id}`);
    await app.waitForSelector('.editor');
    const toggle = async (label) => {
      await app.evaluate((text) => [...document.querySelectorAll('.switch')].find((node) => node.textContent.startsWith(text)).querySelector('input').click(), label);
    };
    await toggle('Offer it when I open');
    await session.waitFor(stored, (items) => items.find(({ id }) => id === LOOK.id).offer === true, 'offer on');
    await toggle('Remember what I type in Order');
    await session.waitFor(stored, (items) => items.find(({ id }) => id === LOOK.id).remember?.text[0] === 0, 'remember on');
    await page.bringToFront();
    await page.goto(`${baseUrl}/`);
    const ui = await session.waitFor(() => session.inPageUi(), (value) => value.visible, 'offer');
    assert.match(ui.text, /Look up order Run it now\?/);
    assert.equal(await page.$eval('#found', (node) => node.textContent), '', 'nothing ran by itself');
    await session.focusInPage('Not now');
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    await page.keyboard.type('B-7');
    await session.clickInPage('Run');
    const run = await session.waitFor(() => session.run(), finished, 'offered run');
    assert.equal(run.stage, 'completed', JSON.stringify(run));
    assert.equal(await page.$eval('#found', (node) => node.textContent), 'Order B-7');
    assert.deepEqual(await session.storage('local', 'answersV1'), { [LOOK.id]: { 0: 'B-7' } }, 'kept because the user ticked it');
    await session.clearRuns();
    await page.goto(`${baseUrl}/`);
    await delay(700);
    assert.notEqual((await session.inPageUi()).visible, true, 'the same page does not nag right after a run');
    await toggle('Remember what I type in Order');
    await session.waitFor(() => session.storage('local', 'answersV1'), (value) => !JSON.stringify(value).includes('B-7'), 'forgotten answer');
    assert.deepEqual(app.errors, []);
    await app.close();
  });

  await test('a reminder schedules an alarm and never runs anything', async () => {
    const app = await session.openApp('shortcuts');
    assert.equal(await app.send({ type: 'UPDATE_SHORTCUT', id: PAGES.id, edit: { reminder: { days: [1, 4], time: '09:30' } } }), true);
    const worker = await session.worker();
    const alarms = () => worker.evaluate(() => chrome.alarms.getAll());
    const [alarm] = await session.waitFor(alarms, (items) => items.length === 1, 'alarm');
    const when = new Date(alarm.scheduledTime);
    assert.ok([1, 4].includes(when.getDay()) && when.getHours() === 9 && when.getMinutes() === 30);
    // Bring the alarm forward and let it fire for real.
    const before = (await stored()).find(({ id }) => id === PAGES.id).runs;
    await worker.evaluate((name) => chrome.alarms.create(name, { when: Date.now() + 200 }), alarm.name);
    const next = await session.waitFor(alarms, (items) => items[0]?.scheduledTime === alarm.scheduledTime, 'rescheduled alarm', 40_000);
    assert.equal(next.length, 1);
    assert.equal((await stored()).find(({ id }) => id === PAGES.id).runs, before);
    assert.equal(await app.send({ type: 'DELETE_SHORTCUT', id: PAGES.id }), true);
    await session.waitFor(alarms, (items) => items.length === 0, 'alarm removed with its shortcut');
    assert.equal(await app.send({ type: 'UNDO_DELETE', id: PAGES.id }), true);
    await session.waitFor(alarms, (items) => items.length === 1, 'alarm back after undo');
    await app.send({ type: 'UPDATE_SHORTCUT', id: PAGES.id, edit: { reminder: null } });
    await session.waitFor(alarms, (items) => items.length === 0, 'reminder off');
    await app.close();
  });

  await test('backup and share codes come back through a preview, without duplicates', async () => {
    const app = await session.openApp('backup');
    const file = await app.send({ type: 'EXPORT' });
    assert.equal(JSON.parse(file).shortcuts.length, 3);
    const code = await app.send({ type: 'SHARE', id: PAGES.id });
    assert.match(code, /^CS1\./);
    await session.seed(LOOK);
    await app.type('textarea', code.slice(0, 40));
    await press(app, 'Look inside');
    await app.waitForSelector('[role="alert"]');
    await app.$eval('textarea', (node) => { node.value = ''; });
    await app.click('textarea', { count: 3 });
    await app.evaluate((value) => document.execCommand('insertText', false, value), code);
    await press(app, 'Look inside');
    await app.waitForSelector('.imports');
    assert.match(await app.$eval('.imports', (node) => node.textContent), /Next and finish.*Click “Next page”.*Click “Finish up”/s);
    assert.equal((await stored()).length, 1, 'a preview saves nothing');
    await press(app, 'Add 1 shortcut');
    const [, added] = await session.waitFor(stored, (items) => items.length === 2, 'imported shortcut');
    assert.deepEqual([added.name, added.runs], ['Next and finish', 0]);
    assert.notEqual(added.id, PAGES.id);
    assert.deepEqual(await app.send({ type: 'IMPORT', text: code, picked: [0] }), { added: 0, duplicates: 1, full: false });
    assert.deepEqual(app.errors, []);
    await app.close();
  });

  await test('settings change learning, theme and sync', async () => {
    const app = await session.openApp('settings');
    await app.select('select', '2');
    await press(app, 'Dark');
    await session.waitFor(() => session.storage('local', 'settingsV1'), (value) => value?.repeats === 2 && value.theme === 'dark', 'settings');
    await app.waitForFunction(() => document.documentElement.style.colorScheme === 'dark');
    assert.equal(await app.send({ type: 'SET_SETTINGS', settings: { sync: true } }).then(({ sync }) => sync), true);
    const remote = () => session.worker().then((worker) => worker.evaluate(() => chrome.storage.sync.get()));
    const copies = await session.waitFor(remote, (value) => Object.keys(value).filter((key) => key.startsWith('s_')).length === 2, 'synced shortcuts', 15_000);
    assert.doesNotMatch(JSON.stringify(copies), /B-7|answers/);
    await app.send({ type: 'SET_SETTINGS', settings: { sync: false, theme: 'system' } });
    assert.equal(await app.send({ type: 'CLEAR_REMOTE' }), true);
    assert.deepEqual(await remote(), {});
    assert.deepEqual(app.errors, []);
    await app.close();

    // Two repeats are now enough, and the badge counts the open suggestion.
    await (await session.worker()).evaluate(() => chrome.storage.session.remove(['captureTraceV1', 'suggestionsV1', 'runsV1']));
    await page.bringToFront();
    await page.goto(`${baseUrl}/`);
    for (let repeat = 0; repeat < 2; repeat += 1) {
      await delay(300);
      await Promise.all([page.waitForNavigation(), page.click('a[href="/rows.html"]')]);
      await delay(300);
      await page.click('#next');
      await page.click('#finish');
      await delay(200);
      await page.goto(`${baseUrl}/`);
    }
    const ui = await session.waitFor(() => session.inPageUi(), (value) => value.visible, 'suggestion after two');
    assert.match(ui.text, /You did this 2 times/);
    const badge = () => session.worker().then((worker) => worker.evaluate(() => chrome.action.getBadgeText({})));
    assert.equal(await badge(), '1');
    await session.clickInPage('Not now');
    await session.waitFor(badge, (value) => value === '', 'cleared badge');
  });

  await test('every dashboard page renders without errors', async () => {
    for (const [route, heading] of [['shortcuts', 'Shortcuts'], ['saved', 'Time saved'], ['lists', 'Run over a list'], ['backup', 'Backup and share'],
      ['settings', 'Settings'], ['pro', 'ClickSaver Pro'], ['welcome', 'Do it 2 times. Then never again.']]) {
      const app = await session.openApp(route);
      assert.equal(await app.$eval('h1', (node) => node.textContent), heading);
      assert.deepEqual(app.errors, [], route);
      assert.ok(await app.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route} does not scroll sideways`);
      await app.close();
    }
  });
});
