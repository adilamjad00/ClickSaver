import { CHECK_ROLES, CLICK_ROLES, ROLES, stableId } from '../shared/capture';
import type { Role, Target } from '../shared/capture';
import { cleanLabel } from '../shared/site';

const TEXT_TYPES = new Set(['', 'text', 'search', 'number', 'url', 'date', 'month', 'week', 'time']);
const BUTTON_TYPES = new Set(['button', 'submit', 'reset', 'image']);

/** Elements ClickSaver can learn from or act on. */
export const ACTIONABLE = [
  'a[href]', 'button', 'summary', 'select', 'input',
  ...ROLES.filter((role) => role !== 'select' && role !== 'textbox').map((role) => `[role~="${role}"]`),
].join(', ');

/** Elements that end learning because they may hold private text. */
export const PRIVATE = 'textarea, [contenteditable]:not([contenteditable="false"]), [data-sensitive], input[type="password"], input[type="file"], input[type="hidden"]';

const SENSITIVE_AUTOCOMPLETE = /(^|\s)(cc-|current-password|new-password|one-time-code)/;

export function isPrivate(element: Element): boolean {
  if (element.closest(PRIVATE)) return true;
  const autocomplete = element.getAttribute('autocomplete') ?? '';
  return SENSITIVE_AUTOCOMPLETE.test(autocomplete) || (element instanceof HTMLSelectElement && element.multiple);
}

export function roleOf(element: Element): Role | undefined {
  const explicit = element.getAttribute('role')?.trim().split(/\s+/)[0];
  if (explicit && (ROLES as readonly string[]).includes(explicit) && explicit !== 'select' && explicit !== 'textbox') {
    return explicit as Role;
  }
  if (element instanceof HTMLAnchorElement && element.hasAttribute('href')) return 'link';
  if (element instanceof HTMLButtonElement || element.localName === 'summary') return 'button';
  if (element instanceof HTMLSelectElement) return element.multiple ? undefined : 'select';
  if (element instanceof HTMLInputElement) {
    const type = element.getAttribute('type')?.toLowerCase() ?? '';
    if (BUTTON_TYPES.has(type)) return 'button';
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (TEXT_TYPES.has(type)) return 'textbox';
  }
}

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
    const text = labelledBy.split(/\s+/).map((id) => element.ownerDocument.getElementById(id)?.textContent ?? '').join(' ');
    if (text.trim()) return text;
  }
  if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement) {
    const type = element.getAttribute('type')?.toLowerCase() ?? '';
    if (element instanceof HTMLInputElement && BUTTON_TYPES.has(type)) {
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

/** The visible label of a control, screened for personal data. */
export function nameOf(element: Element): string | undefined {
  return cleanLabel(rawName(element));
}

function contextOf(element: Element): string | undefined {
  const container = element.parentElement?.closest('dialog, [role="dialog"], [role="menu"], [role="tablist"], nav, form, fieldset, aside, header, section[aria-label], section[aria-labelledby]');
  if (!container) return;
  const legend = container.localName === 'fieldset' ? container.querySelector(':scope > legend')?.textContent : undefined;
  const labelledBy = container.getAttribute('aria-labelledby');
  const labelled = labelledBy ? element.ownerDocument.getElementById(labelledBy.split(/\s+/)[0])?.textContent : undefined;
  return cleanLabel(container.getAttribute('aria-label') ?? legend ?? labelled, 40);
}

/** Describes a control by role and visible label. Returns undefined when it cannot be named safely. */
export function describe(element: Element): Target | undefined {
  const role = roleOf(element);
  const name = nameOf(element);
  if (!role || !name) return;
  const target: Target = { role, name };
  const id = stableId(element.id);
  if (id) target.id = id;
  const testId = stableId(element.getAttribute('data-testid') ?? element.getAttribute('data-test')
    ?? element.getAttribute('data-qa') ?? element.getAttribute('data-cy'));
  if (testId) target.testId = testId;
  const context = contextOf(element);
  if (context) target.context = context;
  return target;
}

export function visible(element: Element) {
  return element.isConnected && element.getClientRects().length > 0
    && (element.checkVisibility?.({ visibilityProperty: true }) ?? true);
}

export function unavailable(element: Element) {
  return element.matches(':disabled') || element.closest('[inert], [aria-disabled="true"]') !== null;
}

export type Resolution =
  | { status: 'ok'; element: HTMLElement }
  | { status: 'disabled'; element: HTMLElement }
  | { status: 'missing' | 'ambiguous' | 'unsupported' };

const same = (a: string | undefined, b: string | undefined) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase();

/**
 * Finds the one control for a target: role and visible label must match. A stable ID or
 * test ID narrows several matches, and so does the surrounding section. An ID that now
 * names a different control is a conflict, so nothing is clicked.
 */
export function resolve(target: Target): Resolution {
  if (target.id) {
    const byId = [...document.querySelectorAll(`[id="${CSS.escape(target.id)}"]`)].filter(visible);
    if (byId.length > 1) return { status: 'ambiguous' };
    if (byId.length === 1) {
      const [element] = byId;
      if (roleOf(element) !== target.role || !same(nameOf(element), target.name)) return { status: 'ambiguous' };
      return settle(element as HTMLElement);
    }
  }
  let candidates = [...document.querySelectorAll(ACTIONABLE)]
    .filter((element) => roleOf(element) === target.role && visible(element) && same(nameOf(element), target.name));
  if (candidates.length > 1 && target.testId) {
    const narrowed = candidates.filter((element) => same(describe(element)?.testId, target.testId));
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

function settle(element: HTMLElement): Resolution {
  if (isPrivate(element)) return { status: 'unsupported' };
  if (unavailable(element)) return { status: 'disabled', element };
  return { status: 'ok', element };
}

/** Whether a picked element can stand in for a step that acts on these roles. */
export function compatible(element: Element, roles: readonly Role[]): boolean {
  const role = roleOf(element);
  return !!role && roles.includes(role) && !isPrivate(element);
}

export const isClickRole = (role: Role) => CLICK_ROLES.includes(role);
export const isCheckRole = (role: Role) => CHECK_ROLES.includes(role);
