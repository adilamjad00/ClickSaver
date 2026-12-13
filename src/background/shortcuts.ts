import { decodeTarget, rolesFor } from '../shared/capture';
import type { Target } from '../shared/capture';
import {
  parseShortcut, shortcutName, SHORTCUT_VERSION, signature, stepLabel, variablesOf,
} from '../shared/shortcut';
import type { Shortcut, Step, SuggestionView } from '../shared/shortcut';

const SHORTCUTS_KEY = 'shortcutsV1';
const SUGGESTIONS_KEY = 'suggestionsV1';
const MAX_SHORTCUTS = 50;
const MAX_SUGGESTIONS = 50;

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
};

export async function fingerprint(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function storedShortcuts(): Promise<unknown[]> {
  const values = await chrome.storage.local.get(SHORTCUTS_KEY);
  const items = values[SHORTCUTS_KEY];
  return Array.isArray(items) ? items : [];
}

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

async function writeSuggestions(items: Suggestion[]) {
  await chrome.storage.session.set({ [SUGGESTIONS_KEY]: items.slice(-MAX_SUGGESTIONS) });
}

export async function suggestionFor(key: string): Promise<Suggestion | undefined> {
  return (await readSuggestions()).find((item) => item.key === key);
}

export async function pendingSuggestion(origin: string): Promise<Suggestion | undefined> {
  return (await readSuggestions()).findLast((item) => item.origin === origin && item.status === 'pending');
}

export async function createSuggestion(
  key: string, origin: string, startRoute: string, steps: Step[],
): Promise<Suggestion | undefined> {
  const suggestions = await readSuggestions();
  const existing = suggestions.find((item) => item.key === key);
  if (existing && existing.status !== 'deleted') return;
  const print = await fingerprint(key);
  if ((await listShortcuts()).shortcuts.some((item) => item.fingerprint === print)) return;
  const suggestion: Suggestion = {
    id: crypto.randomUUID(), key, origin, startRoute, steps,
    name: shortcutName(startRoute, steps), status: 'pending', at: Date.now(),
  };
  await writeSuggestions([...suggestions.filter((item) => item.key !== key), suggestion]);
  return suggestion;
}

export function suggestionView(item: Suggestion): SuggestionView {
  return { id: item.id, name: item.name, origin: item.origin, steps: item.steps.map(stepLabel),
    variables: variablesOf(item.steps) };
}

export async function dismissSuggestion(id: string, origin?: string): Promise<boolean> {
  const suggestions = await readSuggestions();
  const item = suggestions.find((entry) => entry.id === id && entry.status === 'pending');
  if (!item || (origin && item.origin !== origin)) return false;
  item.status = 'dismissed';
  await writeSuggestions(suggestions);
  return true;
}

/** Saves once per suggestion ID, so repeated Save clicks return the same shortcut. */
export async function saveSuggestion(id: string, origin?: string): Promise<string | undefined> {
  const suggestions = await readSuggestions();
  const item = suggestions.find((entry) => entry.id === id);
  if (!item || (origin && item.origin !== origin)) return;
  const items = await storedShortcuts();
  const { shortcuts } = await listShortcuts();
  const print = await fingerprint(item.key);
  const existing = shortcuts.find((entry) => entry.sourceId === id || entry.fingerprint === print);
  if (existing) return existing.id;
  if (item.status !== 'pending' || items.length >= MAX_SHORTCUTS) return;
  const shortcut: Shortcut = {
    version: SHORTCUT_VERSION, id: crypto.randomUUID(), origin: item.origin, startRoute: item.startRoute,
    name: item.name, steps: item.steps, createdAt: Date.now(), fingerprint: print, sourceId: id,
  };
  await chrome.storage.local.set({ [SHORTCUTS_KEY]: [...items, shortcut] });
  item.status = 'saved';
  await writeSuggestions(suggestions);
  return shortcut.id;
}

export async function deleteShortcut(id: string): Promise<Shortcut | undefined> {
  const items = await storedShortcuts();
  const shortcut = (await listShortcuts()).shortcuts.find((item) => item.id === id);
  if (!shortcut) return;
  await chrome.storage.local.set({ [SHORTCUTS_KEY]: items.filter((item) => parseShortcut(item)?.id !== id) });
  // Learning restarts for this workflow: earlier repeats cannot re-trigger the suggestion.
  const key = signature(shortcut.origin, shortcut.startRoute, shortcut.steps);
  const kept = (await readSuggestions()).filter((item) => item.key !== key);
  kept.push({
    id: crypto.randomUUID(), key, origin: shortcut.origin, startRoute: shortcut.startRoute,
    steps: shortcut.steps, name: shortcut.name, status: 'deleted', at: Date.now(),
  });
  await writeSuggestions(kept);
  return shortcut;
}

/** Clears learning state for an origin. Saved shortcuts stay. */
export async function clearSuggestions(predicate: (item: Suggestion) => boolean) {
  await writeSuggestions((await readSuggestions()).filter((item) => !predicate(item)));
}

async function updateShortcut(id: string, change: (shortcut: Shortcut) => Shortcut | undefined): Promise<Shortcut | undefined> {
  const items = await storedShortcuts();
  let updated: Shortcut | undefined;
  const next = items.map((item) => {
    const shortcut = parseShortcut(item);
    if (shortcut?.id !== id) return item;
    updated = change(shortcut);
    return updated ?? item;
  });
  if (updated) await chrome.storage.local.set({ [SHORTCUTS_KEY]: next });
  return updated;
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
    if (!step || step.kind === 'navigation' || !rolesFor(step.kind).includes(target.role)) return;
    const steps = shortcut.steps.map((item, position) => position === index ? { ...step, target } as Step : item);
    return { ...shortcut, steps, repairs: (shortcut.repairs ?? 0) + 1 };
  });
}

export async function countRun(id: string) {
  await updateShortcut(id, (shortcut) => ({ ...shortcut, runs: (shortcut.runs ?? 0) + 1 }));
}
