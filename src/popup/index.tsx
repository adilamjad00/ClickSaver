import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { hostPattern } from '../shared/site';
import type { RunView, ShortcutView, SuggestionView, Variable } from '../shared/shortcut';
import { isWorkerStatus, WORKER_STATUS_REQUEST } from '../shared/status';
import './popup.css';

type SiteState = { tabId: number; origin: string; enabled: boolean };
type Library = {
  route: string | null;
  shortcuts: ShortcutView[];
  total: number;
  unreadable: number;
  run: RunView | null;
  suggestion: SuggestionView | null;
};

const RUN_ERRORS: Record<string, string> = {
  busy: 'A shortcut is already running in this tab.',
  context: 'Turn ClickSaver on for this site and reload the page to run shortcuts.',
  missing: 'That shortcut no longer exists.',
  values: 'Fill in every question before running.',
};

function Mark() {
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

const active = (run: RunView | null) => run?.stage === 'running' || run?.stage === 'dispatching';

function runSummary(run: RunView) {
  if (active(run)) return `Step ${Math.min(run.completed + 1, run.total)} of ${run.total}${run.step ? ` · ${run.step}` : ''}`;
  const detail = run.stage === 'completed' ? `All ${run.total} steps ran.`
    : `${run.completed} of ${run.total} steps finished.${run.step ? ` Pending: ${run.step}.` : ''}`;
  const uncertain = run.reason === 'uncertain' || run.reason === 'restarted'
    ? ' The last action may have already happened.' : '';
  const handoff = run.reason === 'handoff' ? ' The last step is yours to click.' : '';
  const fix = run.pick ? ' Use “Fix this step” on the page.' : '';
  return `${detail}${uncertain}${handoff}${fix}`;
}

const OUTCOME = { completed: 'Finished', canceled: 'Canceled', stopped: 'Stopped', interrupted: 'Interrupted',
  running: 'Running', dispatching: 'Running' } as const;

function Questions({ variables, values, onChange }: {
  variables: Variable[]; values: Record<number, string>; onChange(index: number, value: string): void;
}) {
  return (
    <div className="questions">
      {variables.map((variable) => variable.kind === 'choice' ? (
        <fieldset key={variable.index} className="choice">
          <legend>{variable.name}</legend>
          <div className="chips">
            {variable.options.map((option) => (
              <button type="button" key={option.value} aria-pressed={values[variable.index] === option.value}
                onClick={() => onChange(variable.index, option.value)}>{option.label}</button>
            ))}
          </div>
        </fieldset>
      ) : (
        <label key={variable.index} className="text">
          <span>{variable.name}</span>
          <input type="text" value={values[variable.index] ?? ''} maxLength={500} autoComplete="off"
            placeholder="Type it for this run" onChange={(event) => onChange(variable.index, event.target.value)} />
        </label>
      ))}
      <p className="fine">Typed answers are used for this run only and never saved.</p>
    </div>
  );
}

function ShortcutItem({ shortcut, library, site, first, onChange, onError }: {
  shortcut: ShortcutView; library: Library; site: SiteState; first: boolean; onChange(): void; onError(message: string): void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<number, string>>(() => Object.fromEntries(shortcut.variables
    .filter((variable) => variable.kind === 'choice').map((variable) => [variable.index, variable.kind === 'choice' ? variable.options[0].value : ''])));
  const running = active(library.run);
  const atStart = library.route === shortcut.startRoute;
  const ready = shortcut.variables.every((variable) => (values[variable.index] ?? '').trim());

  async function send(message: object) {
    onError('');
    try {
      return await chrome.runtime.sendMessage(message);
    } catch {
      onError('ClickSaver could not complete that action. Try again.');
    } finally {
      onChange();
    }
  }

  async function run() {
    const result = await send({ type: 'RUN_SHORTCUT', tabId: site.tabId, shortcutId: shortcut.id, values });
    if (result && typeof result === 'object' && 'ok' in result && result.ok === false) {
      const reason = 'reason' in result ? String(result.reason) : '';
      if (reason !== 'wrong-start') onError(RUN_ERRORS[reason] ?? 'The shortcut could not start.');
    }
  }

  return (
    <li className="shortcut">
      <div className="row">
        <div className="info">
          <p className="name">{shortcut.name}</p>
          <p className="meta">
            {shortcut.steps.length} steps · starts on {shortcut.startLabel}
            {shortcut.runs > 0 && <> · ran {shortcut.runs}×</>}
            {shortcut.repairs > 0 && <> · fixed {shortcut.repairs}×</>}
          </p>
        </div>
        {atStart || running ? (
          <button type="button" className="run" autoFocus={first} onClick={() => void run()}
            disabled={!site.enabled || running || !ready}>Run</button>
        ) : shortcut.openable ? (
          <button type="button" className="ghost small" disabled={running}
            onClick={() => void send({ type: 'OPEN_START', tabId: site.tabId, shortcutId: shortcut.id })}>
            Go to start page
          </button>
        ) : null}
      </div>
      {!site.enabled && <p className="hint">Turn ClickSaver on for this site to run shortcuts.</p>}
      {site.enabled && !atStart && !running && (
        <p className="hint">Open {shortcut.startLabel} to run this shortcut.</p>
      )}
      {shortcut.variables.length > 0 && atStart && (
        <Questions variables={shortcut.variables} values={values}
          onChange={(index, value) => setValues({ ...values, [index]: value })} />
      )}
      <div className="footer">
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide steps' : 'Show steps'}
        </button>
        {confirming ? (
          <span className="confirm">
            <button type="button" className="link danger"
              onClick={() => void send({ type: 'DELETE_SHORTCUT', id: shortcut.id }).then(() => setConfirming(false))}>
              Confirm delete
            </button>
            <button type="button" className="link" onClick={() => setConfirming(false)}>Keep</button>
          </span>
        ) : (
          <button type="button" className="link" onClick={() => setConfirming(true)} aria-label={`Delete ${shortcut.name}`}>Delete</button>
        )}
      </div>
      {open && <ol className="steps">{shortcut.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>}
    </li>
  );
}

function Popup() {
  const [status, setStatus] = useState('Connecting to the extension…');
  const [site, setSite] = useState<SiteState | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [library, setLibrary] = useState<Library>();

  const refresh = useCallback(async (tabId: number) => {
    const result: unknown = await chrome.runtime.sendMessage({ type: 'LIST_SHORTCUTS', tabId }).catch(() => false);
    setLibrary(result && typeof result === 'object' ? result as Library : undefined);
  }, []);

  useEffect(() => {
    if (!site) return;
    void refresh(site.tabId);
    // The popup can stay open during a run; keep its status current.
    const timer = setInterval(() => void refresh(site.tabId), 500);
    return () => clearInterval(timer);
  }, [site, refresh]);

  async function decide(type: 'SAVE_CANDIDATE' | 'DISMISS_CANDIDATE', id: string) {
    if (!site) return;
    setError('');
    const done: unknown = await chrome.runtime.sendMessage({ type, id }).catch(() => false);
    if (done !== true) setError(type === 'SAVE_CANDIDATE' ? 'Could not save the shortcut. Try again.' : 'Could not dismiss.');
    await refresh(site.tabId);
  }

  useEffect(() => {
    let live = true;
    Promise.all([
      chrome.runtime.sendMessage(WORKER_STATUS_REQUEST),
      chrome.runtime.sendMessage('GET_SITE'),
    ]).then(([worker, siteState]: [unknown, SiteState | null | false]) => {
      if (!live) return;
      if (!isWorkerStatus(worker) || siteState === false) throw new Error('Worker unavailable');
      setStatus(`Extension ready · v${worker.version}`);
      setSite(siteState);
    }).catch(() => {
      if (live) setStatus('Extension unavailable. Reload ClickSaver and try again.');
    });
    return () => {
      live = false;
    };
  }, []);

  async function toggleSite() {
    if (!site || busy) return;
    setBusy(true);
    setError('');
    try {
      if (!site.enabled && !await chrome.permissions.request({ origins: [hostPattern(site.origin)] })) {
        setError('Chrome did not grant site access. Nothing was turned on.');
        return;
      }
      const updated: unknown = await chrome.runtime.sendMessage({
        type: site.enabled ? 'DISABLE_SITE' : 'ENABLE_SITE',
        tabId: site.tabId,
        origin: site.origin,
      });
      if (updated !== true) throw new Error('Site update failed');
      setSite({ ...site, enabled: !site.enabled });
    } catch {
      setError('Could not update site access. Reopen ClickSaver and try again.');
    } finally {
      setBusy(false);
    }
  }

  const host = site ? new URL(site.origin).host : '';

  return (
    <main>
      <header>
        <Mark />
        <div>
          <h1>ClickSaver</h1>
          <p role="status" className="status">{status}</p>
        </div>
      </header>

      {site === null && (
        <section className="card empty">
          <h2>Open a website to begin.</h2>
          <p>ClickSaver works on ordinary web pages you choose. Browser pages like this one are off-limits.</p>
        </section>
      )}

      {site && (
        <section className={`card site ${site.enabled ? 'on' : ''}`} aria-label="Site access">
          <div className="site-row">
            <span className="dot" aria-hidden="true" />
            <div>
              <p className="host">{host}</p>
              <p className="sub">{site.enabled ? 'Watching for repeats. Passwords and typing are never recorded.'
                : 'Off here. Turn it on and do a task three times.'}</p>
            </div>
          </div>
          <button type="button" className={site.enabled ? 'ghost' : 'primary'} onClick={() => void toggleSite()} disabled={busy}>
            {site.enabled ? 'Disable on this site' : 'Enable on this site'}
          </button>
        </section>
      )}

      {site && library?.suggestion && (
        <section className="card suggest" aria-label="Suggested shortcut">
          <p className="eyebrow">Spotted a repeat</p>
          <h2>Save this as a shortcut?</h2>
          <p>You repeated “{library.suggestion.name}” three times.</p>
          <ol className="steps">{library.suggestion.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
          <div className="actions">
            <button type="button" className="primary" onClick={() => void decide('SAVE_CANDIDATE', library.suggestion!.id)}>Save shortcut</button>
            <button type="button" className="ghost" onClick={() => void decide('DISMISS_CANDIDATE', library.suggestion!.id)}>Dismiss</button>
          </div>
        </section>
      )}

      {site && library?.run && (
        <section className="card run" aria-label="Run status">
          <div className="run-head">
            <span className={`badge ${library.run.stage}`}>{OUTCOME[library.run.stage]}</span>
            <p className="name">{library.run.name}</p>
          </div>
          <div className="bar" aria-hidden="true">
            <i style={{ width: `${Math.round((library.run.completed / Math.max(library.run.total, 1)) * 100)}%` }} />
          </div>
          <p aria-live="polite">{runSummary(library.run)}</p>
          {active(library.run) && (
            <button type="button" className="ghost" onClick={() => void chrome.runtime.sendMessage({ type: 'CANCEL_RUN', tabId: site.tabId })
              .finally(() => refresh(site.tabId))}>Cancel run</button>
          )}
        </section>
      )}

      {site && library && (
        <section aria-label="Saved shortcuts">
          <div className="section-head">
            <h2>Shortcuts on {host}</h2>
            <span className="count">{library.shortcuts.length}</span>
          </div>
          {library.shortcuts.length === 0 && (
            <div className="card empty">
              <div className="repeat" aria-hidden="true"><i /><i /><i /></div>
              <p>None yet. Repeat a task three times and ClickSaver will offer to save it.</p>
            </div>
          )}
          {library.unreadable > 0 && (
            <p role="alert">{library.unreadable} saved shortcut(s) use a format this version cannot read.</p>
          )}
          <ul className="list">
            {library.shortcuts.map((shortcut, index) => (
              <ShortcutItem key={shortcut.id} shortcut={shortcut} library={library} site={site} first={index === 0}
                onChange={() => void refresh(site.tabId)} onError={setError} />
            ))}
          </ul>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <span>On-device · no account · no tracking</span>
        <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd>
      </footer>
    </main>
  );
}

const container = document.getElementById('root');
if (!container) throw new Error('Popup root element is missing.');

createRoot(container).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
