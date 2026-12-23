import { useEffect, useId } from 'react';
import type { PageData } from '../shared/messages';
import { hostPattern } from '../shared/site';
import type { Theme } from '../shared/settings';
import type { RunView, ShortcutView, Variable } from '../shared/shortcut';

export type Values = Record<number, string>;

/** Sends a message to the worker. Resolves to `false` when it could not be handled. */
export const send = <T = unknown>(message: unknown): Promise<T | false> =>
  chrome.runtime.sendMessage(message).catch(() => false);

export const loadLibrary = () => send<PageData>({ type: 'GET_LIBRARY' });

export const START_ERRORS: Record<string, string> = {
  busy: 'A shortcut is already running in this tab.',
  context: 'Turn ClickSaver on for this site and reload the page to run shortcuts.',
  missing: 'That shortcut no longer exists.',
  values: 'Fill in every question before running.',
  start: 'The start page did not open in time. If the site asked you to sign in, do that and try again.',
  'wrong-start': 'The page is not where this shortcut starts.',
  pro: 'Running from anywhere is part of ClickSaver Pro.',
};

export function startError(result: unknown): string | undefined {
  if (!result || typeof result !== 'object' || !('ok' in result)) return 'The shortcut could not start. Try again.';
  if (result.ok === true) return;
  return START_ERRORS['reason' in result ? String(result.reason) : ''] ?? 'The shortcut could not start. Try again.';
}

/** Asks Chrome for the sites a shortcut needs. Must be called from a click or key press. */
export async function allowSites(origins: readonly string[], enabled: readonly string[]): Promise<boolean> {
  const missing = origins.filter((origin) => !enabled.includes(origin));
  if (!missing.length) return true;
  if (!await chrome.permissions.request({ origins: missing.map(hostPattern) }).catch(() => false)) return false;
  for (const origin of missing) if (await send({ type: 'SITE_ON', origin }) !== true) return false;
  return true;
}

export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#111311" />
      <path d="M11 8.5l11 6.2-4.9 1.4 2.9 5.3-2.4 1.3-2.9-5.3-3.7 3.5z" fill="#d4ff3f" />
      <circle cx="23.5" cy="23.5" r="1.6" fill="#d4ff3f" />
      <circle cx="19" cy="25.2" r="1.3" fill="#d4ff3f" opacity=".7" />
      <circle cx="25.2" cy="19" r="1.3" fill="#d4ff3f" opacity=".7" />
    </svg>
  );
}

export const RepeatArt = () => <div className="repeat" aria-hidden="true"><i /><i /><i /><b>Run</b></div>;

/** Applies the saved theme. A copy in localStorage avoids a flash before the worker answers. */
export function useTheme(theme: Theme | undefined) {
  useEffect(() => {
    if (!theme) return;
    localStorage.setItem('theme', theme);
    applyTheme(theme);
  }, [theme]);
}

export function applyTheme(theme = localStorage.getItem('theme')) {
  document.documentElement.style.colorScheme = theme === 'light' || theme === 'dark' ? theme : '';
}

/** Starting answers: what the user chose to remember, or the most recent option of a dropdown. */
export const startValues = (shortcut: Pick<ShortcutView, 'variables' | 'defaults'>): Values =>
  Object.fromEntries(shortcut.variables.map((variable) => {
    const known = shortcut.defaults[variable.index];
    if (variable.kind === 'text') return [variable.index, known ?? ''];
    return [variable.index, variable.options.some(({ value }) => value === known) ? known : variable.options[0].value];
  }));

export const answered = (variables: readonly Variable[], values: Values) =>
  variables.every((variable) => (values[variable.index] ?? '').trim());

export function Questions({ shortcut, values, onChange }: {
  shortcut: Pick<ShortcutView, 'variables' | 'remember'>; values: Values; onChange(values: Values): void;
}) {
  const id = useId();
  const typed = shortcut.variables.filter((variable) => variable.kind === 'text');
  const kept = typed.filter((variable) => shortcut.remember?.text.includes(variable.index));
  return (
    <div className="questions">
      {shortcut.variables.map((variable) => variable.kind === 'choice' ? (
        <fieldset key={variable.index} className="choice">
          <legend>{variable.name}</legend>
          <div className="chips">
            {variable.options.map((option) => (
              <button type="button" key={option.value} aria-pressed={values[variable.index] === option.value}
                onClick={() => onChange({ ...values, [variable.index]: option.value })}>{option.label}</button>
            ))}
          </div>
        </fieldset>
      ) : (
        <label key={variable.index} className="text" htmlFor={`${id}${variable.index}`}>
          <span>{variable.name}</span>
          <input id={`${id}${variable.index}`} type="text" value={values[variable.index] ?? ''} maxLength={500} autoComplete="off"
            placeholder="Type it for this run" onChange={(event) => onChange({ ...values, [variable.index]: event.target.value })} />
        </label>
      ))}
      {typed.length > 0 && <p className="fine">{!kept.length ? 'What you type is used for this run only and never saved.'
        : `Remembered on this computer because you asked: ${kept.map(({ name }) => name).join(', ')}.`}</p>}
    </div>
  );
}

export const active = (run: RunView | null | undefined) => run?.stage === 'running' || run?.stage === 'dispatching';

export function runSummary(run: RunView) {
  const round = run.round ? `, round ${run.round}` : '';
  if (active(run)) return `Step ${Math.min(run.completed + 1, run.total)} of ${run.total}${round}${run.step ? ` · ${run.step}` : ''}`;
  const skipped = run.skipped ? ` ${run.skipped} skipped.` : '';
  const detail = run.stage === 'completed' ? run.completed < run.total ? `Finished early, as you set it up.${skipped}`
    : skipped ? `Finished.${skipped}` : `All ${run.total} steps ran.`
    : `${run.completed} of ${run.total} steps finished.${run.step ? ` Pending: ${run.step}.` : ''}`;
  const uncertain = run.reason === 'uncertain' || run.reason === 'restarted' ? ' The last action may have already happened.' : '';
  const handoff = run.reason === 'handoff' ? ' The last step is yours to click.' : '';
  const fix = run.guess ? ` It may be called “${run.guess}” now. Confirm it on the page.` : run.pick ? ' Use “Fix this step” on the page.' : '';
  return `${detail}${uncertain}${handoff}${fix}`;
}

export const OUTCOME = { completed: 'Finished', canceled: 'Canceled', stopped: 'Stopped', interrupted: 'Interrupted',
  running: 'Running', dispatching: 'Running' } as const;

export const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : many}`;

/** Every word must appear in the name, site, folder or tags. Names that start with the text come first. */
export function search(shortcuts: readonly ShortcutView[], query: string): ShortcutView[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...shortcuts];
  const found = shortcuts.filter((item) => {
    const haystack = [item.name, item.host, item.folder ?? '', ...item.tags].join(' ').toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
  const starts = (item: ShortcutView) => Number(item.name.toLowerCase().startsWith(query.trim().toLowerCase()));
  return found.sort((a, b) => starts(b) - starts(a));
}
