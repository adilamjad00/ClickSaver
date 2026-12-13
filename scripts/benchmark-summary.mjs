// Summarizes Phase 5 trial logs into the Markdown tables recorded in PROGRESS.md.
// Usage: node scripts/benchmark-summary.mjs research/trials.csv
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const COLUMNS = ['date', 'build_id', 'chrome_version', 'participant_id', 'task', 'mode', 'trial',
  'clicks', 'seconds', 'completed', 'expected', 'actual', 'failure_reason', 'notes'];
const MODES = new Set(['setup', 'manual', 'save', 'assisted']);

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += char;
  }
  if (quoted) throw new Error('Unterminated quoted field');
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((cells) => cells.some((cell) => cell.trim()));
}

// Validates every row so a typo in the log fails loudly instead of skewing a published number.
export function readTrials(text) {
  const [header, ...rows] = parseCsv(text);
  if (header?.join(',') !== COLUMNS.join(',')) throw new Error(`Header must be: ${COLUMNS.join(',')}`);
  return rows.map((cells, index) => {
    const line = index + 2;
    if (cells.length !== COLUMNS.length) throw new Error(`Line ${line}: expected ${COLUMNS.length} fields, got ${cells.length}`);
    const trial = Object.fromEntries(COLUMNS.map((name, i) => [name, cells[i].trim()]));
    if (!MODES.has(trial.mode)) throw new Error(`Line ${line}: unknown mode "${trial.mode}"`);
    if (!/^P\d{2,}$/.test(trial.participant_id)) throw new Error(`Line ${line}: participant_id must look like P01`);
    if (!['yes', 'no'].includes(trial.completed)) throw new Error(`Line ${line}: completed must be yes or no`);
    if (!trial.build_id) throw new Error(`Line ${line}: build_id is required`);
    const clicks = Number(trial.clicks);
    const seconds = Number(trial.seconds);
    if (trial.completed === 'yes' && !(Number.isInteger(clicks) && clicks >= 0 && Number.isFinite(seconds) && seconds >= 0)) {
      throw new Error(`Line ${line}: a completed trial needs whole clicks and non-negative seconds`);
    }
    return { ...trial, clicks, seconds, done: trial.completed === 'yes' };
  });
}

export function median(values) {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const groupBy = (items, key) => items.reduce((groups, item) => {
  const name = key(item);
  groups.set(name, [...(groups.get(name) ?? []), item]);
  return groups;
}, new Map());

export function summarize(trials) {
  return [...groupBy(trials, (trial) => `${trial.build_id}\u0000${trial.task}`)].map(([, group]) => {
    const counts = Object.fromEntries([...MODES].map((mode) => {
      const rows = group.filter((trial) => trial.mode === mode);
      return [mode, { attempted: rows.length, completed: rows.filter((trial) => trial.done).length }];
    }));
    const participants = [...groupBy(group, (trial) => trial.participant_id)].map(([id, rows]) => {
      const stat = (mode, field) => median(rows.filter((trial) => trial.mode === mode && trial.done).map((trial) => trial[field]));
      return {
        id,
        manualClicks: stat('manual', 'clicks'), manualSeconds: stat('manual', 'seconds'),
        assistedClicks: stat('assisted', 'clicks'), assistedSeconds: stat('assisted', 'seconds'),
        setupSeconds: stat('setup', 'seconds'), saveSeconds: stat('save', 'seconds'),
      };
    }).sort((a, b) => a.id.localeCompare(b.id));
    const matched = participants.filter((p) => p.manualClicks !== undefined && p.assistedClicks !== undefined);
    const overall = (field) => median(matched.map((p) => p[field]));
    return {
      build: group[0].build_id,
      task: group[0].task,
      counts,
      participants,
      matched: matched.length,
      overall: {
        manualClicks: overall('manualClicks'), assistedClicks: overall('assistedClicks'),
        manualSeconds: overall('manualSeconds'), assistedSeconds: overall('assistedSeconds'),
      },
      failures: group.filter((trial) => !trial.done)
        .map((trial) => `${trial.participant_id} ${trial.mode} ${trial.trial}: ${trial.failure_reason || 'no reason given'}`),
    };
  });
}

const show = (value) => (value === undefined ? '–' : String(Math.round(value * 10) / 10));
const diff = (before, after) => (before === undefined || after === undefined ? '–' : show(after - before));

export function render(summaries) {
  return summaries.map((s) => {
    const lines = [
      `### Build ${s.build} · ${s.task}`,
      '',
      '| Mode | Attempted | Completed |',
      '| --- | --- | --- |',
      ...Object.entries(s.counts).map(([mode, c]) => `| ${mode} | ${c.attempted} | ${c.completed} |`),
      '',
      'Medians of completed trials for each participant.',
      '',
      '| Participant | Manual actions | Assisted actions | Δ actions | Manual s | Assisted s | Δ s | Setup s | Save s |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
      ...s.participants.map((p) => `| ${p.id} | ${show(p.manualClicks)} | ${show(p.assistedClicks)} | ${diff(p.manualClicks, p.assistedClicks)} | ${show(p.manualSeconds)} | ${show(p.assistedSeconds)} | ${diff(p.manualSeconds, p.assistedSeconds)} | ${show(p.setupSeconds)} | ${show(p.saveSeconds)} |`),
      '',
      `Across ${s.matched} matched participants, median manual ${show(s.overall.manualClicks)} actions in ${show(s.overall.manualSeconds)} s, assisted ${show(s.overall.assistedClicks)} actions in ${show(s.overall.assistedSeconds)} s.`,
    ];
    if (s.failures.length) lines.push('', 'Failed attempts:', '', ...s.failures.map((failure) => `- ${failure}`));
    return lines.join('\n');
  }).join('\n\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const path = process.argv[2];
  if (!path) {
    process.stderr.write('Usage: node scripts/benchmark-summary.mjs research/trials.csv\n');
    process.exit(2);
  }
  const trials = readTrials(await readFile(path, 'utf8'));
  process.stdout.write(`${trials.length ? render(summarize(trials)) : 'No trials logged yet.'}\n`);
}
