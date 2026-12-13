import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLUMNS, median, parseCsv, readTrials, render, summarize } from '../scripts/benchmark-summary.mjs';

const header = COLUMNS.join(',');
const row = (participant, mode, trial, clicks, seconds, completed = 'yes', extra = ',,,,') =>
  `2026-12-14,0.2.0+fcf4cc52c63e,158.0.8127.108,${participant},reports-support-7d,${mode},${trial},${clicks},${seconds},${completed}${extra}`;

test('parses quoted fields with commas, quotes and CRLF', () => {
  assert.deepEqual(parseCsv('a,"b, ""c""",d\r\n1,2,3\r\n'), [['a', 'b, "c"', 'd'], ['1', '2', '3']]);
  assert.throws(() => parseCsv('a,"b'), /Unterminated/);
});

test('medians handle odd, even and empty lists', () => {
  assert.equal(median([9, 7, 8]), 8);
  assert.equal(median([4, 2]), 3);
  assert.equal(median([]), undefined);
});

test('rejects rows that would skew results', () => {
  assert.throws(() => readTrials('date,mode\n'), /Header/);
  assert.throws(() => readTrials(`${header}\n${row('P01', 'manuel', 1, 6, 10)}`), /unknown mode/);
  assert.throws(() => readTrials(`${header}\n${row('Ali', 'manual', 1, 6, 10)}`), /P01/);
  assert.throws(() => readTrials(`${header}\n${row('P01', 'manual', 1, 'six', 10)}`), /whole clicks/);
  assert.throws(() => readTrials(`${header}\n${row('P01', 'manual', 1, 6, 10, 'yes', ',,,')}`), /expected 14 fields/);
});

test('matches each participant manual and assisted medians and lists failures', () => {
  const csv = [
    header,
    row('P01', 'setup', 1, 3, 12.5),
    row('P01', 'manual', 1, 8, 20),
    row('P01', 'manual', 2, 6, 14),
    row('P01', 'manual', 3, 6, 12),
    row('P01', 'save', 1, 1, 6),
    row('P01', 'assisted', 1, 5, 30, 'yes', ',,,,"hinted, after 2 min"'),
    row('P01', 'assisted', 2, 2, 4),
    row('P01', 'assisted', 3, 2, 3),
    row('P02', 'manual', 1, 6, 16),
    row('P02', 'assisted', 1, 0, 0, 'no', ',1 matching report,Reports page,could not find Run,'),
  ].join('\n');
  const [summary] = summarize(readTrials(csv));
  assert.deepEqual(summary.counts.assisted, { attempted: 4, completed: 3 });
  assert.equal(summary.matched, 1);
  assert.deepEqual(summary.participants[0], {
    id: 'P01', manualClicks: 6, manualSeconds: 14, assistedClicks: 2, assistedSeconds: 4, setupSeconds: 12.5, saveSeconds: 6,
  });
  assert.equal(summary.participants[1].assistedClicks, undefined);
  const text = render([summary]);
  assert.match(text, /\| P01 \| 6 \| 2 \| -4 \| 14 \| 4 \| -10 \| 12\.5 \| 6 \|/);
  assert.match(text, /\| P02 \| 6 \| – \| – \|/);
  assert.match(text, /P02 assisted 1: could not find Run/);
});

test('keeps builds apart so a before and after fix are not pooled', () => {
  const after = row('P03', 'manual', 1, 6, 11).replace('0.2.0+fcf4cc52c63e', '0.2.1+abcdef123456');
  const summaries = summarize(readTrials([header, row('P01', 'manual', 1, 6, 14), after].join('\n')));
  assert.deepEqual(summaries.map((s) => s.build), ['0.2.0+fcf4cc52c63e', '0.2.1+abcdef123456']);
});
