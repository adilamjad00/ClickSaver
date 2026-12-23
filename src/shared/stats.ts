export type Day = { runs: number; savedMs: number };
/** Totals by local calendar day. Counts and durations only: no names, sites or steps. */
export type Stats = { days: Record<string, Day>; runs: number; savedMs: number };

export const EMPTY_STATS: Stats = { days: {}, runs: 0, savedMs: 0 };
const KEEP_DAYS = 400;

export function dayKey(time: number): string {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function median(values: readonly number[]): number | undefined {
  if (!values.length) return;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2);
}

/** Time saved by one run. Zero when the manual time was never measured, rather than a guess. */
export function savedBy(manualMs: number | undefined, runMs: number): number {
  return manualMs === undefined ? 0 : Math.max(0, Math.round(manualMs - runMs));
}

export function addRun(stats: Stats, savedMs: number, now: number): Stats {
  const key = dayKey(now);
  const day = stats.days[key] ?? { runs: 0, savedMs: 0 };
  const days = { ...stats.days, [key]: { runs: day.runs + 1, savedMs: day.savedMs + savedMs } };
  const kept = Object.keys(days).sort().slice(-KEEP_DAYS);
  return { days: Object.fromEntries(kept.map((item) => [item, days[item]])), runs: stats.runs + 1, savedMs: stats.savedMs + savedMs };
}

/** The last `length` days, oldest first, with empty days filled in. */
export function lastDays(stats: Stats, length: number, now: number): (Day & { key: string; time: number })[] {
  const today = new Date(now);
  return Array.from({ length }, (_, index) => {
    const time = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (length - 1 - index)).getTime();
    const key = dayKey(time);
    return { key, time, ...(stats.days[key] ?? { runs: 0, savedMs: 0 }) };
  });
}

export function duration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return seconds % 60 && minutes < 10 ? `${minutes} min ${seconds % 60} s` : `${minutes} min`;
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
}

export function ago(time: number, now: number): string {
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : days < 30 ? `${days} days ago` : new Date(time).toLocaleDateString();
}
