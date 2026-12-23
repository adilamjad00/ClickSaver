// Live check on real public websites. Needs internet, so it is not part of `npm test`.
// Run with `npm run test:live` after `npm run release`. It opens a visible Chrome window;
// set CLICKSAVER_HEADLESS=1 to hide it. Both sites are public practice pages made for browser automation.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { readZip } from '../scripts/zip.mjs';
import { delay, fromRoot, launchBrowser, openExtension } from './helpers.mjs';

const FORM = 'https://www.selenium.dev/selenium/web/web-form.html';
const TODO = 'https://demo.playwright.dev/todomvc/#/';
const WEBSITE_PORT = 5191;
const headless = process.env.CLICKSAVER_HEADLESS === '1';

async function serveWebsite(context) {
  const server = spawn(process.execPath, [fromRoot('../web/node_modules/vite/bin/vite.js'), 'preview',
    '--host', '127.0.0.1', '--port', String(WEBSITE_PORT), '--strictPort'], { cwd: fromRoot('../web'), stdio: ['ignore', 'pipe', 'pipe'] });
  context.after(() => server.kill());
  let exited = false;
  server.once('exit', () => { exited = true; });
  // Vite colours the port in its banner, so poll the URL instead of parsing output.
  for (let attempt = 0; attempt < 100 && !exited; attempt += 1) {
    if (await fetch(`http://127.0.0.1:${WEBSITE_PORT}/`).then((response) => response.ok, () => false)) break;
    await delay(150);
  }
  assert.ok(!exited, 'website preview server started');
  return `http://127.0.0.1:${WEBSITE_PORT}`;
}

async function waitForFile(dir, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const done = (await readdir(dir)).find((name) => name.endsWith('.zip'));
    if (done) return join(dir, done);
    await delay(200);
  }
  assert.fail('The download did not finish');
}

test('live: install from the website, then learn and run tasks on two real sites', { timeout: 300_000 }, async (context) => {
  const website = await serveWebsite(context);
  const browser = await launchBrowser(context, { headless, slowMo: headless ? 0 : 20, defaultViewport: null });

  // 1. Download through the website's own button, exactly as a visitor would.
  const site = await browser.newPage();
  await site.goto(website);
  const downloads = await mkdtemp(join(tmpdir(), 'clicksaver-download-'));
  const cdp = await site.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  await site.click('a[data-download]');
  const zipPath = await waitForFile(downloads);
  const zip = await readFile(zipPath);
  const shown = await site.$eval('[data-checksum]', (node) => node.textContent);
  const sha256 = createHash('sha256').update(zip).digest('hex');
  assert.equal(sha256, shown, 'downloaded file matches the hash shown on the page');
  context.diagnostic(`downloaded ${zipPath.split(/[\\/]/).pop()} (${zip.length} bytes) from the website, hash matches`);
  const extensionDir = join(downloads, 'extension');
  for (const { name, data } of readZip(zip)) {
    const path = join(extensionDir, ...name.split('/'));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }
  await site.close();

  const session = await openExtension(context, browser, 'https://www.selenium.dev/selenium/web', extensionDir);
  const { page } = session;
  const finished = (run) => run && !['running', 'dispatching'].includes(run.stage);

  async function enable(hostPattern) {
    // Chrome's settings pre-authorize the host so no native dialog blocks the run;
    // the popup still makes the real permission request and per-origin opt-in.
    const settings = await browser.newPage();
    await settings.goto('chrome://extensions/');
    await settings.evaluate((id, pattern) => new Promise((resolve, reject) => {
      chrome.developerPrivate.addHostPermission(id, pattern, () =>
        chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve());
    }), session.extensionId, hostPattern);
    await settings.close();
    const popup = await session.openPopup();
    await popup.waitForFunction(() => document.querySelector('button')?.textContent === 'Enable on this site', { timeout: 5_000 });
    await popup.click('button');
    await popup.waitForFunction(() => document.querySelector('button')?.textContent === 'Disable on this site', { timeout: 5_000 });
    await popup.close();
  }
  async function suggestionFor(host) {
    return session.waitFor(() => session.storage('session', 'suggestionsV1'),
      (items) => items?.some((item) => item.origin.includes(host) && item.status === 'pending'), `suggestion on ${host}`, 15_000)
      .catch(async (error) => {
        const trace = await session.storage('session', 'captureTraceV1') ?? [];
        context.diagnostic(`observed: ${trace.map((item) => `${item.kind} ${item.target?.name ?? item.route} @${item.time % 1_000_000}`).join(' | ')}`);
        throw error;
      });
  }
  async function runFromPopup(prepare) {
    await (await session.worker()).evaluate(() => chrome.storage.session.remove('runsV1'));
    const popup = await session.openPopup();
    await popup.waitForFunction(() => document.querySelector('button.run'), { timeout: 5_000 });
    await prepare(popup);
    await popup.click('button.run');
    const run = await session.waitFor(() => session.run(), finished, 'run to finish', 20_000);
    await popup.close().catch(() => {});
    return run;
  }

  await test('real form: dropdown, checkbox, radio and submit across pages, with the dropdown as a question', async () => {
    await page.goto(FORM, { waitUntil: 'networkidle2' });
    await enable('https://www.selenium.dev/*');
    async function chore(presses) {
      await page.goto(FORM, { waitUntil: 'networkidle2' });
      await page.focus('select[name="my-select"]');
      for (let press = 0; press < presses; press += 1) await page.keyboard.press('ArrowDown');
      for (const control of ['#my-check-2', '#my-radio-2']) {
        // The page scrolls smoothly, and a click during the scroll can land beside the control.
        await page.$eval(control, (node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.click(control);
        assert.ok(await page.$eval(control, (node) => node.checked), `${control} was really clicked`);
      }
      await page.$eval('button[type="submit"]', (node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type="submit"]')]);
    }
    await chore(1);
    await chore(2);
    await chore(2);
    await page.goto(FORM, { waitUntil: 'networkidle2' });
    const items = await suggestionFor('selenium.dev');
    const suggestion = items.find((item) => item.origin.includes('selenium.dev'));
    context.diagnostic(`suggested “${suggestion.name}”, ${suggestion.steps.length} steps: ${suggestion.steps.map((step) => step.target ? `${step.kind} “${step.target.name}”${step.options ? ' (asks)' : ''}` : `${step.kind} ${step.route}`).join(' → ')}`);
    const ui = await session.waitFor(() => session.inPageUi(), (value) => value.visible, 'in-page card');
    assert.match(ui.text, /You did this 3 times/);
    await session.clickInPage('Save shortcut');
    await session.waitFor(() => session.storage('local', 'shortcutsV1'), (list) => list?.length === 1, 'saved shortcut');

    const run = await runFromPopup(async (popup) => {
      await popup.waitForFunction(() => [...document.querySelectorAll('button')].some((node) => node.textContent === 'One'), { timeout: 5_000 });
      await popup.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent === 'One').click());
    });
    assert.equal(run.stage, 'completed', JSON.stringify(run));
    await page.waitForFunction(() => location.pathname.endsWith('submitted-form.html'), { timeout: 10_000 });
    const query = new URL(page.url()).searchParams;
    assert.equal(query.get('my-select'), '1', 'the answer to the question was used');
    assert.ok(query.getAll('my-check').length === 2, 'both checkboxes submitted checked');
    context.diagnostic(`ran ${run.completed} steps: submitted ${page.url().split('?')[1]}`);
  });

  await test('real app: typed text becomes a question, hash routes, nothing typed is stored', async () => {
    await page.goto(TODO, { waitUntil: 'networkidle2' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle2' });
    await enable('https://demo.playwright.dev/*');
    async function chore(text) {
      await page.click('input.new-todo');
      await page.type('input.new-todo', text);
      await page.keyboard.press('Enter');
      await page.click('a[href="#/active"]');
      await page.waitForFunction(() => location.hash === '#/active');
      await delay(300);
      await page.click('a[href="#/"]');
      await page.waitForFunction(() => location.hash === '#/');
      await delay(500);
    }
    for (const text of ['canary-milk', 'canary-bread', 'canary-eggs']) await chore(text);
    const items = await suggestionFor('playwright.dev');
    const suggestion = items.find((item) => item.origin.includes('playwright.dev'));
    context.diagnostic(`suggested “${suggestion.name}”, ${suggestion.steps.length} steps: ${suggestion.steps.map((step) => step.target ? `${step.kind} “${step.target.name}”${step.options ? ' (asks)' : ''}` : `${step.kind} ${step.route}`).join(' → ')}`);
    await session.waitFor(() => session.inPageUi(), (value) => value.visible && /3 times/.test(value.text), 'in-page card');
    await session.clickInPage('Save shortcut');
    await session.waitFor(() => session.storage('local', 'shortcutsV1'), (list) => list?.length === 2, 'second saved shortcut');

    const run = await runFromPopup(async (popup) => {
      await popup.waitForSelector('input[type="text"]', { timeout: 5_000 });
      await popup.type('input[type="text"]', 'canary-live-run');
    });
    assert.equal(run.stage, 'completed', JSON.stringify(run));
    const todos = await page.$$eval('.todo-list li label', (nodes) => nodes.map((node) => node.textContent));
    assert.ok(todos.includes('canary-live-run'), `the run added the typed todo: ${todos}`);
    assert.equal(await page.evaluate(() => location.hash), '#/active');
    const stored = await (await session.worker()).evaluate(async () =>
      JSON.stringify([await chrome.storage.local.get(), await chrome.storage.session.get()]));
    assert.doesNotMatch(stored, /canary-/, 'typed text never reaches extension storage');
    context.diagnostic(`ran ${run.completed} steps; list now: ${todos.join(', ')}`);
  });

  context.diagnostic(await browser.version());
});
