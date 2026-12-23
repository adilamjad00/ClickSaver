import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { test } from 'node:test';
import { fromRoot, launchBrowser } from './helpers.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.zip': 'application/zip', '.mp4': 'video/mp4' };
const PAGES = ['/', '/privacy/', '/terms/', '/changelog/', '/support/', '/recipes/', '/practice/', '/practice/reports/', '/practice/orders/', '/practice/invoices/'];

test('every website page works under the production security headers, on desktop and phone', { timeout: 120_000 }, async (context) => {
  const root = fromRoot('../web/dist');
  const { headers } = JSON.parse(await readFile(fromRoot('../web/vercel.json'), 'utf8'));
  const security = Object.fromEntries(headers[0].headers.map(({ key, value }) => [key, value]));
  delete security['Strict-Transport-Security'];
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
    const body = file.startsWith(normalize(root)) ? await readFile(file).catch(() => undefined) : undefined;
    response.writeHead(body ? 200 : 404, { ...security, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const browser = await launchBrowser(context);
  const page = await browser.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(`${page.url()} ${error}`));
  page.on('console', (message) => message.type() === 'error' && problems.push(`${page.url()} ${message.text()}`));
  page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));

  const links = new Set();
  const anchors = new Map();
  for (const path of PAGES) {
    for (const [width, height] of [[1280, 800], [375, 812]]) {
      await page.setViewport({ width, height });
      await page.goto(baseUrl + path);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${path} scrolls sideways at ${width}px`);
    }
    assert.equal(await page.$$eval('h1', (nodes) => nodes.length), 1, `${path} has one h1`);
    anchors.set(path, await page.$$eval('[id]', (nodes) => nodes.map(({ id }) => id)));
    for (const link of await page.$$eval('a[href]', (nodes) => nodes.map((node) => node.href))) links.add(link);
  }
  for (const link of links) {
    const url = new URL(link);
    if (url.origin !== baseUrl) continue;
    assert.equal((await fetch(url)).status, 200, `${url.pathname} exists`);
    if (url.hash) assert.ok(anchors.get(url.pathname)?.includes(url.hash.slice(1)), `${url.pathname}${url.hash} exists`);
  }

  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`${baseUrl}/practice/invoices/`);
  await page.select('#status', 'Unpaid');
  assert.equal(await page.$$eval('#invoice-rows button', (nodes) => nodes.length), 4);
  await page.click('#next-page');
  await page.click('#next-page');
  assert.equal(await page.$eval('#next-page', (node) => node.hidden), true);
  await page.goto(`${baseUrl}/practice/orders/`);
  await page.type('#order-number', 'A-1041');
  await page.click('#look-up');
  await page.click('#mark-checked');
  assert.equal(await page.$eval('#checked', (node) => node.textContent), 'A-1041');
  assert.deepEqual(problems, []);
});
