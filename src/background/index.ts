import { decodeEvent } from '../shared/capture';
import { qualifyingOccurrence } from '../shared/detect';
import type { Edit } from '../shared/edit';
import { exportFile, readImport, shareCode } from '../shared/portable';
import { shortcutView } from '../shared/shortcut';
import type { OfferView, Shortcut } from '../shared/shortcut';
import { hostPattern, openableRoute, routeOf, siteOrigin } from '../shared/site';
import { WORKER_STATUS_REQUEST } from '../shared/status';
import type { WorkerStatus } from '../shared/status';
import { appendObservation, clearObservations, readTrace } from './capture-store';
import type { Observation } from './capture-store';
import { cancelList, closeList, continueList, listView, recoverList, startList } from './list-run';
import {
  activateLicense, allowedByPolicy, pausedUntil, proView, readPolicy, readSettings, removeLicense, setPaused, writeSettings,
} from './prefs';
import { startReminders, syncReminders } from './reminders';
import {
  acceptGuess, cancelRun, closeRun, forgetTab, isRunning, noteDocument, openAndRun, recoverRuns, repairRun, resumeRun,
  runView, runViewOn, startRun, stopRuns,
} from './replay';
import type { ReplayHooks } from './replay';
import {
  addShortcuts, answersFor, clearStats, clearSuggestions, createSuggestion, deleteShortcut, dismissSuggestion,
  duplicateShortcut, editShortcut, getShortcut, listShortcuts, mergeInto, moveShortcut, pendingSuggestion,
  readStats, readSuggestions, saveSuggestion, suggestionView, undoDelete,
} from './shortcuts';
import { clearRemote, startSync, syncNow, syncStatus } from './sync';

const ENABLED_KEY = 'captureOriginsV1';
const SCRIPT_ID = 'clicksaver-capture';
const contentFile = 'content.js';
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.catch(() => {});
  return result;
}

async function enabledOrigins(): Promise<string[]> {
  const stored = await chrome.storage.local.get(ENABLED_KEY);
  return (stored[ENABLED_KEY] as string[] | undefined) ?? [];
}

const granted = (origin: string) => chrome.permissions.contains({ origins: [hostPattern(origin)] });

async function siteEnabled(origin: string) {
  return (await enabledOrigins()).includes(origin) && await granted(origin) && await allowedByPolicy(origin);
}

// Replay boundaries are queued rather than awaited, because replay calls can come from
// inside the serialized message handler.
const hooks: ReplayHooks = {
  isEnabled: siteEnabled,
  async boundary(tabId, origin) {
    void serialize(() => appendObservation({
      kind: 'boundary', origin, route: null, tabId, documentId: 'run', time: Date.now(), id: crypto.randomUUID(),
    })).catch(() => {});
  },
};

/** Offers a suggestion once a closed occurrence completes the number of repeats the user chose. */
async function detect(observation: Pick<Observation, 'origin' | 'tabId' | 'documentId'>, endIds: string[], now?: number) {
  const suggestions = await readSuggestions();
  const { repeats, idleSeconds } = await readSettings();
  const occurrence = qualifyingOccurrence(await readTrace(), endIds, (key) => {
    const existing = suggestions.find((item) => item.key === key);
    if (!existing) return 0;
    return existing.status === 'deleted' ? existing.at : undefined;
  }, now, { repeats, idleMs: idleSeconds * 1000 });
  if (!occurrence) return;
  const suggestion = await createSuggestion(occurrence, repeats);
  if (!suggestion) return;
  // The card of an earlier, finished run would otherwise come back over the suggestion.
  await closeRun(observation.tabId, true);
  void chrome.tabs.sendMessage(observation.tabId, { type: 'SHOW_SUGGESTION', suggestion: suggestionView(suggestion) },
    { frameId: 0, documentId: observation.documentId }).catch(() => {});
}

// A task that ends in a pause is checked once the pause is long enough to close it.
const idleTimers = new Map<number, ReturnType<typeof setTimeout>>();
async function watchIdle(observation: Observation) {
  const { idleSeconds } = await readSettings();
  clearTimeout(idleTimers.get(observation.tabId));
  idleTimers.set(observation.tabId, setTimeout(() => {
    idleTimers.delete(observation.tabId);
    void serialize(async () => {
      const last = (await readTrace()).findLast((item) => item.tabId === observation.tabId);
      if (last?.id !== observation.id || isRunning(observation.tabId)) return;
      await detect(observation, [observation.id], Date.now());
    }).catch(() => {});
  }, idleSeconds * 1000 + 250));
}

async function syncRegistration(origins: string[]) {
  const matches = [...new Set(origins.map(hostPattern))];
  const [current] = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (!matches.length) {
    if (current) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    return;
  }
  const script = { id: SCRIPT_ID, matches, js: [contentFile], runAt: 'document_idle' as const };
  if (current) await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);
}

async function stopCapture(origin?: string) {
  const tabs = await chrome.tabs.query({});
  await Promise.allSettled(tabs.filter((tab) => !origin || siteOrigin(tab.url) === origin)
    .map((tab) => tab.id === undefined ? undefined
      : chrome.tabs.sendMessage(tab.id, 'STOP_CAPTURE', { frameId: 0 })));
}

/** Turns learning off for one origin and clears its temporary history. Saved shortcuts stay. */
async function disableOrigin(origin: string, removePermission: boolean) {
  const origins = await enabledOrigins();
  const remaining = origins.filter((item) => item !== origin);
  if (remaining.length) await chrome.storage.local.set({ [ENABLED_KEY]: remaining });
  else await chrome.storage.local.remove(ENABLED_KEY);
  await stopRuns((runOrigin) => runOrigin === origin, hooks, 'context');
  await stopCapture(origin);
  await clearObservations((item) => item.origin === origin);
  await clearSuggestions((item) => item.origin === origin || item.steps.some((step) => step.origin === origin));
  await syncRegistration(remaining);
  // Other enabled origins on the same host share the host permission.
  if (removePermission && !remaining.some((item) => hostPattern(item) === hostPattern(origin))) {
    await chrome.permissions.remove({ origins: [hostPattern(origin)] }).catch(() => false);
  }
}

/** Starts learning on an origin the user just granted, in every tab that shows it. */
async function enableOrigin(origin: string) {
  if (!await granted(origin) || !await allowedByPolicy(origin)) return false;
  const origins = await enabledOrigins();
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  const next = [...new Set([...origins, origin])];
  try {
    await syncRegistration(next);
    await chrome.storage.local.set({ [ENABLED_KEY]: next });
  } catch {
    await chrome.storage.local.set({ [ENABLED_KEY]: origins });
    await syncRegistration(origins).catch(() => {});
    return false;
  }
  await injectOpenTabs([origin]);
  return true;
}

async function injectOpenTabs(origins: string[]) {
  const tabs = (await chrome.tabs.query({})).filter((tab) => tab.id !== undefined && !tab.incognito
    && origins.includes(siteOrigin(tab.url) ?? ''));
  await Promise.allSettled(tabs.map((tab) => chrome.scripting.executeScript({ target: { tabId: tab.id! }, files: [contentFile] })));
}

async function changedAccess(tabId: number, expectedOrigin: string, enable: boolean) {
  const tab = await chrome.tabs.get(tabId);
  const origin = siteOrigin(tab.url);
  if (!tab.active || tab.incognito || !origin || expectedOrigin !== origin) return false;
  if (enable) return enableOrigin(origin);
  await disableOrigin(origin, true);
  return true;
}

// Offers wait this long after the user ran or closed one, so a start page does not nag.
const OFFER_REST_MS = 10 * 60_000;
const OFFERS_KEY = 'offersV1';
/** Per tab: shortcuts not to offer for a while, and one a reminder asked to offer once. */
type OfferState = Record<number, { rest?: Record<string, number>; once?: string }>;

async function offerState(): Promise<OfferState> {
  return ((await chrome.storage.session.get(OFFERS_KEY))[OFFERS_KEY] as OfferState | undefined) ?? {};
}

async function offerFor(tabId: number, origin: string, route: string | undefined): Promise<OfferView | null> {
  const state = (await offerState())[tabId];
  const now = Date.now();
  const shortcut = (await listShortcuts()).shortcuts.find((item) => item.origin === origin && item.startRoute === route
    && (state?.once === item.id || (item.offer && (state?.rest?.[item.id] ?? 0) < now && (item.lastRunAt ?? 0) < now - OFFER_REST_MS)));
  if (!shortcut) return null;
  const { id, name, steps, variables, defaults } = shortcutView(shortcut, (await answersFor())[shortcut.id]);
  return { id, name, steps, variables, defaults };
}

async function restOffer(tabId: number, id: string) {
  const state = await offerState();
  await chrome.storage.session.set({ [OFFERS_KEY]: { ...state,
    [tabId]: { rest: { ...state[tabId]?.rest, [id]: Date.now() + OFFER_REST_MS } } } });
}

/** A clicked reminder opens the start page and offers the shortcut there. Running it stays the user's choice. */
async function openReminder(shortcut: Shortcut) {
  const route = openableRoute(shortcut.startRoute) ? shortcut.startRoute : '/';
  const tab = await chrome.tabs.create({ url: 'about:blank', active: true });
  if (route === shortcut.startRoute) {
    const state = await offerState();
    await chrome.storage.session.set({ [OFFERS_KEY]: { ...state, [tab.id!]: { once: shortcut.id } } });
  }
  await chrome.tabs.update(tab.id!, { url: new URL(route, shortcut.origin).href });
  if (tab.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true });
}

async function views() {
  const { shortcuts, unreadable } = await listShortcuts();
  const answers = await answersFor();
  return { all: shortcuts.map((item) => shortcutView(item, answers[item.id])), unreadable };
}

type Message = { type: string } & Record<string, unknown>;
const isMessage = (value: unknown): value is Message => !!value && typeof value === 'object' && 'type' in value && typeof value.type === 'string';
const text = (value: unknown, max = 64) => typeof value === 'string' && value.length > 0 && value.length <= max ? value : undefined;
const tabOf = (value: unknown) => typeof value === 'number' && Number.isInteger(value) ? value : undefined;
const unlocked = async () => (await proView()).unlocked;

/** Edits everyone can make. The rest belong to Pro. */
const FREE_EDITS = ['name', 'step'];
async function mayEdit(edit: Record<string, unknown>) {
  const step = edit.step as Record<string, unknown> | undefined;
  return (Object.keys(edit).every((key) => FREE_EDITS.includes(key)) && step?.onMissing === undefined) || await unlocked();
}

/** Work that opens pages or waits on the network. It must not hold up page messages, so it skips the queue. */
const DIRECT: Record<string, (message: Message) => Promise<unknown>> = {
  async RUN_ANYWHERE({ shortcutId, values, tabId }) {
    if (!await unlocked()) return { ok: false, reason: 'pro' };
    const shortcut = await getShortcut(text(shortcutId) ?? '');
    if (!shortcut) return { ok: false, reason: 'missing' };
    const tab = tabOf(tabId);
    if (tab !== undefined && isRunning(tab)) return { ok: false, reason: 'busy' };
    return openAndRun(shortcut, hooks, { values, tabId: tab });
  },
  async START_LIST({ shortcutId, rows }) {
    if (!await unlocked()) return { ok: false, reason: 'pro' };
    const shortcut = await getShortcut(text(shortcutId) ?? '');
    return shortcut ? startList(shortcut, rows, hooks) : { ok: false, reason: 'missing' };
  },
  async CONTINUE_LIST() {
    return continueList(await getShortcut((await listView())?.shortcutId ?? ''), hooks);
  },
  CANCEL_LIST: () => cancelList(hooks),
  async ACTIVATE({ key }) {
    const value = text(key, 200)?.trim();
    return value ? activateLicense(value) : 'invalid';
  },
  REMOVE_LICENSE: () => removeLicense(),
  async SYNC_NOW() {
    await syncNow();
    return syncStatus();
  },
};

async function handlePage(message: unknown) {
  if (message === WORKER_STATUS_REQUEST) {
    const status: WorkerStatus = { ready: true, version: chrome.runtime.getManifest().version };
    return status;
  }
  if (message === 'GET_SITE') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.id === undefined || tab.incognito) return null;
    const origin = siteOrigin(tab.url);
    if (!origin) return null;
    return { tabId: tab.id, origin, enabled: await siteEnabled(origin), blocked: !await allowedByPolicy(origin) };
  }
  if (!isMessage(message)) return false;
  const tabId = tabOf(message.tabId);
  const id = text(message.id);
  const origin = siteOrigin(text(message.origin, 300)) === message.origin ? message.origin as string | undefined : undefined;
  const { type } = message;

  if (type === 'LIST_SHORTCUTS' && tabId !== undefined) {
    const tab = await chrome.tabs.get(tabId).catch(() => undefined);
    const here = siteOrigin(tab?.url);
    if (!here || tab?.incognito) return false;
    const { all, unreadable } = await views();
    const suggestion = await pendingSuggestion(here);
    return {
      route: routeOf(tab?.url) ?? null,
      shortcuts: all.filter((item) => item.origin === here),
      total: all.length,
      unreadable,
      run: await runView(tabId),
      suggestion: suggestion ? suggestionView(suggestion) : null,
      pausedUntil: await pausedUntil(here),
    };
  }
  if (type === 'GET_LIBRARY') {
    const { all, unreadable } = await views();
    const sites = await Promise.all((await enabledOrigins()).map(async (site) => ({ origin: site, enabled: await siteEnabled(site),
      pausedUntil: await pausedUntil(site) })));
    return { shortcuts: all, unreadable, sites, stats: await readStats(), settings: await readSettings(), pro: await proView(),
      policy: await readPolicy(), list: await listView(), sync: await syncStatus(), version: chrome.runtime.getManifest().version };
  }
  if (type === 'RUN_SHORTCUT' && tabId !== undefined) {
    const shortcut = await getShortcut(text(message.shortcutId) ?? '');
    if (!shortcut) return { ok: false, reason: 'missing' };
    return startRun(tabId, shortcut, hooks, { values: message.values });
  }
  if (type === 'OPEN_START') {
    const shortcut = await getShortcut(text(message.shortcutId) ?? '');
    if (!shortcut || !openableRoute(shortcut.startRoute)) return false;
    const url = new URL(shortcut.startRoute, shortcut.origin).href;
    if (message.newTab === true) {
      await chrome.tabs.create({ url, active: true });
      return true;
    }
    const tab = tabId === undefined ? undefined : await chrome.tabs.get(tabId).catch(() => undefined);
    if (!tab || siteOrigin(tab.url) !== shortcut.origin || isRunning(tab.id!)) return false;
    await chrome.tabs.update(tab.id!, { url });
    return true;
  }
  if (type === 'CANCEL_RUN' && tabId !== undefined) return cancelRun(tabId, hooks);
  if (type === 'CLOSE_RUN' && tabId !== undefined) {
    const closed = await closeRun(tabId);
    if (closed) void chrome.tabs.sendMessage(tabId, { type: 'RUN_STATUS', run: null }, { frameId: 0 }).catch(() => {});
    return closed;
  }
  if (type === 'SAVE_CANDIDATE' && id) return (await saveSuggestion(id)) !== undefined;
  if (type === 'DISMISS_CANDIDATE' && id) return dismissSuggestion(id);
  if ((type === 'ENABLE_SITE' || type === 'DISABLE_SITE') && tabId !== undefined && origin) {
    return changedAccess(tabId, origin, type === 'ENABLE_SITE');
  }
  if (type === 'SITE_ON' && origin) return enableOrigin(origin);
  if (type === 'SITE_OFF' && origin) {
    await disableOrigin(origin, true);
    return true;
  }
  if (type === 'PAUSE_SITE' && origin) {
    await setPaused(origin, message.paused === true);
    // A pause must not join what came before it to what comes after.
    await clearObservations((item) => item.origin === origin);
    return true;
  }
  if (type === 'CLOSE_LIST') return closeList();
  if (type === 'SET_SETTINGS') {
    if ((message.settings as { sync?: unknown } | undefined)?.sync === true
      && (!await unlocked() || (await readPolicy()).disableSync)) return false;
    const settings = await writeSettings(message.settings);
    if (settings.sync) void syncNow();
    return settings;
  }
  if (type === 'CLEAR_REMOTE') {
    if ((await readSettings()).sync) return false;
    await clearRemote();
    return true;
  }
  if (type === 'CLEAR_LEARNING') {
    await clearObservations(() => true);
    await clearSuggestions(() => true);
    return true;
  }
  if (type === 'CLEAR_STATS') {
    await clearStats();
    return true;
  }
  if (type === 'EXPORT') {
    const wanted = Array.isArray(message.ids) ? message.ids : undefined;
    return exportFile((await listShortcuts()).shortcuts.filter((item) => !wanted || wanted.includes(item.id)));
  }
  if (type === 'SHARE' && id) {
    const shortcut = await getShortcut(id);
    return shortcut && await unlocked() && !(await readPolicy()).disableSharing ? shareCode(shortcut) : false;
  }
  if (type === 'IMPORT_PREVIEW' || type === 'IMPORT') {
    if (!await unlocked()) return false;
    const read = readImport(typeof message.text === 'string' ? message.text : '', () => crypto.randomUUID(), Date.now());
    if (!read) return false;
    const { shortcuts, rejected } = read;
    if (type === 'IMPORT_PREVIEW') return { shortcuts: shortcuts.map((item) => shortcutView(item)), rejected };
    // The user ticks the shortcuts to keep, by their place in the preview.
    const picked = Array.isArray(message.picked) ? message.picked : [];
    return addShortcuts(shortcuts.filter((_, index) => picked.includes(index)));
  }
  if (!id) return false;
  if (type === 'DELETE_SHORTCUT') {
    await stopRuns((_, shortcutId) => shortcutId === id, hooks, 'deleted');
    const deleted = (await deleteShortcut(id)) !== undefined;
    await syncReminders();
    return deleted;
  }
  if (type === 'UNDO_DELETE') {
    const restored = await undoDelete(id);
    await syncReminders();
    return restored;
  }
  if (type === 'MOVE_SHORTCUT') return moveShortcut(id, message.direction === 'up' ? 'up' : 'down');
  if (type === 'UPDATE_SHORTCUT' && message.edit && typeof message.edit === 'object') {
    if (!await mayEdit(message.edit as Record<string, unknown>)) return false;
    const updated = await editShortcut(id, message.edit as Edit);
    if (updated) await syncReminders();
    return updated !== undefined;
  }
  if (type === 'DUPLICATE_SHORTCUT') return await unlocked() ? await duplicateShortcut(id) ?? false : false;
  if (type === 'MERGE_SHORTCUT' && text(message.otherId)) {
    const merged = await unlocked() && await mergeInto(id, message.otherId as string);
    if (merged) await syncReminders();
    return merged;
  }
  return false;
}

async function handleContent(message: unknown, sender: chrome.runtime.MessageSender) {
  const tabId = sender.tab?.id;
  const documentId = sender.documentId;
  const origin = siteOrigin(sender.url);
  if (tabId === undefined || !documentId || !origin || sender.origin !== origin
    || sender.frameId !== 0 || sender.documentLifecycle !== 'active' || sender.tab?.incognito) return false;
  if (!isMessage(message)) return false;
  if (!await siteEnabled(origin)) return false;

  if (message.type === 'CAPTURE_READY') {
    await noteDocument(tabId, documentId);
    return true;
  }
  const id = text(message.id);
  if (message.type === 'SAVE_CANDIDATE' && id) return (await saveSuggestion(id, origin)) !== undefined;
  if (message.type === 'DISMISS_CANDIDATE' && id) return dismissSuggestion(id, origin);
  if (message.type === 'CANCEL_RUN') return cancelRun(tabId, hooks);
  if (message.type === 'CLOSE_RUN') return closeRun(tabId);
  if (message.type === 'REPAIR_STEP') return repairRun(tabId, message.target);
  if (message.type === 'ACCEPT_GUESS') return acceptGuess(tabId, hooks);
  if (message.type === 'RESUME_RUN') return resumeRun(tabId, hooks);
  if (message.type === 'UI_STATE') {
    const [run, suggestion] = [await runViewOn(tabId, origin), await pendingSuggestion(origin)];
    const offer = run || suggestion ? null : await offerFor(tabId, origin, routeOf((await chrome.tabs.get(tabId)).url));
    return { run, suggestion: suggestion ? suggestionView(suggestion) : null, offer, theme: (await readSettings()).theme };
  }
  if ((message.type === 'RUN_OFFER' || message.type === 'DISMISS_OFFER') && id) {
    // Only a shortcut this page is really being offered can be started from the page.
    const offer = await offerFor(tabId, origin, routeOf((await chrome.tabs.get(tabId)).url));
    const shortcut = offer?.id === id ? await getShortcut(id) : undefined;
    if (!shortcut) return false;
    if (message.type === 'RUN_OFFER') {
      const started = await startRun(tabId, shortcut, hooks, { values: message.values });
      if (started.ok) await restOffer(tabId, id);
      return started;
    }
    await restOffer(tabId, id);
    return true;
  }
  if (message.type !== 'OBSERVE') return false;
  // Replay-generated page activity never feeds learning, and neither does a paused site.
  if (isRunning(tabId) || await pausedUntil(origin)) return true;
  if (!sender.tab?.active) return false;
  const event = decodeEvent(message.event);
  if (!event) return false;
  const navigation = event.kind === 'navigation' || event.kind === 'boundary';
  const currentUrl = navigation ? (await chrome.tabs.get(tabId)).url : sender.url;
  if (siteOrigin(currentUrl) !== origin) return false;
  const route = routeOf(currentUrl) ?? null;
  if (route !== message.route) return false;
  const previous = (await readTrace()).findLast((item) => item.tabId === tabId);
  const stored = await appendObservation({
    ...event, origin, route, tabId, documentId, time: Date.now(), id: crypto.randomUUID(),
    ...(event.kind === 'navigation' && new URL(currentUrl!).search ? { query: true } : {}),
  });
  if (!stored) return true;
  // A return to the start page closes a task, and so does the end of a pause before this event.
  await detect(stored, [stored.id, ...(previous ? [previous.id] : [])]);
  await watchIdle(stored);
  return true;
}

const PAGES = ['popup.html', 'app.html'].map((page) => chrome.runtime.getURL(page));

chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  const fromPage = PAGES.includes(sender.url?.split(/[?#]/)[0] ?? '');
  const direct = fromPage && isMessage(message) && Object.hasOwn(DIRECT, message.type) ? DIRECT[message.type] : undefined;
  void (direct ? direct(message as Message)
    : serialize<unknown>(() => fromPage ? handlePage(message) : handleContent(message, sender)))
    .then(respond, () => respond(false));
  return true;
});

chrome.permissions.onRemoved.addListener(({ origins: removed }) => {
  if (!removed?.length) return;
  void serialize(async () => {
    for (const origin of await enabledOrigins()) {
      if (!await granted(origin)) await disableOrigin(origin, false);
    }
  }).catch(() => {});
});

chrome.tabs.onUpdated.addListener((tabId, { url }, tab) => {
  if (tab.active && siteOrigin(url)) {
    void chrome.tabs.sendMessage(tabId, 'CAPTURE_ROUTE_CHANGED', { frameId: 0 }).catch(() => {});
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  clearTimeout(idleTimers.get(tabId));
  idleTimers.delete(tabId);
  void serialize(async () => {
    await forgetTab(tabId, hooks);
    await clearObservations((item) => item.tabId === tabId);
    const { [tabId]: _closed, ...offers } = await offerState();
    await chrome.storage.session.set({ [OFFERS_KEY]: offers });
  }).catch(() => {});
});

/** Forgets origins whose access was taken away, then registers the page script for the rest. */
async function restoreSites() {
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  for (const origin of await enabledOrigins()) {
    if (!await granted(origin)) await disableOrigin(origin, false);
  }
  const origins = await enabledOrigins();
  await syncRegistration(origins);
  return origins;
}

void recoverRuns().catch(() => {});
void recoverList().catch(() => {});
startReminders(openReminder);
startSync();

chrome.runtime.onStartup.addListener(() => void serialize(restoreSites).catch(() => {}));

chrome.runtime.onInstalled.addListener(({ reason }) => {
  // Chrome drops registered page scripts when an extension updates, so put them back.
  void serialize(async () => injectOpenTabs(await restoreSites())).catch(() => {});
  if (reason === 'install') void chrome.tabs.create({ url: 'app.html#welcome' });
});
