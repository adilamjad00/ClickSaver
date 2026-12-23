import assert from 'node:assert/strict';
import { test } from 'node:test';
import { delay, launchBrowser, openExtension, startFixture } from './helpers.mjs';

const finished = (run) => run && !['running', 'dispatching'].includes(run.stage);
const byText = (page, text, selector = 'button') => page.waitForFunction((wanted, query) =>
  [...document.querySelectorAll(query)].find((node) => node.textContent === wanted && !node.disabled), { timeout: 6_000 }, text, selector);
const press = async (page, text, selector) => (await byText(page, text, selector)).asElement().click();

test('finding, renaming, pausing and running over a list', { timeout: 200_000 }, async (context) => {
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

  await test('the popup finds a shortcut from any page, asks, opens its start page and runs it', async () => {
    await page.goto(`${baseUrl}/`);
    const popup = await session.openPopup();
    await popup.waitForSelector('li.shortcut');
    assert.equal(await popup.$$eval('li.shortcut', (items) => items.length), 2, 'only this site is listed until you search');
    await popup.evaluate(() => document.activeElement?.blur());
    await popup.keyboard.type('next fin');
    await popup.waitForFunction(() => document.querySelectorAll('li.shortcut').length === 1);
    assert.equal(await popup.evaluate(() => document.activeElement.type), 'search', 'typing goes to the search box');
    await popup.keyboard.press('Enter');
    await byText(popup, 'Open and run now');
    assert.equal(new URL(page.url()).pathname, '/', 'nothing opens before the user agrees');
    await popup.keyboard.press('Enter');
    const run = await session.waitFor(() => session.run(), finished, 'run from elsewhere', 15_000);
    assert.equal(run.stage, 'completed', JSON.stringify(run));
    assert.deepEqual(await page.evaluate(() => window.log), ['page 2', 'finish']);
    const saved = (await stored()).find((item) => item.id === PAGES.id);
    assert.equal(saved.runs, 1);
    assert.ok(saved.lastRunAt > Date.now() - 20_000);
    assert.ok(saved.savedMs > 15_000, `time saved was recorded: ${saved.savedMs}`);
    await popup.close().catch(() => {});
  });

  await test('the popup renames, reorders and leaves out steps', async () => {
    await page.goto(`${baseUrl}/`);
    const popup = await session.openPopup();
    await popup.waitForSelector('li.shortcut');
    await press(popup, 'Rename');
    await popup.keyboard.type('Check an order');
    await popup.keyboard.press('Enter');
    await session.waitFor(stored, (items) => items[0].name === 'Check an order', 'new name');
    await popup.click('button[aria-label="Move Check an order down"]');
    await session.waitFor(stored, (items) => items[0].id === PAGES.id && items[1].id === LOOK.id, 'new order');
    await popup.waitForFunction(() => document.querySelector('li.shortcut .name').textContent === 'Next and finish');
    await popup.evaluate(() => [...document.querySelectorAll('li.shortcut')][1].querySelector('.footer button').click());
    await popup.click('button[aria-label="Skip: Click “Mark as seen”"]');
    await session.waitFor(stored, (items) => items[1].steps[2].skip === true, 'step left out');
    await popup.click('button[aria-label="Include: Click “Mark as seen”"]');
    await session.waitFor(stored, (items) => items[1].steps[2].skip === undefined, 'step back in');
    await popup.close();
  });

  await test('pausing a site for an hour drops what happens there until it resumes', async () => {
    const popup = await session.openPopup();
    await press(popup, 'Pause for 1 hour');
    await byText(popup, 'Resume learning');
    await page.click('#look-up');
    await delay(300);
    assert.deepEqual(await session.storage('session', 'captureTraceV1'), []);
    const again = await session.openPopup();
    await press(again, 'Resume learning');
    await byText(again, 'Pause for 1 hour');
    await again.close();
    await page.bringToFront();
    await page.goto(`${baseUrl}/`);
    await session.waitFor(() => session.storage('session', 'captureTraceV1'), (trace) => trace?.length > 0, 'learning again');
  });

  await test('a list runs once per line, pauses at a bad one and continues only when told', async () => {
    await page.evaluate(() => localStorage.clear());
    const app = await session.openApp('lists');
    await app.type('textarea', 'A-1\nblocked\nA-3');
    await press(app, 'Run 3 times');
    const list = () => session.storage('session', 'listV1');
    const paused = await session.waitFor(list, (view) => view?.stage === 'paused', 'paused list', 40_000);
    assert.deepEqual(paused.rows.map(({ state, reason }) => reason ?? state), ['done', 'missing', 'waiting']);
    const orders = () => page.evaluate(() => [localStorage.getItem('orders'), localStorage.getItem('seen')]);
    assert.deepEqual(await orders(), ['["A-1","blocked"]', '1']);
    await app.bringToFront();
    await press(app, 'Continue with line 3');
    const done = await session.waitFor(list, (view) => view?.stage === 'completed', 'finished list', 30_000);
    assert.deepEqual(done.rows.map(({ state }) => state), ['done', 'stopped', 'done']);
    assert.deepEqual(await orders(), ['["A-1","blocked","A-3"]', '2']);
    const everything = await (await session.worker()).evaluate(async () => JSON.stringify([await chrome.storage.local.get(), await chrome.storage.session.get()]));
    assert.doesNotMatch(everything, /A-1|A-3|blocked/, 'the list itself is never stored');
    await app.bringToFront();
    await press(app, 'Clear results');
    await session.waitFor(list, (view) => view === undefined, 'cleared list');
    assert.deepEqual(app.errors, []);
    await app.close();
    for (const tab of await browser.pages()) if (tab !== page && tab.url().startsWith(baseUrl)) await tab.close();
  });
});
