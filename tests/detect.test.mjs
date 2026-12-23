import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let detect;
before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });
  detect = await server.ssrLoadModule('/src/shared/detect.ts');
});
after(() => server?.close());

const ORIGIN = 'http://127.0.0.1:4174';
let clock = 0;
let serial = 0;

const OPEN = { role: 'link', name: 'Open reports', id: 'open-reports' };
const APPLY = { role: 'button', name: 'Apply filters', id: 'apply-filters' };
const RETURN = { role: 'link', name: 'Return to workspace', id: 'return-to-workspace' };
const RANGE = { role: 'select', name: 'Date range', id: 'date-range' };
const QUEUE = { role: 'select', name: 'Queue', id: 'queue' };
const LABELS = { 7: 'Last 7 days', 30: 'Last 30 days', support: 'Support', operations: 'Operations' };

function entry(kind, route, extra = {}, overrides = {}) {
  clock += 1_000;
  serial += 1;
  return { id: `event-${serial}`, kind, origin: ORIGIN, route, tabId: 1, time: clock, ...extra, ...overrides };
}

const click = (route, target, overrides) => entry('click', route, { target }, overrides);
const select = (route, target, value, overrides) => entry('select', route, { target, value, label: LABELS[value] }, overrides);
const nav = (route, overrides) => entry('navigation', route, {}, overrides);

/** One manual reporting chore, ending with the reset back to the workspace. */
function chore({ range = '7', queue = 'support', overrides = {}, interrupt = false } = {}) {
  return [
    click('/', OPEN, overrides),
    nav('/reports.html', overrides),
    select('/reports.html', RANGE, range, overrides),
    ...(interrupt ? [entry('boundary', '/reports.html', {}, overrides)] : []),
    select('/reports.html', QUEUE, queue, overrides),
    click('/reports.html', APPLY, overrides),
    click('/reports.html', RETURN, overrides),
    nav('/', overrides),
  ];
}

const start = (overrides = {}) => [nav('/', overrides)];
const lastId = (trace) => trace.at(-1).id;
const shape = (steps) => steps.map((step) => step.target?.name ?? step.route);

test('two matching occurrences do not qualify and the third does', () => {
  const trace = [...start(), ...chore(), ...chore()];
  assert.equal(detect.findOccurrences(trace).length, 2);
  assert.equal(detect.qualifyingOccurrence(trace, lastId(trace)), undefined);
  trace.push(...chore());
  const third = detect.qualifyingOccurrence(trace, lastId(trace));
  assert.ok(third);
  assert.equal(third.startRoute, '/');
  assert.deepEqual(shape(third.steps), ['Open reports', '/reports.html', 'Date range', 'Queue', 'Apply filters']);
  assert.ok(third.steps.every((step) => !step.options), 'identical repeats have no variables');
});

test('a dropdown that changed between repeats becomes a choice, newest first', () => {
  const trace = [...start(), ...chore({ queue: 'support' }), ...chore({ queue: 'operations' }), ...chore({ queue: 'support' })];
  const third = detect.qualifyingOccurrence(trace, lastId(trace));
  assert.ok(third);
  const queue = third.steps.find((step) => step.target?.name === 'Queue');
  assert.deepEqual(queue.options, [{ value: 'support', label: 'Support' }, { value: 'operations', label: 'Operations' }]);
  const range = third.steps.find((step) => step.target?.name === 'Date range');
  assert.equal(range.options, undefined);
});

test('boundaries and other origins never complete a match', () => {
  const interrupted = [...start(), ...chore(), ...chore(), ...chore({ interrupt: true })];
  assert.equal(detect.findOccurrences(interrupted).length, 2);
  assert.equal(detect.qualifyingOccurrence(interrupted, lastId(interrupted)), undefined);

  const other = { origin: 'http://127.0.0.1:9999' };
  const crossOrigin = [...start(), ...chore(), ...chore(), ...start(other), ...chore({ overrides: other })];
  assert.equal(detect.qualifyingOccurrence(crossOrigin, lastId(crossOrigin)), undefined);
});

test('a pause closes a task that never returns to its start page', () => {
  const task = () => [nav('/reports.html'), select('/reports.html', RANGE, '7'), select('/reports.html', QUEUE, 'support'),
    click('/reports.html', APPLY)];
  const pause = () => { clock += detect.IDLE_CLOSE_MS; };
  const trace = [...task()];
  pause();
  trace.push(...task());
  pause();
  trace.push(...task());
  // The third occurrence closes once the pause is long enough, before any further event.
  assert.equal(detect.qualifyingOccurrence(trace, lastId(trace), () => 0, clock + 1_000), undefined);
  const third = detect.qualifyingOccurrence(trace, lastId(trace), () => 0, clock + detect.IDLE_CLOSE_MS);
  assert.ok(third);
  assert.equal(third.startRoute, '/reports.html');
  assert.deepEqual(shape(third.steps), ['Date range', 'Queue', 'Apply filters']);
});

test('returning with the browser back button keeps the last real click', () => {
  const back = () => [click('/', OPEN), nav('/reports.html'), select('/reports.html', RANGE, '7'),
    click('/reports.html', APPLY), nav('/')];
  const trace = [...start(), ...back(), ...back(), ...back()];
  const third = detect.qualifyingOccurrence(trace, lastId(trace));
  assert.deepEqual(shape(third.steps), ['Open reports', '/reports.html', 'Date range', 'Apply filters']);
});

test('occurrences do not share event IDs and another tab can supply an independent repeat', () => {
  const tab2 = { tabId: 2 };
  const trace = [...start(), ...chore(), ...start(tab2), ...chore({ overrides: tab2 }), ...chore()];
  const found = detect.findOccurrences(trace);
  const ids = found.flatMap((item) => item.ids);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(detect.qualifyingOccurrence(trace, lastId(trace)));
});

test('a suppressed or reset key needs fresh repeats', () => {
  const trace = [...start(), ...chore(), ...chore(), ...chore()];
  assert.equal(detect.qualifyingOccurrence(trace, lastId(trace), () => undefined), undefined);
  const resetAt = clock;
  trace.push(...chore(), ...chore());
  assert.equal(detect.qualifyingOccurrence(trace, lastId(trace), () => resetAt), undefined);
  trace.push(...chore());
  assert.ok(detect.qualifyingOccurrence(trace, lastId(trace), () => resetAt));
});

test('short and overlong sequences are ignored', () => {
  const short = [...start()];
  for (let index = 0; index < 3; index += 1) {
    short.push(click('/', OPEN), nav('/reports.html'), click('/reports.html', RETURN), nav('/'));
  }
  assert.equal(detect.findOccurrences(short).length, 0);

  const long = [...start(), click('/', OPEN), nav('/reports.html')];
  for (let index = 0; index < 30; index += 1) long.push(click('/reports.html', APPLY));
  long.push(nav('/'));
  assert.equal(detect.findOccurrences(long).length, 0);
});

test('consecutive changes to one dropdown collapse to the final value', () => {
  const keyboard = () => [
    click('/', OPEN), nav('/reports.html'), select('/reports.html', RANGE, '7'),
    select('/reports.html', QUEUE, 'support'), select('/reports.html', QUEUE, 'operations'),
    click('/reports.html', APPLY), click('/reports.html', RETURN), nav('/'),
  ];
  // Two keyboard repeats and one direct mouse choice are the same workflow.
  const trace = [...start(), ...keyboard(), ...chore({ queue: 'operations' }), ...keyboard()];
  const third = detect.qualifyingOccurrence(trace, lastId(trace));
  assert.ok(third);
  assert.deepEqual(third.steps.filter((step) => step.kind === 'select').map((step) => step.value), ['7', 'operations']);
  assert.ok(third.steps.every((step) => !step.options));
});

test('a text field becomes a question and its value is never part of the trace', () => {
  const SEARCH = { role: 'textbox', name: 'Search tickets' };
  const search = () => [nav('/tickets'), entry('text', '/tickets', { target: SEARCH }),
    entry('enter', '/tickets', { target: SEARCH }), click('/tickets', APPLY)];
  const trace = [];
  for (let index = 0; index < 3; index += 1) {
    trace.push(...search());
    clock += detect.IDLE_CLOSE_MS;
  }
  const third = detect.qualifyingOccurrence(trace, lastId(trace), () => 0, clock);
  assert.ok(third);
  assert.deepEqual(third.steps.map((step) => step.kind), ['text', 'enter', 'click']);
  assert.ok(third.steps.every((step) => !('value' in step) || step.kind === 'select'));
});

test('learned steps carry no trace bookkeeping, so they save as valid shortcuts', () => {
  const extra = { documentId: 'doc-1', tabId: 1 };
  const trace = [...start(extra), ...chore({ overrides: extra }), ...chore({ overrides: extra }), ...chore({ overrides: extra })];
  const third = detect.qualifyingOccurrence(trace, lastId(trace));
  for (const step of third.steps) {
    assert.ok(!('documentId' in step) && !('id' in step) && !('time' in step) && !('tabId' in step), JSON.stringify(step));
  }
});
