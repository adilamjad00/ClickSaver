import { rolesFor } from '../shared/capture';
import type { Role, Target } from '../shared/capture';
import { openableRoute, routeOf, siteOrigin } from '../shared/site';
import {
  hasTarget, isConsequential, MAX_TEXT, STEP_PORT, STEP_TIMEOUT_MS, originsOf, stepLabel, variablesOf,
} from '../shared/shortcut';
import type { ActionStep, RunStage, RunView, Shortcut, Step, StepResult, StopReason } from '../shared/shortcut';
import { countRun, getShortcut, rememberAnswers, repairStep } from './shortcuts';

const RUNS_KEY = 'runsV1';
const POLL_MS = 100;
const ACK_GRACE_MS = 3_000;
const NAVIGATION_TIMEOUT_MS = 12_000;
/** How long a page gets to appear by itself before a run opens it. */
const OPEN_AFTER_MS = 1_200;
/** A click may reload the same page. Give the reload this long to begin before trusting the page. */
const RELOAD_GRACE_MS = 1_500;
/** Optional steps, and the check that ends a repeated section, wait less than required steps. */
const OPTIONAL_TIMEOUT_MS = 2_500;
const ROUND_PAUSE_MS = 500;

type RunRecord = RunView & {
  tabId: number;
  origin: string;
  shortcutId: string;
  cursor: number;
  startedAt: number;
  actionId?: string;
  guessTarget?: Target;
  /** Matching controls seen in the previous pass of an `each` loop. */
  matches?: number;
};

type Control = { abort: AbortController; port?: chrome.runtime.Port };
/** Answers to a shortcut's questions, by step index. Held in memory only, unless the user opted in to remembering them. */
export type Values = Record<number, string>;

export type ReplayHooks = {
  isEnabled(origin: string): Promise<boolean>;
  boundary(tabId: number, origin: string): Promise<void>;
};

const controls = new Map<number, Control>();
const documents = new Map<number, string>();
const answers = new Map<number, Values>();
const outcomes = new Map<string, Promise<RunView | null>>();
let writes: Promise<unknown> = Promise.resolve();

function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const result = writes.then(operation);
  writes = result.catch(() => {});
  return result;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const currentTab = (tabId: number) => chrome.tabs.get(tabId).catch(() => undefined);

async function readRuns(): Promise<Record<string, RunRecord>> {
  const values = await chrome.storage.session.get(RUNS_KEY);
  return (values[RUNS_KEY] as Record<string, RunRecord> | undefined) ?? {};
}

function view(record: RunRecord): RunView {
  const { runId, name, stage, total, completed, step, reason, pick, resumable, skipped, round, guess } = record;
  return { runId, name, stage, total, completed, ...(step ? { step } : {}), ...(reason ? { reason } : {}),
    ...(pick ? { pick } : {}), ...(resumable ? { resumable } : {}), ...(skipped ? { skipped } : {}),
    ...(round ? { round } : {}), ...(guess ? { guess } : {}) };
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
    for (const key of Object.keys(record) as (keyof RunRecord)[]) {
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

const isOver = (stage: RunStage) => stage === 'completed' || stage === 'canceled';

/** The run to show on a page. The outcome of a finished run does not follow the tab to other sites. */
export async function runViewOn(tabId: number, origin: string): Promise<RunView | null> {
  const record = (await readRuns())[tabId];
  if (!record) return null;
  if (isOver(record.stage)) {
    const shortcut = await getShortcut(record.shortcutId);
    if (!shortcut || !originsOf(shortcut).includes(origin)) return null;
  }
  return view(record);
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

export type StartFailure = 'busy' | 'wrong-start' | 'context' | 'values' | 'start';
export type StartResult = { ok: true; runId: string } | { ok: false; reason: StartFailure };
type StartOptions = { values?: unknown; from?: number; round?: number; skipped?: number; name?: string; startedAt?: number };

export async function startRun(tabId: number, shortcut: Shortcut, hooks: ReplayHooks, options: StartOptions = {})
  : Promise<StartResult> {
  const { from = 0 } = options;
  if (controls.has(tabId)) return { ok: false, reason: 'busy' };
  const existing = (await readRuns())[tabId];
  if (existing && !isTerminal(existing.stage)) return { ok: false, reason: 'busy' };
  const checked = checkValues(shortcut, options.values);
  if (!checked) return { ok: false, reason: 'values' };
  const tab = await currentTab(tabId);
  const first = shortcut.steps[from];
  const origin = from === 0 ? shortcut.origin : first?.origin ?? shortcut.origin;
  if (!tab || tab.incognito || siteOrigin(tab.url) !== origin
    || !await documentFor(tabId)) return { ok: false, reason: 'context' };
  // A task across sites needs every one of them, so a run never stops halfway for lack of access.
  for (const site of originsOf(shortcut)) {
    if (!await hooks.isEnabled(site)) return { ok: false, reason: 'context' };
  }
  const expected = from === 0 ? shortcut.startRoute : first?.route;
  if (tab.status !== 'complete' || !expected || routeOf(tab.url) !== expected) {
    return { ok: false, reason: 'wrong-start' };
  }
  // The checks above await, so a second request may have started meanwhile.
  if (controls.has(tabId)) return { ok: false, reason: 'busy' };

  const control: Control = { abort: new AbortController() };
  controls.set(tabId, control);
  answers.set(tabId, checked);
  const record: RunRecord = {
    runId: crypto.randomUUID(), tabId, origin: shortcut.origin, shortcutId: shortcut.id, name: options.name ?? shortcut.name,
    stage: 'running', total: shortcut.steps.length, completed: from, cursor: from, startedAt: options.startedAt ?? Date.now(),
    ...(options.round ? { round: options.round } : {}), ...(options.skipped ? { skipped: options.skipped } : {}),
  };
  await serialized(async () => {
    const runs = await readRuns();
    runs[tabId] = record;
    await chrome.storage.session.set({ [RUNS_KEY]: runs });
  });
  await rememberAnswers(shortcut, checked).catch(() => {});
  await hooks.boundary(tabId, shortcut.origin);
  notify(tabId, view(record));
  const outcome = drive(record, shortcut, control, hooks, checked).then(() => view(record), () => null);
  outcomes.set(record.runId, outcome);
  void outcome.then(() => setTimeout(() => outcomes.delete(record.runId), 60_000));
  return { ok: true, runId: record.runId };
}

/** Resolves with the final state of a run started by this worker. */
export async function outcomeOf(tabId: number, runId: string): Promise<RunView | null> {
  await outcomes.get(runId);
  // A canceled run's final state is written by the canceling caller, so read the stored record.
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const record = (await readRuns())[tabId];
    if (!record || record.runId !== runId) return null;
    if (isTerminal(record.stage)) return view(record);
    await sleep(POLL_MS);
  }
  return null;
}

/** Opens the shortcut's start page in a new or existing tab, waits for it, then runs. */
export async function openAndRun(shortcut: Shortcut, hooks: ReplayHooks, options: StartOptions & { tabId?: number } = {})
  : Promise<StartResult & { tabId?: number }> {
  if (!openableRoute(shortcut.startRoute)) return { ok: false, reason: 'wrong-start' };
  if (!checkValues(shortcut, options.values)) return { ok: false, reason: 'values' };
  if (!await hooks.isEnabled(shortcut.origin)) return { ok: false, reason: 'context' };
  const url = new URL(shortcut.startRoute, shortcut.origin).href;
  let { tabId } = options;
  const before = tabId === undefined ? undefined : await documentFor(tabId);
  if (tabId === undefined) tabId = (await chrome.tabs.create({ url, active: true })).id!;
  else {
    const current = await currentTab(tabId);
    if (!current) return { ok: false, reason: 'start' };
    // Going to a hash route from the same page would not reload it, so the last run's state would stay.
    if (current.url === url || (url.includes('#') && current.url?.split('#')[0] === url.split('#')[0])) {
      if (current.url !== url) await chrome.tabs.update(tabId, { url });
      await chrome.tabs.reload(tabId);
    } else await chrome.tabs.update(tabId, { url });
  }
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    await sleep(POLL_MS);
    const tab = await currentTab(tabId);
    if (!tab) return { ok: false, reason: 'start', tabId };
    const documentId = documents.get(tabId);
    if (tab.status !== 'complete' || !documentId || documentId === before) continue;
    if (siteOrigin(tab.url) !== shortcut.origin || routeOf(tab.url) !== shortcut.startRoute) continue;
    if (await ping(tabId, documentId) !== shortcut.startRoute) continue;
    return { ...await startRun(tabId, shortcut, hooks, options), tabId };
  }
  return { ok: false, reason: 'start', tabId };
}

const ping = (tabId: number, documentId: string): Promise<unknown> =>
  chrome.tabs.sendMessage(tabId, 'PING', { frameId: 0, documentId }).catch(() => undefined);

async function finish(record: RunRecord, stage: RunStage, hooks: ReplayHooks, reason?: StopReason, force = false,
  extra: Partial<RunRecord> = {}) {
  const control = controls.get(record.tabId);
  // After cancellation only the canceling caller may write the final state.
  if (control?.abort.signal.aborted && !force) return;
  await save(record, { stage, actionId: undefined, ...(reason ? { reason } : {}),
    ...(stage === 'completed' ? { step: undefined, round: undefined } : {}), ...extra });
  controls.delete(record.tabId);
  await hooks.boundary(record.tabId, record.origin).catch(() => {});
}

async function contextValid(record: RunRecord, origin: string, hooks: ReplayHooks) {
  const tab = await currentTab(record.tabId);
  return !!tab && !tab.incognito && siteOrigin(tab.url) === origin && await hooks.isEnabled(origin);
}

async function drive(record: RunRecord, shortcut: Shortcut, control: Control, hooks: ReplayHooks, values: Values) {
  const { signal } = control.abort;
  const { steps, loop } = shortcut;
  const originOf = (step: Step | undefined) => step?.origin ?? shortcut.origin;
  const complete = async () => {
    await finish(record, 'completed', hooks);
    if (record.stage === 'completed') await countRun(shortcut.id, Date.now() - record.startedAt).catch(() => {});
  };
  let index = record.cursor;
  let round = Math.max(0, (record.round ?? 1) - 1);
  let lastDocument: string | undefined;
  try {
    while (index < steps.length) {
      const step = steps[index];
      if (signal.aborted) return;
      const origin = originOf(step);
      const crossing = step.kind === 'navigation' && origin !== originOf(steps[index - 1]);
      if (!crossing && !await contextValid(record, origin, hooks)) return await finish(record, 'stopped', hooks, 'context');
      const inLoop = loop !== undefined && index >= loop.from && index <= loop.to;
      if (!await save(record, { cursor: index, completed: index, stage: 'running', step: stepLabel(step),
        round: inLoop ? round + 1 : undefined })) return;

      // Advances past `at`, going back to the start of a repeated section when it has more rounds.
      const advance = async (at: number) => {
        if (loop && at === loop.to && round + 1 < loop.max) {
          round += 1;
          index = loop.from;
          await sleep(ROUND_PAUSE_MS);
          await settled(record.tabId, signal);
        } else index = at + 1;
        await save(record, { completed: index, skipped: record.skipped });
      };

      if (step.kind !== 'navigation' && step.skip) {
        await advance(index);
        continue;
      }
      if (step.kind === 'navigation') {
        const previous = steps[index - 1];
        const samePage = previous !== undefined && previous.route === step.route && originOf(previous) === origin;
        const arrived = await waitForRoute(record, step, origin, crossing, samePage ? lastDocument : undefined, hooks, signal);
        if (signal.aborted) return;
        if (arrived !== true) return await finish(record, 'stopped', hooks, arrived);
        await advance(index);
        continue;
      }

      await settled(record.tabId, signal);
      if (signal.aborted) return;
      const documentId = await documentFor(record.tabId);
      const tab = await currentTab(record.tabId);
      if (!documentId || routeOf(tab?.url) !== step.route) {
        return await finish(record, 'stopped', hooks, 'route');
      }
      const handoff = isConsequential(step);
      const actionId = crypto.randomUUID();
      // A handoff never dispatches, so it never leaves an uncertain action behind.
      if (!handoff && !await save(record, { stage: 'dispatching', actionId })) return;
      lastDocument = documentId;
      const opensRound = loop !== undefined && index === loop.from;
      const each = loop?.mode === 'each' && opensRound;
      const optional = step.onMissing !== undefined || (opensRound && round > 0);
      const result = await sendStep(record.tabId, documentId, control, {
        actionId, step, timeout: optional ? OPTIONAL_TIMEOUT_MS : STEP_TIMEOUT_MS,
        ...(values[index] !== undefined ? { value: values[index] } : {}), ...(handoff ? { mode: 'handoff' } : {}),
        ...(each ? { nth: round, ...(round > 0 && record.matches ? { expect: record.matches } : {}) } : {}),
      });
      if (signal.aborted) return;
      if (result === 'lost') return await finish(record, 'interrupted', hooks, 'uncertain');
      if (result.status === 'done') {
        await save(record, { stage: 'running', actionId: undefined, ...(each ? { matches: result.count } : {}) });
        await advance(index);
        continue;
      }
      // Nothing was dispatched for this step, so the run may move on where the user allowed it.
      const gone = result.status === 'end' || result.reason === 'missing' || result.reason === 'disabled';
      if (gone && loop && opensRound && round > 0) {
        index = loop.to + 1;
        await save(record, { stage: 'running', actionId: undefined, completed: index });
        continue;
      }
      if (result.status === 'end') return await finish(record, 'stopped', hooks, 'missing');
      if (gone && step.onMissing === 'finish') return await complete();
      if (gone && step.onMissing === 'skip') {
        record.skipped = (record.skipped ?? 0) + 1;
        await save(record, { stage: 'running', actionId: undefined });
        await advance(index);
        continue;
      }
      return await finish(record, 'stopped', hooks, result.reason, false, fixFor(step, result));
    }
    await complete();
  } catch {
    await finish(record, 'interrupted', hooks, 'uncertain');
  }
}

/** What the user can do about a stopped step: confirm the likely control, or point at the right one. */
function fixFor(step: ActionStep, result: { reason: StopReason; guess?: Target }): Partial<RunRecord> {
  if (!hasTarget(step) || (result.reason !== 'missing' && result.reason !== 'ambiguous')) return {};
  const roles = [...rolesFor(step.kind)] as Role[];
  const guess = result.guess && roles.includes(result.guess.role) ? result.guess : undefined;
  return { pick: roles, ...(guess ? { guess: guess.name, guessTarget: guess } : {}) };
}

/** Waits, within a bound, for a page that is still loading, so a step never goes to a page on its way out. */
async function settled(tabId: number, signal: AbortSignal) {
  const deadline = Date.now() + NAVIGATION_TIMEOUT_MS;
  while (!signal.aborted && Date.now() < deadline) {
    const tab = await currentTab(tabId);
    if (!tab) return;
    const documentId = await documentFor(tabId);
    if (tab.status === 'complete' && documentId && await ping(tabId, documentId) !== undefined) return;
    await sleep(POLL_MS);
  }
}

/** Waits for the tab to show the step's page in a document whose content script answers. */
async function waitForRoute(record: RunRecord, step: Extract<Step, { kind: 'navigation' }>, origin: string, crossing: boolean,
  leaving: string | undefined, hooks: ReplayHooks, signal: AbortSignal): Promise<true | StopReason> {
  if (!await hooks.isEnabled(origin)) return 'context';
  const started = Date.now();
  let opened = false;
  while (!signal.aborted && Date.now() - started < NAVIGATION_TIMEOUT_MS) {
    const tab = await currentTab(record.tabId);
    const elapsed = Date.now() - started;
    if (!tab || (!crossing && siteOrigin(tab.url) !== origin)) return 'context';
    const documentId = documents.get(record.tabId);
    const here = siteOrigin(tab.url) === origin && routeOf(tab.url) === step.route;
    if (tab.status === 'complete' && here && documentId && !(leaving === documentId && elapsed < RELOAD_GRACE_MS)
      && await ping(record.tabId, documentId) === step.route) return true;
    if (step.open && !here && !opened && elapsed >= OPEN_AFTER_MS && tab.status === 'complete' && openableRoute(step.route)) {
      opened = true;
      await chrome.tabs.update(record.tabId, { url: new URL(step.route, origin).href });
    }
    await sleep(POLL_MS);
  }
  return 'navigation';
}

type StepRequest = { actionId: string; step: ActionStep; timeout: number; value?: string; mode?: string; nth?: number; expect?: number };

function sendStep(tabId: number, documentId: string, control: Control, request: StepRequest)
  : Promise<Omit<StepResult & { status: 'done' }, 'actionId'> | { status: 'end' } | { status: 'stopped'; reason: StopReason; guess?: Target } | 'lost'> {
  return new Promise((resolve) => {
    let done = false;
    const port = chrome.tabs.connect(tabId, { frameId: 0, documentId, name: STEP_PORT });
    control.port = port;
    const settle: typeof resolve = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      control.port = undefined;
      port.disconnect();
      resolve(result);
    };
    const timer = setTimeout(() => settle('lost'), request.timeout + ACK_GRACE_MS);
    port.onMessage.addListener((message: StepResult) => {
      if (message?.actionId === request.actionId) settle(message);
    });
    port.onDisconnect.addListener(() => {
      // No receiver means the step never reached a document, so nothing was dispatched.
      const missing = chrome.runtime.lastError?.message?.includes('Receiving end does not exist');
      settle(missing ? { status: 'stopped', reason: 'context' }
        : request.mode === 'handoff' ? { status: 'stopped', reason: 'handoff' } : 'lost');
    });
    port.postMessage(request);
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

/** Forgets a run that has ended. With `overOnly`, one that stopped and may still need the user is kept. */
export async function closeRun(tabId: number, overOnly = false) {
  return serialized(async () => {
    const runs = await readRuns();
    if (!runs[tabId] || !(overOnly ? isOver : isTerminal)(runs[tabId].stage)) return false;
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
  const fixed = await repairStep(record.shortcutId, record.cursor, target);
  if (!fixed) return false;
  return serialized(async () => {
    const runs = await readRuns();
    const current = runs[tabId];
    if (current?.runId !== record.runId) return false;
    for (const key of ['pick', 'reason', 'guess', 'guessTarget'] as const) delete current[key];
    current.resumable = true;
    await chrome.storage.session.set({ [RUNS_KEY]: runs });
    notify(tabId, view(current));
    return true;
  });
}

/** Accepts the control ClickSaver proposed for a stopped step, then continues from that step. */
export async function acceptGuess(tabId: number, hooks: ReplayHooks): Promise<StartResult | false> {
  const target = (await readRuns())[tabId]?.guessTarget;
  return target && await repairRun(tabId, target) ? resumeRun(tabId, hooks) : false;
}

export async function resumeRun(tabId: number, hooks: ReplayHooks): Promise<StartResult | false> {
  const record = (await readRuns())[tabId];
  if (!record?.resumable) return false;
  const shortcut = await getShortcut(record.shortcutId);
  if (!shortcut) return false;
  return startRun(tabId, shortcut, hooks, { values: answers.get(tabId) ?? {}, from: record.cursor, round: record.round,
    skipped: record.skipped, name: record.name, startedAt: record.startedAt });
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
