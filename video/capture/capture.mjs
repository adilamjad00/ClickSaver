// Records the demo footage: the real extension build on the synthetic reporting fixture.
// Run from the repo root after `npm run build`: node video/capture/capture.mjs
// The demo stylesheet and cursor below are presentation only; the extension sees the same controls the tests use.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { delay, launchBrowser, openExtension, startFixture } from '../../tests/helpers.mjs';

const OUT = new URL('../footage/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const out = (name) => new URL(name, OUT).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const ffmpegPath = execSync(process.platform === 'win32' ? 'where ffmpeg' : 'which ffmpeg').toString().split(/\r?\n/)[0].trim();

const DEMO_CSS = `
:root { color-scheme: light; font-family: "Segoe UI", system-ui, sans-serif; }
html, body { margin: 0; background: #f3f4f1; color: #15171a; }
body::before { content: "Harbor Ops  ·  Reports"; display: block; height: 58px; line-height: 58px; padding: 0 40px;
  background: #fff; border-bottom: 1px solid #e2e4de; font-weight: 650; font-size: 17px; letter-spacing: -0.01em; }
main { width: 760px; margin: 34px 0 0 56px; padding: 32px 40px 36px; background: #fff; border: 1px solid #e2e4de;
  border-radius: 18px; box-shadow: 0 1px 2px rgba(0,0,0,.04), 0 14px 34px rgba(20,24,20,.06); }
h1 { font-size: 32px; letter-spacing: -0.025em; margin: 6px 0 8px; }
h2 { font-size: 18px; margin: 26px 0 6px; }
p { color: #596057; font-size: 16px; }
#open-reports { display: inline-block; margin-top: 14px; background: #15171a; color: #fff; padding: 13px 22px;
  border-radius: 11px; text-decoration: none; font-weight: 600; font-size: 16px; }
#return-to-workspace { color: #596057; text-decoration: none; font-size: 14px; }
#return-to-workspace::before { content: "← "; }
form { display: grid; grid-template-columns: 160px 160px 1fr auto; grid-auto-flow: column; grid-template-rows: auto auto;
  gap: 8px 14px; margin: 18px 0 14px; align-items: end; }
label { font-weight: 600; font-size: 14px; color: #3a3f38; }
select, input { height: 44px; box-sizing: border-box; border: 1px solid #d4d8cf; border-radius: 10px; padding: 0 12px;
  font: inherit; font-size: 15px; background: #fff; color: #15171a; }
button { height: 44px; padding: 0 18px; border-radius: 10px; border: 1px solid #d4d8cf; background: #fff; color: #15171a;
  font: inherit; font-weight: 600; font-size: 15px; }
form button { grid-row: 2; grid-column: 4; white-space: nowrap; background: #0f6e64; border-color: #0f6e64; color: #fff; }
#preview-report { margin-right: 8px; }
details { display: none; }
table { width: 100%; border-collapse: collapse; text-align: left; font-size: 15px; }
th { color: #596057; font-weight: 600; font-size: 13px; }
th, td { padding: 11px 4px; border-bottom: 1px solid #eceee9; }
#summary { font-weight: 600; color: #0f6e64; margin: 4px 0 8px; min-height: 20px; }
#demo-cursor { position: fixed; z-index: 2147483646; left: 0; top: 0; width: 34px; height: 34px; pointer-events: none;
  transform-origin: 4px 3px; transition: transform 90ms ease-out; filter: drop-shadow(0 3px 6px rgba(0,0,0,.28)); }
#demo-cursor.down { transform: scale(.86); }
`;
const CURSOR_SVG = `<svg viewBox="0 0 24 24" width="34" height="34"><path d="M4 2.5 20 13l-7.2 1.4L9 21.2z" fill="#15171a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

function decorate(css, svg) {
  const KEY = 'demo-cursor-pos';
  addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    cursor.innerHTML = svg;
    document.documentElement.append(cursor);
    const place = ({ x, y }) => { cursor.style.left = `${x - 4}px`; cursor.style.top = `${y - 3}px`; };
    place(JSON.parse(sessionStorage.getItem(KEY) ?? '{"x":1400,"y":800}'));
    addEventListener('mousemove', (event) => {
      const point = { x: event.clientX, y: event.clientY };
      place(point);
      sessionStorage.setItem(KEY, JSON.stringify(point));
    }, true);
    addEventListener('mousedown', () => cursor.classList.add('down'), true);
    addEventListener('mouseup', () => cursor.classList.remove('down'), true);
  });
}

// Records the tab at device pixels (1920x1080) from DevTools screencast frames, timed by their own timestamps.
async function record(page, name) {
  const client = await page.createCDPSession();
  const frames = [];
  client.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    frames.push({ data, t: metadata.timestamp });
    client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 96, maxWidth: 1920, maxHeight: 1080 });
  const started = Date.now() / 1000;
  return {
    async stop() {
      await delay(200);
      const ended = Date.now() / 1000;
      await client.send('Page.stopScreencast');
      await client.detach();
      const dir = out(`${name}-frames/`);
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      const lines = [];
      frames.forEach((frame, index) => {
        const file = `${String(index).padStart(5, '0')}.jpg`;
        writeFileSync(dir + file, Buffer.from(frame.data, 'base64'));
        const next = frames[index + 1]?.t ?? ended;
        const start = index === 0 ? started : frame.t;
        lines.push(`file '${file}'`, `duration ${Math.max(0.001, next - start).toFixed(4)}`);
      });
      lines.push(`file '${String(frames.length - 1).padStart(5, '0')}.jpg'`);
      writeFileSync(dir + 'list.txt', lines.join('\n'));
      execSync(`"${ffmpegPath}" -v error -y -f concat -safe 0 -i list.txt -vf "fps=30,scale=1920:1080:flags=lanczos,format=yuv420p" -c:v libx264 -crf 12 -preset slow -movflags +faststart "${out(name + '.mp4')}"`, { cwd: dir });
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

const context = { cleanups: [], after(fn) { this.cleanups.push(fn); } };
const log = [];
let clock = 0;
const mark = (label) => { log.push({ t: +((performance.now() - clock) / 1000).toFixed(2), label }); console.log(log.at(-1)); };

let mouse = { x: 1400, y: 800 };
async function glide(page, x, y, ms = 650) {
  const steps = Math.max(8, Math.round(ms / 16));
  const from = { ...mouse };
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    await delay(16);
  }
  mouse = { x, y };
}
async function center(page, selector) {
  return page.$eval(selector, (node) => { const r = node.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
}
async function clickAt(page, { x, y }, ms) {
  await glide(page, x, y, ms);
  await delay(120);
  await page.mouse.down(); await delay(90); await page.mouse.up();
}
async function clickSel(page, selector, ms) { await clickAt(page, await center(page, selector), ms); }
async function pickWithKeys(page, selector, presses, ms) {
  await glide(page, ...Object.values(await center(page, selector)), ms);
  await page.focus(selector);
  await delay(180);
  for (let i = 0; i < presses; i += 1) { await page.keyboard.press('ArrowDown'); await delay(160); }
}

async function chore(page, queuePresses, pace = 1) {
  await Promise.all([page.waitForNavigation(), clickSel(page, '#open-reports', 650 * pace)]);
  await page.waitForSelector('#date-range');
  await delay(250 * pace);
  await pickWithKeys(page, '#date-range', 1, 550 * pace);
  await pickWithKeys(page, '#queue', queuePresses, 450 * pace);
  await clickSel(page, 'form button', 500 * pace);
  await page.waitForFunction(() => document.querySelector('#summary')?.textContent === '1 matching report');
  await delay(450 * pace);
  await Promise.all([page.waitForNavigation(), clickSel(page, '#return-to-workspace', 600 * pace)]);
  await delay(300);
}

try {
  const baseUrl = await startFixture(context);
  const browser = await launchBrowser(context);
  const session = await openExtension(context, browser, baseUrl);
  const { page } = session;
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 });
  await page.evaluateOnNewDocument(decorate, DEMO_CSS, CURSOR_SVG);
  await page.goto(`${baseUrl}/`);
  const shot = async (popup, name) => {
    await delay(250);
    // Sharper popup stills for the film: same layout, more device pixels.
    await popup.screenshot({ path: out(name) });
  };

  // Popup before the site is enabled.
  const settings = await browser.newPage();
  await settings.goto('chrome://extensions/');
  await settings.evaluate((id) => new Promise((resolve) => chrome.developerPrivate.addHostPermission(id, 'http://127.0.0.1/*', resolve)), session.extensionId);
  await settings.close();
  let popup = await session.openPopup();
  await shot(popup, 'popup-1-enable.png');
  await popup.click('button');
  await popup.waitForFunction(() => document.querySelector('button')?.textContent === 'Disable on this site');
  await shot(popup, 'popup-2-enabled.png');
  await popup.close();
  await session.waitFor(() => session.storage('session', 'captureTraceV1'), (trace) => trace?.some(({ kind }) => kind === 'navigation'), 'checkpoint');

  // 1. Three manual repeats, then the card.
  let rec = await record(page, '01-learn');
  clock = performance.now();
  await delay(700);
  mark('rep1'); await chore(page, 1, 1.15);
  mark('rep2'); await chore(page, 1, 0.8);
  mark('rep3'); await chore(page, 2, 0.8);
  await session.waitFor(() => session.inPageUi(), (ui) => ui.text.includes('You did this 3 times'), 'suggestion card');
  mark('card');
  await delay(1800);
  let ui = await session.inPageUi();
  const save = ui.buttons.find((b) => b.text === 'Save shortcut');
  await clickAt(page, save, 700);
  mark('save');
  await session.waitFor(() => session.inPageUi(), (value) => value.text.includes('One click from now on'), 'saved');
  mark('saved');
  await delay(1800);
  ui = await session.inPageUi();
  await clickAt(page, ui.buttons.find((b) => b.text === 'Done'), 500);
  await delay(600);
  await rec.stop();
  writeFileSync(out('01-learn.json'), JSON.stringify(log, null, 2));
  const saved = await session.storage('local', 'shortcutsV1');
  console.log('saved shortcut', JSON.stringify(saved.map((s) => ({ name: s.name, steps: s.steps.length })), null, 0));


  // Sharp popup stills: the real popup page opened in its own unfocused window at 3x device pixels.
  async function sharpPopup(name, act) {
    const worker = await session.worker();
    const size = { width: 368, height: 491 };
    const windowId = await worker.evaluate(async (url, s) => (await chrome.windows.create({ url, focused: false, ...s, top: 0, left: 0 })).id,
      session.popupUrl, { width: size.width + 16, height: size.height + 88 });
    const target = await browser.waitForTarget((t) => t.type() === 'page' && t.url() === session.popupUrl && !targetsBefore.has(t));
    const still = await target.asPage();
    await still.setViewport({ ...size, deviceScaleFactor: 3 });
    await still.reload();
    await still.waitForFunction(() => document.querySelector('[role="status"]')?.textContent?.startsWith('Extension ready'));
    await delay(300);
    if (act) await act(still);
    await delay(250);
    await still.screenshot({ path: out(name) });
    await worker.evaluate((id) => chrome.windows.remove(id), windowId);
  }
  const targetsBefore = new Set();

  // 2. Run it from the toolbar, answering the one question.
  const finished = (run) => run && !['running', 'dispatching'].includes(run.stage);
  const clearRun = async () => (await session.worker()).evaluate(() => chrome.storage.session.remove('runsV1'));
  await clearRun();
  for (const t of browser.targets()) targetsBefore.add(t);
  const tap = (label) => (p) => p.evaluate((text) => [...document.querySelectorAll('button')].find((n) => n.textContent === text)?.click(), label);
  await sharpPopup('popup-3-shortcut.png');
  for (const t of browser.targets()) targetsBefore.add(t);
  await sharpPopup('popup-4-answered.png', tap('Support'));
  await page.bringToFront();
  popup = await session.openPopup();
  const choose = async (label) => popup.evaluate((text) => [...document.querySelectorAll('button')].find((n) => n.textContent === text)?.click(), label);
  await choose('Support');
  log.length = 0;
  rec = await record(page, '02-run');
  clock = performance.now();
  await delay(600);
  mark('run');
  await popup.evaluate(() => document.querySelector('li.shortcut button.run').click());
  await popup.close().catch(() => {});
  let run = await session.waitFor(() => session.run(), finished, 'run', 20_000);
  mark(`run-${run.stage}`);
  await delay(2200);
  await rec.stop();
  writeFileSync(out('02-run.json'), JSON.stringify(log, null, 2));
  console.log('run', run.stage, run.completed, run.total);
  ui = await session.inPageUi();
  const doneButton = ui.buttons.find((b) => b.text === 'Done');
  if (doneButton) await clickAt(page, doneButton, 300);

  // 3. The site renamed a button: point at the new one and the run continues.
  await page.goto(`${baseUrl}/`);
  await page.evaluate(() => sessionStorage.setItem('clicksaver-fixture-mode', 'renamed'));
  await page.reload();
  await clearRun();
  popup = await session.openPopup();
  await choose('Support');
  log.length = 0;
  rec = await record(page, '03-repair');
  clock = performance.now();
  await delay(500);
  mark('run');
  await popup.evaluate(() => document.querySelector('li.shortcut button.run').click());
  await popup.close().catch(() => {});
  run = await session.waitFor(() => session.run(), finished, 'stopped run', 20_000);
  mark(`stopped-${run.reason}`);
  await delay(1600);
  ui = await session.inPageUi();
  await clickAt(page, ui.buttons.find((b) => b.text === 'Fix this step'), 650);
  mark('fix');
  await delay(900);
  await clickSel(page, '#run-report', 750);
  mark('picked');
  await session.waitFor(() => session.run(), (value) => value?.resumable === true, 'resumable');
  await delay(1500);
  ui = await session.inPageUi();
  await clickAt(page, ui.buttons.find((b) => b.text === 'Continue run'), 600);
  mark('continue');
  run = await session.waitFor(() => session.run(), (value) => value?.stage === 'completed', 'resumed', 20_000);
  mark('completed');
  await delay(2000);
  await rec.stop();
  writeFileSync(out('03-repair.json'), JSON.stringify(log, null, 2));
  ui = await session.inPageUi();
  const close = ui.buttons.find((b) => b.text === 'Done');
  if (close) await clickAt(page, close, 300);
  await page.evaluate(() => sessionStorage.removeItem('clicksaver-fixture-mode'));

  // 4. A risky step is handed back, never clicked.
  const QUEUE = { role: 'select', name: 'Queue', id: 'queue' };
  await (await session.worker()).evaluate((record) => chrome.storage.local.get('shortcutsV1')
    .then(({ shortcutsV1 }) => chrome.storage.local.set({ shortcutsV1: [...shortcutsV1, record] })), {
    version: 2, id: 'send-support', origin: baseUrl, startRoute: '/reports.html', name: 'Send the Support report',
    steps: [
      { kind: 'select', route: '/reports.html', target: QUEUE, value: 'support', label: 'Support' },
      { kind: 'click', route: '/reports.html', target: { role: 'button', name: 'Apply filters', id: 'apply-filters' } },
      { kind: 'click', route: '/reports.html', target: { role: 'button', name: 'Send report', id: 'send-report' } },
    ], createdAt: Date.now(), fingerprint: 'send-support', sourceId: 'send-support' });
  await page.goto(`${baseUrl}/reports.html`);
  await clearRun();
  popup = await session.openPopup();
  await shot(popup, 'popup-5-two.png');
  log.length = 0;
  rec = await record(page, '04-handoff');
  clock = performance.now();
  await delay(500);
  mark('run');
  await popup.evaluate(() => [...document.querySelectorAll('li.shortcut')].find((n) => n.textContent.includes('Send the Support'))
    .querySelector('button.run').click());
  await popup.close().catch(() => {});
  run = await session.waitFor(() => session.run(), finished, 'handoff', 20_000);
  mark(`handoff-${run.reason}`);
  await delay(3000);
  await rec.stop();
  writeFileSync(out('04-handoff.json'), JSON.stringify(log, null, 2));
  console.log('sendCount', await page.evaluate(() => document.body.dataset.sendCount ?? '0'));
} finally {
  for (const fn of context.cleanups.reverse()) await fn();
}
