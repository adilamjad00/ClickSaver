import type { CaptureEvent } from '../shared/capture';

const TRACE_KEY = 'captureTraceV1';
const RETENTION_MS = 30 * 60_000;
const MAX_TAB_EVENTS = 100;
const MAX_EVENTS = 500;

export type Observation = CaptureEvent & {
  id: string;
  origin: string;
  route: string | null;
  tabId: number;
  documentId: string;
  time: number;
  /** The page address had a query. Its content is not kept. */
  query?: boolean;
};

export async function readTrace(now = Date.now()): Promise<Observation[]> {
  const values = await chrome.storage.session.get(TRACE_KEY);
  const items = values[TRACE_KEY] as Observation[] | undefined;
  return (items ?? []).filter((item) => item.time > now - RETENTION_MS);
}

/** Appends one observation and returns it, or undefined when it was a duplicate checkpoint. */
export async function appendObservation(observation: Observation): Promise<Observation | undefined> {
  const trace = await readTrace(observation.time);
  const previous = trace.findLast((entry) => entry.tabId === observation.tabId);
  const lastNavigation = trace.findLast((entry) =>
    entry.tabId === observation.tabId && entry.kind === 'navigation');

  if (observation.kind === 'navigation' && previous?.kind !== 'boundary'
    && lastNavigation?.documentId === observation.documentId
    && lastNavigation.route === observation.route) return;
  if (observation.kind === 'boundary' && (!previous || previous.kind === 'boundary')) return;

  let tabEvents = 0;
  const bounded = [...trace, observation].reverse().filter((entry) =>
    entry.tabId !== observation.tabId || ++tabEvents <= MAX_TAB_EVENTS);
  await chrome.storage.session.set({ [TRACE_KEY]: bounded.slice(0, MAX_EVENTS).reverse() });
  return observation;
}

export async function clearObservations(predicate: (item: Observation) => boolean): Promise<void> {
  const trace = (await readTrace()).filter((item) => !predicate(item));
  await chrome.storage.session.set({ [TRACE_KEY]: trace });
}
