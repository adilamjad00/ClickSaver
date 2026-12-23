import { useEffect, useMemo, useState } from 'react';
import type { Edit } from '../shared/edit';
import { DAY_NAMES, reminderLabel } from '../shared/schedule';
import { MAX_ROUNDS } from '../shared/shortcut';
import type { Loop, ShortcutView, StepView } from '../shared/shortcut';
import { ago, duration } from '../shared/stats';
import {
  allowSites, answered, plural, Questions, RepeatArt, search, send, startError, startValues,
} from '../ui/common';
import { usePage } from './page';
import { ProNote } from './pro';

export function Shortcuts({ detail }: { detail?: string }) {
  const { data } = usePage();
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('');
  const folders = [...new Set(data.shortcuts.flatMap((item) => item.folder ?? []))].sort((a, b) => a.localeCompare(b));
  const shown = search(data.shortcuts, query).filter((item) => !folder || item.folder === folder);
  const selected = data.shortcuts.find((item) => item.id === detail);
  const hosts = [...new Set(shown.map((item) => item.host))];

  if (!data.shortcuts.length) {
    return (
      <>
        <h1>Shortcuts</h1>
        <div className="card blank">
          <RepeatArt />
          <h2>No shortcuts yet</h2>
          <p>Open a site where you repeat the same clicks, press the ClickSaver button in the toolbar and turn it on there.
            Do the task as usual. After {data.settings.repeats} repeats ClickSaver offers to save it.</p>
          <a className="button primary" href="#welcome">See how it works</a>
        </div>
        {data.unreadable > 0 && <p role="alert">{data.unreadable} saved shortcut(s) use a format this version cannot read.</p>}
      </>
    );
  }
  return (
    <>
      <h1>Shortcuts</h1>
      <div className={`split ${selected ? 'chosen' : ''}`}>
        <section className="library" aria-label="All shortcuts">
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search shortcuts"
            placeholder="Search by name, site, folder or tag" />
          {folders.length > 0 && (
            <div className="chips" role="group" aria-label="Folder">
              {['', ...folders].map((name) => (
                <button type="button" key={name} aria-pressed={folder === name} onClick={() => setFolder(name)}>{name || 'All folders'}</button>
              ))}
            </div>
          )}
          {!shown.length && <p>Nothing matches.</p>}
          {hosts.map((host) => (
            <div key={host} className="group">
              <h2>{host}</h2>
              <ul>
                {shown.filter((item) => item.host === host).map((item) => (
                  <li key={item.id}>
                    <a href={`#shortcuts/${item.id}`} aria-current={item.id === selected?.id ? 'true' : undefined}>
                      <span className="name">{item.name}</span>
                      <span className="meta">{item.runs ? `Ran ${item.runs}×` : 'Not run yet'}
                        {item.lastRunAt ? `, ${ago(item.lastRunAt, Date.now())}` : ''}
                        {item.folder ? ` · ${item.folder}` : ''}{item.reminder ? ` · ${reminderLabel(item.reminder)}` : ''}</span>
                      {item.tags.length > 0 && <span className="tags">{item.tags.map((tag) => <span key={tag}>{tag}</span>)}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {data.unreadable > 0 && <p role="alert">{data.unreadable} saved shortcut(s) use a format this version cannot read.</p>}
        </section>
        {selected ? <Editor key={selected.id} shortcut={selected} />
          : <section className="card blank pickone"><p>Pick a shortcut to see its steps, run it, or change how it behaves.</p></section>}
      </div>
    </>
  );
}

/** A text field that saves when the user leaves it or presses Enter. */
function SavedField({ label, value, placeholder, max, list, hint, onSave }: {
  label: string; value: string; placeholder?: string; max: number; list?: string; hint?: string; onSave(value: string): void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="field">
      <span>{label}</span>
      <input type="text" value={text} maxLength={max} placeholder={placeholder} list={list} onChange={(event) => setText(event.target.value)}
        onBlur={() => text !== value && onSave(text)}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Editor({ shortcut }: { shortcut: ShortcutView }) {
  const { data, reload, toast, go } = usePage();
  const { pro } = data;

  async function edit(change: Edit, done?: string) {
    const saved = await send({ type: 'UPDATE_SHORTCUT', id: shortcut.id, edit: change });
    await reload();
    if (saved !== true) toast({ text: 'That change could not be saved. Nothing was changed.', bad: true });
    else if (done) toast({ text: done });
  }

  async function remove() {
    if (await send({ type: 'DELETE_SHORTCUT', id: shortcut.id }) !== true) return toast({ text: 'Could not delete it. Try again.', bad: true });
    go('shortcuts');
    await reload();
    toast({ text: `Deleted “${shortcut.name}”`, undo: () => void send({ type: 'UNDO_DELETE', id: shortcut.id }).then((restored) => {
      if (restored !== true) toast({ text: 'It was too late to undo that.', bad: true });
      return reload();
    }) });
  }

  async function share() {
    const code = await send<string>({ type: 'SHARE', id: shortcut.id });
    if (!code) return toast({ text: 'This shortcut could not be shared.', bad: true });
    await navigator.clipboard.writeText(code);
    toast({ text: 'Share code copied. It contains the step labels and the site address, but no answers you typed.' });
  }

  async function duplicate() {
    const id = await send<string>({ type: 'DUPLICATE_SHORTCUT', id: shortcut.id });
    await reload();
    if (id) go(`shortcuts/${id}`);
    else toast({ text: 'Could not duplicate it.', bad: true });
  }

  const twins = data.shortcuts.filter((item) => item.id !== shortcut.id && item.shape === shortcut.shape);

  return (
    <section className="editor" aria-label={shortcut.name}>
      <a className="back" href="#shortcuts">All shortcuts</a>
      <div className="card">
        <SavedField label="Name" value={shortcut.name} max={120} placeholder={shortcut.autoName}
          hint={shortcut.name === shortcut.autoName ? undefined : `Clear it to go back to “${shortcut.autoName}”.`}
          onSave={(name) => void edit({ name })} />
        <dl className="facts">
          <div><dt>Site</dt><dd>{shortcut.origins.map((origin) => new URL(origin).host).join(' → ')}</dd></div>
          <div><dt>Starts on</dt><dd>{shortcut.startLabel}</dd></div>
          <div><dt>Runs</dt><dd>{shortcut.runs}{shortcut.lastRunAt ? `, last ${ago(shortcut.lastRunAt, Date.now())}` : ''}</dd></div>
          <div><dt>By hand</dt><dd>{shortcut.manualMs ? duration(shortcut.manualMs) : 'Not measured'}</dd></div>
          <div><dt>Saved so far</dt><dd>{duration(shortcut.savedMs)}</dd></div>
        </dl>
        <RunBox shortcut={shortcut} />
      </div>

      <div className="card">
        <h2>Steps</h2>
        <ol className="steps">
          {shortcut.details.map((step, index) => (
            <StepRow key={index} step={step} pro={pro.unlocked} looped={!!shortcut.loop && index >= shortcut.loop.from && index <= shortcut.loop.to}
              onEdit={(change) => void edit({ step: { index, ...change } })} />
          ))}
        </ol>
        <p className="fine">Steps that send, pay, publish or delete are never clicked for you. The run highlights them and hands over.</p>
      </div>

      <LoopCard shortcut={shortcut} onEdit={edit} />
      <HabitsCard shortcut={shortcut} onEdit={edit} />

      <div className="card">
        <h2>Organise</h2>
        <ProNote />
        <fieldset disabled={!pro.unlocked} className="pair">
          <SavedField label="Folder" value={shortcut.folder ?? ''} max={40} placeholder="None" list="folders" onSave={(folder) => void edit({ folder })} />
          <SavedField label="Tags" value={shortcut.tags.join(', ')} max={200} placeholder="weekly, finance" hint="Separate tags with commas."
            onSave={(text) => void edit({ tags: text.split(',') })} />
          <datalist id="folders">{[...new Set(data.shortcuts.flatMap((item) => item.folder ?? []))].map((name) => <option key={name} value={name} />)}</datalist>
        </fieldset>
        <div className="actions">
          <button type="button" className="ghost" disabled={!pro.unlocked} onClick={() => void duplicate()}>Duplicate</button>
          <button type="button" className="ghost" disabled={!pro.unlocked || data.policy.disableSharing} onClick={() => void share()}>Copy share code</button>
          {twins.map((twin) => (
            <button type="button" key={twin.id} className="ghost" disabled={!pro.unlocked} onClick={() => {
              if (!confirm(`Add the choices from “${twin.name}” to this shortcut and remove “${twin.name}”?`)) return;
              void send({ type: 'MERGE_SHORTCUT', id: shortcut.id, otherId: twin.id }).then(async (merged) => {
                await reload();
                toast(merged === true ? { text: `Merged “${twin.name}” into this shortcut.` }
                  : { text: 'They could not be merged.', bad: true });
              });
            }}>Merge in “{twin.name}”</button>
          ))}
          <button type="button" className="link danger" onClick={() => void remove()}>Delete shortcut</button>
        </div>
      </div>
    </section>
  );
}

function RunBox({ shortcut }: { shortcut: ShortcutView }) {
  const { data, toast } = usePage();
  const [values, setValues] = useState(() => startValues(shortcut));
  const [starting, setStarting] = useState(false);
  const enabled = data.sites.filter((site) => site.enabled).map((site) => site.origin);

  async function run() {
    if (!await allowSites(shortcut.origins, enabled)) return toast({ text: 'Chrome did not grant access to the site, so nothing was run.', bad: true });
    setStarting(true);
    const problem = startError(await send({ type: 'RUN_ANYWHERE', shortcutId: shortcut.id, values }));
    setStarting(false);
    if (problem) toast({ text: problem, bad: true });
  }

  if (!shortcut.openable) return <p>This one starts on a page with an ID in its address. Open that page yourself, then run it from the toolbar.</p>;
  return (
    <form className="runbox" onSubmit={(event) => { event.preventDefault(); void run(); }}>
      {shortcut.variables.length > 0 && <Questions shortcut={shortcut} values={values} onChange={setValues} />}
      <div className="actions">
        <button type="submit" className="primary" disabled={!data.pro.unlocked || starting || !answered(shortcut.variables, values)}>
          {starting ? 'Opening…' : 'Open and run'}</button>
        <button type="button" className="ghost" onClick={() => void send({ type: 'OPEN_START', newTab: true, shortcutId: shortcut.id })}>Open start page</button>
      </div>
    </form>
  );
}

const MISSING = { stop: 'Stop the run', skip: 'Skip this step', finish: 'Finish here' } as const;

function StepRow({ step, pro, looped, onEdit }: {
  step: StepView; pro: boolean; looped: boolean; onEdit(change: Omit<NonNullable<Edit['step']>, 'index'>): void;
}) {
  return (
    <li className={`${step.skip ? 'skipped' : ''} ${looped ? 'looped' : ''}`}>
      <div className="what"><span>{step.label}</span>{looped && <em>Repeats</em>}{step.risky && <em className="yours">Yours to click</em>}</div>
      {step.kind !== 'navigation' && (
        <div className="how">
          {step.options && (
            <label><span>Answer</span>
              <select value={step.fixed ?? ''} onChange={(event) => onEdit({ fixed: event.target.value || null })}>
                <option value="">Ask each run</option>
                {step.options.map((option) => <option key={option.value} value={option.value}>Always {option.label}</option>)}
              </select>
            </label>
          )}
          {!step.risky && step.kind !== 'keys' && !step.skip && (
            <label><span>If it’s not there</span>
              <select value={step.onMissing ?? 'stop'} disabled={!pro}
                onChange={(event) => onEdit({ onMissing: event.target.value === 'stop' ? null : event.target.value as 'skip' | 'finish' })}>
                {Object.entries(MISSING).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          )}
          <button type="button" className="link" onClick={() => onEdit({ skip: !step.skip })}
            aria-label={`${step.skip ? 'Include' : 'Leave out'}: ${step.label}`}>{step.skip ? 'Include' : 'Leave out'}</button>
        </div>
      )}
    </li>
  );
}

function LoopCard({ shortcut, onEdit }: { shortcut: ShortcutView; onEdit(edit: Edit, done?: string): Promise<void> }) {
  const { data } = usePage();
  const starts = shortcut.details.flatMap((step, index) => step.loopable && !step.skip && !step.risky ? [index] : []);
  const { loop } = shortcut;
  const [draft, setDraft] = useState<Loop>(loop ?? { from: starts[0] ?? 0, to: starts[0] ?? 0, mode: 'until', max: 20 });
  useEffect(() => { if (loop) setDraft(loop); }, [loop?.from, loop?.to, loop?.mode, loop?.max]);
  if (!starts.length) return null;
  const change = (next: Partial<Loop>) => {
    const value = { ...draft, ...next };
    if (value.to < value.from) value.to = value.from;
    setDraft(value);
    if (loop) void onEdit({ loop: value });
  };
  return (
    <div className="card">
      <h2>Repeat steps</h2>
      <p>Run part of this shortcut again and again, such as “Next page” until there is none, or “Export” on every row.</p>
      <ProNote />
      <fieldset disabled={!data.pro.unlocked} className="stack">
        <label className="switch"><input type="checkbox" role="switch" checked={!!loop}
          onChange={(event) => void onEdit({ loop: event.target.checked ? draft : null })} /><span>Repeat some of the steps</span></label>
        {loop && (
          <div className="grid">
            <label className="field"><span>From step</span>
              <select value={draft.from} onChange={(event) => change({ from: Number(event.target.value) })}>
                {starts.map((index) => <option key={index} value={index}>{index + 1}. {shortcut.steps[index]}</option>)}
              </select></label>
            <label className="field"><span>To step</span>
              <select value={draft.to} onChange={(event) => change({ to: Number(event.target.value) })}>
                {shortcut.steps.map((label, index) => index >= draft.from && <option key={index} value={index}>{index + 1}. {label}</option>)}
              </select></label>
            <label className="field"><span>How</span>
              <select value={draft.mode} onChange={(event) => change({ mode: event.target.value as Loop['mode'] })}>
                <option value="until">Again while the first control is still there</option>
                <option value="each">Once for every control with the same label</option>
              </select></label>
            <NumberField label="At most" unit="rounds" value={draft.max} min={2} max={MAX_ROUNDS} onSave={(max) => change({ max })} />
          </div>
        )}
        {loop?.mode === 'each' && <p className="fine">Controls are used in page order. If their number changes during the run, it stops,
          because the rows no longer line up. Pick this only when a round leaves the list as it was.</p>}
      </fieldset>
    </div>
  );
}

export function NumberField({ label, unit, value, min, max, onSave }: {
  label: string; unit: string; value: number; min: number; max: number; onSave(value: number): void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <label className="field"><span>{label}</span>
      <span className="unit"><input type="number" inputMode="numeric" min={min} max={max} value={text} onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const next = Math.min(max, Math.max(min, Math.round(Number(text) || value)));
          setText(String(next));
          if (next !== value) onSave(next);
        }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />{unit}</span>
    </label>
  );
}

function HabitsCard({ shortcut, onEdit }: { shortcut: ShortcutView; onEdit(edit: Edit, done?: string): Promise<void> }) {
  const { data, toast } = usePage();
  const remember = shortcut.remember ?? { choices: false, text: [] };
  const typed = useMemo(() => shortcut.variables.filter((variable) => variable.kind === 'text'), [shortcut.variables]);
  const asks = shortcut.variables.some((variable) => variable.kind === 'choice');
  const reminder = shortcut.reminder ?? { days: [1], time: '09:00' };

  async function setReminder(on: boolean) {
    if (on && !await chrome.permissions.request({ permissions: ['notifications'] }).catch(() => false)) {
      return toast({ text: 'Reminders need Chrome’s notification permission. Nothing was set.', bad: true });
    }
    await onEdit({ reminder: on ? reminder : null });
  }

  return (
    <div className="card">
      <h2>Habits</h2>
      <ProNote />
      <fieldset disabled={!data.pro.unlocked} className="stack">
        <label className="switch"><input type="checkbox" role="switch" checked={shortcut.offer}
          onChange={(event) => void onEdit({ offer: event.target.checked })} />
          <span>Offer it when I open {shortcut.startLabel}<small>A small card asks. It never runs by itself.</small></span></label>
        {asks && <label className="switch"><input type="checkbox" role="switch" checked={remember.choices}
          onChange={(event) => void onEdit({ remember: { ...remember, choices: event.target.checked } })} />
          <span>Remember my last choices<small>Dropdown answers are filled in next time.</small></span></label>}
        {typed.map((variable) => (
          <label className="switch" key={variable.index}><input type="checkbox" role="switch" checked={remember.text.includes(variable.index)}
            onChange={(event) => void onEdit({ remember: { ...remember, text: event.target.checked
              ? [...remember.text, variable.index] : remember.text.filter((index) => index !== variable.index) } })} />
            <span>Remember what I type in {variable.name}<small>Stored on this computer only. Leave it off for anything private.</small></span></label>
        ))}
        <label className="switch"><input type="checkbox" role="switch" checked={!!shortcut.reminder}
          onChange={(event) => void setReminder(event.target.checked)} />
          <span>Remind me to run it<small>A notification opens the start page. You press Run.</small></span></label>
        {shortcut.reminder && (
          <div className="when">
            <div className="chips" role="group" aria-label="Days">
              {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                const on = reminder.days.includes(day);
                return <button type="button" key={day} aria-pressed={on} aria-label={DAY_NAMES[day]} disabled={on && reminder.days.length === 1}
                  onClick={() => void onEdit({ reminder: { ...reminder, days: on ? reminder.days.filter((item) => item !== day) : [...reminder.days, day] } })}>
                  {DAY_NAMES[day].slice(0, 3)}</button>;
              })}
            </div>
            <input type="time" aria-label="Time" value={reminder.time} onChange={(event) => event.target.value && void onEdit({ reminder: { ...reminder, time: event.target.value } })} />
          </div>
        )}
      </fieldset>
      {!shortcut.variables.length && !shortcut.offer && !shortcut.reminder && <p className="fine">{plural(shortcut.steps.length, 'step')}, no questions asked.</p>}
    </div>
  );
}
