import { decodeEvent } from '../shared/capture';
import { IDLE_CLOSE_MS, qualifyingOccurrence } from '../shared/detect';
import { shortcutView } from '../shared/shortcut';
import { hostPattern, routeOf, siteOrigin } from '../shared/site';
import { WORKER_STATUS_REQUEST } from '../shared/status';
import type { WorkerStatus } from '../shared/status';
import { appendObservation, clearObservations, readTrace } from './capture-store';
import type { Observation } from './capture-store';
import {
  cancelRun, closeRun, forgetTab, isRunning, noteDocument, recoverRuns, repairRun, resumeRun, runView, startRun, stopRuns,
} from './replay';
import type { ReplayHooks } from './replay';
import {
  clearSuggestions, createSuggestion, deleteShortcut, dismissSuggestion, getShortcut, listShortcuts,
  pendingSuggestion, readSuggestions, saveSuggestion, suggestionView,
} from './shortcuts';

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
  return (await enabledOrigins()).includes(origin) && await granted(origin);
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

/** Offers a suggestion once a closed occurrence is the third of its shape. */
async function detect(observation: Pick<Observation, 'origin' | 'tabId' | 'documentId'>, endIds: string[], now?: number) {
  const suggestions = await readSuggestions();
  const trace = (await readTrace()).filter((item) => item.origin === observation.origin && item.id);
  const occurrence = qualifyingOccurrence(trace, endIds, (key) => {
    const existing = suggestions.find((item) => item.key === key);
    if (!existing) return 0;
    return existing.status === 'deleted' ? existing.at : undefined;
  }, now);
  if (!occurrence) return;
  const suggestion = await createSuggestion(occurrence.key, occurrence.origin, occurrence.startRoute, occurrence.steps);
  if (!suggestion) return;
  void chrome.tabs.sendMessage(observation.tabId, { type: 'SHOW_SUGGESTION', suggestion: suggestionView(suggestion) },
    { frameId: 0, documentId: observation.documentId }).catch(() => {});
}

// A task that ends in a pause is checked once the pause is long enough to close it.
const idleTimers = new Map<number, ReturnType<typeof setTimeout>>();
function watchIdle(observation: Observation) {
  clearTimeout(idleTimers.get(observation.tabId));
  idleTimers.set(observation.tabId, setTimeout(() => {
    idleTimers.delete(observation.tabId);
    void serialize(async () => {
      const last = (await readTrace()).findLast((item) => item.tabId === observation.tabId);
      if (last?.id !== observation.id || isRunning(observation.tabId)) return;
      await detect(observation, [observation.id], Date.now());
    }).catch(() => {});
  }, IDLE_CLOSE_MS + 250));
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
  await clearSuggestions((item) => item.origin === origin);
  await syncRegistration(remaining);
  // Other enabled origins on the same host share the host permission.
  if (removePermission && !remaining.some((item) => hostPattern(item) === hostPattern(origin))) {
    await chrome.permissions.remove({ origins: [hostPattern(origin)] }).catch(() => false);
  }
}

async function changedAccess(tabId: number, expectedOrigin: string, enable: boolean) {
  const tab = await chrome.tabs.get(tabId);
  const origin = siteOrigin(tab.url);
  if (!tab.active || tab.incognito || !origin || expectedOrigin !== origin) return false;

  if (!enable) {
    await disableOrigin(origin, true);
    return true;
  }

  const origins = await enabledOrigins();
  if (!await granted(origin)) return false;
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  const next = [...new Set([...origins, origin])];
  try {
    await syncRegistration(next);
    await chrome.storage.local.set({ [ENABLED_KEY]: next });
    await chrome.scripting.executeScript({ target: { tabId }, files: [contentFile] });
  } catch {
    await chrome.storage.local.set({ [ENABLED_KEY]: origins });
    await syncRegistration(origins).catch(() => {});
    return false;
  }

  const otherTabs = (await chrome.tabs.query({})).filter((candidate) => candidate.id !== tabId
    && candidate.id !== undefined && !candidate.incognito && siteOrigin(candidate.url) === origin);
  await Promise.allSettled(otherTabs.map((candidate) => chrome.scripting.executeScript({
    target: { tabId: candidate.id! }, files: [contentFile],
  })));
  return true;
}

async function handlePopup(message: unknown) {
  if (message === WORKER_STATUS_REQUEST) {
    const status: WorkerStatus = { ready: true, version: chrome.runtime.getManifest().version };
    return status;
  }
  if (message === 'GET_SITE') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.id === undefined || tab.incognito) return null;
    const origin = siteOrigin(tab.url);
    if (!origin) return null;
    return { tabId: tab.id, origin, enabled: await siteEnabled(origin) };
  }
  if (!message || typeof message !== 'object' || !('type' in message)) return false;
  const tabId = 'tabId' in message && typeof message.tabId === 'number' && Number.isInteger(message.tabId)
    ? message.tabId : undefined;
  const id = 'id' in message && typeof message.id === 'string' && message.id.length <= 64 ? message.id : undefined;
  if (message.type === 'LIST_SHORTCUTS' && tabId !== undefined) {
    const tab = await chrome.tabs.get(tabId).catch(() => undefined);
    const origin = siteOrigin(tab?.url);
    if (!origin || tab?.incognito) return false;
    const { shortcuts, unreadable } = await listShortcuts();
    const suggestion = await pendingSuggestion(origin);
    return {
      route: routeOf(tab?.url) ?? null,
      shortcuts: shortcuts.filter((item) => item.origin === origin).map(shortcutView),
      total: shortcuts.length,
      unreadable,
      run: await runView(tabId),
      suggestion: suggestion ? suggestionView(suggestion) : null,
    };
  }
  if (message.type === 'RUN_SHORTCUT' && tabId !== undefined && 'shortcutId' in message
    && typeof message.shortcutId === 'string') {
    const shortcut = await getShortcut(message.shortcutId);
    if (!shortcut) return { ok: false, reason: 'missing' };
    return startRun(tabId, shortcut, hooks, 'values' in message ? message.values : {});
  }
  if (message.type === 'OPEN_START' && tabId !== undefined && 'shortcutId' in message
    && typeof message.shortcutId === 'string') {
    const shortcut = await getShortcut(message.shortcutId);
    const tab = await chrome.tabs.get(tabId).catch(() => undefined);
    if (!shortcut || !tab || siteOrigin(tab.url) !== shortcut.origin || isRunning(tabId)
      || shortcut.startRoute.includes(':id')) return false;
    await chrome.tabs.update(tabId, { url: new URL(shortcut.startRoute, shortcut.origin).href });
    return true;
  }
  if (message.type === 'CANCEL_RUN' && tabId !== undefined) return cancelRun(tabId, hooks);
  if (message.type === 'CLOSE_RUN' && tabId !== undefined) {
    const closed = await closeRun(tabId);
    if (closed) void chrome.tabs.sendMessage(tabId, { type: 'RUN_STATUS', run: null }, { frameId: 0 }).catch(() => {});
    return closed;
  }
  if (message.type === 'DELETE_SHORTCUT' && id) {
    await stopRuns((_, shortcutId) => shortcutId === id, hooks, 'deleted');
    return (await deleteShortcut(id)) !== undefined;
  }
  if (message.type === 'SAVE_CANDIDATE' && id) return (await saveSuggestion(id)) !== undefined;
  if (message.type === 'DISMISS_CANDIDATE' && id) return dismissSuggestion(id);
  if ((message.type === 'ENABLE_SITE' || message.type === 'DISABLE_SITE')
    && 'tabId' in message && typeof message.tabId === 'number' && Number.isInteger(message.tabId)
    && 'origin' in message && typeof message.origin === 'string') {
    return changedAccess(message.tabId, message.origin, message.type === 'ENABLE_SITE');
  }
  return false;
}

async function handleContent(message: unknown, sender: chrome.runtime.MessageSender) {
  const tabId = sender.tab?.id;
  const documentId = sender.documentId;
  const origin = siteOrigin(sender.url);
  if (tabId === undefined || !documentId || !origin || sender.origin !== origin
    || sender.frameId !== 0 || sender.documentLifecycle !== 'active' || sender.tab?.incognito) return false;
  if (!message || typeof message !== 'object' || !('type' in message)) return false;
  if (!await siteEnabled(origin)) return false;

  if (message.type === 'CAPTURE_READY') {
    await noteDocument(tabId, documentId);
    return true;
  }
  const id = 'id' in message && typeof message.id === 'string' && message.id.length <= 64 ? message.id : undefined;
  if (message.type === 'SAVE_CANDIDATE' && id) return (await saveSuggestion(id, origin)) !== undefined;
  if (message.type === 'DISMISS_CANDIDATE' && id) return dismissSuggestion(id, origin);
  if (message.type === 'CANCEL_RUN') return cancelRun(tabId, hooks);
  if (message.type === 'CLOSE_RUN') return closeRun(tabId);
  if (message.type === 'REPAIR_STEP' && 'target' in message) return repairRun(tabId, message.target);
  if (message.type === 'RESUME_RUN') return resumeRun(tabId, hooks);
  if (message.type === 'UI_STATE') {
    const suggestion = await pendingSuggestion(origin);
    return { run: await runView(tabId), suggestion: suggestion ? suggestionView(suggestion) : null };
  }
  if (message.type !== 'OBSERVE') return false;
  // Replay-generated page activity never feeds learning.
  if (isRunning(tabId)) return true;
  if (!sender.tab?.active || !('event' in message) || !('route' in message)) return false;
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
  });
  if (!stored) return true;
  // A return to the start page closes a task, and so does the end of a pause before this event.
  await detect(stored, [stored.id, ...(previous ? [previous.id] : [])]);
  watchIdle(stored);
  return true;
}

chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  const fromPopup = sender.url === chrome.runtime.getURL('popup.html');
  void serialize<unknown>(() => fromPopup ? handlePopup(message) : handleContent(message, sender))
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
  }).catch(() => {});
});

void recoverRuns().catch(() => {});

chrome.runtime.onStartup.addListener(() => {
  void serialize(async () => {
    await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    for (const origin of await enabledOrigins()) {
      if (!await granted(origin)) await disableOrigin(origin, false);
    }
  }).catch(() => {});
});
