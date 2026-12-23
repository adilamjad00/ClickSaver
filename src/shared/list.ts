import type { StopReason, Variable } from './shortcut';

export const MAX_ROWS = 200;
export type RowState = 'waiting' | 'running' | 'done' | 'stopped';
export type RowReason = StopReason | 'busy' | 'wrong-start' | 'values' | 'start' | 'canceled';

/** Progress of a run over a list. It holds outcomes only, never the row's values. */
export type ListView = {
  id: string;
  shortcutId: string;
  name: string;
  stage: 'running' | 'paused' | 'completed' | 'canceled' | 'interrupted';
  rows: { state: RowState; reason?: RowReason }[];
  /** The row being run, or the one that stopped the list. */
  at: number;
};

export type ParsedRow = { cells: string[]; values?: Record<number, string>; problem?: string };

function cellsOf(line: string, separator: string | undefined): string[] {
  if (!separator) return [line.trim()];
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && quoted && line[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"' && (quoted || !cell.trim())) quoted = !quoted;
    else if (char === separator && !quoted) {
      cells.push(cell.trim());
      cell = '';
    } else cell += char;
  }
  return [...cells, cell.trim()];
}

/**
 * Reads a pasted list, one row per line. With several questions, columns are split at tabs
 * (as copied from a spreadsheet) or else commas. Dropdown answers may be a label or a value.
 */
export function parseRows(text: string, variables: readonly Variable[]): ParsedRow[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const separator = variables.length < 2 ? undefined : lines.some((line) => line.includes('\t')) ? '\t' : ',';
  return lines.map((line) => {
    const cells = cellsOf(line, separator);
    if (cells.length !== variables.length) {
      return { cells, problem: `Needs ${variables.length} columns, has ${cells.length}` };
    }
    const values: Record<number, string> = {};
    for (const [column, variable] of variables.entries()) {
      const cell = cells[column];
      if (!cell) return { cells, problem: `${variable.name} is empty` };
      if (variable.kind === 'text') {
        if (cell.length > 500) return { cells, problem: `${variable.name} is too long` };
        values[variable.index] = cell;
        continue;
      }
      const wanted = cell.toLowerCase();
      const option = variable.options.find(({ label, value }) => label.toLowerCase() === wanted || value.toLowerCase() === wanted);
      if (!option) return { cells, problem: `${variable.name} has no choice “${cell.slice(0, 40)}”` };
      values[variable.index] = option.value;
    }
    return { cells, values };
  });
}
