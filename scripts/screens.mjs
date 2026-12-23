// Renders the extension with made-up data on the practice site: product shots for the website and the store listing.
// Usage: npm run build, then node scripts/screens.mjs <light|dark> [output folder]
// Writes <theme>-*.webp shots, and with "light" also store-*.png images in the sizes the Chrome Web Store asks for.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { delay, fromRoot, launchBrowser, openExtension } from '../tests/helpers.mjs';

const theme = process.argv[2] === 'dark' ? 'dark' : 'light';
const out = resolve(process.argv[3] ?? fromRoot('../release/screens'));
await mkdir(out, { recursive: true });
const closers = [];
const context = { after: (close) => closers.push(close) };

const site = await createServer({ root: fromRoot('../web/'), configFile: fromRoot('../web/vite.config.js'), logLevel: 'silent',
  cacheDir: join(out, `.vite-${theme}`), server: { host: '127.0.0.1', port: 0, allowedHosts: ['helpdesk.example.com'], hmr: false } });
context.after(() => site.close());
await site.listen();
const { port } = site.httpServer.address();
const baseUrl = 'http://helpdesk.example.com';

const DAY = 86_400_000;
const now = Date.now();
const click = (route, name, role = 'button') => ({ kind: 'click', route, target: { role, name } });
const nav = (route) => ({ kind: 'navigation', route });
const pick = (route, name, label, others) => ({ kind: 'select', route, target: { role: 'select', name }, value: label, label,
  ...(others ? { options: [label, ...others].map((item) => ({ value: item, label: item })) } : {}) });
const make = (id, origin, startRoute, name, steps, extra) => ({ version: 3, id, origin, startRoute, name, autoName: name, steps, createdAt: now - 40 * DAY,
  updatedAt: now, fingerprint: id, sourceId: id, runs: 0, repairs: 0, savedMs: 0, ...extra });
const DESK = '/practice/';
const REPORTS = '/practice/reports/';
const records = [
  make('weekly', baseUrl, DESK, 'Weekly support report', [click(DESK, 'Open reports', 'link'), nav(REPORTS),
    pick(REPORTS, 'Date range', 'Last 7 days', ['Last 30 days']), pick(REPORTS, 'Queue', 'Support', ['Billing', 'Sales']),
    click(REPORTS, 'Apply filters'), click(REPORTS, 'Export'), click(REPORTS, 'Send report')],
  { runs: 23, repairs: 1, savedMs: 23 * 41_000, manualMs: 48_000, lastRunAt: now - 2 * 3_600_000, folder: 'Reporting', tags: ['weekly', 'team'],
    reminder: { days: [1], time: '09:00' }, loop: { from: 5, to: 5, mode: 'each', max: 50 } }),
  make('billing', baseUrl, DESK, 'Billing queue only', [click(DESK, 'Open reports', 'link'), nav(REPORTS),
    pick(REPORTS, 'Queue', 'Billing'), click(REPORTS, 'Apply filters')], { runs: 9, savedMs: 9 * 17_000, manualMs: 21_000, lastRunAt: now - DAY, folder: 'Reporting' }),
  make('orders', 'https://orders.example.com', '/orders', 'Check an order', [{ kind: 'text', route: '/orders', target: { role: 'textbox', name: 'Order number' } },
    click('/orders', 'Look up'), click('/orders', 'Mark as checked')], { runs: 64, savedMs: 64 * 11_000, manualMs: 15_000, lastRunAt: now - 5 * 3_600_000, tags: ['daily'] }),
  make('invoices', 'https://billing.example.com', '/invoices', 'Export unpaid invoices', [pick('/invoices', 'Status', 'Unpaid', ['Overdue', 'Paid']),
    click('/invoices', 'Export'), click('/invoices', 'Next page')], { runs: 12, savedMs: 12 * 95_000, manualMs: 110_000, lastRunAt: now - 6 * DAY }),
];

async function seed(session) {
  await session.seed(...records);
  await (await session.worker()).evaluate(async (chosen) => {
    const days = {};
    let runs = 0;
    let savedMs = 0;
    [0, 3, 5, 2, 6, 0, 0, 4, 6, 3, 7, 5, 0, 1, 5, 4, 8, 3, 6, 0, 0, 7, 5, 9, 4, 6, 0, 0, 8, 5].forEach((count, index) => {
      const date = new Date();
      date.setDate(date.getDate() - 29 + index);
      const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
      if (count) days[key] = { runs: count, savedMs: count * 47_000 };
      runs += count;
      savedMs += count * 47_000;
    });
    await chrome.storage.local.set({ statsV1: { days, runs, savedMs }, settingsV1: { theme: chosen } });
  }, theme);
}

/** Store images: a headline and the real screen, on brand colours. */
async function storeArt(browser, shots) {
  const uri = async (path, type) => `data:${type};base64,${(await readFile(path)).toString('base64')}`;
  const fonts = [['Bricolage', 'bricolage'], ['Geist', 'geist']];
  const faces = (await Promise.all(fonts.map(async ([name, file]) =>
    `@font-face{font-family:${name};font-weight:100 900;src:url(${await uri(fromRoot(`../src/ui/fonts/${file}-latin.woff2`), 'font/woff2')})}`))).join('');
  const mark = await uri(fromRoot('../public/icons/icon-128.png'), 'image/png');
  const page = await browser.newPage();
  const base = `${faces}*{box-sizing:border-box;margin:0}body{font-family:Geist;overflow:hidden;color:#111311}h1{font:750 58px/1 Bricolage;letter-spacing:-.045em;text-wrap:balance}p{font-size:21px;line-height:1.4;margin-top:14px}`;
  async function art(name, width, height, css, html) {
    await page.setViewport({ width, height });
    await page.setContent(`<style>${base}${css}</style>${html}`);
    await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((image) => image.decode())); });
    await page.screenshot({ path: join(out, `store-${name}.png`) });
  }
  let index = 0;
  for (const [shot, title, text, ground, tall] of [
    ['suggestion', 'Do it three times. Then never again.', 'ClickSaver notices the clicks you repeat and offers to save them.', '#d4ff3f'],
    ['popup', 'One click, or one key.', 'Search every shortcut from any tab. Answer what changes, press Run.', '#111311', true],
    ['lists', 'Forty orders, one paste.', 'Run a shortcut once for each line. It pauses if a line does not finish.', '#d4ff3f'],
    ['saved', 'See the time you got back.', 'Measured against how long the task took you by hand.', '#111311'],
    ['shortcuts', 'Every step, yours to change.', 'Repeat, skip or pin steps. Send, pay and delete always stay your click.', '#d4ff3f'],
  ]) {
    index += 1;
    const image = await uri(shots[shot], 'image/png');
    const ink = ground === '#111311' ? 'body{color:#fff}' : '';
    await art(`${index}-${shot}`, 1280, 800, ink + (tall
      ? `body{background:${ground};display:grid;grid-template-columns:1fr 400px;gap:70px;align-items:center;padding:0 110px}h1{font-size:76px}img{width:400px;border-radius:22px;box-shadow:0 40px 80px -30px #0007;max-height:720px;object-fit:cover;object-position:top}`
      : `body{background:${ground};padding:48px 90px 0}img{display:block;width:1100px;margin-top:32px;border-radius:18px;box-shadow:0 40px 80px -30px #0007}`),
    `<div><h1>${title}</h1><p>${text}</p></div><img src="${image}">`);
  }
  await art('tile-small', 440, 280, 'body{background:#d4ff3f;padding:34px}h1{font-size:46px;margin-top:22px}img{width:56px}', `<img src="${mark}"><h1>Do it three times. Then never again.</h1>`);
  await art('tile-marquee', 1400, 560, 'body{background:#111311;color:#fff;padding:0 100px;display:flex;align-items:center;gap:70px}h1{font-size:104px}img{width:220px}', `<img src="${mark}"><h1>Do it three times. <span style="color:#d4ff3f">Then never again.</span></h1>`);
  await page.close();
}

try {
  const browser = await launchBrowser(context, {
    defaultViewport: { width: 1280, height: 800 },
    // example.com names point at the local practice site, and nowhere else.
    args: [`--host-resolver-rules=MAP *.example.com 127.0.0.1:${port}`, '--disable-features=HttpsUpgrades,HttpsFirstBalancedMode,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2,HttpsFirstModeV2ForEngagedSites,HttpsFirstModeIncognito', '--unsafely-treat-insecure-origin-as-secure=http://helpdesk.example.com'],
  });
  const session = await openExtension(context, browser, `${baseUrl}${DESK.slice(0, -1)}`);
  const { page } = session;
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
  await session.enableSite();
  await (await session.worker()).evaluate((chosen) => chrome.storage.local.set({ settingsV1: { theme: chosen } }), theme);
  const pngs = {};
  const shoot = async (target, name, options) => {
    await target.screenshot({ path: join(out, `${theme}-${name}.webp`), type: 'webp', quality: 88, ...options });
    if (theme === 'light') await writeFile(pngs[name] = join(out, `.${name}.png`), await target.screenshot(options));
  };

  for (let round = 0; round < 3; round += 1) {
    await Promise.all([page.waitForNavigation(), page.click('a[href="/practice/reports/"]')]);
    await page.waitForSelector('#report-rows tr');
    for (const [id, presses] of [['#date-range', 2], ['#queue', 2]]) {
      await page.focus(id);
      for (let press = 0; press < presses; press += 1) await page.keyboard.press('ArrowDown');
    }
    await page.click('#apply-filters');
    await Promise.all([page.waitForNavigation(), page.click('#back-to-desk')]);
  }
  await session.waitFor(() => session.inPageUi(), (ui) => ui.visible, 'suggestion');
  await page.addStyleTag({ content: '.coach{display:none!important}' });
  await delay(500);
  await shoot(page, 'suggestion');
  await session.clickInPage('Not now');
  await seed(session);

  const popup = await session.openPopup();
  await popup.waitForSelector('li.shortcut');
  await popup.evaluate(async () => { document.activeElement?.blur(); await document.fonts.ready; });
  await delay(300);
  await popup.setViewport({ width: 376, height: 600, deviceScaleFactor: 2 });
  // The popup window can be a little wider than its content, so keep only the content.
  await shoot(popup, 'popup', { clip: { x: 0, y: 0, width: await popup.evaluate(() => document.body.offsetWidth), height: 600 } });
  await popup.close();

  for (const route of ['shortcuts/weekly', 'saved', 'lists', 'backup', 'settings', 'pro', 'welcome']) {
    const app = await session.openApp(route);
    await app.evaluate(() => document.fonts.ready);
    if (route === 'lists') {
      await app.select('select', 'orders');
      await app.type('textarea', 'A-1041\nA-1042\nA-1043\nA-1044');
      await app.evaluate(() => document.activeElement.blur());
    }
    await shoot(app, route.split('/')[0]);
    await app.close();
  }
  if (theme === 'light') await storeArt(browser, pngs);
} finally {
  for (const close of closers.reverse()) await close();
}
process.stdout.write(`Wrote ${theme} shots to ${out}\n`);
process.exit(0);
