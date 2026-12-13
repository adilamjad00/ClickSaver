import { rolesFor } from '../shared/capture';
import type { Role, Target } from '../shared/capture';
import { routeOf, siteOrigin } from '../shared/site';
import {
  isConsequential, MAX_TEXT, STEP_PORT, STEP_TIMEOUT_MS, stepLabel, variablesOf,
} from '../shared/shortcut';
import type { RunStage, RunView, Shortcut, Step, StepResult, StopReason } from '../shared/shortcut';
import { countRun, getShortcut, repairStep } from './shortcuts';

const RUNS_KEY = 'runsV1';
const POLL_MS = 100;
const ACK_GRACE_MS = 3_000;

type RunRecord = RunView & {
  tabId: number;
  origin: string;
  shortcutId: string;
  cursor: number;
  actionId?: string;
};

type Control = { abort: AbortController; port?: chrome.runtime.Port };
/** Answers to a shortcut's questions, by step index. Held in memory only, never stored. */
export type Values = Record<number, string>;

export type ReplayHooks = {
  isEnabled(origin: string): Promise<boolean>;
  boundary(tabId: number, origin: string): Promise<void>;
};

const controls = new Map<number, Control>();
const documents = new Map<number, string>();
const answers = new Map<number, Values>();
let writes: Promise<unknown> = Promise.resolve();

function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const result = writes.then(operation);
  writes = result.catch(() => {});
  return result;
}

async function readRuns(): Promise<Record<string, RunRecord>> {
  const values = await chrome.storage.session.get(RUNS_KEY);
  return (values[RUNS_KEY] as Record<string, RunRecord> | undefined) ?? {};
}

function view(record: RunRecord): RunView {
  const { runId, name, stage, total, completed, step, reason, pick, resumable } = record;
  return { runId, name, stage, total, completed, ...(step ? { step } : {}), ...(reason ? { reason } : {}),
    ...(pick ? { pick } : {}), ...(resumable ? { resumable } : {}) };
}

function notify(tabId: number, run: RunView | null) {
  void chrome.tabs.sendMessage(tabId, { type: 'RUN_STATUS', run }, { frameId: 0 }).catch(() => {});
}

/** Persists the run before any dispatch so an interrupted worker can report uncertainty. */
function save(record: RunRecord, changes: Partial<RunRecord> = {}) {
  return serialized(async () => {
    const runs = await readRuns();
    const current = runs[record.tabId];
    if (current && current.runId !== record.runId) return false;
    if (current && isTerminal(current.stage)) return false;
    Object.assign(record, changes);
    for (const key of ['actionId', 'pick', 'step', 'reason', 'resumable'] as const) {
      if (record[key] === undefined) delete record[key];
    }
    runs[record.tabId] = record;
    await chrome.storage.session.set({ [RUNS_KEY]: runs });
    notify(record.tabId, view(record));
    return true;
  });
}

const isTerminal = (stage: RunStage) => stage !== 'running' && stage !== 'dispatching';

const DOCUMENTS_KEY = 'documentsV1';

async function storedDocuments(): Promise<Record<string, string>> {
  return ((await chrome.storage.session.get(DOCUMENTS_KEY))[DOCUMENTS_KEY] as Record<string, string> | undefined) ?? {};
}

/** Records the tab's current consented document. Persisted so a suspended worker can still run. */
export async function noteDocument(tabId: number, documentId: string) {
  documents.set(tabId, documentId);
  await serialized(async () => {
    const stored = await storedDocuments();
    await chrome.storage.session.set({ [DOCUMENTS_KEY]: { ...stored, [tabId]: documentId } });
  });
}

async function documentFor(tabId: number): Promise<string | undefined> {
  if (!documents.has(tabId)) {
    const stored = (await storedDocuments())[tabId];
    if (typeof stored === 'string') documents.set(tabId, stored);
  }
  return documents.get(tabId);
}

export function isRunning(tabId: number) {
  return controls.has(tabId);
}

export async function runView(tabId: number): Promise<RunView | null> {
  const record = (await readRuns())[tabId];
  return record ? view(record) : null;
}

/** Checks the answers against the shortcut's questions. Choices must be remembered options. */
export function checkValues(shortcut: Shortcut, values: unknown): Values | undefined {
  const given = values && typeof values === 'object' ? values as Record<string, unknown> : {};
  const checked: Values = {};
  for (const variable of variablesOf(shortcut.steps)) {
    const value = given[variable.index];
    if (typeof value !== 'string') return;
    if (variable.kind === 'choice' && !variable.options.some((option) => option.value === value)) return;
    if (variable.kind === 'text' && (value.length > MAX_TEXT || !value.trim())) return;
    checked[variable.index] = value;
  }
  return checked;
}

export type StartResult = { ok: true; runId: string } | { ok: false; reason: 'busy' | 'wrong-start' | 'context' | 'values' };

export async function startRun(tabId: number, shortcut: Shortcut, hooks: ReplayHooks, values: unknown = {}, from = 0)
  : Promise<StartResult> {
  if (controls.has(tabId)) return { ok: false, reason: 'busy' };
  const existing = (await readRuns())[tabId];
  if (existing && !isTerminal(existing.stage)) return { ok: false, reason: 'busy' };
  const checked = checkValues(shortcut, values);
  if (!checked) return { ok: false, reason: 'values' };
  const tab = await chrome.tabs.get(tabId).catch(() => undefined);
  if (!tab || tab.incognito || siteOrigin(tab.url) !== shortcut.origin
    || !await documentFor(tabId) || !await hooks.isEnabled(shortcut.origin)) return { ok: false, reason: 'context' };
  const expected = from === 0 ? shortcut.startRoute : shortcut.steps[from]?.route;
  if (tab.status !== 'complete' || !expected || routeOf(tab.url) !== expected) {
    return { ok: false, reason: 'wrong-start' };
  }

  const control: Control = { abort: new AbortController() };
  controls.set(tabId, control);
  answers.set(tabId, checked);
  const record: RunRecord = {
    runId: crypto.randomUUID(), tabId, origin: shortcut.origin, shortcutId: shortcut.id, name: shortcut.name,
    stage: 'running', total: shortcut.steps.length, completed: from, cursor: from,
  };
  await serialized(async () => {
    const runs = await readRuns();
    runs[tabId] = record;
    await chrome.storage.session.set({ [RUNS_KEY]: runs });
  });
  await hooks.boundary(tabId, shortcut.origin);
  notify(tabId, view(record));
  void drive(record, shortcut, control, hooks, checked);
  return { ok: true, runId: record.runId };
}

async function finish(record: RunRecord, stage: RunStage, hooks: ReplayHooks, reason?: StopReason, force = false,
  extra: Partial<RunRecord> = {}) {
  const control = controls.get(record.tabId);
  // After cancellation only the canceling caller may write the final state.
  if (control?.abort.signal.aborted && !force) return;
  await save(record, { stage, actionId: undefined, ...(reason ? { reason } : {}),
    ...(stage === 'completed' ? { step: undefined } : {}), ...extra });
  controls.delete(record.tabId);
  await hooks.boundary(record.tabId, record.origin).catch(() => {});
}

async function contextValid(record: RunRecord, hooks: ReplayHooks) {
  const tab = await chrome.tabs.get(record.tabId).catch(() => undefined);
  return !!tab && !tab.incognito && siteOrigin(tab.url) === record.origin && await hooks.isEnabled(record.origin);
}

async function drive(record: RunRecord, shortcut: Shortcut, control: Control, hooks: ReplayHooks, values: Values) {
  const { signal } = control.abort;
  try {
    for (let index = record.cursor; index < shortcut.steps.length; index += 1) {
      const step = shortcut.steps[index];
      if (signal.aborted) return;
      if (!await contextValid(record, hooks)) return await finish(record, 'stopped', hooks, 'context');
      if (!await save(record, { cursor: index, stage: 'running', step: stepLabel(step) })) return;

      if (step.kind === 'navigation') {
        const arrived = await waitForRoute(record, step.route, signal);
        if (signal.aborted) return;
        if (arrived !== true) return await finish(record, 'stopped', hooks, arrived);
        await save(record, { completed: index + 1 });
        continue;
      }

      const documentId = await documentFor(record.tabId);
      const tab = await chrome.tabs.get(record.tabId).catch(() => undefined);
      if (!documentId || routeOf(tab?.url) !== step.route) {
        return await finish(record, 'stopped', hooks, 'route');
      }
      const handoff = isConsequential(step);
      const actionId = crypto.randomUUID();
      // A handoff never dispatches, so it never leaves an uncertain action behind.
      if (!handoff && !await save(record, { stage: 'dispatching', actionId })) return;
      const result = await sendStep(record.tabId, documentId, actionId, step, control, values[index], handoff);
      if (signal.aborted) return;
      if (result === 'done') await save(record, { stage: 'running', completed: index + 1, actionId: undefined });
      else if (result === 'lost') return await finish(record, 'interrupted', hooks, 'uncertain');
      else {
        const pick = result === 'missing' || result === 'ambiguous' ? [...rolesFor(step.kind)] as Role[] : undefined;
        return await finish(record, 'stopped', hooks, result, false, pick ? { pick } : {});
      }
    }
    await finish(record, 'completed', hooks);
    await countRun(shortcut.id).catch(() => {});
  } catch {
    await finish(record, 'interrupted', hooks, 'uncertain');
  }
}

/** Waits for the tab to show `route` in a document whose content script answers. */
async function waitForRoute(record: RunRecord, route: Step['route'], signal: AbortSignal)
  : Promise<true | StopReason> {
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  while (!signal.aborted && Date.now() < deadline) {
    const tab = await chrome.tabs.get(record.tabId).catch(() => undefined);
    if (!tab || siteOrigin(tab.url) !== record.origin) return 'context';
    const documentId = documents.get(record.tabId);
    if (tab.status === 'complete' && routeOf(tab.url) === route && documentId) {
      const answered: unknown = await chrome.tabs.sendMessage(record.tabId, 'PING', { frameId: 0, documentId })
        .catch(() => undefined);
      if (answered === route) return true;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return 'navigation';
}

function sendStep(tabId: number, documentId: string, actionId: string, step: Step, control: Control,
  value: string | undefined, handoff: boolean): Promise<'done' | 'lost' | StopReason> {
  return new Promise((resolve) => {
    let settled = false;
    const port = chrome.tabs.connect(tabId, { frameId: 0, documentId, name: STEP_PORT });
    control.port = port;
    const settle = (result: 'done' | 'lost' | StopReason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      control.port = undefined;
      port.disconnect();
      resolve(result);
    };
    const timer = setTimeout(() => settle('lost'), STEP_TIMEOUT_MS + ACK_GRACE_MS);
    port.onMessage.addListener((message: StepResult) => {
      if (message?.actionId !== actionId) return;
      settle(message.status === 'done' ? 'done' : message.reason);
    });
    port.onDisconnect.addListener(() => {
      // No receiver means the step never reached a document, so nothing was dispatched.
      const missing = chrome.runtime.lastError?.message?.includes('Receiving end does not exist');
      settle(missing ? 'context' : handoff ? 'handoff' : 'lost');
    });
    port.postMessage({ actionId, step, timeout: STEP_TIMEOUT_MS, ...(value !== undefined ? { value } : {}),
      ...(handoff ? { mode: 'handoff' } : {}) });
  });
}

/** Stops a run. A run stopped mid-dispatch reports that its action may have happened. */
export async function cancelRun(tabId: number, hooks: ReplayHooks, reason?: StopReason) {
  const control = controls.get(tabId);
  const record = (await readRuns())[tabId];
  if (!control || !record || isTerminal(record.stage)) return false;
  control.abort.abort();
  control.port?.disconnect();
  const uncertain = record.stage === 'dispatching';
  await finish(record, reason ? 'stopped' : 'canceled', hooks, uncertain ? 'uncertain' : reason, true);
  return true;
}

export async function closeRun(tabId: number) {
  return serialized(async () => {
    const runs = await readRuns();
    if (!runs[tabId] || !isTerminal(runs[tabId].stage)) return false;
    delete runs[tabId];
    await chrome.storage.session.set({ [RUNS_KEY]: runs });
    return true;
  });
}

/**
 * Applies the control the user picked to a stopped run's pending step. Nothing was
 * dispatched for that step, so continuing from it cannot repeat an action.
 */
export async function repairRun(tabId: number, target: unknown): Promise<boolean> {
  const record = (await readRuns())[tabId];
  if (!record || record.stage !== 'stopped' || !record.pick || controls.has(tabId)) return false;
  const fixed = await repairStep(record.shortcutId, record.cursor, target as Target);
  if (!fixed) return false;
  return serialized(async () => {
    const runs = await readRuns();
    const current = runs[tabId];
    if (current?.runId !== record.runId) return false;
    delete current.pick;
    delete current.reason;
    current.resumable = true;
    current.name = fixed.name;
    await chrome.storage.session.set({ [RUNS_KEY]: runs });
    notify(tabId, view(current));
    return true;
  });
}

export async function resumeRun(tabId: number, hooks: ReplayHooks): Promise<StartResult | false> {
  const record = (await readRuns())[tabId];
  if (!record?.resumable) return false;
  const shortcut = await getShortcut(record.shortcutId);
  if (!shortcut) return false;
  return startRun(tabId, shortcut, hooks, answers.get(tabId) ?? {}, record.cursor);
}

export async function stopRuns(predicate: (origin: string, shortcutId: string) => boolean,
  hooks: ReplayHooks, reason: StopReason) {
  const runs = await readRuns();
  await Promise.all(Object.values(runs).filter((run) => predicate(run.origin, run.shortcutId))
    .map((run) => cancelRun(run.tabId, hooks, reason)));
}

export async function forgetTab(tabId: number, hooks: ReplayHooks) {
  documents.delete(tabId);
  answers.delete(tabId);
  await serialized(async () => {
    const stored = await storedDocuments();
    delete stored[tabId];
    await chrome.storage.session.set({ [DOCUMENTS_KEY]: stored });
  });
  await cancelRun(tabId, hooks, 'context');
  await closeRun(tabId);
}

/** A fresh worker has no live drivers, so any stored active run was interrupted. */
export async function recoverRuns() {
  await serialized(async () => {
    const runs = await readRuns();
    let changed = false;
    for (const run of Object.values(runs)) {
      if (isTerminal(run.stage) || controls.has(run.tabId)) continue;
      run.stage = run.stage === 'dispatching' ? 'interrupted' : 'stopped';
      run.reason = 'restarted';
      delete run.actionId;
      changed = true;
      notify(run.tabId, view(run));
    }
    if (changed) await chrome.storage.session.set({ [RUNS_KEY]: runs });
  });
}
