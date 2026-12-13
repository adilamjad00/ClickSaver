import type { CaptureEvent } from './capture';
import { MAX_OPTIONS, MAX_STEPS, MIN_STEPS, signature } from './shortcut';
import type { Choice, Step } from './shortcut';

/** A pause this long after a task closes it as one occurrence. */
export const IDLE_CLOSE_MS = 8_000;
export const REPEATS = 3;
/** A link click this close before returning to the start page is the reset, not part of the task. */
const RESET_CLICK_MS = 3_000;

export type TraceEntry = CaptureEvent & {
  id: string;
  origin: string;
  route: string | null;
  tabId: number;
  time: number;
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
  /** ID of the entry that closed the occurrence: a return to the start page, or its last step. */
  endId: string;
};

type Block = { startRoute: string; steps: Step[]; times: number[]; ids: string[]; start: number; overflow: boolean };

// Steps are rebuilt field by field so trace bookkeeping never reaches a saved shortcut.
function toStep(entry: TraceEntry, route: string): Step | undefined {
  switch (entry.kind) {
    case 'navigation': return { kind: 'navigation', route };
    case 'click': case 'text': case 'enter': return { kind: entry.kind, target: entry.target, route };
    case 'check': return { kind: 'check', target: entry.target, checked: entry.checked, route };
    case 'select': return { kind: 'select', target: entry.target, value: entry.value, label: entry.label, route };
    default: return undefined;
  }
}

/**
 * Splits each tab's trace into blocks that begin at a page checkpoint. A block closes when
 * the user returns to its starting page or pauses for IDLE_CLOSE_MS. Boundaries and origin
 * changes discard the open block, so an interrupted or private sequence never counts.
 */
export function findOccurrences(trace: readonly TraceEntry[], now?: number): Occurrence[] {
  const found: Occurrence[] = [];
  const blocks = new Map<number, Block | undefined>();
  const lastSeen = new Map<number, TraceEntry>();

  const close = (block: Block, origin: string, endId: string, steps = block.steps) => {
    if (block.overflow || steps.length < MIN_STEPS || steps.length > MAX_STEPS) return false;
    found.push({ key: signature(origin, block.startRoute, steps), origin, startRoute: block.startRoute,
      steps, ids: block.ids, start: block.start, endId });
    return true;
  };

  for (const entry of trace) {
    const previous = lastSeen.get(entry.tabId);
    lastSeen.set(entry.tabId, entry);
    let block = blocks.get(entry.tabId);
    if (previous && block && previous.origin !== entry.origin) block = undefined;
    else if (previous && block && entry.time - previous.time >= IDLE_CLOSE_MS && close(block, previous.origin, previous.id)) {
      block = undefined;
    }
    if (entry.kind === 'boundary' || entry.route === null) {
      blocks.set(entry.tabId, undefined);
      continue;
    }

    const route = entry.route;
    if (entry.kind === 'navigation' && block && route === block.startRoute) {
      const steps = [...block.steps];
      const last = steps.at(-1);
      if (last?.kind === 'click' && last.target.role === 'link' && entry.time - block.times.at(-1)! <= RESET_CLICK_MS) {
        steps.pop();
      }
      close(block, entry.origin, entry.id, steps);
      block = undefined;
    }
    if (!block) {
      blocks.set(entry.tabId, entry.kind === 'navigation'
        ? { startRoute: route, steps: [], times: [], ids: [entry.id], start: entry.time, overflow: false }
        : undefined);
      continue;
    }
    const step = toStep(entry, route);
    if (step) push(block, entry, step);
    blocks.set(entry.tabId, block);
  }

  if (now !== undefined) {
    for (const [tabId, block] of blocks) {
      const last = lastSeen.get(tabId);
      if (block && last && now - last.time >= IDLE_CLOSE_MS) close(block, last.origin, last.id);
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

/** Turns dropdown steps whose value changed between repeats into choices, newest first. */
export function withVariables(closed: Occurrence, matches: readonly Occurrence[]): Step[] {
  return closed.steps.map((step, index) => {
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
 * Returns the occurrence closed by one of `endIds` once it is the third independent match
 * of its shape, with variables filled in. `notBefore` gives the earliest countable start
 * for a key, or undefined when the key is already pending, dismissed or saved.
 */
export function qualifyingOccurrence(
  trace: readonly TraceEntry[], endIds: string | readonly string[],
  notBefore: (key: string) => number | undefined = () => 0, now?: number,
): Occurrence | undefined {
  const ids = typeof endIds === 'string' ? [endIds] : endIds;
  const occurrences = findOccurrences(trace, now);
  for (const closed of occurrences.filter((item) => ids.includes(item.endId)).reverse()) {
    const since = notBefore(closed.key);
    if (since === undefined) continue;
    const matches = occurrences.filter((item) => item.key === closed.key && item.start >= since);
    if (matches.length >= REPEATS) return { ...closed, steps: withVariables(closed, matches) };
  }
}
