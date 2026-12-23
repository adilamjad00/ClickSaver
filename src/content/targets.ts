import { ROLES, stableId } from '../shared/capture';
import type { Role, Target } from '../shared/capture';
import { isConsequential } from '../shared/shortcut';
import { cleanLabel } from '../shared/site';
import { byId, closest, isInput, isSelect, queryAll, visible } from './dom';

const TEXT_TYPES = new Set(['', 'text', 'search', 'number', 'url', 'email', 'tel', 'date', 'month', 'week', 'time']);
const BUTTON_TYPES = new Set(['button', 'submit', 'reset', 'image']);
/** Clickable elements that never declared a role. They count as buttons when they have a short label. */
const GENERIC = '[onclick], [tabindex="0"]';
const GENERIC_NAME_LENGTH = 60;

/** Elements ClickSaver can learn from or act on. */
export const ACTIONABLE = [
  'a[href]', 'button', 'summary', 'select', 'input', '[role~="combobox"]', GENERIC,
  ...ROLES.filter((role) => role !== 'select' && role !== 'textbox').map((role) => `[role~="${role}"]`),
].join(', ');

/** Elements that end learning because they may hold private text. */
export const PRIVATE = 'textarea, [contenteditable]:not([contenteditable="false"]), [data-sensitive], input[type="password"], input[type="file"], input[type="hidden"]';

const SENSITIVE_AUTOCOMPLETE = /(^|\s)(cc-|current-password|new-password|one-time-code)/;

export function isPrivate(element: Element): boolean {
  if (closest(element, PRIVATE)) return true;
  const autocomplete = element.getAttribute('autocomplete') ?? '';
  return SENSITIVE_AUTOCOMPLETE.test(autocomplete) || (isSelect(element) && element.multiple);
}

export function roleOf(element: Element): Role | undefined {
  const explicit = element.getAttribute('role')?.trim().split(/\s+/)[0];
  if (explicit && (ROLES as readonly string[]).includes(explicit) && explicit !== 'select' && explicit !== 'textbox') {
    return explicit as Role;
  }
  if (element.localName === 'a' && element.hasAttribute('href')) return 'link';
  if (element.localName === 'button' || element.localName === 'summary') return 'button';
  if (isSelect(element)) return element.multiple ? undefined : 'select';
  if (isInput(element)) {
    const type = element.getAttribute('type')?.toLowerCase() ?? '';
    if (BUTTON_TYPES.has(type)) return 'button';
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    return TEXT_TYPES.has(type) ? 'textbox' : undefined;
  }
  // A custom dropdown opens on click; its options are clicked one by one.
  if (explicit === 'combobox') return 'button';
  if (isGeneric(element) && !element.querySelector('a[href], button, input, select, textarea')
    && rawName(element).trim().length <= GENERIC_NAME_LENGTH) return 'button';
}

/** True for elements that only look clickable. When they have no usable label they are ignored. */
export const isGeneric = (element: Element) => element.matches(GENERIC) && !element.hasAttribute('role')
  && !element.matches('a[href], button, summary, select, input');

function textWithoutControls(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('select, input, textarea, button, [aria-hidden="true"]').forEach((node) => node.remove());
  return copy.textContent ?? '';
}

function rawName(element: Element): string {
  const label = element.getAttribute('aria-label');
  if (label?.trim()) return label;
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = labelledBy.split(/\s+/).map((id) => byId(element, id)?.textContent ?? '').join(' ');
    if (text.trim()) return text;
  }
  if (isInput(element) || isSelect(element)) {
    const type = element.getAttribute('type')?.toLowerCase() ?? '';
    if (isInput(element) && BUTTON_TYPES.has(type)) {
      return element.value || element.alt || (type === 'submit' ? 'Submit' : type);
    }
    const labelText = [...(element.labels ?? [])].map(textWithoutControls).join(' ');
    if (labelText.trim()) return labelText;
    return element.getAttribute('placeholder') || element.title || '';
  }
  const text = element.textContent ?? '';
  if (text.trim()) return text;
  return element.querySelector('img[alt]')?.getAttribute('alt') || element.getAttribute('title') || '';
}

/** Drops a trailing counter, so “Inbox (3)” and “Inbox (12)” are the same control. */
const withoutCount = (name: string) => name.replace(/\s*\(\d[\d,.]*\+?\)$/, '') || name;

/** The visible label of a control, screened for personal data. */
export function nameOf(element: Element): string | undefined {
  return cleanLabel(withoutCount(rawName(element).replace(/\s+/g, ' ').trim()));
}

function contextOf(element: Element): string | undefined {
  const container = element.parentElement?.closest('dialog, [role="dialog"], [role="menu"], [role="tablist"], nav, form, fieldset, aside, header, section[aria-label], section[aria-labelledby]');
  if (!container) return;
  const legend = container.localName === 'fieldset' ? container.querySelector(':scope > legend')?.textContent : undefined;
  const labelledBy = container.getAttribute('aria-labelledby');
  const labelled = labelledBy ? byId(element, labelledBy.split(/\s+/)[0])?.textContent : undefined;
  return cleanLabel(container.getAttribute('aria-label') ?? legend ?? labelled, 40);
}

const testIdOf = (element: Element) => stableId(element.getAttribute('data-testid') ?? element.getAttribute('data-test')
  ?? element.getAttribute('data-qa') ?? element.getAttribute('data-cy'));

/** Describes a control by role and visible label. Returns undefined when it cannot be named safely. */
export function describe(element: Element): Target | undefined {
  const role = roleOf(element);
  const name = nameOf(element);
  if (!role || !name) return;
  const target: Target = { role, name };
  const id = stableId(element.id);
  if (id) target.id = id;
  const testId = testIdOf(element);
  if (testId) target.testId = testId;
  const context = contextOf(element);
  if (context) target.context = context;
  return target;
}

export function unavailable(element: Element) {
  return element.matches(':disabled') || closest(element, '[inert], [aria-disabled="true"]') !== undefined;
}

export type Resolution =
  | { status: 'ok'; element: HTMLElement; count?: number }
  | { status: 'disabled'; element: HTMLElement }
  | { status: 'missing' | 'ambiguous' | 'unsupported' | 'changed' | 'end' };

const same = (a: string | undefined, b: string | undefined) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase();
const sameName = (a: string | undefined, b: string) => same(a, withoutCount(b));

const labelled = (target: Target) => queryAll(ACTIONABLE)
  .filter((element) => roleOf(element) === target.role && visible(element) && sameName(nameOf(element), target.name));

/**
 * Finds the one control for a target: role and visible label must match. A stable ID or
 * test ID narrows several matches, and so does the surrounding section. An ID that now
 * names a different control is a conflict, so nothing is clicked.
 */
export function resolve(target: Target): Resolution {
  if (target.id) {
    const matches = queryAll(`[id="${CSS.escape(target.id)}"]`).filter(visible);
    if (matches.length > 1) return { status: 'ambiguous' };
    if (matches.length === 1) {
      const [element] = matches;
      if (roleOf(element) !== target.role || !sameName(nameOf(element), target.name)) return { status: 'ambiguous' };
      return settle(element as HTMLElement);
    }
  }
  let candidates = labelled(target);
  if (candidates.length > 1 && target.testId) {
    const narrowed = candidates.filter((element) => same(testIdOf(element), target.testId));
    if (narrowed.length) candidates = narrowed;
  }
  if (candidates.length > 1 && target.context) {
    const narrowed = candidates.filter((element) => same(contextOf(element), target.context));
    if (narrowed.length) candidates = narrowed;
  }
  if (candidates.length > 1) return { status: 'ambiguous' };
  if (candidates.length === 0) return { status: 'missing' };
  return settle(candidates[0] as HTMLElement);
}

/**
 * Finds the control for pass `nth` of a repeated section: the nth one with the same label, in
 * page order. If the number of matches differs from the last pass, positions no longer mean the
 * same rows, so the run must stop.
 */
export function resolveNth(target: Target, nth: number, expect: number | undefined): Resolution {
  const candidates = labelled(target);
  if (expect !== undefined && candidates.length !== expect) return { status: 'changed' };
  if (!candidates.length) return { status: 'missing' };
  if (nth >= candidates.length) return { status: 'end' };
  const found = settle(candidates[nth] as HTMLElement);
  return found.status === 'ok' ? { ...found, count: candidates.length } : found;
}

function settle(element: HTMLElement): Resolution {
  if (isPrivate(element)) return { status: 'unsupported' };
  if (unavailable(element)) return { status: 'disabled', element };
  return { status: 'ok', element };
}

const words = (name: string) => new Set(name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word && !/^\d+$/.test(word)));

function likeness(element: Element, target: Target, wanted: Set<string>): number {
  const found = describe(element);
  if (!found) return 0;
  const has = words(found.name);
  const shared = [...wanted].filter((word) => has.has(word)).length;
  const overlap = wanted.size && has.size ? (2 * shared) / (wanted.size + has.size) : 0;
  const contained = shared > 0 && (shared === wanted.size || shared === has.size);
  return overlap * 0.7 + (contained ? 0.2 : 0) + (target.id && found.id === target.id ? 0.6 : 0)
    + (target.testId && found.testId === target.testId ? 0.6 : 0) + (found.role === target.role ? 0.1 : 0)
    + (target.context && same(found.context, target.context) ? 0.1 : 0);
}

const GUESS_MIN = 0.55;
const GUESS_LEAD = 0.2;

/**
 * Looks for the one control a missing target may have become, such as a renamed button. It is
 * only ever proposed: the user confirms before anything is clicked. No clear winner, no guess.
 */
export function guess(target: Target, roles: readonly Role[]): { element: HTMLElement; target: Target } | undefined {
  const wanted = words(target.name);
  const risky = (name: string) => isConsequential({ kind: 'click', route: '/', target: { role: 'button', name } });
  const [best, second] = queryAll(ACTIONABLE)
    .filter((element) => compatible(element, roles) && visible(element) && !unavailable(element))
    .map((element) => ({ element, score: likeness(element, target, wanted) }))
    .sort((a, b) => b.score - a.score);
  if (!best || best.score < GUESS_MIN || best.score - (second?.score ?? 0) < GUESS_LEAD) return;
  const found = describe(best.element);
  if (!found || (risky(found.name) && !risky(target.name))) return;
  return { element: best.element as HTMLElement, target: found };
}

/** Whether a picked element can stand in for a step that acts on these roles. */
export function compatible(element: Element, roles: readonly Role[]): boolean {
  const role = roleOf(element);
  return !!role && roles.includes(role) && !isPrivate(element);
}
