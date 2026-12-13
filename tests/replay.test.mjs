import assert from 'node:assert/strict';
import { test } from 'node:test';
import { delay, launchBrowser, openExtension, startFixture } from './helpers.mjs';

// Version 1 records, as 0.2.0 stored them. Loading them also checks the migration.
const STEPS = [
  { kind: 'click', route: '/', target: 'open-reports' },
  { kind: 'navigation', route: '/reports.html' },
  { kind: 'input', route: '/reports.html', target: 'date-range', value: '7' },
  { kind: 'input', route: '/reports.html', target: 'queue', value: 'support' },
  { kind: 'click', route: '/reports.html', target: 'apply-filters' },
];

test('replay waits, stops safely and never repeats an uncertain action', { timeout: 180_000 }, async (context) => {
  const baseUrl = await startFixture(context);
  const browser = await launchBrowser(context);
  const session = await openExtension(context, browser, baseUrl);
  const { page } = session;
  await session.enableSite();

  // A synthetic saved shortcut isolates replay from detection.
  const shortcut = {
    version: 1, id: 'seeded-shortcut', origin: baseUrl, startRoute: '/', name: 'Reports: Last 7 days, Support',
    steps: STEPS, createdAt: Date.now(), fingerprint: 'seeded', sourceId: 'seeded',
  };
  await (await session.worker()).evaluate((item) => chrome.storage.local.set({
    shortcutsV1: [item, { version: 99, id: 'future-record' }],
  }), shortcut);

  async function runFromPopup() {
    const popup = await session.openPopup();
    await popup.waitForFunction(() => [...document.querySelectorAll('button')].some((node) => node.textContent === 'Run'),
      { timeout: 5_000 });
    const unreadable = await popup.$eval('main', (main) => main.textContent.includes('1 saved shortcut(s) use a format'));
    await popup.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent === 'Run').click());
    return { popup, unreadable };
  }
  const applyCount = () => page.evaluate(() => Number(document.body?.dataset.applyCount ?? 0));
  const finished = (run) => run && !['running', 'dispatching'].includes(run.stage);
  async function reset(mode) {
    await page.goto(`${baseUrl}/`);
    await page.evaluate((value) => {
      if (value) sessionStorage.setItem('clicksaver-fixture-mode', value);
      else sessionStorage.removeItem('clicksaver-fixture-mode');
    }, mode);
    const worker = await session.worker();
    await worker.evaluate(() => chrome.storage.session.remove('runsV1'));
    await session.waitFor(() => page.evaluate(() => !!document.querySelector('#open-reports')), Boolean, 'fixture start');
  }

  await test('CS-04 wrong start page is rejected with a route to the start', async () => {
    await page.goto(`${baseUrl}/reports.html`);
    const popup = await session.openPopup();
    await popup.waitForFunction(() => document.body.textContent.includes('Open Home to run this shortcut'),
      { timeout: 5_000 });
    const result = await popup.evaluate((tabMessage) => chrome.runtime.sendMessage(tabMessage), {
      type: 'RUN_SHORTCUT', tabId: (await (await session.worker()).evaluate(async (url) =>
        (await chrome.tabs.query({ url: `${url}/*` }))[0].id, baseUrl)), shortcutId: shortcut.id,
    });
    assert.deepEqual(result, { ok: false, reason: 'wrong-start' });
    await Promise.all([
      page.waitForNavigation(),
      popup.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent === 'Go to start page').click()),
    ]);
    assert.equal(new URL(page.url()).pathname, '/');
  });

  await test('CS-04 delayed target succeeds once, in order, and a second Run is rejected', async () => {
    await reset('delayed:1500');
    const { popup, unreadable } = await runFromPopup();
    assert.equal(unreadable, true, 'unknown record versions are reported, not dropped');
    const tabId = await (await session.worker()).evaluate(async (url) =>
      (await chrome.tabs.query({ url: `${url}/*` }))[0].id, baseUrl);
    const second = await popup.evaluate((message) => chrome.runtime.sendMessage(message),
      { type: 'RUN_SHORTCUT', tabId, shortcutId: shortcut.id });
    assert.deepEqual(second, { ok: false, reason: 'busy' });
    await popup.close();
    const run = await session.waitFor(() => session.run(), finished, 'delayed run to finish', 12_000);
    assert.equal(run.stage, 'completed', JSON.stringify(run));
    assert.equal(run.completed, STEPS.length);
    assert.equal(await page.$eval('#summary', (node) => node.textContent), '1 matching report');
    assert.equal(await page.$eval('#date-range', (node) => node.value), '7');
    assert.equal(await page.$eval('#queue', (node) => node.value), 'support');
    assert.equal(await applyCount(), 1);
    const ui = await session.inPageUi();
    assert.match(ui.text, /Shortcut finished/);
    const stored = await session.storage('local', 'shortcutsV1');
    assert.equal(stored.length, 2, 'the unreadable record is preserved');
  });

  await test('CS-05 missing, ambiguous and disabled targets stop without dispatch', async () => {
    for (const [mode, reason, highlighted] of [['missing', 'missing', false], ['duplicate', 'ambiguous', false],
      ['disabled', 'disabled', true]]) {
      await reset(mode);
      const { popup } = await runFromPopup();
      await popup.close();
      const run = await session.waitFor(() => session.run(), finished, `${mode} run to stop`, 12_000);
      assert.equal(run.stage, 'stopped', mode);
      assert.equal(run.reason, reason, mode);
      assert.equal(run.completed, 4, mode);
      assert.equal(run.step, 'Click “Apply filters”', mode);
      assert.equal(await applyCount(), 0, `${mode} dispatched nothing`);
      const ui = await session.inPageUi();
      assert.match(ui.text, /Shortcut stopped/, mode);
      assert.match(ui.text, /Waiting on: Click “Apply filters”/, mode);
      assert.equal(ui.highlighted, highlighted, `${mode} highlight`);
      assert.equal(ui.buttons.some((button) => button.text === 'Fix this step'), reason !== 'disabled', `${mode} repair offer`);
    }
  });

  await test('CS-05 cancel mid-wait stops future actions', async () => {
    await reset('delayed:4000');
    await (await runFromPopup()).popup.close();
    await session.waitFor(() => session.run(), (run) => run?.stage === 'dispatching' && run.completed === 4,
      'dispatch of the delayed step');
    // The popup closes independently of a run; reopen it to cancel.
    const popup = await session.openPopup();
    await popup.waitForFunction(() => [...document.querySelectorAll('button')].some((node) => node.textContent === 'Cancel run'),
      { timeout: 5_000 });
    await popup.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent === 'Cancel run').click());
    const run = await session.waitFor(() => session.run(), finished, 'canceled run');
    assert.equal(run.stage, 'canceled');
    await popup.close();
    await delay(4_500);
    assert.equal(await applyCount(), 0, 'the delayed button appeared but was not clicked after cancel');
  });

  await test('CS-05 worker interruption during dispatch reports uncertainty without a repeat', async () => {
    await reset('delayed:4000');
    const { popup } = await runFromPopup();
    await popup.close();
    await session.waitFor(() => session.run(), (run) => run?.stage === 'dispatching' && run.completed === 4,
      'dispatch of the delayed step');
    await (await session.worker()).close();
    // Any extension event restarts the worker; recovery runs at startup.
    const reopened = await session.openPopup();
    const run = await session.waitFor(() => session.run(), finished, 'interrupted run');
    assert.equal(run.stage, 'interrupted');
    assert.equal(run.reason, 'restarted');
    await reopened.waitForFunction(() => document.body.textContent.includes('may have already happened'), { timeout: 5_000 });
    await reopened.close();
    await delay(4_500);
    assert.equal(await applyCount(), 0, 'the closed step port prevented a late click');
    assert.equal((await session.run()).stage, 'interrupted', 'nothing resumed automatically');
  });

  await test('CS-05 a repeated action ID is refused by the page', async () => {
    await page.goto(`${baseUrl}/reports.html`);
    await page.evaluate(() => sessionStorage.removeItem('clicksaver-fixture-mode'));
    await page.reload();
    await session.waitFor(() => session.storage('session', 'captureTraceV1'),
      (trace) => trace?.at(-1)?.route === '/reports.html', 'reports checkpoint');
    const worker = await session.worker();
    const replies = await worker.evaluate(async (url) => {
      const [tab] = await chrome.tabs.query({ url: `${url}/*` });
      const step = { kind: 'click', route: '/reports.html', target: { role: 'button', name: 'Apply filters', id: 'apply-filters' } };
      const port = chrome.tabs.connect(tab.id, { frameId: 0, name: 'clicksaver-step' });
      const received = [];
      port.onMessage.addListener((message) => received.push(message));
      port.postMessage({ actionId: 'same-action', step, timeout: 1000 });
      port.postMessage({ actionId: 'same-action', step, timeout: 1000 });
      await new Promise((resolve) => setTimeout(resolve, 500));
      port.disconnect();
      return received.map(({ status, reason }) => reason ?? status);
    }, baseUrl);
    assert.deepEqual(replies.sort(), ['done', 'uncertain']);
    assert.equal(await applyCount(), 1);
  });

  const SEARCH = { role: 'textbox', name: 'Search reports', id: 'report-search' };
  const QUEUE = { role: 'select', name: 'Queue', id: 'queue' };
  const tabId = async () => (await session.worker()).evaluate(async (url) =>
    (await chrome.tabs.query({ url: `${url}/*` }))[0].id, baseUrl);
  async function seed(item) {
    const worker = await session.worker();
    await worker.evaluate((record) => chrome.storage.local.get('shortcutsV1')
      .then(({ shortcutsV1 }) => chrome.storage.local.set({ shortcutsV1: [...shortcutsV1, record] })), item);
  }
  const v2 = (id, startRoute, steps) => ({ version: 2, id, origin: baseUrl, startRoute, name: id, steps,
    createdAt: Date.now(), fingerprint: id, sourceId: id });

  await test('Smart variables: a choice and typed text are asked for each run and never stored', async () => {
    await seed(v2('Ask queue and search', '/reports.html', [
      { kind: 'select', route: '/reports.html', target: QUEUE, value: 'support', label: 'Support',
        options: [{ value: 'support', label: 'Support' }, { value: 'operations', label: 'Operations' }] },
      { kind: 'text', route: '/reports.html', target: SEARCH },
      { kind: 'click', route: '/reports.html', target: { role: 'button', name: 'Apply filters', id: 'apply-filters' } },
    ]));
    await page.goto(`${baseUrl}/reports.html`);
    await (await session.worker()).evaluate(() => chrome.storage.session.remove('runsV1'));
    const popup = await session.openPopup();
    const rejected = await popup.evaluate((message) => chrome.runtime.sendMessage(message),
      { type: 'RUN_SHORTCUT', tabId: await tabId(), shortcutId: 'Ask queue and search', values: { 0: 'everyone', 1: 'x' } });
    assert.deepEqual(rejected, { ok: false, reason: 'values' }, 'a choice outside the remembered options is refused');
    await popup.waitForFunction(() => [...document.querySelectorAll('button')].some((node) => node.textContent === 'Operations'),
      { timeout: 5_000 });
    await popup.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent === 'Operations').click());
    await popup.type('input[type="text"]', 'fulfillment');
    await popup.evaluate(() => [...document.querySelectorAll('li.shortcut')].find((node) => node.textContent.includes('Ask queue'))
      .querySelector('button.run').click());
    const run = await session.waitFor(() => session.run(), finished, 'variable run');
    assert.equal(run.stage, 'completed', JSON.stringify(run));
    await popup.close();
    assert.equal(await page.$eval('#queue', (node) => node.value), 'operations');
    assert.equal(await page.$eval('#summary', (node) => node.textContent), '1 matching report');
    const storage = await (await session.worker()).evaluate(async () => JSON.stringify([
      await chrome.storage.local.get(), await chrome.storage.session.get()]));
    assert.doesNotMatch(storage, /fulfillment/, 'typed answers are not stored');
  });

  await test('One-click repair: point at the renamed control and the run continues once', async () => {
    await reset('renamed');
    await (await runFromPopup()).popup.close();
    const stopped = await session.waitFor(() => session.run(), finished, 'stopped run');
    assert.equal(stopped.reason, 'missing');
    assert.deepEqual(stopped.pick, ['button', 'link', 'tab', 'menuitem', 'option', 'treeitem']);
    await session.clickInPage('Fix this step');
    const box = await page.$eval('#run-report', (node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    await page.mouse.move(box.x, box.y);
    await page.mouse.click(box.x, box.y);
    assert.equal(await applyCount(), 0, 'the pointing click does not press the button');
    await session.waitFor(() => session.run(), (run) => run?.resumable === true, 'resumable run');
    await session.clickInPage('Continue run');
    const run = await session.waitFor(() => session.run(), (value) => value?.stage === 'completed', 'resumed run');
    assert.equal(run.completed, STEPS.length);
    assert.equal(await applyCount(), 1);
    const saved = (await session.storage('local', 'shortcutsV1')).find((item) => item.id === shortcut.id);
    assert.equal(saved.steps[4].target.name, 'Run report');
    assert.equal(saved.repairs, 1);
  });

  await test('Risky steps are handed back: Send is highlighted, never clicked', async () => {
    await seed(v2('Send the report', '/reports.html', [
      { kind: 'select', route: '/reports.html', target: QUEUE, value: 'support', label: 'Support' },
      { kind: 'click', route: '/reports.html', target: { role: 'button', name: 'Apply filters', id: 'apply-filters' } },
      { kind: 'click', route: '/reports.html', target: { role: 'button', name: 'Send report', id: 'send-report' } },
    ]));
    await page.goto(`${baseUrl}/reports.html`);
    await page.evaluate(() => sessionStorage.removeItem('clicksaver-fixture-mode'));
    await page.reload();
    await (await session.worker()).evaluate(() => chrome.storage.session.remove('runsV1'));
    const popup = await session.openPopup();
    const started = await popup.evaluate((message) => chrome.runtime.sendMessage(message),
      { type: 'RUN_SHORTCUT', tabId: await tabId(), shortcutId: 'Send the report' });
    assert.equal(started.ok, true);
    await popup.close();
    const run = await session.waitFor(() => session.run(), finished, 'handoff run');
    assert.equal(run.reason, 'handoff');
    assert.equal(run.completed, 2);
    assert.equal(await page.evaluate(() => document.body.dataset.sendCount ?? '0'), '0');
    assert.equal((await session.inPageUi()).highlighted, true);
  });
});
