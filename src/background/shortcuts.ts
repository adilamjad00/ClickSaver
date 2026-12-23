import { decodeTarget, rolesFor } from '../shared/capture';
import type { Target } from '../shared/capture';
import { applyEdit, mergeShortcuts } from '../shared/edit';
import type { Edit } from '../shared/edit';
import {
  hasTarget, parseShortcut, shortcutName, SHORTCUT_VERSION, signature, stepLabel, variablesOf,
} from '../shared/shortcut';
import type { Shortcut, Step, SuggestionView } from '../shared/shortcut';
import { addRun, EMPTY_STATS, savedBy } from '../shared/stats';
import type { Stats } from '../shared/stats';
import type { Deleted } from '../shared/sync-merge';

const SHORTCUTS_KEY = 'shortcutsV1';
const SUGGESTIONS_KEY = 'suggestionsV1';
const ANSWERS_KEY = 'answersV1';
const STATS_KEY = 'statsV1';
const DELETED_KEY = 'deletedV1';
export const MAX_SHORTCUTS = 200;
const MAX_SUGGESTIONS = 50;
const UNDO_MS = 10_000;

export type Suggestion = {
  id: string;
  key: string;
  origin: string;
  startRoute: string;
  steps: Step[];
  name: string;
  status: 'pending' | 'dismissed' | 'saved' | 'deleted';
  /** Occurrences that start before this time cannot satisfy a new suggestion for the key. */
  at: number;
  repeats?: number;
  manualMs?: number;
};

export async function fingerprint(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function readLocal<T>(key: string, fallback: T): Promise<T> {
  return ((await chrome.storage.local.get(key))[key] as T | undefined) ?? fallback;
}

// Runs finish outside the message queue, so every read-then-write of saved data takes its turn here.
let writes: Promise<unknown> = Promise.resolve();
function exclusive<T>(operation: () => Promise<T>): Promise<T> {
  const result = writes.then(operation);
  writes = result.catch(() => {});
  return result;
}

async function storedShortcuts(): Promise<unknown[]> {
  const items = await readLocal<unknown>(SHORTCUTS_KEY, []);
  return Array.isArray(items) ? items : [];
}

const store = (items: unknown[]) => chrome.storage.local.set({ [SHORTCUTS_KEY]: items });

/** Valid shortcuts, plus a count of records this version cannot read. Unknown records are kept. */
export async function listShortcuts(): Promise<{ shortcuts: Shortcut[]; unreadable: number }> {
  const items = await storedShortcuts();
  const shortcuts = items.map(parseShortcut).filter((item): item is Shortcut => item !== undefined);
  return { shortcuts, unreadable: items.length - shortcuts.length };
}

export async function getShortcut(id: string): Promise<Shortcut | undefined> {
  return (await listShortcuts()).shortcuts.find((item) => item.id === id);
}

export async function readSuggestions(): Promise<Suggestion[]> {
  const values = await chrome.storage.session.get(SUGGESTIONS_KEY);
  return (values[SUGGESTIONS_KEY] as Suggestion[] | undefined) ?? [];
}

/** The toolbar badge counts suggestions that are still waiting for an answer. */
async function writeSuggestions(items: Suggestion[]) {
  const kept = items.slice(-MAX_SUGGESTIONS);
  await chrome.storage.session.set({ [SUGGESTIONS_KEY]: kept });
  const waiting = kept.filter((item) => item.status === 'pending').length;
  await chrome.action.setBadgeBackgroundColor({ color: '#d4ff3f' });
  await chrome.action.setBadgeTextColor({ color: '#111311' });
  await chrome.action.setBadgeText({ text: waiting ? String(waiting) : '' });
}

export async function pendingSuggestion(origin: string): Promise<Suggestion | undefined> {
  return (await readSuggestions()).findLast((item) => item.status === 'pending'
    && (item.origin === origin || item.steps.some((step) => step.origin === origin)));
}

export async function createSuggestion(
  found: { key: string; origin: string; startRoute: string; steps: Step[]; durationMs: number }, repeats: number,
): Promise<Suggestion | undefined> {
  const { key, origin, startRoute, steps, durationMs } = found;
  const suggestions = await readSuggestions();
  const existing = suggestions.find((item) => item.key === key);
  if (existing && existing.status !== 'deleted') return;
  const print = await fingerprint(key);
  if ((await listShortcuts()).shortcuts.some((item) => item.fingerprint === print)) return;
  const suggestion: Suggestion = {
    id: crypto.randomUUID(), key, origin, startRoute, steps,
    name: shortcutName(startRoute, steps), status: 'pending', at: Date.now(), repeats, manualMs: durationMs,
  };
  await writeSuggestions([...suggestions.filter((item) => item.key !== key), suggestion]);
  return suggestion;
}

export function suggestionView(item: Suggestion): SuggestionView {
  return { id: item.id, name: item.name, origin: item.origin, steps: item.steps.map(stepLabel),
    variables: variablesOf(item.steps), repeats: item.repeats ?? 3 };
}

const concerns = (item: Suggestion, origin: string | undefined) => !origin || item.origin === origin
  || item.steps.some((step) => step.origin === origin);

export async function dismissSuggestion(id: string, origin?: string): Promise<boolean> {
  const suggestions = await readSuggestions();
  const item = suggestions.find((entry) => entry.id === id && entry.status === 'pending');
  if (!item || !concerns(item, origin)) return false;
  item.status = 'dismissed';
  await writeSuggestions(suggestions);
  return true;
}

/** Saves once per suggestion ID, so repeated Save clicks return the same shortcut. */
export function saveSuggestion(id: string, origin?: string): Promise<string | undefined> {
  return exclusive(async () => {
    const suggestions = await readSuggestions();
    const item = suggestions.find((entry) => entry.id === id);
    if (!item || !concerns(item, origin)) return;
    const items = await storedShortcuts();
    const { shortcuts } = await listShortcuts();
    const print = await fingerprint(item.key);
    const existing = shortcuts.find((entry) => entry.sourceId === id || entry.fingerprint === print);
    if (existing) return existing.id;
    if (item.status !== 'pending' || items.length >= MAX_SHORTCUTS) return;
    const now = Date.now();
    const shortcut: Shortcut = {
      version: SHORTCUT_VERSION, id: crypto.randomUUID(), origin: item.origin, startRoute: item.startRoute,
      name: item.name, autoName: item.name, steps: item.steps, createdAt: now, updatedAt: now, fingerprint: print, sourceId: id,
      runs: 0, repairs: 0, savedMs: 0, ...(item.manualMs ? { manualMs: item.manualMs } : {}),
    };
    await store([...items, shortcut]);
    item.status = 'saved';
    await writeSuggestions(suggestions);
    return shortcut.id;
  });
}

// Deleted records wait here briefly for Undo. Memory only, so nothing deleted lingers on disk.
const undoable = new Map<string, { record: Shortcut; position: number; answers?: Record<number, string> }>();

export function deleteShortcut(id: string): Promise<Shortcut | undefined> {
  return exclusive(async () => {
    const items = await storedShortcuts();
    const position = items.findIndex((item) => parseShortcut(item)?.id === id);
    const shortcut = parseShortcut(items[position]);
    if (!shortcut) return;
    const { [id]: answers, ...otherAnswers } = await readLocal<Record<string, Record<number, string>>>(ANSWERS_KEY, {});
    await chrome.storage.local.set({
      [SHORTCUTS_KEY]: items.filter((_, index) => index !== position), [ANSWERS_KEY]: otherAnswers,
      [DELETED_KEY]: { ...await readLocal<Deleted>(DELETED_KEY, {}), [id]: Date.now() },
    });
    undoable.set(id, { record: shortcut, position, answers });
    setTimeout(() => undoable.delete(id), UNDO_MS);
    // Learning restarts for this workflow: earlier repeats cannot re-trigger the suggestion.
    const key = signature(shortcut.origin, shortcut.startRoute, shortcut.steps);
    const kept = (await readSuggestions()).filter((item) => item.key !== key);
    kept.push({
      id: crypto.randomUUID(), key, origin: shortcut.origin, startRoute: shortcut.startRoute,
      steps: shortcut.steps, name: shortcut.name, status: 'deleted', at: Date.now(),
    });
    await writeSuggestions(kept);
    return shortcut;
  });
}

export function undoDelete(id: string): Promise<boolean> {
  return exclusive(async () => {
    const entry = undoable.get(id);
    if (!entry) return false;
    undoable.delete(id);
    const items = await storedShortcuts();
    items.splice(entry.position, 0, { ...entry.record, updatedAt: Date.now() });
    const { [id]: _restored, ...deleted } = await readLocal<Deleted>(DELETED_KEY, {});
    await chrome.storage.local.set({
      [SHORTCUTS_KEY]: items, [DELETED_KEY]: deleted,
      ...(entry.answers ? { [ANSWERS_KEY]: { ...await readLocal(ANSWERS_KEY, {}), [id]: entry.answers } } : {}),
    });
    return true;
  });
}

/** Clears learning state. Saved shortcuts stay. */
export async function clearSuggestions(predicate: (item: Suggestion) => boolean) {
  await writeSuggestions((await readSuggestions()).filter((item) => !predicate(item)));
}

function updateShortcut(id: string, change: (shortcut: Shortcut) => Shortcut | undefined): Promise<Shortcut | undefined> {
  return exclusive(async () => {
    const items = await storedShortcuts();
    let updated: Shortcut | undefined;
    const next = items.map((item) => {
      const shortcut = parseShortcut(item);
      if (shortcut?.id !== id) return item;
      updated = change(shortcut);
      return updated ?? item;
    });
    if (updated) await store(next);
    return updated;
  });
}

export async function editShortcut(id: string, edit: Edit): Promise<Shortcut | undefined> {
  const updated = await updateShortcut(id, (shortcut) => applyEdit(shortcut, edit, Date.now()));
  // Turning an answer's memory off also forgets what was remembered.
  if (updated && (edit.remember !== undefined || edit.step)) await pruneAnswers(updated);
  return updated;
}

/** Moves a shortcut one place among those of its own site, which is the order the popup shows. */
export function moveShortcut(id: string, direction: 'up' | 'down'): Promise<boolean> {
  return exclusive(async () => {
    const items = await storedShortcuts();
    const parsed = items.map(parseShortcut);
    const from = parsed.findIndex((item) => item?.id === id);
    if (from < 0) return false;
    const siblings = parsed.flatMap((item, index) => item?.origin === parsed[from]!.origin ? [index] : []);
    const to = siblings[siblings.indexOf(from) + (direction === 'up' ? -1 : 1)];
    if (to === undefined) return false;
    [items[from], items[to]] = [items[to], items[from]];
    await store(items);
    return true;
  });
}

export function duplicateShortcut(id: string): Promise<string | undefined> {
  return exclusive(async () => {
    const items = await storedShortcuts();
    const position = items.findIndex((item) => parseShortcut(item)?.id === id);
    const source = parseShortcut(items[position]);
    if (!source || items.length >= MAX_SHORTCUTS) return;
    const { lastRunAt: _last, offer: _offer, reminder: _reminder, ...rest } = source;
    const now = Date.now();
    const copyId = crypto.randomUUID();
    items.splice(position + 1, 0, { ...rest, id: copyId, sourceId: copyId, name: `${source.name.slice(0, 113)} (copy)`,
      createdAt: now, updatedAt: now, runs: 0, repairs: 0, savedMs: 0 });
    await store(items);
    return copyId;
  });
}

export function mergeInto(id: string, otherId: string): Promise<boolean> {
  return exclusive(async () => {
    const items = await storedShortcuts();
    const find = (wanted: string) => items.map(parseShortcut).find((item) => item?.id === wanted);
    const into = find(id);
    const other = find(otherId);
    const merged = into && other && mergeShortcuts(into, other, Date.now());
    if (!merged) return false;
    await chrome.storage.local.set({
      [SHORTCUTS_KEY]: items.filter((item) => parseShortcut(item)?.id !== otherId)
        .map((item) => parseShortcut(item)?.id === id ? merged : item),
      [DELETED_KEY]: { ...await readLocal<Deleted>(DELETED_KEY, {}), [otherId]: Date.now() },
    });
    return true;
  });
}

/** Adds validated shortcuts. A shortcut that already exists with the same steps is left alone. */
export function addShortcuts(incoming: readonly Shortcut[]): Promise<{ added: number; duplicates: number; full: boolean }> {
  return exclusive(async () => {
    const items = await storedShortcuts();
    const known = new Set(items.map(parseShortcut).flatMap((item) => item ? [JSON.stringify([item.origin, item.name, item.steps])] : []));
    const fresh = incoming.filter((item) => !known.has(JSON.stringify([item.origin, item.name, item.steps])));
    const room = fresh.slice(0, Math.max(0, MAX_SHORTCUTS - items.length));
    if (room.length) await store([...items, ...room]);
    return { added: room.length, duplicates: incoming.length - fresh.length, full: room.length < fresh.length };
  });
}

/** Replaces the readable shortcuts with a merged set, keeping order and unreadable records. */
export function replaceShortcuts(merge: (shortcuts: Shortcut[], deleted: Deleted) => { shortcuts: Shortcut[]; deleted: Deleted }) {
  return exclusive(async () => {
    const items = await storedShortcuts();
    const current = items.map(parseShortcut);
    const readable = current.filter((item): item is Shortcut => item !== undefined);
    const before = await readLocal<Deleted>(DELETED_KEY, {});
    const { shortcuts, deleted } = merge(readable, before);
    const byId = new Map(shortcuts.map((item) => [item.id, item]));
    const kept = items.flatMap((item, index) => {
      const parsed = current[index];
      if (!parsed) return [item];
      const next = byId.get(parsed.id);
      byId.delete(parsed.id);
      return next ? [next] : [];
    });
    const next = [...kept, ...byId.values()].slice(0, MAX_SHORTCUTS);
    if (JSON.stringify([next, deleted]) !== JSON.stringify([items, before])) {
      await chrome.storage.local.set({ [SHORTCUTS_KEY]: next, [DELETED_KEY]: deleted });
    }
    return { shortcuts: next.map(parseShortcut).filter((item): item is Shortcut => item !== undefined), deleted };
  });
}

/**
 * Points one action step at a control the user picked. The step keeps its kind and must
 * act on a compatible role, so a repair cannot turn a click into a different action.
 */
export async function repairStep(id: string, index: number, value: unknown): Promise<Shortcut | undefined> {
  const target: Target | undefined = decodeTarget(value);
  if (!target) return;
  return updateShortcut(id, (shortcut) => {
    const step = shortcut.steps[index];
    if (!step || !hasTarget(step) || !rolesFor(step.kind).includes(target.role)) return;
    const steps = shortcut.steps.map((item, position) => position === index ? { ...step, target } as Step : item);
    return { ...shortcut, steps, repairs: shortcut.repairs + 1, updatedAt: Date.now() };
  });
}

/** Records a finished run. The time saved compares it with the median of the learning repeats. */
export async function countRun(id: string, runMs: number) {
  const now = Date.now();
  let saved = 0;
  const updated = await updateShortcut(id, (shortcut) => {
    saved = savedBy(shortcut.manualMs, runMs);
    return { ...shortcut, runs: shortcut.runs + 1, lastRunAt: now, savedMs: shortcut.savedMs + saved };
  });
  if (updated) await exclusive(async () => chrome.storage.local.set({ [STATS_KEY]: addRun(await readStats(), saved, now) }));
}

export const readStats = () => readLocal<Stats>(STATS_KEY, EMPTY_STATS);
export const clearStats = () => exclusive(() => chrome.storage.local.remove(STATS_KEY));

export async function answersFor(): Promise<Record<string, Record<number, string>>> {
  return readLocal(ANSWERS_KEY, {});
}

/** Keeps only the answers the user asked ClickSaver to remember for this shortcut. */
export function rememberAnswers(shortcut: Shortcut, values: Record<number, string>) {
  const { remember } = shortcut;
  if (!remember) return Promise.resolve();
  return exclusive(async () => {
    const kept = Object.fromEntries(variablesOf(shortcut.steps)
      .filter((variable) => variable.kind === 'choice' ? remember.choices : remember.text.includes(variable.index))
      .flatMap((variable) => values[variable.index] === undefined ? [] : [[variable.index, values[variable.index]]]));
    await chrome.storage.local.set({ [ANSWERS_KEY]: { ...await answersFor(), [shortcut.id]: kept } });
  });
}

function pruneAnswers(shortcut: Shortcut) {
  return exclusive(async () => {
    const all = await answersFor();
    if (!all[shortcut.id]) return;
    const allowed = variablesOf(shortcut.steps).filter((variable) => variable.kind === 'choice'
      ? shortcut.remember?.choices : shortcut.remember?.text.includes(variable.index)).map((variable) => String(variable.index));
    all[shortcut.id] = Object.fromEntries(Object.entries(all[shortcut.id]).filter(([index]) => allowed.includes(index)));
    await chrome.storage.local.set({ [ANSWERS_KEY]: all });
  });
}
