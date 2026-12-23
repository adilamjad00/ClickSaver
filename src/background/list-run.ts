import { MAX_ROWS } from '../shared/list';
import type { ListView } from '../shared/list';
import type { Shortcut } from '../shared/shortcut';
import { cancelRun, checkValues, openAndRun, outcomeOf } from './replay';
import type { ReplayHooks, Values } from './replay';

/**
 * Runs one shortcut once per row of a pasted list. Row values stay in this module's memory.
 * Session storage holds only each row's outcome, so progress survives without the content.
 */
const LIST_KEY = 'listV1';

type Live = { view: ListView; values: Values[]; tabId?: number; canceled: boolean };
let live: Live | undefined;

const publish = (view: ListView) => chrome.storage.session.set({ [LIST_KEY]: view });

export async function listView(): Promise<ListView | null> {
  return ((await chrome.storage.session.get(LIST_KEY))[LIST_KEY] as ListView | undefined) ?? null;
}

export async function startList(shortcut: Shortcut, rows: unknown, hooks: ReplayHooks)
  : Promise<{ ok: true } | { ok: false; reason: 'busy' | 'rows' | 'context' | 'wrong-start'; row?: number }> {
  if (live?.view.stage === 'running') return { ok: false, reason: 'busy' };
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ROWS) return { ok: false, reason: 'rows' };
  if (shortcut.startRoute.includes(':id')) return { ok: false, reason: 'wrong-start' };
  if (!await hooks.isEnabled(shortcut.origin)) return { ok: false, reason: 'context' };
  const values = rows.map((row) => checkValues(shortcut, row));
  // Every row is checked before the first one runs.
  const bad = values.findIndex((row) => !row);
  if (bad >= 0) return { ok: false, reason: 'rows', row: bad };
  live = {
    values: values as Values[], canceled: false,
    view: { id: crypto.randomUUID(), shortcutId: shortcut.id, name: shortcut.name, stage: 'running', at: 0,
      rows: rows.map(() => ({ state: 'waiting' })) },
  };
  await publish(live.view);
  void work(live, shortcut, hooks);
  return { ok: true };
}

async function work(job: Live, shortcut: Shortcut, hooks: ReplayHooks) {
  const { view } = job;
  for (; view.at < view.rows.length; view.at += 1) {
    if (job.canceled) break;
    const row = view.rows[view.at];
    row.state = 'running';
    await publish(view);
    const started = await openAndRun(shortcut, hooks, { tabId: job.tabId, values: job.values[view.at],
      name: `${shortcut.name} · row ${view.at + 1} of ${view.rows.length}`.slice(0, 160) }).catch(() => ({ ok: false as const, reason: 'start' as const }));
    if ('tabId' in started && started.tabId !== undefined) job.tabId = started.tabId;
    if (started.ok && job.canceled) await cancelRun(job.tabId!, hooks);
    const result = started.ok ? await outcomeOf(job.tabId!, started.runId) : null;
    if (result?.stage === 'completed') {
      row.state = 'done';
      continue;
    }
    // Anything but a clean finish pauses the list, so an uncertain row is never followed by another.
    row.state = 'stopped';
    row.reason = started.ok ? result?.stage === 'canceled' ? 'canceled' : result?.reason ?? 'context' : started.reason;
    if (row.reason === 'canceled') job.canceled = true;
    break;
  }
  view.stage = job.canceled ? 'canceled' : view.at >= view.rows.length ? 'completed' : 'paused';
  if (view.stage === 'completed' || view.stage === 'canceled') job.values = [];
  await publish(view);
}

/** Leaves the stopped row as it is and carries on with the next one. */
export async function continueList(shortcut: Shortcut | undefined, hooks: ReplayHooks): Promise<boolean> {
  if (!live || live.view.stage !== 'paused' || !shortcut || shortcut.id !== live.view.shortcutId) return false;
  live.view.at += 1;
  live.view.stage = 'running';
  void work(live, shortcut, hooks);
  return true;
}

export async function cancelList(hooks: ReplayHooks): Promise<boolean> {
  if (!live || (live.view.stage !== 'running' && live.view.stage !== 'paused')) return false;
  live.canceled = true;
  if (live.view.stage === 'paused') {
    live.view.stage = 'canceled';
    live.values = [];
    await publish(live.view);
  } else if (live.tabId !== undefined) await cancelRun(live.tabId, hooks);
  return true;
}

export async function closeList(): Promise<boolean> {
  if (live?.view.stage === 'running') return false;
  live = undefined;
  await chrome.storage.session.remove(LIST_KEY);
  return true;
}

/** Row values lived in the previous worker's memory, so an unfinished list cannot go on. */
export async function recoverList() {
  const view = await listView();
  if (!live && view && (view.stage === 'running' || view.stage === 'paused')) await publish({ ...view, stage: 'interrupted' });
}
