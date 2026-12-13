import { decodeTarget, rolesFor } from './capture';
import type { ActionEvent, Role, Target } from './capture';
import { cleanLabel, pageLabel, siteOrigin } from './site';

export const SHORTCUT_VERSION = 2;
export const MIN_STEPS = 3;
export const MAX_STEPS = 12;
export const MAX_OPTIONS = 8;
export const MAX_TEXT = 500;
export const STEP_TIMEOUT_MS = 5_000;
export const STEP_PORT = 'clicksaver-step';

export type Choice = { value: string; label: string };

/** A select step becomes a variable when repeats used different values. Text is always asked. */
export type Step =
  | { kind: 'navigation'; route: string }
  | (Extract<ActionEvent, { kind: 'click' | 'check' | 'text' | 'enter' }> & { route: string })
  | (Extract<ActionEvent, { kind: 'select' }> & { route: string; options?: Choice[] });

export type ActionStep = Exclude<Step, { kind: 'navigation' }>;

export type Shortcut = {
  version: typeof SHORTCUT_VERSION;
  id: string;
  origin: string;
  startRoute: string;
  name: string;
  steps: Step[];
  createdAt: number;
  fingerprint: string;
  sourceId: string;
  runs?: number;
  repairs?: number;
};

/** One question asked before a run: pick a remembered option, or type text that is never stored. */
export type Variable =
  | { index: number; kind: 'choice'; name: string; options: Choice[] }
  | { index: number; kind: 'text'; name: string };

export type ShortcutView = Pick<Shortcut, 'id' | 'name' | 'startRoute'> & {
  steps: string[];
  startLabel: string;
  variables: Variable[];
  openable: boolean;
  runs: number;
  repairs: number;
};

export type RunStage = 'running' | 'dispatching' | 'completed' | 'stopped' | 'canceled' | 'interrupted';
export type StopReason = 'missing' | 'ambiguous' | 'disabled' | 'unsupported' | 'route' | 'navigation'
  | 'context' | 'deleted' | 'uncertain' | 'restarted' | 'handoff' | 'value';

export type StepResult =
  | { actionId: string; status: 'done' }
  | { actionId: string; status: 'stopped'; reason: StopReason };

export type RunView = {
  runId: string;
  name: string;
  stage: RunStage;
  total: number;
  completed: number;
  step?: string;
  reason?: StopReason;
  /** Roles the user may point at to fix the pending step. Present only when a fix is possible. */
  pick?: Role[];
  /** Set after a fix, when the run can continue from the fixed step. */
  resumable?: boolean;
};

export type SuggestionView = { id: string; name: string; origin: string; steps: string[]; variables: Variable[] };

// Steps that send, pay or delete are handed back to the user instead of being clicked.
const CONSEQUENTIAL = /\b(pay|payment|purchase|buy|checkout|check out|place order|order now|delete|remove|send|transfer|withdraw|publish|post|unsubscribe|cancel (my )?(subscription|account|order)|confirm (payment|order|purchase))\b/i;

export function isConsequential(step: Step): boolean {
  return step.kind === 'click' && CONSEQUENTIAL.test(step.target.name);
}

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

/** Accepts only steps the capture layer could have produced. */
export function decodeStep(value: unknown): Step | undefined {
  if (!value || typeof value !== 'object' || !('kind' in value) || !('route' in value)) return;
  const { route, options, ...event } = value as Record<string, unknown>;
  if (!isRoute(route)) return;
  if (event.kind === 'navigation') return Object.keys(event).length === 1 ? { kind: 'navigation', route } : undefined;
  const target = decodeTarget(event.target);
  if (!target || !rolesFor(event.kind as ActionStep['kind'])?.includes(target.role)) return;
  const count = Object.keys(event).length;
  if ((event.kind === 'click' || event.kind === 'text' || event.kind === 'enter') && count === 2 && options === undefined) {
    return { kind: event.kind, target, route };
  }
  if (event.kind === 'check' && count === 3 && typeof event.checked === 'boolean' && options === undefined) {
    return { kind: 'check', target, checked: event.checked, route };
  }
  if (event.kind === 'select' && count === 4 && typeof event.value === 'string'
    && cleanLabel(event.value, 100) === event.value && typeof event.label === 'string'
    && cleanLabel(event.label) === event.label) {
    const step: Step = { kind: 'select', target, value: event.value, label: event.label, route };
    if (options === undefined) return step;
    const choices = decodeChoices(options);
    return choices ? { ...step, options: choices } : undefined;
  }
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
  return { ...item, version: SHORTCUT_VERSION, steps };
}

export function parseShortcut(value: unknown): Shortcut | undefined {
  if (!value || typeof value !== 'object') return;
  let item = value as Record<string, unknown>;
  if (item.version === 1) item = migrateV1(item) ?? item;
  if (item.version !== SHORTCUT_VERSION || typeof item.id !== 'string' || item.id.length > 64
    || typeof item.origin !== 'string' || siteOrigin(item.origin) !== item.origin
    || !isRoute(item.startRoute) || typeof item.name !== 'string' || item.name.length > 120
    || typeof item.createdAt !== 'number' || typeof item.fingerprint !== 'string'
    || typeof item.sourceId !== 'string' || !Array.isArray(item.steps)
    || item.steps.length < 1 || item.steps.length > MAX_STEPS) return;
  const steps = item.steps.map(decodeStep);
  if (steps.some((step) => !step)) return;
  const count = (field: unknown) => typeof field === 'number' && Number.isInteger(field) && field >= 0 ? field : 0;
  return { ...(item as Shortcut), steps: steps as Step[], runs: count(item.runs), repairs: count(item.repairs) };
}

export function variablesOf(steps: Step[]): Variable[] {
  return steps.flatMap((step, index): Variable[] => {
    if (step.kind === 'select' && step.options) return [{ index, kind: 'choice', name: step.target.name, options: step.options }];
    if (step.kind === 'text') return [{ index, kind: 'text', name: step.target.name }];
    return [];
  });
}

export function stepLabel(step: Step): string {
  if (step.kind === 'navigation') return `Wait for ${pageLabel(step.route)}`;
  const name = step.target.name;
  if (step.kind === 'click') return isConsequential(step) ? `You click “${name}”` : `Click “${name}”`;
  if (step.kind === 'check') return `${step.checked ? 'Turn on' : 'Turn off'} “${name}”`;
  if (step.kind === 'text') return `Type in ${name} · asks each run`;
  if (step.kind === 'enter') return `Press Enter in ${name}`;
  return step.options ? `Choose ${name} · asks each run` : `Set ${name} to “${step.label}”`;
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
  if (step.kind === 'navigation') return `nav:${step.route}`;
  const base = `${step.kind}:${step.route}:${targetKey(step.target)}`;
  if (step.kind === 'select') return `${base}=${masked || step.options ? '*' : step.value}`;
  if (step.kind === 'check') return `${base}=${step.checked}`;
  return base;
}

/** Stable identity of a workflow shape on one origin. Variants that differ only in choices share it. */
export function signature(origin: string, startRoute: string, steps: Step[]): string {
  return [origin, startRoute, ...steps.map((step) => stepKey(step, true))].join('|');
}

export function shortcutView(shortcut: Shortcut): ShortcutView {
  return {
    id: shortcut.id, name: shortcut.name, startRoute: shortcut.startRoute, steps: shortcut.steps.map(stepLabel),
    startLabel: pageLabel(shortcut.startRoute), variables: variablesOf(shortcut.steps),
    openable: !shortcut.startRoute.includes(':id'), runs: shortcut.runs ?? 0, repairs: shortcut.repairs ?? 0,
  };
}
