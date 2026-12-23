import { cleanLabel } from './site';

export const ROLES = ['button', 'link', 'tab', 'menuitem', 'option', 'treeitem', 'checkbox', 'radio', 'switch',
  'select', 'textbox'] as const;
export type Role = typeof ROLES[number];
export const CLICK_ROLES: readonly Role[] = ['button', 'link', 'tab', 'menuitem', 'option', 'treeitem'];
export const CHECK_ROLES: readonly Role[] = ['checkbox', 'radio', 'switch'];

/**
 * How a control is found again. Every field is screened in the page before it is sent:
 * the accessible name and context are visible labels, and IDs are kept only when they look stable.
 */
export type Target = { role: Role; name: string; id?: string; testId?: string; context?: string };

export type CaptureEvent =
  | { kind: 'navigation' }
  | { kind: 'boundary' }
  | { kind: 'click'; target: Target }
  | { kind: 'select'; target: Target; value: string; label: string }
  | { kind: 'check'; target: Target; checked: boolean }
  | { kind: 'text'; target: Target }
  | { kind: 'enter'; target: Target }
  | { kind: 'keys'; combo: string };

export type ActionEvent = Exclude<CaptureEvent, { kind: 'navigation' | 'boundary' }>;
/** Actions performed on a named control. Keyboard shortcuts act on the page as a whole. */
export type TargetEvent = Exclude<ActionEvent, { kind: 'keys' }>;

/**
 * Named keyboard shortcuts only: a modifier plus one key, or a function key. A plain letter
 * could be typed text, so it is never accepted. Combinations with Enter are left out because
 * many sites use them to send, and a run must never send for the user.
 */
export const COMBO = /^(?:(?:Ctrl|Alt|Meta)\+(?:Shift\+)?(?:[A-Z0-9/.]|Arrow(?:Up|Down|Left|Right)|F(?:[1-9]|1[0-2]))|F(?:[1-9]|1[0-2]))$/;

export const STABLE_ID = /^[A-Za-z][\w-]{0,40}$/;

export function stableId(value: string | null | undefined): string | undefined {
  if (!value || !STABLE_ID.test(value) || /\d{2,}/.test(value)) return;
  return value;
}

const isRole = (value: unknown): value is Role => typeof value === 'string' && (ROLES as readonly string[]).includes(value);

function keys(value: object, allowed: string[]) {
  return Object.keys(value).every((key) => allowed.includes(key));
}

export function decodeTarget(value: unknown): Target | undefined {
  if (!value || typeof value !== 'object' || !keys(value, ['role', 'name', 'id', 'testId', 'context'])) return;
  const item = value as Record<string, unknown>;
  if (!isRole(item.role) || typeof item.name !== 'string' || cleanLabel(item.name) !== item.name) return;
  const target: Target = { role: item.role, name: item.name };
  for (const field of ['id', 'testId'] as const) {
    if (item[field] === undefined) continue;
    if (typeof item[field] !== 'string' || stableId(item[field] as string) !== item[field]) return;
    target[field] = item[field] as string;
  }
  if (item.context !== undefined) {
    if (typeof item.context !== 'string' || cleanLabel(item.context, 40) !== item.context) return;
    target.context = item.context;
  }
  return target;
}

/** Roles a step kind may act on. Repairs and replays must stay within these. */
export function rolesFor(kind: TargetEvent['kind']): readonly Role[] {
  if (kind === 'click') return CLICK_ROLES;
  if (kind === 'check') return CHECK_ROLES;
  if (kind === 'select') return ['select'];
  return ['textbox'];
}

/** Validates an event sent by the page. Anything unexpected is rejected, never repaired. */
export function decodeEvent(value: unknown): CaptureEvent | undefined {
  if (!value || typeof value !== 'object' || !('kind' in value)) return;
  const item = value as Record<string, unknown>;
  const count = Object.keys(item).length;
  if ((item.kind === 'navigation' || item.kind === 'boundary') && count === 1) return { kind: item.kind };
  if (item.kind === 'keys') {
    return count === 2 && typeof item.combo === 'string' && COMBO.test(item.combo) ? { kind: 'keys', combo: item.combo } : undefined;
  }
  const target = decodeTarget(item.target);
  if (!target) return;
  if ((item.kind === 'click' || item.kind === 'text' || item.kind === 'enter') && count === 2
    && rolesFor(item.kind).includes(target.role)) {
    return { kind: item.kind, target };
  }
  if (item.kind === 'check' && count === 3 && typeof item.checked === 'boolean' && CHECK_ROLES.includes(target.role)) {
    return { kind: 'check', target, checked: item.checked };
  }
  if (item.kind === 'select' && count === 4 && target.role === 'select'
    && typeof item.value === 'string' && item.value.length <= 100 && cleanLabel(item.value, 100) === item.value
    && typeof item.label === 'string' && cleanLabel(item.label) === item.label) {
    return { kind: 'select', target, value: item.value, label: item.label };
  }
}
