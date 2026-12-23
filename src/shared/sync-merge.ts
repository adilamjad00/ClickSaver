import { portable } from './portable';
import { parseShortcut } from './shortcut';
import type { Shortcut } from './shortcut';

export const ITEM_PREFIX = 's_';
export const GONE_PREFIX = 'd_';
/** Chrome's own limits for synced storage, with room for the key and JSON overhead. */
export const MAX_ITEM_BYTES = 7_900;
export const MAX_TOTAL_BYTES = 95_000;
const GONE_MS = 90 * 24 * 3_600_000;

export type Deleted = Record<string, number>;
export type SyncRecord = ReturnType<typeof toRecord>;

/** What travels between computers. Counts, reminders and remembered answers stay where they are. */
export function toRecord(shortcut: Shortcut) {
  return { ...portable(shortcut), id: shortcut.id, sourceId: shortcut.sourceId, updatedAt: shortcut.updatedAt };
}

const size = (key: string, value: unknown) => new TextEncoder().encode(key + JSON.stringify(value)).length;

/** The desired synced contents. Shortcuts that do not fit are reported, never truncated. */
export function toRemote(shortcuts: readonly Shortcut[], deleted: Deleted): { items: Record<string, unknown>; tooLarge: number } {
  const items: Record<string, unknown> = {};
  let total = 0;
  let tooLarge = 0;
  for (const [id, at] of Object.entries(deleted)) {
    items[GONE_PREFIX + id] = at;
    total += size(GONE_PREFIX + id, at);
  }
  for (const shortcut of shortcuts) {
    const record = toRecord(shortcut);
    const bytes = size(ITEM_PREFIX + shortcut.id, record);
    if (bytes > MAX_ITEM_BYTES || total + bytes > MAX_TOTAL_BYTES) tooLarge += 1;
    else {
      items[ITEM_PREFIX + shortcut.id] = record;
      total += bytes;
    }
  }
  return { items, tooLarge };
}

/** Combines both sides. The newer edit of a shortcut wins, and a deletion wins over older edits. */
export function mergeRemote(local: readonly Shortcut[], localDeleted: Deleted, remote: Record<string, unknown>, now: number)
  : { shortcuts: Shortcut[]; deleted: Deleted } {
  const deleted: Deleted = { ...localDeleted };
  for (const [key, at] of Object.entries(remote)) {
    if (!key.startsWith(GONE_PREFIX) || typeof at !== 'number') continue;
    const id = key.slice(GONE_PREFIX.length);
    deleted[id] = Math.max(deleted[id] ?? 0, at);
  }
  const merged = new Map(local.map((item) => [item.id, item]));
  for (const [key, value] of Object.entries(remote)) {
    if (!key.startsWith(ITEM_PREFIX)) continue;
    const incoming = parseShortcut(value);
    if (!incoming || ITEM_PREFIX + incoming.id !== key) continue;
    const mine = merged.get(incoming.id);
    if (!mine) merged.set(incoming.id, incoming);
    else if (incoming.updatedAt > mine.updatedAt) {
      const { runs, repairs, savedMs, lastRunAt, offer, remember, reminder } = mine;
      merged.set(incoming.id, parseShortcut({ ...incoming, runs, repairs, savedMs, lastRunAt, offer, remember, reminder }) ?? mine);
    }
  }
  const shortcuts = [...merged.values()].filter((item) => (deleted[item.id] ?? 0) < item.updatedAt);
  const kept = Object.entries(deleted).filter(([id, at]) => now - at < GONE_MS && !shortcuts.some((item) => item.id === id));
  return { shortcuts, deleted: Object.fromEntries(kept) };
}
