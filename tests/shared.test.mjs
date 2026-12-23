import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modules } from './modules.mjs';

const m = modules('shared/shortcut', 'shared/edit', 'shared/schedule', 'shared/settings', 'shared/stats', 'shared/portable',
  'shared/list', 'shared/pro', 'shared/version', 'shared/sync-merge', 'shared/capture', 'shared/detect');

const ORIGIN = 'https://desk.example.com';
const click = (name, extra = {}) => ({ kind: 'click', route: '/', target: { role: 'button', name }, ...extra });
const pick = (options) => ({ kind: 'select', route: '/', target: { role: 'select', name: 'Queue' }, value: 'a', label: 'A',
  ...(options ? { options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] } : {}) });
const text = { kind: 'text', route: '/', target: { role: 'textbox', name: 'Order' } };
const record = (extra = {}) => m.shortcut.parseShortcut({ version: 3, id: 'one', origin: ORIGIN, startRoute: '/', name: 'Look up',
  autoName: 'Look up', steps: [pick(true), text, click('Look up')], createdAt: 1, updatedAt: 1, fingerprint: 'f'.repeat(64), sourceId: 's',
  runs: 0, repairs: 0, savedMs: 0, ...extra });

test('version 2 records load unchanged and gain the new fields', () => {
  const old = m.shortcut.parseShortcut({ version: 2, id: 'a', origin: ORIGIN, startRoute: '/', name: 'Old', createdAt: 5, fingerprint: 'f',
    sourceId: 's', runs: 14, repairs: 2, steps: [pick(true), click('Go'), { kind: 'navigation', route: '/done' }] });
  assert.equal(old.version, 3);
  assert.deepEqual([old.runs, old.repairs, old.autoName, old.updatedAt, old.savedMs], [14, 2, 'Old', 5, 0]);
  assert.equal(old.steps.length, 3);
});

test('edits apply one at a time and an invalid edit changes nothing', () => {
  const { applyEdit } = m.edit;
  const base = record();
  assert.equal(applyEdit(base, { name: '  Morning   check ' }, 9).name, 'Morning check');
  assert.equal(applyEdit(applyEdit(base, { name: 'x' }, 9), { name: ' ' }, 9).name, 'Look up', 'clearing goes back to the generated name');
  assert.equal(applyEdit(base, { step: { index: 2, skip: true } }, 9).steps[2].skip, true);
  assert.equal(applyEdit(base, { step: { index: 0, onMissing: 'finish' } }, 9).steps[0].onMissing, 'finish');
  const pinned = applyEdit(base, { step: { index: 0, fixed: 'b' } }, 9);
  assert.deepEqual([pinned.steps[0].value, pinned.steps[0].label, pinned.steps[0].fixed], ['b', 'B', true]);
  assert.deepEqual(m.shortcut.variablesOf(pinned.steps).map(({ name }) => name), ['Order'], 'a pinned dropdown stops asking');
  assert.equal(applyEdit(base, { step: { index: 0, fixed: 'z' } }, 9), undefined);
  assert.equal(applyEdit(base, { step: { index: 9, skip: true } }, 9), undefined);
  assert.equal(applyEdit(base, { reminder: { days: [], time: '09:00' } }, 9), undefined);
  assert.equal(applyEdit(base, { loop: { from: 0, to: 2, mode: 'until', max: 5 } }, 9), undefined, 'a dropdown cannot open a repeat');
  assert.ok(applyEdit(base, { loop: { from: 2, to: 2, mode: 'until', max: 5 } }, 9).loop);
  let all = base;
  for (const index of [0, 1]) all = applyEdit(all, { step: { index, skip: true } }, 9);
  assert.equal(applyEdit(all, { step: { index: 2, skip: true } }, 9), undefined, 'one step has to stay');
});

test('skipping a step keeps the shape, so the same task is not offered again', () => {
  const base = record();
  const edited = m.edit.applyEdit(base, { step: { index: 1, skip: true } }, 9);
  assert.equal(m.shortcut.signature(ORIGIN, '/', edited.steps), m.shortcut.signature(ORIGIN, '/', base.steps));
});

test('merging joins dropdown choices and totals', () => {
  const a = record({ steps: [pick(), click('Go')], runs: 2, savedMs: 10 });
  const b = record({ id: 'two', steps: [{ ...pick(), value: 'b', label: 'B' }, click('Go')], runs: 3, savedMs: 5 });
  const merged = m.edit.mergeShortcuts(a, b, 9);
  assert.deepEqual(merged.steps[0].options.map(({ value }) => value), ['a', 'b']);
  assert.deepEqual([merged.id, merged.runs, merged.savedMs], ['one', 5, 15]);
  assert.equal(m.edit.mergeShortcuts(a, record({ id: 'three', steps: [click('Go'), pick()] }), 9), undefined);
});

test('reminders fall on the next chosen day, in local time', () => {
  const { nextReminder, decodeReminder, reminderLabel } = m.schedule;
  const monday = new Date(2026, 11, 21, 8, 0).getTime();
  const weekly = { days: [1], time: '09:00' };
  assert.equal(nextReminder(weekly, monday), new Date(2026, 11, 21, 9, 0).getTime());
  assert.equal(nextReminder(weekly, new Date(2026, 11, 21, 9, 0).getTime()), new Date(2026, 11, 28, 9, 0).getTime());
  assert.equal(reminderLabel({ days: [1, 2, 3, 4, 5], time: '17:30' }), 'Weekdays at 17:30');
  assert.deepEqual(decodeReminder({ days: [3, 1, 1, 9], time: '07:05' }), { days: [1, 3], time: '07:05' });
  for (const time of ['24:00', '9:00', '', null]) assert.equal(decodeReminder({ days: [1], time }), undefined);
});

test('settings stay in range and a broken policy list still restricts', () => {
  const { decodeSettings, decodePolicy, siteAllowed } = m.settings;
  assert.deepEqual(decodeSettings({ repeats: 1, idleSeconds: 99, theme: 'neon', sync: 'yes' }), { repeats: 3, idleSeconds: 8, theme: 'system', sync: false });
  assert.equal(decodeSettings({ repeats: 2 }).repeats, 2);
  const policy = decodePolicy({ allowedSites: ['*.example.com', ' CRM.acme.test '] });
  assert.ok(siteAllowed(policy, ORIGIN) && siteAllowed(policy, 'https://crm.acme.test'));
  for (const other of ['https://example.com.evil.test', 'https://notexample.com', 'https://acme.test']) assert.equal(siteAllowed(policy, other), false, other);
  assert.equal(siteAllowed(decodePolicy({ allowedSites: 'oops' }), ORIGIN), false);
  assert.equal(siteAllowed(decodePolicy({}), ORIGIN), true);
});

test('time saved counts finished runs only against a measured manual time', () => {
  const { savedBy, addRun, EMPTY_STATS, lastDays, duration, median } = m.stats;
  assert.equal(savedBy(undefined, 100), 0);
  assert.equal(savedBy(20_000, 3_000), 17_000);
  assert.equal(savedBy(2_000, 3_000), 0);
  const now = new Date(2026, 11, 23, 12).getTime();
  const stats = addRun(addRun(EMPTY_STATS, 5_000, now), 7_000, now);
  assert.deepEqual([stats.runs, stats.savedMs], [2, 12_000]);
  const days = lastDays(stats, 30, now);
  assert.equal(days.length, 30);
  assert.deepEqual([days.at(-1).key, days.at(-1).runs, days[0].runs], ['2026-12-23', 2, 0]);
  assert.deepEqual([0, 12_000, 90_000, 600_000, 3_600_000, 11_520_000].map(duration), ['0 s', '12 s', '1 min 30 s', '10 min', '1 h', '3 h 12 min']);
  assert.equal(median([9, 1, 5]), 5);
});

test('an export reads back, without personal settings, and bad input is refused', () => {
  const { exportFile, readImport, shareCode } = m.portable;
  const own = record({ name: 'Bestellung prüfen ✓', offer: true, reminder: { days: [1], time: '09:00' }, remember: { choices: true, text: [1] }, runs: 40, folder: 'Ops' });
  let serial = 0;
  const newId = () => `new-${serial += 1}`;
  for (const source of [exportFile([own]), shareCode(own)]) {
    const { shortcuts: [item], rejected } = readImport(source, newId, 77);
    assert.equal(rejected, 0);
    assert.deepEqual([item.name, item.folder, item.runs, item.offer, item.reminder, item.remember], ['Bestellung prüfen ✓', 'Ops', 0, undefined, undefined, undefined]);
    assert.notEqual(item.id, own.id);
    assert.deepEqual(item.steps, own.steps);
  }
  const mixed = JSON.stringify({ shortcuts: [JSON.parse(exportFile([own])).shortcuts[0], { version: 3, origin: 'javascript:alert(1)', steps: [] }, null] });
  assert.equal(readImport(mixed, newId, 1).rejected, 2);
  for (const bad of ['', '{}', 'CS1.%%%', 'hello', '[]', '{"shortcuts":[]}']) assert.equal(readImport(bad, newId, 1), undefined, bad);
});

test('a pasted list is split, matched to choices and checked line by line', () => {
  const { parseRows } = m.list;
  const order = { index: 1, kind: 'text', name: 'Order' };
  const queue = { index: 0, kind: 'choice', name: 'Queue', options: [{ value: 'a', label: 'Support' }, { value: 'b', label: 'Sales' }] };
  assert.deepEqual(parseRows('A, 1\r\n\n B \n', [order]).map((row) => row.values), [{ 1: 'A, 1' }, { 1: 'B' }], 'one question takes whole lines');
  assert.deepEqual(parseRows('support\tX-1\nb\tX-2', [queue, order]).map((row) => row.values), [{ 0: 'a', 1: 'X-1' }, { 0: 'b', 1: 'X-2' }]);
  assert.deepEqual(parseRows('Sales,"Smith, ""Jo"""', [queue, order])[0].values, { 0: 'b', 1: 'Smith, "Jo"' });
  const problems = parseRows('Legal,1\nSales\nSales,', [queue, order]).map((row) => row.problem);
  assert.match(problems[0], /no choice/);
  assert.match(problems[1], /Needs 2 columns/);
  assert.match(problems[2], /Order is empty/);
});

test('version comparison is numeric', () => {
  const { newer } = m.version;
  assert.ok(newer('1.10.0', '1.9.9') && newer('1.0.1', '1.0'));
  assert.ok(!newer('1.0.0', '1.0.0') && !newer('0.9', '1.0') && !newer('2.0-beta', '1.0') && !newer('<b>', '1.0'));
});

test('sync keeps the newest edit, respects deletions and reports what does not fit', () => {
  const { toRemote, mergeRemote } = m.syncmerge;
  const now = Date.now();
  const mine = record({ updatedAt: now - 100, name: 'Mine' });
  const theirs = record({ updatedAt: now - 50, name: 'Theirs', runs: 0 });
  const remote = toRemote([theirs], {}).items;
  const merged = mergeRemote([{ ...mine, runs: 12 }], {}, remote, now);
  assert.equal(merged.shortcuts[0].name, 'Theirs');
  assert.equal(merged.shortcuts[0].runs, 12, 'counts stay with each computer');
  assert.deepEqual(mergeRemote([mine], {}, {}, now).shortcuts.map(({ id }) => id), ['one'], 'an empty remote deletes nothing');
  assert.equal(mergeRemote([mine], {}, toRemote([], { one: now }).items, now).shortcuts.length, 0);
  const huge = Array.from({ length: 100 }, (_, index) => record({ id: `id-${index}`,
    steps: Array.from({ length: 25 }, (__, step) => click(`Button with a rather long label ${'x'.repeat(30)} ${step}`)) }));
  const { items, tooLarge } = toRemote(huge, {});
  assert.ok(tooLarge > 0);
  assert.ok(JSON.stringify(items).length <= 102_400);
});

test('licenses: activation, unlimited keys, used-up keys and being offline', async () => {
  const { activate, deactivate, forSale } = m.pro;
  const config = { api: 'https://pay.test', organizationId: 'org', checkoutUrl: 'https://buy.test' };
  const answer = (...replies) => {
    const calls = [];
    const fetcher = async (url, init) => {
      calls.push([url, JSON.parse(init.body)]);
      const [status, body] = replies.shift();
      return new Response(body === undefined ? null : JSON.stringify(body), { status });
    };
    return { calls, fetcher };
  };
  let mock = answer([200, { id: 'act-1' }]);
  assert.deepEqual(await activate('KEY', 5, config, mock.fetcher), { key: 'KEY', activationId: 'act-1', activatedAt: 5 });
  assert.deepEqual(mock.calls, [['https://pay.test/v1/customer-portal/license-keys/activate', { key: 'KEY', organization_id: 'org', label: 'ClickSaver' }]],
    'only the key, the shop and a fixed label are sent');
  assert.deepEqual(await activate('KEY', 5, config, answer([403], [200, { status: 'granted', limit_activations: null }]).fetcher), { key: 'KEY', activatedAt: 5 });
  assert.equal(await activate('KEY', 5, config, answer([403], [200, { status: 'granted', limit_activations: 3 }]).fetcher), 'limit');
  assert.equal(await activate('KEY', 5, config, answer([403], [200, { status: 'revoked' }]).fetcher), 'invalid');
  assert.equal(await activate('KEY', 5, config, answer([404]).fetcher), 'invalid');
  assert.equal(await activate('KEY', 5, config, answer([503]).fetcher), 'offline');
  assert.equal(await activate('KEY', 5, config, async () => { throw new TypeError('network'); }), 'offline');
  assert.equal(await deactivate({ key: 'KEY', activationId: 'a', activatedAt: 5 }, config, answer([204]).fetcher), true);
  assert.equal(await deactivate({ key: 'KEY', activationId: 'a', activatedAt: 5 }, config, answer([500]).fetcher), false);
  assert.equal(forSale(config), true);
  assert.equal(forSale({ ...config, organizationId: '' }), false);
});

test('only named key combinations are accepted, never typing or a send key', () => {
  const { COMBO } = m.capture;
  for (const ok of ['Alt+G', 'Ctrl+Shift+E', 'F2', 'Ctrl+/', 'Meta+ArrowDown']) assert.match(ok, COMBO);
  for (const no of ['G', 'Shift+G', 'Enter', 'Ctrl+Enter', 'Meta+Enter', 'Ctrl+Alt+G', 'Ctrl+é', 'Tab']) assert.doesNotMatch(no, COMBO);
});

test('a task across two sites is learned as one, and single-site learning still stops at the border', () => {
  let time = 0;
  const other = 'https://crm.example.com';
  const at = (kind, origin, route, extra = {}, gap = 1_000) => ({ id: `e${time += gap}`, kind, origin, route, tabId: 1, time, ...extra });
  const task = () => [
    at('navigation', ORIGIN, '/', {}, 9_000), at('click', ORIGIN, '/', { target: { role: 'link', name: 'Open CRM' } }),
    at('navigation', other, '/find'), at('click', other, '/find', { target: { role: 'button', name: 'Search' } }),
  ];
  const trace = [...task(), ...task(), ...task()];
  assert.equal(m.detect.findOccurrences(trace, time + 9_000).length, 0);
  const found = m.detect.qualifyingOccurrence(trace, trace.at(-1).id, () => 0, time + 9_000);
  assert.ok(found);
  assert.deepEqual(found.steps.map((step) => step.origin), [undefined, other, other]);
  assert.equal(found.durationMs, 2_000);
  assert.equal(m.shortcut.stepLabel(found.steps[1]), 'Wait for Find on crm.example.com');
});

test('the number of repeats and the pause come from settings', () => {
  let time = 0;
  const at = (kind, extra = {}, gap = 1_000) => ({ id: `e${time += gap}`, kind, origin: ORIGIN, route: '/', tabId: 1, time, ...extra });
  const task = () => [at('click', { target: { role: 'button', name: 'A' } }, 6_000), at('click', { target: { role: 'button', name: 'B' } }),
    at('click', { target: { role: 'button', name: 'C' } })];
  const trace = [at('navigation'), ...task(), ...task(), ...task()];
  const last = trace.at(-1).id;
  assert.equal(m.detect.qualifyingOccurrence(trace, last, () => 0, time + 6_000), undefined, 'six seconds is not a pause by default');
  assert.ok(m.detect.qualifyingOccurrence(trace, last, () => 0, time + 6_000, { idleMs: 5_000, repeats: 2 }), 'tasks may start after a pause without a page load');
  assert.equal(m.detect.qualifyingOccurrence(trace, last, () => 0, time + 6_000, { idleMs: 5_000, repeats: 5 }), undefined);
});
