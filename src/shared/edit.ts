import { MAX_OPTIONS, ownLabel, parseShortcut, signature } from './shortcut';
import type { Choice, Fallback, Loop, Remember, Shortcut, Step } from './shortcut';
import type { Reminder } from './schedule';

export type StepEdit = {
  index: number;
  skip?: boolean;
  onMissing?: Fallback | null;
  /** Pins a dropdown question to one of its options, or `null` to ask each run again. */
  fixed?: string | null;
};
export type Edit = {
  name?: string;
  folder?: string;
  tags?: string[];
  offer?: boolean;
  remember?: Remember | null;
  reminder?: Reminder | null;
  loop?: Loop | null;
  step?: StepEdit;
};

function editStep(step: Step, edit: StepEdit): Step | undefined {
  if (step.kind === 'navigation') return;
  const next = { ...step };
  if (edit.skip !== undefined) {
    if (edit.skip) next.skip = true;
    else delete next.skip;
  }
  if (edit.onMissing !== undefined) {
    if (edit.onMissing) next.onMissing = edit.onMissing;
    else delete next.onMissing;
  }
  if (edit.fixed !== undefined) {
    if (next.kind !== 'select' || !next.options) return;
    if (edit.fixed === null) delete next.fixed;
    else {
      const choice = next.options.find((option) => option.value === edit.fixed);
      if (!choice) return;
      Object.assign(next, { value: choice.value, label: choice.label, fixed: true });
    }
  }
  return next;
}

/** Applies one user edit. The result is validated like any stored record, so a bad edit changes nothing. */
export function applyEdit(shortcut: Shortcut, edit: Edit, now: number): Shortcut | undefined {
  const next: Record<string, unknown> = { ...shortcut, updatedAt: now };
  if (edit.name !== undefined) next.name = ownLabel(edit.name, 120) ?? shortcut.autoName;
  if (edit.folder !== undefined) next.folder = edit.folder;
  if (edit.tags !== undefined) next.tags = edit.tags;
  for (const field of ['offer', 'remember', 'reminder', 'loop'] as const) {
    if (edit[field] !== undefined) next[field] = edit[field] || undefined;
  }
  if (edit.step) {
    const { index } = edit.step;
    const step = shortcut.steps[index] && editStep(shortcut.steps[index], edit.step);
    if (!step) return;
    const steps = shortcut.steps.map((item, position) => position === index ? step : item);
    if (steps.every((item) => item.kind === 'navigation' || item.skip)) return;
    next.steps = steps;
  }
  const parsed = parseShortcut(next);
  // Validation drops what it cannot accept. A requested change that vanished was not valid.
  if (!parsed || (edit.loop && !parsed.loop) || (edit.reminder && !parsed.reminder)) return;
  return parsed;
}

export const sameShape = (a: Shortcut, b: Shortcut) =>
  signature(a.origin, a.startRoute, a.steps) === signature(b.origin, b.startRoute, b.steps);

/** Folds `other` into `into`: dropdown choices from both become options, and run totals add up. */
export function mergeShortcuts(into: Shortcut, other: Shortcut, now: number): Shortcut | undefined {
  if (into.id === other.id || !sameShape(into, other)) return;
  const steps = into.steps.map((step, index): Step => {
    const twin = other.steps[index];
    if (step.kind !== 'select' || twin.kind !== 'select') return step;
    const choices: Choice[] = [];
    for (const item of [step, twin]) {
      for (const choice of item.options ?? [{ value: item.value, label: item.label }]) {
        if (!choices.some(({ value }) => value === choice.value)) choices.push(choice);
      }
    }
    if (choices.length < 2) return step;
    const { fixed: _pinned, ...rest } = step;
    return { ...rest, options: choices.slice(0, MAX_OPTIONS) };
  });
  return parseShortcut({ ...into, steps, runs: into.runs + other.runs, savedMs: into.savedMs + other.savedMs,
    repairs: into.repairs + other.repairs, updatedAt: now });
}
