import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const fromRoot = (path) => fileURLToPath(new URL(path, import.meta.url));

test('the unpacked extension learns a reporting workflow only with site consent', { timeout: 60_000 }, async (context) => {
  const manifest = JSON.parse(await readFile(fromRoot('../dist/manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background.type, 'module');
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'storage']);
  assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*']);
  assert.equal(manifest.commands._execute_action.suggested_key.default, 'Alt+Shift+K');
  assert.equal(manifest.incognito, 'not_allowed');
  assert.deepEqual(manifest.host_permissions ?? [], []);
  assert.deepEqual(manifest.content_scripts ?? [], []);
  await readFile(fromRoot(`../dist/${manifest.background.service_worker}`));
  await readFile(fromRoot(`../dist/${manifest.action.default_popup}`));

  const server = await createServer({
    configFile: false,
    root: fromRoot('./fixtures/reporting/'),
    server: { host: '127.0.0.1', port: 0 },
  });
  context.after(() => server.close());
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address === 'object');

  // Puppeteer creates a temporary browser profile when userDataDir is omitted.
  const browser = await puppeteer.launch({
    ...(process.env.CLICKSAVER_CHROME
      ? { executablePath: process.env.CLICKSAVER_CHROME }
      : { channel: 'chrome' }),
    enableExtensions: true,
    headless: true,
    pipe: true,
    timeout: 15_000,
  });
  context.after(() => browser.close());

  const extension = await browser.installExtension(fromRoot('../dist'));
  const extensionId = typeof extension === 'string' ? extension : extension.id;
  const popupUrl = `chrome-extension://${extensionId}/${manifest.action.default_popup}`;
  const workerUrl = `chrome-extension://${extensionId}/${manifest.background.service_worker}`;
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${address.port}/`);
  await Promise.all([
    page.waitForNavigation(),
    page.click('a[href="/reports.html"]'),
  ]);
  await page.waitForFunction(() => document.querySelector('#summary')?.textContent === '3 matching reports');
  await page.select('#date-range', '7');
  await page.select('#queue', 'support');
  await page.click('button[type="submit"]');
  assert.equal(await page.$eval('#summary', (element) => element.textContent), '1 matching report');
  assert.equal(await page.$eval('#report-rows td', (element) => element.textContent), 'Inbox volume');

  const workerTarget = await browser.waitForTarget(
    (target) => target.type() === 'service_worker' && target.url() === workerUrl,
    { timeout: 10_000 },
  );
  const worker = await workerTarget.worker();
  assert.ok(worker);
  const installed = (await browser.extensions()).get(extensionId);
  assert.ok(installed);
  await page.triggerExtensionAction(installed);

  const popupTarget = await browser.waitForTarget(
    (target) => target.type() === 'page' && target.url() === popupUrl,
    { timeout: 10_000 },
  );
  const popup = await popupTarget.asPage();
  await popup.waitForFunction(
    (version) => document.querySelector('[role="status"]')?.textContent === `Extension ready · v${version}`,
    { timeout: 10_000 },
    manifest.version,
  );
  assert.equal(await popup.$eval('h1', (heading) => heading.textContent), manifest.name);

  await popup.close();
  await Promise.all([
    page.waitForNavigation(),
    page.click('a[href="/"]'),
  ]);
  assert.match(page.url(), /\/$/);
  const trace = () => worker.evaluate(async () => {
    const { captureTraceV1 } = await chrome.storage.session.get('captureTraceV1');
    return captureTraceV1 ?? [];
  });
  assert.deepEqual(await trace(), []);

  async function openPopup() {
    await page.bringToFront();
    await page.triggerExtensionAction(installed);
    const target = await browser.waitForTarget(
      (entry) => entry.type() === 'page' && entry.url() === popupUrl,
      { timeout: 5_000 },
    );
    return target.asPage();
  }

  // Chrome's settings pre-authorize the host in this temporary test profile.
  // The popup still performs the production permission request and origin opt-in.
  const settings = await browser.newPage();
  await settings.goto('chrome://extensions/');
  await settings.evaluate((id) => new Promise((resolve, reject) => {
    chrome.developerPrivate.addHostPermission(id, 'http://127.0.0.1/*', () => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve();
    });
  }), extensionId);

  await settings.close();
  async function enableCurrentSite() {
    const consentPopup = await openPopup();
    await consentPopup.waitForSelector('button', { timeout: 5_000 });
    await consentPopup.click('button');
    await consentPopup.waitForFunction(() => document.querySelector('button')?.textContent === 'Disable on this site',
      { timeout: 5_000 }).catch(async (error) => {
      context.diagnostic(await consentPopup.evaluate(() => document.body.innerText));
      throw error;
    });
    await consentPopup.close();
  }

  await enableCurrentSite();

  async function waitForTrace(predicate) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const events = await trace();
      if (predicate(events)) return events;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail('Expected trace was not recorded. Kinds: ' + (await trace()).map(({ kind }) => kind).join(', '));
  }

  await waitForTrace((events) => events.some(({ kind, route }) => kind === 'navigation' && route === '/'));
  await Promise.all([
    page.waitForNavigation(),
    page.click('#open-reports'),
  ]);
  await waitForTrace((events) => events.some(({ kind, route }) => kind === 'navigation' && route === '/reports.html'));
  await page.focus('#date-range');
  await page.keyboard.press('ArrowDown');
  await page.focus('#queue');
  await page.keyboard.press('ArrowDown');
  await page.click('#apply-filters');
  const recorded = await waitForTrace((events) =>
    events.some(({ target }) => target?.name === 'Apply filters'));
  assert.deepEqual(recorded.map(({ kind, route, target, value }) => [kind, route, target?.name, value]), [
    ['navigation', '/', undefined, undefined],
    ['click', '/', 'Open reports', undefined],
    ['navigation', '/reports.html', undefined, undefined],
    ['select', '/reports.html', 'Date range', '7'],
    ['select', '/reports.html', 'Queue', 'support'],
    ['click', '/reports.html', 'Apply filters', undefined],
  ]);
  assert.deepEqual(recorded[1].target, { role: 'link', name: 'Open reports', id: 'open-reports' });

  await page.evaluate(() => document.querySelector('#apply-filters').click());
  await page.click('summary');
  for (const field of ['password', 'otp', 'card', 'notes', 'sensitive']) {
    await page.type('#fixture-' + field, 'canary-' + field);
  }
  await page.click('#preview-report');
  const safeTrace = await waitForTrace((events) => events.some(({ route }) => route === '/reports-preview.html'));
  assert.equal(safeTrace.filter(({ target }) => target?.name === 'Apply filters').length, 1);
  assert.equal(safeTrace.filter(({ kind }) => kind === 'boundary').length, 1);
  assert.doesNotMatch(JSON.stringify(safeTrace), /canary-|fixture-password|fixture-otp|fixture-card|fixture-notes|fixture-sensitive/);
  assert.doesNotMatch(JSON.stringify(await worker.evaluate(() => chrome.storage.local.get())), /canary-/);

  // Record IDs, queries and fragments never leave the page; only the page shape does.
  await page.evaluate(() => history.pushState(null, '', '/account/48213997/canary-route?token=canary-query#canary-fragment'));
  const privateTrace = await waitForTrace((events) => events.some(({ route }) => route?.startsWith('/account/')));
  assert.equal(privateTrace.at(-1).route, '/account/:id/canary-route');
  assert.doesNotMatch(JSON.stringify(privateTrace), /48213997|canary-query|canary-fragment|token/);

  const otherOrigin = createHttpServer((_, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html' });
    response.end('<button id="open-reports">Other port</button>');
  });
  await new Promise((resolve) => otherOrigin.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve) => otherOrigin.close(resolve)));
  const otherPage = await browser.newPage();
  const otherUrl = `http://127.0.0.1:${otherOrigin.address().port}/`;
  await otherPage.goto(otherUrl);
  const otherTabId = await worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ active: true });
    if (tab?.url !== url) throw new Error('Other fixture tab did not become active');
    return tab.id;
  }, otherUrl);
  // The registered script runs on the host pattern but must abort on an unconsented port.
  const [{ result: aborted }] = await worker.evaluate((tabId) => chrome.scripting.executeScript({
    target: { tabId },
    func: () => globalThis.clicksaverCapture?.signal.aborted,
  }), otherTabId);
  assert.equal(aborted, true);
  await otherPage.click('button');
  assert.deepEqual(await trace(), privateTrace);
  await otherPage.close();

  const disabledPopup = await openPopup();
  await disabledPopup.waitForSelector('button', { timeout: 5_000 });
  await disabledPopup.click('button');
  await disabledPopup.waitForFunction(() => document.querySelector('button')?.textContent === 'Enable on this site',
    { timeout: 5_000 });
  await disabledPopup.close();
  assert.deepEqual(await trace(), []);
  assert.equal(await worker.evaluate(() => chrome.permissions.contains({ origins: ['http://127.0.0.1/*'] })), false);
  await page.goto(new URL('/', page.url()).href);
  await Promise.all([page.waitForNavigation(), page.click('#open-reports')]);
  await page.click('#apply-filters');
  assert.deepEqual(await trace(), []);
  await enableCurrentSite();
  const [latest] = await waitForTrace((events) => events.length > 0);
  await worker.evaluate(async (entry) => {
    const stored = [
      { ...entry, time: Date.now() - 31 * 60_000, documentId: 'expired' },
      ...Array.from({ length: 410 }, (_, index) => ({
        ...entry, tabId: 200_000 + index, kind: 'click', target: { role: 'button', name: 'Apply filters' },
      })),
      ...Array.from({ length: 105 }, () => ({ ...entry, kind: 'click', target: { role: 'button', name: 'Apply filters' } })),
    ];
    await chrome.storage.session.set({ captureTraceV1: stored });
  }, latest);
  await page.click('#apply-filters');
  const bounded = await waitForTrace((events) => events.length === 500);
  assert.equal(bounded.filter(({ tabId }) => tabId === latest.tabId).length, 100);
  assert.ok(!bounded.some(({ documentId }) => documentId === 'expired'));

  assert.equal(await worker.evaluate(() => chrome.permissions.remove({ origins: ['http://127.0.0.1/*'] })), true);
  await waitForTrace((events) => events.length === 0);
  const revoked = await worker.evaluate(async () => ({
    settings: await chrome.storage.local.get('captureOriginsV1'),
    scripts: await chrome.scripting.getRegisteredContentScripts(),
  }));
  assert.deepEqual(revoked.settings, {});
  assert.deepEqual(revoked.scripts, []);
  context.diagnostic(await browser.version());
});
