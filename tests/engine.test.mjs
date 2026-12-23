import assert from 'node:assert/strict';
import { test } from 'node:test';
import { delay, launchBrowser, openExtension, startFixture } from './helpers.mjs';

const button = (name, extra = {}) => ({ kind: 'click', route: '/rows.html', target: { role: 'button', name }, ...extra });
const finished = (run) => run && !['running', 'dispatching'].includes(run.stage);

test('repeats, fallbacks, likely matches, frames, web components, keys and tasks across sites', { timeout: 180_000 }, async (context) => {
  const [baseUrl, deskUrl] = await Promise.all([startFixture(context, 'lab'), startFixture(context, 'lab')]);
  const browser = await launchBrowser(context);
  const session = await openExtension(context, browser, baseUrl);
  const { page } = session;
  await session.enableSite();
  const app = await session.openApp();

  const record = (id, steps, extra = {}) => ({ version: 3, id, origin: baseUrl, startRoute: '/rows.html', name: id, autoName: id, steps,
    createdAt: 1, updatedAt: 1, fingerprint: id, sourceId: id, runs: 0, repairs: 0, savedMs: 0, ...extra });
  async function run(shortcut, { mode = '', path = '/rows.html', wait = true, timeout = 20_000 } = {}) {
    await session.seed(shortcut);
    await page.goto(`${baseUrl}/`);
    await page.evaluate((value) => sessionStorage.setItem('lab-mode', value), mode);
    await session.clearRuns();
    await page.goto(`${baseUrl}${path}`);
    await page.bringToFront();
    const tabId = await session.tabId();
    const started = await session.waitFor(() => app.send({ type: 'RUN_SHORTCUT', tabId, shortcutId: shortcut.id }), (result) => result.ok, 'run start');
    assert.equal(started.ok, true);
    return wait ? session.waitFor(() => session.run(), finished, `${shortcut.id} to finish`, timeout) : undefined;
  }
  const log = () => page.evaluate(() => window.log);

  await test('“once for every control” works through each row in order, then carries on', async () => {
    const result = await run(record('Export all', [button('Export'), button('Finish up')], { loop: { from: 0, to: 0, mode: 'each', max: 50 } }));
    assert.equal(result.stage, 'completed', JSON.stringify(result));
    assert.deepEqual(await log(), ['Alpha', 'Beta', 'Gamma', 'Delta', 'finish']);
  });

  await test('the round limit holds', async () => {
    await run(record('Export two', [button('Export'), button('Finish up')], { loop: { from: 0, to: 0, mode: 'each', max: 2 } }));
    assert.deepEqual(await log(), ['Alpha', 'Beta', 'finish']);
  });

  await test('a list that changes under the run stops it instead of guessing at rows', async () => {
    const result = await run(record('Export all', [button('Export'), button('Finish up')], { loop: { from: 0, to: 0, mode: 'each', max: 50 } }), { mode: 'vanish' });
    assert.deepEqual([result.stage, result.reason], ['stopped', 'changed']);
    assert.deepEqual(await log(), ['Alpha'], 'no second row was touched');
    assert.match((await session.inPageUi()).text, /list on this page changed/);
  });

  await test('“again while it is there” pages forward until the button is gone', async () => {
    const result = await run(record('Next pages', [button('Next page'), button('Finish up')], { loop: { from: 0, to: 0, mode: 'until', max: 50 } }));
    assert.equal(result.stage, 'completed', JSON.stringify(result));
    assert.deepEqual(await log(), ['page 2', 'page 3', 'page 4', 'finish']);
  });

  await test('a missing optional step is skipped, or ends the run early, as the user chose', async () => {
    const steps = [button('Close banner', { onMissing: 'skip' }), button('Finish up')];
    const skipped = await run(record('Skip banner', steps));
    assert.deepEqual([skipped.stage, skipped.skipped], ['completed', 1]);
    assert.deepEqual(await log(), ['finish']);
    await run(record('Skip banner', steps), { mode: 'banner' });
    assert.deepEqual(await log(), ['banner', 'finish'], 'the step still runs when its control is there');
    const early = await run(record('Stop when empty', [button('Export', { onMissing: 'finish' }), button('Finish up')]), { mode: 'empty' });
    assert.deepEqual([early.stage, early.completed], ['completed', 0]);
    assert.deepEqual(await log(), []);
    await run(record('Left out', [button('Next page', { skip: true }), button('Finish up')]));
    assert.deepEqual(await log(), ['finish'], 'a step the user left out does not run');
  });

  await test('a renamed control is proposed, never clicked before the user agrees', async () => {
    const result = await run(record('Next', [button('Next page'), button('Finish up')]), { mode: 'relabeled' });
    assert.deepEqual([result.stage, result.reason, result.guess], ['stopped', 'missing', 'Next page of results']);
    assert.deepEqual(await log(), []);
    const ui = await session.inPageUi();
    assert.equal(ui.highlighted, true);
    assert.match(ui.text, /may be called “Next page of results” now/);
    await session.clickInPage('Use it and continue');
    const resumed = await session.waitFor(() => session.run(), (value) => value?.stage === 'completed', 'resumed run');
    assert.equal(resumed.completed, 2);
    assert.deepEqual(await log(), ['page 2', 'finish']);
    const [saved] = await session.storage('local', 'shortcutsV1');
    assert.deepEqual([saved.steps[0].target.name, saved.repairs], ['Next page of results', 1]);
  });

  await test('web components, frames, unlabelled tiles, e-mail fields and page shortcuts are learned and replayed', async () => {
    await session.seed();
    await session.clearRuns();
    await page.goto(`${baseUrl}/parts.html`);
    await page.bringToFront();
    const frame = page.frames().find((item) => item.url().endsWith('/frame.html'));
    const host = await page.$('lab-filter');
    const select = (await host.evaluateHandle((node) => node.shadowRoot.querySelector('select'))).asElement();
    const go = (await host.evaluateHandle((node) => node.shadowRoot.querySelector('button'))).asElement();
    await session.waitFor(() => session.storage('session', 'captureTraceV1'), (trace) => trace?.at(-1)?.route === '/parts.html', 'checkpoint');
    await select.focus();
    await page.keyboard.press('ArrowDown');
    await go.click();
    await (await frame.$('#inside')).click();
    await page.click('#tile');
    await page.type('#email', 'canary@example.com');
    await page.keyboard.down('Alt');
    await page.keyboard.press('g');
    await page.keyboard.up('Alt');
    await page.click('h1');
    const trace = await session.waitFor(() => session.storage('session', 'captureTraceV1'),
      (items) => items?.some(({ kind }) => kind === 'keys') && items.some(({ kind }) => kind === 'text'), 'every action');
    const learned = trace.filter(({ route, kind }) => route === '/parts.html' && kind !== 'navigation');
    const names = learned.map(({ kind, target, combo, value }) => [kind, target?.name ?? combo, value].filter((item) => item !== undefined).join(' '));
    assert.deepEqual(names.filter((name) => !/^(text|keys)/.test(name)), ['select Team north', 'click Show team', 'click Refresh panel', 'click Weekly tile']);
    assert.deepEqual(names.filter((name) => /^(text|keys)/.test(name)).sort(), ['keys Alt+G', 'text Email']);
    assert.doesNotMatch(JSON.stringify(trace), /canary/);

    const steps = learned.filter(({ kind }) => kind !== 'text').map(({ kind, route, target, value, label, combo }) =>
      JSON.parse(JSON.stringify({ kind, route, target, value, label, combo })));
    const result = await run(record('Parts', steps, { startRoute: '/parts.html' }), { path: '/parts.html' });
    assert.equal(result.stage, 'completed', JSON.stringify(result));
    assert.deepEqual(await log(), ['team north', 'frame', 'tile', 'keys']);
  });

  await test('a task across two sites is learned and replayed only with both sites on', async () => {
    await session.seed();
    await session.clearRuns();
    await page.goto(`${baseUrl}/`);
    await page.evaluate((url) => { localStorage.setItem('desk', `${url}/rows.html`); sessionStorage.setItem('lab-mode', ''); }, deskUrl);
    await page.goto(`${deskUrl}/`);
    const popup = await session.openPopup();
    await popup.waitForFunction(() => document.querySelector('button')?.textContent === 'Enable on this site');
    await popup.click('button');
    await popup.waitForFunction(() => document.querySelector('button')?.textContent === 'Disable on this site');
    await popup.close();
    await app.send({ type: 'SET_SETTINGS', settings: { idleSeconds: 5 } });
    for (let repeat = 0; repeat < 3; repeat += 1) {
      await page.goto(`${baseUrl}/`);
      await delay(400);
      await Promise.all([page.waitForNavigation(), page.click('#open-desk')]);
      await delay(400);
      await page.click('#next');
      await page.click('#finish');
      if (repeat < 2) await delay(5_300);
    }
    const ui = await session.waitFor(() => session.inPageUi(), (value) => value.visible, 'suggestion across sites', 12_000);
    assert.match(ui.text, /You did this 3 times/);
    assert.match(ui.text, new RegExp(`Wait for Rows on ${new URL(deskUrl).host}`));
    await session.clickInPage('Save shortcut');
    const [saved] = await session.waitFor(() => session.storage('local', 'shortcutsV1'), (items) => items?.length === 1, 'saved');
    assert.equal(saved.origin, baseUrl);
    assert.deepEqual([...new Set(saved.steps.map((step) => step.origin))], [undefined, deskUrl]);

    const started = await app.send({ type: 'RUN_ANYWHERE', shortcutId: saved.id, values: {}, tabId: await session.tabId() });
    assert.equal(started.ok, true, JSON.stringify(started));
    const result = await session.waitFor(() => session.run(), finished, 'cross-site run', 20_000);
    assert.equal(result.stage, 'completed', JSON.stringify(result));
    assert.equal(new URL(page.url()).origin, deskUrl);
    assert.deepEqual(await log(), ['page 2', 'finish']);

    await app.send({ type: 'SITE_OFF', origin: deskUrl });
    const refused = await app.send({ type: 'RUN_ANYWHERE', shortcutId: saved.id, values: {}, tabId: await session.tabId() });
    assert.deepEqual([refused.ok, refused.reason], [false, 'context']);
  });
});
