import { COMBO, decodeTarget, rolesFor } from './capture';
import type { ActionEvent, Role, Target, TargetEvent } from './capture';
import { decodeReminder } from './schedule';
import type { Reminder } from './schedule';
import { cleanLabel, openableRoute, pageLabel, siteOrigin } from './site';

export const SHORTCUT_VERSION = 3;
export const MIN_STEPS = 3;
export const MAX_STEPS = 25;
export const MAX_OPTIONS = 8;
export const MAX_TEXT = 500;
export const MAX_ROUNDS = 100;
export const STEP_TIMEOUT_MS = 5_000;
export const STEP_PORT = 'clicksaver-step';

export type Choice = { value: string; label: string };

/** What to do when a step's control is not there. Without it the run stops. */
export type Fallback = 'skip' | 'finish';

type Place = {
  route: string;
  /** Set only when the step happens on another site than the shortcut's own. */
  origin?: string;
};
type Options = Place & { skip?: true; onMissing?: Fallback };

/**
 * A select step becomes a question when repeats used different values, unless `fixed` pins
 * it to `value`. Text is always asked. An `open` navigation had no click behind it, so the
 * run opens the page itself.
 */
export type Step =
  | ({ kind: 'navigation'; open?: true } & Place)
  | (Extract<ActionEvent, { kind: 'click' | 'check' | 'text' | 'enter' | 'keys' }> & Options)
  | (Extract<ActionEvent, { kind: 'select' }> & Options & { options?: Choice[]; fixed?: true });

export type ActionStep = Exclude<Step, { kind: 'navigation' }>;
export type TargetStep = Exclude<ActionStep, { kind: 'keys' }>;

/**
 * Repeats the steps `from`…`to`. `until` runs them again while the first control is still
 * there, such as “Next page”. `each` runs them once for every control with the same label,
 * such as an “Export” button on every row.
 */
export type Loop = { from: number; to: number; mode: 'until' | 'each'; max: number };

/** Which answers to pre-fill next time. Text is remembered only for steps listed here. */
export type Remember = { choices: boolean; text: number[] };

export type Shortcut = {
  version: typeof SHORTCUT_VERSION;
  id: string;
  origin: string;
  startRoute: string;
  name: string;
  /** The generated name, used again when a custom name is cleared. */
  autoName: string;
  steps: Step[];
  createdAt: number;
  updatedAt: number;
  fingerprint: string;
  sourceId: string;
  runs: number;
  repairs: number;
  savedMs: number;
  lastRunAt?: number;
  /** Median time the repeats took by hand. */
  manualMs?: number;
  folder?: string;
  tags?: string[];
  offer?: true;
  remember?: Remember;
  reminder?: Reminder;
  loop?: Loop;
};

/** One question asked before a run: pick a remembered option, or type text. */
export type Variable =
  | { index: number; kind: 'choice'; name: string; options: Choice[] }
  | { index: number; kind: 'text'; name: string };

export type StepView = {
  label: string;
  kind: Step['kind'];
  skip: boolean;
  onMissing?: Fallback;
  /** The choices of a dropdown question, and the value it is pinned to if it no longer asks. */
  options?: Choice[];
  fixed?: string;
  risky: boolean;
  loopable: boolean;
};

export type ShortcutView = Pick<Shortcut, 'id' | 'name' | 'autoName' | 'origin' | 'startRoute' | 'runs' | 'repairs' | 'savedMs'
  | 'lastRunAt' | 'manualMs' | 'folder' | 'remember' | 'reminder' | 'loop'> & {
  host: string;
  /** Every site the shortcut touches, its own first. */
  origins: string[];
  steps: string[];
  details: StepView[];
  startLabel: string;
  variables: Variable[];
  /** Remembered answers by step index, for pre-filling questions. */
  defaults: Record<number, string>;
  openable: boolean;
  offer: boolean;
  tags: string[];
  /** Equal for shortcuts that follow the same steps, whatever their dropdown choices. */
  shape: string;
};

export type RunStage = 'running' | 'dispatching' | 'completed' | 'stopped' | 'canceled' | 'interrupted';
export type StopReason = 'missing' | 'ambiguous' | 'disabled' | 'unsupported' | 'route' | 'navigation'
  | 'context' | 'deleted' | 'uncertain' | 'restarted' | 'handoff' | 'value' | 'changed';

export type StepResult =
  | { actionId: string; status: 'done'; count?: number }
  /** `end` closes an `each` loop: every matching control has been used. */
  | { actionId: string; status: 'end' }
  | { actionId: string; status: 'stopped'; reason: StopReason; guess?: Target };

export type RunView = {
  runId: string;
  name: string;
  stage: RunStage;
  total: number;
  completed: number;
  step?: string;
  reason?: StopReason;
  /** Steps passed over because their control was missing and the user allowed that. */
  skipped?: number;
  /** Current pass through a repeated section, starting at 1. */
  round?: number;
  /** Label of the one control that looks like the missing one. Used only if the user confirms. */
  guess?: string;
  /** Roles the user may point at to fix the pending step. Present only when a fix is possible. */
  pick?: Role[];
  /** Set after a fix, when the run can continue from the fixed step. */
  resumable?: boolean;
};

export type SuggestionView = { id: string; name: string; origin: string; steps: string[]; variables: Variable[]; repeats: number };
export type OfferView = Pick<ShortcutView, 'id' | 'name' | 'steps' | 'variables' | 'defaults'>;

// Steps that send, pay or delete are handed back to the user instead of being clicked.
const CONSEQUENTIAL = /\b(pay|payment|purchase|buy|checkout|check out|place order|order now|delete|remove|send|transfer|withdraw|refund|publish|post|unsubscribe|cancel (my )?(subscription|account|order)|confirm (payment|order|purchase))\b/i;

export function isConsequential(step: Step): boolean {
  return step.kind === 'click' && CONSEQUENTIAL.test(step.target.name);
}

export const hasTarget = (step: Step): step is TargetStep => step.kind !== 'navigation' && step.kind !== 'keys';
/** Only a click or a checkbox can start a repeated section, because its control ends the loop. */
export const isLoopable = (step: Step | undefined) => step?.kind === 'click' || step?.kind === 'check';

const isRoute = (value: unknown): value is string => typeof value === 'string' && value.startsWith('/')
  && value.length <= 200;

function decodeChoices(value: unknown): Choice[] | undefined {
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_OPTIONS) return;
  const choices = value.map((item) => {
    if (!item || typeof item !== 'object') return;
    const { value: raw, label } = item as Record<string, unknown>;
    if (typeof raw !== 'string' || cleanLabel(raw, 100) !== raw || typeof label !== 'string'
      || cleanLabel(label) !== label || Object.keys(item).length !== 2) return;
    return { value: raw, label };
  });
  return choices.every(Boolean) ? choices as Choice[] : undefined;
}

/** Accepts only steps the capture layer could have produced, plus the edits the user may make to them. */
export function decodeStep(value: unknown): Step | undefined {
  if (!value || typeof value !== 'object' || !('kind' in value) || !('route' in value)) return;
  const { route, origin, open, skip, onMissing, options, fixed, ...event } = value as Record<string, unknown>;
  if (!isRoute(route)) return;
  if (origin !== undefined && (typeof origin !== 'string' || siteOrigin(origin) !== origin)) return;
  const place: Place = { route, ...(origin ? { origin } : {}) };
  const count = Object.keys(event).length;
  const flags = [skip, onMissing, options, fixed];
  if (event.kind === 'navigation') {
    if (count !== 1 || flags.some((flag) => flag !== undefined) || (open !== undefined && open !== true)) return;
    return { kind: 'navigation', ...place, ...(open ? { open: true } : {}) };
  }
  if (open !== undefined || (skip !== undefined && skip !== true)
    || (onMissing !== undefined && onMissing !== 'skip' && onMissing !== 'finish')) return;
  const extra: Options = { ...place, ...(skip ? { skip: true } : {}), ...(onMissing ? { onMissing: onMissing as Fallback } : {}) };
  if (event.kind !== 'select' && (options !== undefined || fixed !== undefined)) return;
  if (event.kind === 'keys') {
    return count === 2 && typeof event.combo === 'string' && COMBO.test(event.combo)
      ? { kind: 'keys', combo: event.combo, ...extra } : undefined;
  }
  const target = decodeTarget(event.target);
  if (!target || !rolesFor(event.kind as TargetEvent['kind'])?.includes(target.role)) return;
  if ((event.kind === 'click' || event.kind === 'text' || event.kind === 'enter') && count === 2) {
    return { kind: event.kind, target, ...extra };
  }
  if (event.kind === 'check' && count === 3 && typeof event.checked === 'boolean') {
    return { kind: 'check', target, checked: event.checked, ...extra };
  }
  if (event.kind === 'select' && count === 4 && typeof event.value === 'string'
    && cleanLabel(event.value, 100) === event.value && typeof event.label === 'string'
    && cleanLabel(event.label) === event.label) {
    const step: Step = { kind: 'select', target, value: event.value, label: event.label, ...extra };
    if (options === undefined) return fixed === undefined ? step : undefined;
    const choices = decodeChoices(options);
    if (!choices || (fixed !== undefined && fixed !== true)) return;
    return { ...step, options: choices, ...(fixed ? { fixed: true } : {}) };
  }
}

export function decodeLoop(value: unknown, steps: readonly Step[]): Loop | undefined {
  if (!value || typeof value !== 'object') return;
  const { from, to, mode, max } = value as Record<string, unknown>;
  if (!Number.isInteger(from) || !Number.isInteger(to) || !Number.isInteger(max)) return;
  const loop = { from, to, mode, max } as Loop;
  if (loop.from < 0 || loop.to < loop.from || loop.to >= steps.length || loop.max < 2 || loop.max > MAX_ROUNDS
    || (mode !== 'until' && mode !== 'each') || !isLoopable(steps[loop.from]) || (steps[loop.from] as ActionStep).skip) return;
  return loop;
}

// Version 1 shortcuts came from the bundled fixture and named controls by fixture IDs.
const V1_CLICKS: Record<string, Target> = {
  'open-reports': { role: 'link', name: 'Open reports', id: 'open-reports' },
  'apply-filters': { role: 'button', name: 'Apply filters', id: 'apply-filters' },
  'preview-report': { role: 'button', name: 'Preview report', id: 'preview-report' },
};
const V1_INPUTS: Record<string, { name: string; values: Record<string, string> }> = {
  'date-range': { name: 'Date range', values: { 7: 'Last 7 days', 30: 'Last 30 days' } },
  queue: { name: 'Queue', values: { all: 'All queues', support: 'Support', operations: 'Operations' } },
};

function migrateV1(item: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!Array.isArray(item.steps)) return;
  const steps = item.steps.map((step: Record<string, unknown>) => {
    if (step?.kind === 'navigation') return step;
    if (step?.kind === 'click' && typeof step.target === 'string' && V1_CLICKS[step.target]) {
      return { kind: 'click', target: V1_CLICKS[step.target], route: step.route };
    }
    const input = typeof step?.target === 'string' ? V1_INPUTS[step.target] : undefined;
    if (step?.kind === 'input' && input && typeof step.value === 'string' && input.values[step.value]) {
      return { kind: 'select', target: { role: 'select', name: input.name, id: step.target },
        value: step.value, label: input.values[step.value], route: step.route };
    }
  });
  return { ...item, version: 2, steps };
}

const count = (field: unknown) => typeof field === 'number' && Number.isInteger(field) && field >= 0 ? field : 0;
const time = (field: unknown) => count(field) || undefined;

/** A label the user typed for their own list. Unlike page labels it may hold anything, so it is only bounded. */
export function ownLabel(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return;
  return value.replace(/\s+/g, ' ').trim().slice(0, max).trim() || undefined;
}

function decodeRemember(value: unknown, steps: readonly Step[]): Remember | undefined {
  if (!value || typeof value !== 'object') return;
  const { choices, text } = value as Record<string, unknown>;
  const fields = Array.isArray(text) ? text.filter((index) => steps[index as number]?.kind === 'text') as number[] : [];
  return choices === true || fields.length ? { choices: choices === true, text: [...new Set(fields)] } : undefined;
}

export function parseShortcut(value: unknown): Shortcut | undefined {
  if (!value || typeof value !== 'object') return;
  let item = value as Record<string, unknown>;
  if (item.version === 1) item = migrateV1(item) ?? item;
  // Version 2 records are version 3 records without the optional fields.
  if ((item.version !== 2 && item.version !== SHORTCUT_VERSION) || typeof item.id !== 'string' || !item.id || item.id.length > 64
    || typeof item.origin !== 'string' || siteOrigin(item.origin) !== item.origin
    || !isRoute(item.startRoute) || typeof item.name !== 'string' || !item.name || item.name.length > 120
    || typeof item.createdAt !== 'number' || typeof item.fingerprint !== 'string'
    || typeof item.sourceId !== 'string' || !Array.isArray(item.steps)
    || item.steps.length < 1 || item.steps.length > MAX_STEPS) return;
  const decoded = item.steps.map(decodeStep);
  if (decoded.some((step) => !step)) return;
  const steps = decoded as Step[];
  const tags = Array.isArray(item.tags)
    ? [...new Set(item.tags.map((tag) => ownLabel(tag, 24)).filter((tag) => tag !== undefined))].slice(0, 8) : [];
  const optional = {
    lastRunAt: time(item.lastRunAt), manualMs: time(item.manualMs), folder: ownLabel(item.folder, 40),
    tags: tags.length ? tags : undefined, offer: item.offer === true ? true as const : undefined,
    remember: decodeRemember(item.remember, steps), reminder: decodeReminder(item.reminder), loop: decodeLoop(item.loop, steps),
  };
  return {
    version: SHORTCUT_VERSION, id: item.id, origin: item.origin, startRoute: item.startRoute, name: item.name,
    autoName: ownLabel(item.autoName, 120) ?? item.name, steps, createdAt: item.createdAt,
    updatedAt: time(item.updatedAt) ?? item.createdAt, fingerprint: item.fingerprint, sourceId: item.sourceId,
    runs: count(item.runs), repairs: count(item.repairs), savedMs: count(item.savedMs),
    ...Object.fromEntries(Object.entries(optional).filter(([, field]) => field !== undefined)),
  };
}

export function variablesOf(steps: readonly Step[]): Variable[] {
  return steps.flatMap((step, index): Variable[] => {
    if (step.kind === 'navigation' || step.skip) return [];
    if (step.kind === 'select' && step.options && !step.fixed) {
      return [{ index, kind: 'choice', name: step.target.name, options: step.options }];
    }
    if (step.kind === 'text') return [{ index, kind: 'text', name: step.target.name }];
    return [];
  });
}

const hostOf = (origin: string) => new URL(origin).host;

export function stepLabel(step: Step): string {
  const where = step.origin ? ` on ${hostOf(step.origin)}` : '';
  if (step.kind === 'navigation') return `${step.open ? 'Open' : 'Wait for'} ${pageLabel(step.route)}${where}`;
  if (step.kind === 'keys') return `Press ${step.combo}`;
  const name = step.target.name;
  if (step.kind === 'click') return isConsequential(step) ? `You click “${name}”` : `Click “${name}”`;
  if (step.kind === 'check') return `${step.checked ? 'Turn on' : 'Turn off'} “${name}”`;
  if (step.kind === 'text') return `Type in ${name} · asks each run`;
  if (step.kind === 'enter') return `Press Enter in ${name}`;
  return step.options && !step.fixed ? `Choose ${name} · asks each run` : `Set ${name} to “${step.label}”`;
}

export function shortcutName(startRoute: string, steps: Step[]): string {
  const lastRoute = steps.findLast((step) => step.kind === 'navigation')?.route ?? startRoute;
  const page = pageLabel(lastRoute);
  const fixed = steps.flatMap((step) => (step.kind === 'select' && !step.options ? [step.label] : []));
  // Questions are named after their field rather than inlined as "any X", which read badly on real forms.
  const asks = steps.flatMap((step) => ((step.kind === 'select' && step.options) || step.kind === 'text' ? [step.target.name] : []));
  const finalClick = steps.findLast((step) => step.kind === 'click');
  let detail = fixed.length ? fixed.join(', ') : finalClick?.kind === 'click' ? finalClick.target.name : '';
  if (detail.toLowerCase() === page.toLowerCase()) detail = '';
  const base = detail ? `${page}: ${detail}` : page;
  const name = asks.length ? `${base} · asks for ${asks.join(', ')}` : base;
  return (name === page && !finalClick ? `${page}: ${steps.length} steps` : name).slice(0, 120);
}

const targetKey = (target: Target) => `${target.role}:${target.name.toLowerCase()}`;

/** Identity of one step. With `masked`, select values are left out so variants share a shape. */
export function stepKey(step: Step, masked = false): string {
  const place = `${step.origin ?? ''}${step.route}`;
  if (step.kind === 'navigation') return `nav:${place}`;
  if (step.kind === 'keys') return `keys:${place}:${step.combo}`;
  const base = `${step.kind}:${place}:${targetKey(step.target)}`;
  if (step.kind === 'select') return `${base}=${masked || step.options ? '*' : step.value}`;
  if (step.kind === 'check') return `${base}=${step.checked}`;
  return base;
}

/** Stable identity of a workflow shape on one origin. Variants that differ only in choices share it. */
export function signature(origin: string, startRoute: string, steps: readonly Step[]): string {
  return [origin, startRoute, ...steps.map((step) => stepKey(step, true))].join('|');
}

export function originsOf(shortcut: Pick<Shortcut, 'origin' | 'steps'>): string[] {
  return [...new Set([shortcut.origin, ...shortcut.steps.flatMap((step) => step.origin ?? [])])];
}

function stepView(step: Step): StepView {
  return {
    label: stepLabel(step), kind: step.kind, risky: isConsequential(step), loopable: isLoopable(step),
    skip: step.kind !== 'navigation' && step.skip === true,
    ...(step.kind !== 'navigation' && step.onMissing ? { onMissing: step.onMissing } : {}),
    ...(step.kind === 'select' && step.options ? { options: step.options, ...(step.fixed ? { fixed: step.value } : {}) } : {}),
  };
}

export function shortcutView(shortcut: Shortcut, defaults: Record<number, string> = {}): ShortcutView {
  const { id, name, autoName, origin, startRoute, runs, repairs, savedMs, lastRunAt, manualMs, folder, remember, reminder, loop } = shortcut;
  return {
    id, name, autoName, origin, startRoute, runs, repairs, savedMs, lastRunAt, manualMs, folder, remember, reminder, loop, defaults,
    host: hostOf(origin), origins: originsOf(shortcut), steps: shortcut.steps.map(stepLabel), details: shortcut.steps.map(stepView),
    startLabel: pageLabel(startRoute), variables: variablesOf(shortcut.steps), openable: openableRoute(startRoute),
    offer: shortcut.offer === true, tags: shortcut.tags ?? [], shape: signature(origin, startRoute, shortcut.steps),
  };
}
