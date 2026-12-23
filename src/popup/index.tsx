import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { PageData, TabData } from '../shared/messages';
import { hostPattern } from '../shared/site';
import type { ShortcutView, StepView, SuggestionView } from '../shared/shortcut';
import { ago, dayKey, duration, lastDays } from '../shared/stats';
import { isWorkerStatus, WORKER_STATUS_REQUEST } from '../shared/status';
import {
  active, allowSites, answered, applyTheme, loadLibrary, Mark, OUTCOME, Questions, RepeatArt, runSummary, search, send,
  startError, startValues, useTheme,
} from '../ui/common';
import './popup.css';

type SiteState = { tabId: number; origin: string; enabled: boolean; blocked?: boolean };
type Deleted = { id: string; name: string };
const UNDO_MS = 8_000;

applyTheme();

const typing = (target: EventTarget | null) => target instanceof HTMLElement && target.matches('input, textarea, select');

function Step({ step, onSkip }: { step: StepView; onSkip?(skip: boolean): void }) {
  return (
    <li className={step.skip ? 'skipped' : ''}>
      <span>{step.label}</span>
      {onSkip && step.kind !== 'navigation' && (
        <button type="button" className="link" onClick={() => onSkip(!step.skip)}
          aria-label={`${step.skip ? 'Include' : 'Skip'}: ${step.label}`}>{step.skip ? 'Include' : 'Skip'}</button>
      )}
    </li>
  );
}

function Rename({ shortcut, onDone }: { shortcut: ShortcutView; onDone(): void }) {
  const [name, setName] = useState(shortcut.name);
  const finished = useRef(false);
  const commit = async () => {
    if (finished.current) return;
    finished.current = true;
    // An empty name goes back to the generated one.
    if (name.trim() !== shortcut.name) await send({ type: 'UPDATE_SHORTCUT', id: shortcut.id, edit: { name } });
    onDone();
  };
  return (
    <input className="rename" type="text" value={name} maxLength={120} autoFocus aria-label="Shortcut name"
      placeholder={shortcut.autoName} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)}
      onBlur={() => void commit()} onKeyDown={(event) => {
        if (event.key === 'Enter') void commit();
        if (event.key === 'Escape') {
          event.preventDefault();
          finished.current = true;
          onDone();
        }
      }} />
  );
}

function ShortcutItem({ shortcut, site, tab, library, position, count, focus, asking, onAsk, onChange, onDeleted, onError }: {
  shortcut: ShortcutView; site: SiteState | null; tab?: TabData; library?: PageData; position: number; count: number; focus: boolean;
  /** Set while the item shows its “open and run” confirmation. */
  asking: boolean; onAsk(open: boolean): void;
  onChange(): void; onDeleted(deleted: Deleted): void; onError(message: string): void;
}) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [values, setValues] = useState(() => startValues(shortcut));
  const here = shortcut.origin === site?.origin;
  const running = active(tab?.run);
  const atStart = here && tab?.route === shortcut.startRoute;
  const ready = answered(shortcut.variables, values);
  const enabled = library?.sites.filter((item) => item.enabled).map((item) => item.origin) ?? [];
  const missing = shortcut.origins.filter((origin) => !enabled.includes(origin));
  const anywhere = library?.pro.unlocked && shortcut.openable;

  async function change(message: object) {
    onError('');
    const done = await send(message);
    if (done === false) onError('ClickSaver could not complete that action. Try again.');
    onChange();
    return done;
  }

  async function run() {
    onError('');
    const result = await send({ type: 'RUN_SHORTCUT', tabId: site?.tabId, shortcutId: shortcut.id, values });
    const problem = startError(result);
    if (problem) onError(problem);
    onChange();
  }

  /** Opens the start page here or, for another site, in a new tab. The button press is the consent to do so. */
  async function openAndRun() {
    onError('');
    if (!await allowSites(shortcut.origins, enabled)) {
      onError(`Chrome did not grant access to ${missing.map((origin) => new URL(origin).host).join(' and ')}. Nothing was run.`);
      return;
    }
    setStarting(true);
    const result = await send({ type: 'RUN_ANYWHERE', shortcutId: shortcut.id, values, ...(here ? { tabId: site?.tabId } : {}) });
    setStarting(false);
    const problem = startError(result);
    if (problem) onError(problem);
    else onAsk(false);
    onChange();
  }

  const key = position < 9 ? String(position + 1) : undefined;
  return (
    <li className="shortcut" data-id={shortcut.id}>
      <div className="row">
        <div className="info">
          {renaming ? <Rename shortcut={shortcut} onDone={() => { setRenaming(false); onChange(); }} />
            : <p className="name">{shortcut.name}</p>}
          <p className="meta">
            {here ? <>{shortcut.steps.length} steps · starts on {shortcut.startLabel}</> : shortcut.host}
            {shortcut.runs > 0 && <> · ran {shortcut.runs}×</>}
            {shortcut.lastRunAt && <> · {ago(shortcut.lastRunAt, Date.now())}</>}
            {here && shortcut.repairs > 0 && <> · fixed {shortcut.repairs}×</>}
          </p>
        </div>
        {atStart || (here && running) ? (
          <button type="button" className="run" autoFocus={focus} onClick={() => void run()} data-key={key}
            disabled={!site?.enabled || running || !ready}>Run</button>
        ) : anywhere && !asking ? (
          <button type="button" className="run quiet" disabled={running && here} onClick={() => onAsk(true)} data-key={key}
            aria-expanded={asking}>Open and run</button>
        ) : null}
      </div>
      {here && site && !site.enabled && <p className="hint">Turn ClickSaver on for this site to run shortcuts.</p>}
      {here && site?.enabled && !atStart && !running && !asking && (
        <p className="hint">Open {shortcut.startLabel} to run this shortcut.</p>
      )}
      {!here && !shortcut.openable && <p className="hint">Starts on a page with an ID in its address, so open that page yourself first.</p>}
      {shortcut.variables.length > 0 && (atStart || asking) && (
        <Questions shortcut={shortcut} values={values} onChange={setValues} />
      )}
      {asking && !atStart && (
        <div className="ask">
          <p>{here ? `This tab goes to ${shortcut.startLabel}` : `A new tab opens ${shortcut.startLabel} on ${shortcut.host}`}, then the
            shortcut runs.{missing.length > 0 && ' Chrome will ask for site access first.'}</p>
          <div className="actions">
            <button type="button" className="primary small" autoFocus={!shortcut.variables.length} disabled={!ready || starting}
              onClick={() => void openAndRun()}>{starting ? 'Opening…' : 'Open and run now'}</button>
            <button type="button" className="ghost small" onClick={() => onAsk(false)}>Not now</button>
          </div>
        </div>
      )}
      {!atStart && !asking && !running && shortcut.openable && (
        <div className="actions">
          {here && <button type="button" className="link" onClick={() => void change({ type: 'OPEN_START', tabId: site?.tabId, shortcutId: shortcut.id })}>Go to start page</button>}
          <button type="button" className="link" onClick={() => void change({ type: 'OPEN_START', newTab: true, shortcutId: shortcut.id })}>Open in new tab</button>
        </div>
      )}
      <div className="footer">
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide steps' : 'Show steps'}</button>
        <span className="tools">
          {here && count > 1 && <>
            <button type="button" className="link move" disabled={position === 0} aria-label={`Move ${shortcut.name} up`}
              onClick={() => void change({ type: 'MOVE_SHORTCUT', id: shortcut.id, direction: 'up' })}>↑</button>
            <button type="button" className="link move" disabled={position === count - 1} aria-label={`Move ${shortcut.name} down`}
              onClick={() => void change({ type: 'MOVE_SHORTCUT', id: shortcut.id, direction: 'down' })}>↓</button>
          </>}
          <button type="button" className="link" onClick={() => setRenaming(true)} aria-label={`Rename ${shortcut.name}`}>Rename</button>
          <a className="link" href={`app.html#shortcuts/${shortcut.id}`} target="_blank" rel="noreferrer" aria-label={`Edit ${shortcut.name}`}>Edit</a>
          <button type="button" className="link" aria-label={`Delete ${shortcut.name}`}
            onClick={() => void change({ type: 'DELETE_SHORTCUT', id: shortcut.id }).then((done) => {
              if (done) onDeleted({ id: shortcut.id, name: shortcut.name });
            })}>Delete</button>
        </span>
      </div>
      {open && <ol className="steps">{shortcut.details.map((step, index) => (
        <Step key={index} step={step} onSkip={(skip) => void change({ type: 'UPDATE_SHORTCUT', id: shortcut.id, edit: { step: { index, skip } } })} />
      ))}</ol>}
    </li>
  );
}

function Suggestion({ suggestion, onDecide }: { suggestion: SuggestionView; onDecide(type: 'SAVE_CANDIDATE' | 'DISMISS_CANDIDATE'): void }) {
  return (
    <section className="card suggest" aria-label="Suggested shortcut">
      <h2>Save this as a shortcut?</h2>
      <p>You repeated “{suggestion.name}” {suggestion.repeats} times.</p>
      <ol className="steps">{suggestion.steps.map((step, index) => <li key={index}><span>{step}</span></li>)}</ol>
      <div className="actions">
        <button type="button" className="primary" onClick={() => onDecide('SAVE_CANDIDATE')}>Save shortcut</button>
        <button type="button" className="ghost" onClick={() => onDecide('DISMISS_CANDIDATE')}>Dismiss</button>
      </div>
    </section>
  );
}

function Popup() {
  const [status, setStatus] = useState('Connecting to the extension…');
  const [site, setSite] = useState<SiteState | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<TabData>();
  const [library, setLibrary] = useState<PageData>();
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState<string>();
  const [deleted, setDeleted] = useState<Deleted>();
  const searchBox = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useTheme(library?.settings.theme);

  const refresh = useCallback(async () => {
    if (!site) return;
    const result = await send<TabData>({ type: 'LIST_SHORTCUTS', tabId: site.tabId });
    setTab(result || undefined);
  }, [site]);
  const refreshAll = useCallback(async () => {
    const [everything] = await Promise.all([loadLibrary(), refresh()]);
    if (everything) setLibrary(everything);
  }, [refresh]);

  useEffect(() => {
    void refreshAll();
    // The popup can stay open during a run; keep its status current.
    const timer = setInterval(() => void refresh(), 500);
    return () => clearInterval(timer);
  }, [refresh, refreshAll]);

  useEffect(() => {
    let live = true;
    Promise.all([send(WORKER_STATUS_REQUEST), send<SiteState | null>('GET_SITE')]).then(([worker, siteState]) => {
      if (!live) return;
      if (!isWorkerStatus(worker) || siteState === false) {
        setStatus('Extension unavailable. Reload ClickSaver and try again.');
        return;
      }
      setStatus(`Extension ready · v${worker.version}`);
      setSite(siteState);
    });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(undefined), UNDO_MS);
    return () => clearTimeout(timer);
  }, [deleted]);

  const all = library?.shortcuts;
  const results = useMemo(() => {
    if (!query.trim()) return tab?.shortcuts ?? [];
    // Matches on this site come first; the rest keep their saved order.
    const found = search(all ?? tab?.shortcuts ?? [], query);
    return [...found.filter((item) => item.origin === site?.origin), ...found.filter((item) => item.origin !== site?.origin)];
  }, [query, all, tab, site]);

  // Letters go to the search box; 1 to 9 press the matching Run button.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
      if (/^[1-9]$/.test(event.key)) {
        const button = list.current?.children[Number(event.key) - 1]?.querySelector<HTMLButtonElement>('button.run');
        if (button && !button.disabled) {
          event.preventDefault();
          button.click();
        }
      } else if (event.key === '/' || /^\p{L}$/u.test(event.key)) {
        searchBox.current?.focus();
        if (event.key === '/') event.preventDefault();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  async function decide(type: 'SAVE_CANDIDATE' | 'DISMISS_CANDIDATE', id: string) {
    setError('');
    if (await send({ type, id }) !== true) setError(type === 'SAVE_CANDIDATE' ? 'Could not save the shortcut. Try again.' : 'Could not dismiss.');
    await refreshAll();
  }

  async function toggleSite() {
    if (!site || busy) return;
    setBusy(true);
    setError('');
    try {
      if (!site.enabled && !await chrome.permissions.request({ origins: [hostPattern(site.origin)] })) {
        setError('Chrome did not grant site access. Nothing was turned on.');
        return;
      }
      const updated = await send({ type: site.enabled ? 'DISABLE_SITE' : 'ENABLE_SITE', tabId: site.tabId, origin: site.origin });
      if (updated !== true) throw new Error('Site update failed');
      setSite({ ...site, enabled: !site.enabled });
    } catch {
      setError('Could not update site access. Reopen ClickSaver and try again.');
    } finally {
      setBusy(false);
    }
  }

  const host = site ? new URL(site.origin).host : '';
  const paused = tab?.pausedUntil;
  const total = library?.shortcuts.length ?? tab?.total ?? 0;
  const month = library ? monthSaved(library) : 0;

  return (
    <main>
      <header>
        <Mark />
        <div>
          <h1>ClickSaver</h1>
          <p role="status" className="status">{status}</p>
        </div>
        <nav aria-label="ClickSaver pages">
          <a href="app.html#shortcuts" target="_blank" rel="noreferrer">Dashboard</a>
          <a href="app.html#settings" target="_blank" rel="noreferrer">Settings</a>
        </nav>
      </header>

      {site === null && (
        <section className="card empty">
          <h2>Open a website to begin.</h2>
          <p>ClickSaver works on ordinary web pages you choose. Browser pages like this one are off-limits.</p>
        </section>
      )}

      {site && (
        <section className={`card site ${site.enabled && !paused ? 'on' : ''}`} aria-label="Site access">
          <div className="site-row">
            <span className="dot" aria-hidden="true" />
            <div>
              <p className="host">{host}</p>
              <p className="sub">{site.blocked ? 'Your organization does not allow ClickSaver on this site.'
                : !site.enabled ? `Off here. Turn it on and do a task ${times(library?.settings.repeats)}.`
                : paused ? `Learning is paused until ${new Date(paused).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Shortcuts still run.`
                : 'Watching for repeats. Passwords and typing are never recorded.'}</p>
            </div>
          </div>
          <div className="actions">
            <button type="button" className={site.enabled ? 'ghost' : 'primary'} onClick={() => void toggleSite()}
              disabled={busy || (site.blocked && !site.enabled)}>{site.enabled ? 'Disable on this site' : 'Enable on this site'}</button>
            {site.enabled && (
              <button type="button" className="link" onClick={() => void send({ type: 'PAUSE_SITE', origin: site.origin, paused: !paused }).then(refresh)}>
                {paused ? 'Resume learning' : 'Pause for 1 hour'}
              </button>
            )}
          </div>
        </section>
      )}

      {site && tab?.suggestion && (
        <Suggestion suggestion={tab.suggestion} onDecide={(type) => void decide(type, tab.suggestion!.id)} />
      )}

      {site && tab?.run && (
        <section className="card" aria-label="Run status">
          <div className="run-head">
            <span className={`badge ${tab.run.stage}`}>{OUTCOME[tab.run.stage]}</span>
            <p className="name">{tab.run.name}</p>
          </div>
          <div className="bar" aria-hidden="true">
            <i style={{ width: `${tab.run.stage === 'completed' ? 100 : Math.round((tab.run.completed / Math.max(tab.run.total, 1)) * 100)}%` }} />
          </div>
          <p aria-live="polite">{runSummary(tab.run)}</p>
          {active(tab.run) && (
            <button type="button" className="ghost" onClick={() => void send({ type: 'CANCEL_RUN', tabId: site.tabId }).then(refresh)}>Cancel run</button>
          )}
        </section>
      )}

      {total > 0 && (
        <form role="search" onSubmit={(event) => {
          event.preventDefault();
          list.current?.querySelector<HTMLButtonElement>('button.run:not(:disabled), .ask .primary:not(:disabled)')?.click();
        }}>
          <input ref={searchBox} type="search" value={query} aria-label="Search every shortcut" placeholder={`Search ${total} shortcut${total === 1 ? '' : 's'} on every site`}
            onChange={(event) => { setQuery(event.target.value); setAsking(undefined); }} />
        </form>
      )}

      {(site || query) && tab !== undefined || query ? (
        <section aria-label="Saved shortcuts">
          <div className="section-head">
            <h2>{query.trim() ? 'Matching shortcuts' : `Shortcuts on ${host}`}</h2>
            <span className="count">{results.length}</span>
          </div>
          {results.length === 0 && (query.trim() ? <p className="card">Nothing matches “{query.trim()}”.</p> : (
            <div className="card empty">
              <RepeatArt />
              <p>None yet. Repeat a task {times(library?.settings.repeats)} and ClickSaver will offer to save it.</p>
            </div>
          ))}
          {!!tab?.unreadable && <p role="alert">{tab.unreadable} saved shortcut(s) use a format this version cannot read.</p>}
          <ul className="list" ref={list}>
            {results.map((shortcut, index) => (
              <ShortcutItem key={shortcut.id} shortcut={shortcut} site={site ?? null} tab={tab} library={library} position={index}
                count={query ? 1 : results.length} focus={index === 0 && !query} asking={asking === shortcut.id}
                onAsk={(open) => setAsking(open ? shortcut.id : undefined)}
                onChange={() => void refreshAll()} onDeleted={setDeleted} onError={setError} />
            ))}
          </ul>
        </section>
      ) : null}
      {error && <p role="alert">{error}</p>}
      <footer>
        {month > 0 ? <a href="app.html#saved" target="_blank" rel="noreferrer">{duration(month)} saved this month</a>
          : <span>On-device · no account · no tracking</span>}
        <span><kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>K</kbd></span>
      </footer>
      {deleted && (
        <div className="toast" role="status">
          <span>Deleted “{deleted.name}”</span>
          <button type="button" onClick={() => void send({ type: 'UNDO_DELETE', id: deleted.id }).then((restored) => {
            setDeleted(undefined);
            if (restored !== true) setError('It was too late to undo that.');
            return refreshAll();
          })}>Undo</button>
        </div>
      )}
    </main>
  );
}

const WORDS = ['', '', 'twice', 'three times', 'four times', 'five times'];
const times = (repeats = 3) => WORDS[repeats];

function monthSaved({ stats }: PageData): number {
  const now = Date.now();
  const month = dayKey(now).slice(0, 7);
  return lastDays(stats, 31, now).filter(({ key }) => key.startsWith(month)).reduce((sum, day) => sum + day.savedMs, 0);
}

const container = document.getElementById('root');
if (!container) throw new Error('Popup root element is missing.');

createRoot(container).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
