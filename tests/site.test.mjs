import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let site;
let capture;
let shortcut;
before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });
  site = await server.ssrLoadModule('/src/shared/site.ts');
  capture = await server.ssrLoadModule('/src/shared/capture.ts');
  shortcut = await server.ssrLoadModule('/src/shared/shortcut.ts');
});
after(() => server?.close());

test('only ordinary web pages have a site origin', () => {
  assert.equal(site.siteOrigin('https://app.example.com/reports?x=1'), 'https://app.example.com');
  assert.equal(site.siteOrigin('http://127.0.0.1:4174/'), 'http://127.0.0.1:4174');
  for (const url of ['chrome://extensions', 'file:///C:/a.html', 'https://user:pw@example.com/', 'about:blank', undefined]) {
    assert.equal(site.siteOrigin(url), undefined, url);
  }
  assert.equal(site.hostPattern('http://127.0.0.1:4174'), 'http://127.0.0.1/*');
});

test('routes keep the page shape and drop IDs, people and queries', () => {
  assert.equal(site.routeOf('https://x.com/'), '/');
  assert.equal(site.routeOf('https://x.com/reports.html?from=2024'), '/reports.html');
  assert.equal(site.routeOf('https://x.com/tickets/48213/edit'), '/tickets/:id/edit');
  assert.equal(site.routeOf('https://x.com/users/jane@acme.com'), '/users/:id');
  assert.equal(site.routeOf('https://x.com/o/3f2a9c1e-77aa-4c1b-9d2e-0a1b2c3d4e5f'), '/o/:id');
  assert.equal(site.routeOf('https://x.com/app#/inbox/9912?tab=all'), '/app#/inbox/:id');
  assert.equal(site.pageLabel('/reports.html'), 'Reports');
  assert.equal(site.pageLabel('/'), 'Home');
  assert.equal(site.pageLabel('/tickets/:id'), 'Tickets item');
  assert.equal(site.pageLabel('/app#/team-settings'), 'Team settings');
});

test('labels with personal data are refused', () => {
  assert.equal(site.cleanLabel('  Apply\n filters '), 'Apply filters');
  assert.equal(site.cleanLabel('Last 30 days'), 'Last 30 days');
  for (const text of ['jane@acme.com', 'Call +1 415 555 0132', 'Order 1234567', '', '   ', null]) {
    assert.equal(site.cleanLabel(text), undefined, String(text));
  }
  assert.ok(site.cleanLabel('x'.repeat(200)).length <= 80);
});

test('page events are validated before they are stored', () => {
  const target = { role: 'button', name: 'Apply filters', id: 'apply-filters' };
  assert.deepEqual(capture.decodeEvent({ kind: 'click', target }), { kind: 'click', target });
  assert.equal(capture.decodeEvent({ kind: 'click', target, extra: 1 }), undefined);
  assert.equal(capture.decodeEvent({ kind: 'click', target: { ...target, name: 'Mail jane@acme.com' } }), undefined);
  assert.equal(capture.decodeEvent({ kind: 'click', target: { ...target, id: 'row-48213' } }), undefined);
  assert.equal(capture.decodeEvent({ kind: 'select', target, value: 'a', label: 'A' }), undefined, 'role must fit the kind');
  assert.equal(capture.decodeEvent({ kind: 'text', target: { role: 'textbox', name: 'Search' }, value: 'secret' }), undefined);
  assert.deepEqual(capture.decodeEvent({ kind: 'check', target: { role: 'checkbox', name: 'Unread only' }, checked: true }),
    { kind: 'check', target: { role: 'checkbox', name: 'Unread only' }, checked: true });
});

test('version 1 fixture shortcuts migrate to the new step format', () => {
  const parsed = shortcut.parseShortcut({
    version: 1, id: 'a', origin: 'http://127.0.0.1:4174', startRoute: '/', name: 'Reports: Last 7 days, Support',
    createdAt: 1, fingerprint: 'f', sourceId: 's',
    steps: [
      { kind: 'click', route: '/', target: 'open-reports' }, { kind: 'navigation', route: '/reports.html' },
      { kind: 'input', route: '/reports.html', target: 'queue', value: 'support' },
    ],
  });
  assert.ok(parsed);
  assert.equal(parsed.version, 2);
  assert.deepEqual(parsed.steps.map(shortcut.stepLabel),
    ['Click “Open reports”', 'Wait for Reports', 'Set Queue to “Support”']);
});

test('risky clicks are handed back and variants share a shape', () => {
  const step = (name) => ({ kind: 'click', route: '/', target: { role: 'button', name } });
  assert.ok(shortcut.isConsequential(step('Place order')));
  assert.ok(shortcut.isConsequential(step('Delete')));
  assert.ok(!shortcut.isConsequential(step('Apply filters')));
  assert.equal(shortcut.stepLabel(step('Send invoice')), 'You click “Send invoice”');
  const pick = (value) => ({ kind: 'select', route: '/', target: { role: 'select', name: 'Queue' }, value, label: value });
  assert.equal(shortcut.signature('o', '/', [pick('a')]), shortcut.signature('o', '/', [pick('b')]));
});

test('names read well for fixed values, questions and real-site labels', () => {
  const t = (role, name) => ({ role, name });
  const nav = (route) => ({ kind: 'navigation', route });
  const pick = (name, label, options) => ({ kind: 'select', route: '/', target: t('select', name), value: label, label, ...(options ? { options } : {}) });
  const click = (name) => ({ kind: 'click', route: '/', target: t('button', name) });
  assert.equal(shortcut.shortcutName('/', [click('Open reports'), nav('/reports.html'), pick('Date range', 'Last 7 days'), pick('Queue', 'Support'), click('Apply filters')]),
    'Reports: Last 7 days, Support');
  assert.equal(shortcut.shortcutName('/web-form.html', [pick('Dropdown', 'One', [{ value: '1', label: 'One' }, { value: '2', label: 'Two' }]), click('Submit'), nav('/submitted-form.html')]),
    'Submitted form: Submit · asks for Dropdown');
  assert.equal(shortcut.shortcutName('/todomvc/#/', [{ kind: 'text', route: '/todomvc/#/', target: t('textbox', 'What needs to be done?') },
    { kind: 'click', route: '/todomvc/#/', target: t('link', 'Active') }, nav('/todomvc/#/active')]), 'Active · asks for What needs to be done?');
});
