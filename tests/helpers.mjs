import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

export const fromRoot = (path) => fileURLToPath(new URL(path, import.meta.url));
export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function startFixture(context, name = 'reporting') {
  const server = await createServer({
    configFile: false,
    root: fromRoot(`./fixtures/${name}/`),
    server: { host: '127.0.0.1', port: 0 },
    logLevel: 'silent',
  });
  context.after(() => server.close());
  await server.listen();
  const { port } = server.httpServer.address();
  return `http://127.0.0.1:${port}`;
}

export async function launchBrowser(context, options = {}) {
  const browser = await puppeteer.launch({
    ...(process.env.CLICKSAVER_CHROME
      ? { executablePath: process.env.CLICKSAVER_CHROME }
      : { channel: 'chrome' }),
    enableExtensions: true,
    headless: true,
    pipe: true,
    timeout: 15_000,
    ...options,
  });
  // Chrome can take half a minute to shut down. The profile is temporary, so end the process instead.
  // A test that checks what survives a restart closes its browser itself first.
  context.after(() => {
    const own = browser.process();
    if (!own || own.exitCode !== null || own.signalCode !== null) return;
    // On Windows the child processes keep the temporary profile locked, so end the whole tree.
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(own.pid), '/T', '/F'], { stdio: 'ignore' });
    else own.kill('SIGKILL');
  });
  return browser;
}

/** A first install opens the welcome page. Tests drive the page under test, so they close it. */
export async function closeWelcome(browser, extensionId) {
  const target = await browser.waitForTarget((entry) => entry.url().startsWith(`chrome-extension://${extensionId}/app.html`),
    { timeout: 5_000 }).catch(() => undefined);
  await (await target?.asPage())?.close();
  return target !== undefined;
}

/** Loads the unpacked build and returns helpers bound to one fixture tab. */
export async function openExtension(context, browser, baseUrl, extensionPath = fromRoot('../dist')) {
  const extension = await browser.installExtension(extensionPath);
  const extensionId = typeof extension === 'string' ? extension : extension.id;
  const popupUrl = `chrome-extension://${extensionId}/popup.html`;
  const workerUrl = `chrome-extension://${extensionId}/background.js`;
  await closeWelcome(browser, extensionId);
  const page = await browser.newPage();
  await page.goto(`${baseUrl}/`);

  const session = {
    browser, page, extensionId, popupUrl, baseUrl,
    async worker() {
      const target = await browser.waitForTarget(
        (entry) => entry.type() === 'service_worker' && entry.url() === workerUrl, { timeout: 10_000 });
      return target.worker();
    },
    async openPopup() {
      // Triggering the action again while a popup is open would close it mid-test.
      const stale = browser.targets().filter((entry) => entry.url() === popupUrl);
      for (const entry of stale) await (await entry.asPage()).close().catch(() => {});
      await page.bringToFront();
      const installed = (await browser.extensions()).get(extensionId);
      await page.triggerExtensionAction(installed);
      const target = await browser.waitForTarget(
        (entry) => entry.type() === 'page' && entry.url() === popupUrl && !stale.includes(entry), { timeout: 5_000 });
      const popup = await target.asPage();
      await popup.waitForFunction(() => document.querySelector('[role="status"]')?.textContent?.startsWith('Extension ready'),
        { timeout: 5_000 });
      return popup;
    },
    /** Opens a dashboard page, which may also send the messages a user would send from it. */
    async openApp(route = 'shortcuts') {
      const app = await browser.newPage();
      const errors = [];
      app.on('pageerror', (error) => errors.push(String(error)));
      app.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      await app.goto(`chrome-extension://${extensionId}/app.html#${route}`);
      await app.waitForSelector('h1', { timeout: 5_000 });
      return Object.assign(app, { errors, send: (message) => app.evaluate((value) => chrome.runtime.sendMessage(value), message) });
    },
    async tabId(target = page) {
      const url = target.url();
      return (await session.worker()).evaluate(async (wanted) => (await chrome.tabs.query({})).find((tab) => tab.url === wanted)?.id, url);
    },
    async seed(...records) {
      await (await session.worker()).evaluate((items) => chrome.storage.local.set({ shortcutsV1: items }), records);
    },
    async clearRuns() {
      await (await session.worker()).evaluate(() => chrome.storage.session.remove('runsV1'));
    },
    async storage(area, key) {
      const worker = await session.worker();
      return worker.evaluate(async (storageArea, storageKey) =>
        (await chrome.storage[storageArea].get(storageKey))[storageKey], area, key);
    },
    async waitFor(read, predicate, label, timeout = 8_000) {
      const deadline = Date.now() + timeout;
      let value;
      while (Date.now() < deadline) {
        value = await read();
        if (predicate(value)) return value;
        await delay(100);
      }
      assert.fail(`Timed out waiting for ${label}. Last value: ${JSON.stringify(value)}`);
    },
    async run() {
      const runs = await session.storage('session', 'runsV1');
      return runs ? Object.values(runs)[0] : undefined;
    },
    async enableSite() {
      // Chrome settings pre-authorize the host in this temporary profile; the popup
      // still performs the production permission request and exact-origin opt-in.
      const settings = await browser.newPage();
      await settings.goto('chrome://extensions/');
      await settings.evaluate((id, pattern) => new Promise((resolve, reject) => {
        chrome.developerPrivate.addHostPermission(id, pattern, () => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve();
        });
      }), extensionId, `http://${new URL(baseUrl).hostname}/*`);
      await settings.close();
      const popup = await session.openPopup();
      await popup.click('button');
      await popup.waitForFunction(() => document.querySelector('button')?.textContent === 'Disable on this site',
        { timeout: 5_000 });
      await popup.close();
      await session.waitFor(() => session.storage('session', 'captureTraceV1'),
        (trace) => trace?.some(({ kind }) => kind === 'navigation'), 'initial checkpoint');
    },
    /** Reads the extension's closed in-page UI through DevTools, which can pierce shadow roots. */
    async inPageUi() {
      const client = await page.createCDPSession();
      try {
        const { root } = await client.send('DOM.getDocument', { depth: -1, pierce: true });
        const host = findNode(root, (node) => node.localName === 'clicksaver-ui');
        const shadow = host?.shadowRoots?.[0];
        if (!shadow) return { text: '', buttons: [], highlighted: false };
        const { outerHTML } = await client.send('DOM.getOuterHTML', { nodeId: shadow.nodeId });
        const card = findNode(shadow, (node) => node.localName === 'section');
        const marker = findNode(shadow, (node) => node.attributes?.includes('highlight'));
        const buttons = [];
        for (const node of collect(shadow, (item) => item.localName === 'button')) {
          const { model } = await client.send('DOM.getBoxModel', { nodeId: node.nodeId }).catch(() => ({}));
          if (!model) continue;
          const [x1, y1, , , x3, y3] = model.content;
          buttons.push({ text: textOf(node), x: (x1 + x3) / 2, y: (y1 + y3) / 2 });
        }
        return {
          visible: !!card && !card.attributes.includes('hidden'),
          highlighted: !!marker && !marker.attributes.includes('hidden'),
          text: outerHTML.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          buttons,
        };
      } finally {
        await client.detach();
      }
    },
    /** Moves focus to an in-page UI button the way assistive technology would, without a click. */
    async focusInPage(text) {
      const client = await page.createCDPSession();
      try {
        const { root } = await client.send('DOM.getDocument', { depth: -1, pierce: true });
        const node = collect(root, (item) => item.localName === 'button' && textOf(item) === text)[0];
        assert.ok(node, `in-page “${text}” button`);
        await client.send('DOM.focus', { nodeId: node.nodeId });
      } finally {
        await client.detach();
      }
    },
    async clickInPage(text) {
      const ui = await session.waitFor(() => session.inPageUi(),
        (value) => value.buttons.some((button) => button.text === text), `in-page “${text}” button`);
      const button = ui.buttons.find((item) => item.text === text);
      await page.mouse.click(button.x, button.y);
    },
  };
  return session;
}

function findNode(node, predicate) {
  return collect(node, predicate)[0];
}

function collect(node, predicate, found = []) {
  if (predicate(node)) found.push(node);
  for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) collect(child, predicate, found);
  return found;
}

function textOf(node) {
  if (node.nodeType === 3) return node.nodeValue;
  return (node.children ?? []).map(textOf).join('');
}

/** Performs the reporting chore with trusted input, then resets to the workspace. */
export async function performChore(page, { queuePresses = 1, range = true } = {}) {
  await Promise.all([page.waitForNavigation(), page.click('#open-reports')]);
  await page.waitForSelector('#date-range');
  if (range) {
    await page.focus('#date-range');
    await page.keyboard.press('ArrowDown');
  }
  await page.focus('#queue');
  for (let press = 0; press < queuePresses; press += 1) await page.keyboard.press('ArrowDown');
  await page.click('#apply-filters');
  await page.waitForFunction(() => document.querySelector('#summary')?.textContent === '1 matching report');
  await Promise.all([page.waitForNavigation(), page.click('#return-to-workspace')]);
}
