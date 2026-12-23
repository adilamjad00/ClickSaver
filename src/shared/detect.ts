import type { CaptureEvent } from './capture';
import { MAX_OPTIONS, MAX_STEPS, MIN_STEPS, signature } from './shortcut';
import type { Choice, Step } from './shortcut';
import { openableRoute } from './site';
import { median } from './stats';

/** A pause this long after a task closes it as one occurrence, unless settings say otherwise. */
export const IDLE_CLOSE_MS = 8_000;
export const REPEATS = 3;
/** A link click this close before returning to the start page is the reset, not part of the task. */
const RESET_CLICK_MS = 3_000;
/** A page that opened this long after the last action was opened by the user, not by that action. */
const CAUSED_MS = 3_000;

export type DetectOptions = { repeats?: number; idleMs?: number };

export type TraceEntry = CaptureEvent & {
  id: string;
  origin: string;
  route: string | null;
  tabId: number;
  time: number;
  /** The page address had a query, so opening its bare route may show something else. */
  query?: boolean;
};

export type Occurrence = {
  /** Shape signature: occurrences that differ only in dropdown choices share it. */
  key: string;
  origin: string;
  startRoute: string;
  steps: Step[];
  /** Event IDs owned by this occurrence. */
  ids: string[];
  start: number;
  /** Time between the first and last step. */
  durationMs: number;
  /** ID of the entry that closed the occurrence: a return to the start page, or its last step. */
  endId: string;
};

type Block = { origin: string; startRoute: string; steps: Step[]; times: number[]; ids: string[]; start: number; overflow: boolean };

// Steps are rebuilt field by field so trace bookkeeping never reaches a saved shortcut.
function toStep(entry: TraceEntry, route: string, block: Block): Step | undefined {
  const place = { route, ...(entry.origin !== block.origin ? { origin: entry.origin } : {}) };
  switch (entry.kind) {
    case 'navigation': return { kind: 'navigation', ...place, ...(openedByHand(entry, route, block) ? { open: true } : {}) };
    case 'click': case 'text': case 'enter': return { kind: entry.kind, target: entry.target, ...place };
    case 'keys': return { kind: 'keys', combo: entry.combo, ...place };
    case 'check': return { kind: 'check', target: entry.target, checked: entry.checked, ...place };
    case 'select': return { kind: 'select', target: entry.target, value: entry.value, label: entry.label, ...place };
    default: return undefined;
  }
}

/** True when nothing the user did on the page explains the navigation, such as a typed address or a bookmark. */
function openedByHand(entry: TraceEntry, route: string, block: Block): boolean {
  if (entry.query || !openableRoute(route)) return false;
  const last = block.steps.at(-1);
  if (!last || last.kind === 'navigation') return true;
  return last.kind !== 'text' && entry.time - block.times.at(-1)! > CAUSED_MS;
}

/**
 * Splits each tab's trace into blocks that begin at a page checkpoint, or at the first action
 * after a pause. A block closes when the user returns to its starting page or pauses.
 * Boundaries discard the open block, so an interrupted or private sequence never counts.
 *
 * Tasks on one site and tasks across sites are found in separate passes. In the first, leaving
 * the site discards the block. In the second, only blocks that touch several sites are kept.
 */
export function findOccurrences(trace: readonly TraceEntry[], now?: number, idleMs = IDLE_CLOSE_MS, crossSite = false): Occurrence[] {
  const found: Occurrence[] = [];
  const blocks = new Map<number, Block | undefined>();
  const lastSeen = new Map<number, TraceEntry>();

  const close = (block: Block, endId: string, steps = block.steps) => {
    if (block.overflow || steps.length < MIN_STEPS || steps.length > MAX_STEPS) return false;
    if (crossSite !== steps.some((step) => step.origin)) return false;
    found.push({ key: signature(block.origin, block.startRoute, steps), origin: block.origin, startRoute: block.startRoute,
      steps, ids: block.ids, start: block.start, endId, durationMs: block.times[steps.length - 1] - block.times[0] });
    return true;
  };

  for (const entry of trace) {
    const previous = lastSeen.get(entry.tabId);
    lastSeen.set(entry.tabId, entry);
    const paused = previous !== undefined && entry.time - previous.time >= idleMs;
    let block = blocks.get(entry.tabId);
    if (!crossSite && previous && block && previous.origin !== entry.origin) block = undefined;
    else if (previous && block && paused && close(block, previous.id)) block = undefined;
    if (entry.kind === 'boundary' || entry.route === null) {
      blocks.set(entry.tabId, undefined);
      continue;
    }

    const route = entry.route;
    if (entry.kind === 'navigation' && block && route === block.startRoute && entry.origin === block.origin) {
      const steps = [...block.steps];
      const last = steps.at(-1);
      if (last?.kind === 'click' && last.target.role === 'link' && entry.time - block.times.at(-1)! <= RESET_CLICK_MS) {
        steps.pop();
      }
      close(block, entry.id, steps);
      block = undefined;
    }
    if (!block) {
      const fresh = { origin: entry.origin, startRoute: route, steps: [], times: [], start: entry.time, overflow: false };
      if (entry.kind === 'navigation') {
        blocks.set(entry.tabId, { ...fresh, ids: [entry.id] });
        continue;
      }
      // Many tasks repeat on one page without any navigation, so a pause also starts a task.
      if (!paused) {
        blocks.set(entry.tabId, undefined);
        continue;
      }
      block = { ...fresh, ids: [] };
    }
    const step = toStep(entry, route, block);
    if (step) push(block, entry, step);
    blocks.set(entry.tabId, block);
  }

  if (now !== undefined) {
    for (const [tabId, block] of blocks) {
      const last = lastSeen.get(tabId);
      if (block && last && now - last.time >= idleMs) close(block, last.id);
    }
  }
  return found;
}

function push(block: Block, entry: TraceEntry, step: Step) {
  block.ids.push(entry.id);
  const previous = block.steps.at(-1);
  // Arrowing through a dropdown commits each option it passes. Keep only the final choice.
  if (step.kind === 'select' && previous?.kind === 'select' && previous.route === step.route
    && previous.target.role === step.target.role && previous.target.name === step.target.name) {
    block.steps[block.steps.length - 1] = step;
    block.times[block.times.length - 1] = entry.time;
    return;
  }
  // Typing then pressing Enter can commit the same field twice. Keep one text step.
  if (step.kind === 'text' && previous?.kind === 'text' && previous.target.name === step.target.name) return;
  // The reset click itself may push the block one past the limit before it closes.
  if (block.steps.length > MAX_STEPS) block.overflow = true;
  else {
    block.steps.push(step);
    block.times.push(entry.time);
  }
}

/** Combines what the repeats agree on. Dropdown steps whose value changed become choices, newest first. */
export function withVariables(closed: Occurrence, matches: readonly Occurrence[]): Step[] {
  return closed.steps.map((step, index) => {
    if (step.kind === 'navigation' && step.open) {
      // If the page ever followed an action by itself, that action is what opens it.
      const alwaysByHand = matches.every((match) => (match.steps[index] as typeof step).open);
      const { open: _open, ...rest } = step;
      return alwaysByHand ? step : rest;
    }
    if (step.kind !== 'select') return step;
    const choices: Choice[] = [];
    for (const match of [...matches].reverse()) {
      const other = match.steps[index];
      if (other?.kind === 'select' && !choices.some((choice) => choice.value === other.value)) {
        choices.push({ value: other.value, label: other.label });
      }
    }
    return choices.length > 1 ? { ...step, options: choices.slice(0, MAX_OPTIONS) } : step;
  });
}

/**
 * Returns the occurrence closed by one of `endIds` once enough independent repeats share its
 * shape, with variables and the median manual time filled in. `notBefore` gives the earliest
 * countable start for a key, or undefined when the key is already pending, dismissed or saved.
 */
export function qualifyingOccurrence(
  trace: readonly TraceEntry[], endIds: string | readonly string[],
  notBefore: (key: string) => number | undefined = () => 0, now?: number, options: DetectOptions = {},
): Occurrence | undefined {
  const ids = typeof endIds === 'string' ? [endIds] : endIds;
  for (const crossSite of [false, true]) {
    const occurrences = findOccurrences(trace, now, options.idleMs, crossSite);
    for (const closed of occurrences.filter((item) => ids.includes(item.endId)).reverse()) {
      const since = notBefore(closed.key);
      if (since === undefined) continue;
      const matches = occurrences.filter((item) => item.key === closed.key && item.start >= since);
      if (matches.length >= (options.repeats ?? REPEATS)) {
        return { ...closed, steps: withVariables(closed, matches),
          durationMs: median(matches.map((item) => item.durationMs)) ?? closed.durationMs };
      }
    }
  }
}
