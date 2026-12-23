import type { SyncStatus } from '../shared/messages';
import { mergeRemote, toRemote } from '../shared/sync-merge';
import { proView, readPolicy, readSettings } from './prefs';
import { replaceShortcuts } from './shortcuts';

/**
 * Copies shortcuts through Chrome's own sync storage. Google carries it under the user's
 * Chrome account; ClickSaver has no server. Off unless the user turns it on.
 */
const STATUS_KEY = 'syncStatusV1';

export async function syncStatus(): Promise<SyncStatus | null> {
  return ((await chrome.storage.local.get(STATUS_KEY))[STATUS_KEY] as SyncStatus | undefined) ?? null;
}

let running: Promise<void> | undefined;
let again = false;

/** Brings both sides together. Calls made while a sync is running lead to one more pass. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await pass();
    } while (again);
  })().finally(() => { running = undefined; });
  return running;
}

async function pass() {
  if (!(await readSettings()).sync || !(await proView()).unlocked || (await readPolicy()).disableSync) return;
  try {
    const remote = await chrome.storage.sync.get() as Record<string, unknown>;
    const { shortcuts, deleted } = await replaceShortcuts((local, gone) => mergeRemote(local, gone, remote, Date.now()));
    const { items, tooLarge } = toRemote(shortcuts, deleted);
    const changed = Object.fromEntries(Object.entries(items).filter(([key, value]) => !same(remote[key], value)));
    const stale = Object.keys(remote).filter((key) => /^[sd]_/.test(key) && !(key in items));
    if (stale.length) await chrome.storage.sync.remove(stale);
    if (Object.keys(changed).length) await chrome.storage.sync.set(changed);
    await chrome.storage.local.set({ [STATUS_KEY]: { at: Date.now(), ...(tooLarge ? { tooLarge } : {}) } satisfies SyncStatus });
  } catch (error) {
    await chrome.storage.local.set({ [STATUS_KEY]: { at: Date.now(),
      error: error instanceof Error ? error.message.slice(0, 200) : 'Chrome sync is unavailable.' } satisfies SyncStatus });
  }
}

// Chrome may return an object's keys in another order than they were stored in.
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const defined = (value: object) => Object.entries(value).filter(([, field]) => field !== undefined);
  const left = defined(a);
  return left.length === defined(b).length && left.every(([key, value]) => same(value, (b as Record<string, unknown>)[key]));
}

export function startSync() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' && !(area === 'local' && 'shortcutsV1' in changes)) return;
    // Group quick edits into one write; Chrome limits how often synced storage may change.
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 1_500);
  });
  void syncNow();
}

export const clearRemote = () => chrome.storage.sync.clear();
