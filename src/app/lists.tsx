import { useMemo, useState } from 'react';
import { MAX_ROWS, parseRows } from '../shared/list';
import type { ListView, RowReason } from '../shared/list';
import { allowSites, plural, send, startError } from '../ui/common';
import { usePage } from './page';
import { ProNote } from './pro';

const REASONS: Record<RowReason, string> = {
  missing: 'A control was not there', ambiguous: 'More than one control matched', disabled: 'A control was unavailable',
  unsupported: 'A step could not be replayed', route: 'The page moved somewhere else', navigation: 'A page did not open in time',
  context: 'The site was not available', deleted: 'The shortcut was deleted', uncertain: 'The last action may have happened. Check this row',
  restarted: 'ClickSaver restarted. Check this row', handoff: 'A step is yours to click', value: 'The page did not accept the value',
  changed: 'The page’s list changed during the run', busy: 'The tab was busy', 'wrong-start': 'The start page was not shown',
  values: 'An answer was missing', start: 'The start page did not open', canceled: 'You canceled',
};
const STATES = { waiting: 'Waiting', running: 'Running', done: 'Done', stopped: 'Stopped' } as const;

export function Lists() {
  const { data, toast } = usePage();
  const usable = data.shortcuts.filter((item) => item.variables.length > 0 && item.openable);
  const [chosen, setChosen] = useState('');
  const [text, setText] = useState('');
  // What each row said, kept in this page only so the results are readable.
  const [sent, setSent] = useState<string[]>();
  const shortcut = usable.find((item) => item.id === chosen) ?? usable[0];
  const rows = useMemo(() => shortcut ? parseRows(text, shortcut.variables) : [], [text, shortcut]);
  const problems = rows.filter((row) => row.problem).length;
  const { list } = data;
  const busy = list?.stage === 'running' || list?.stage === 'paused';

  async function start() {
    const enabled = data.sites.filter((site) => site.enabled).map((site) => site.origin);
    if (!await allowSites(shortcut.origins, enabled)) return toast({ text: 'Chrome did not grant access to the site, so nothing was run.', bad: true });
    const result = await send<{ ok: boolean }>({ type: 'START_LIST', shortcutId: shortcut.id, rows: rows.map((row) => row.values) });
    if (result && result.ok) setSent(rows.map((row) => row.cells.join(' · ')));
    else toast({ text: startError(result) ?? 'The list could not start.', bad: true });
  }

  return (
    <>
      <h1>Run over a list</h1>
      <p className="lead">Paste a list and the shortcut runs once for each line. It pauses at the first line that does not finish cleanly, so nothing piles up on a mistake.</p>
      <ProNote />
      {list && <Progress list={list} labels={sent} />}
      {!usable.length ? (
        <div className="card blank"><h2>This needs a shortcut that asks a question</h2>
          <p>When a task includes typing in a field, or picking a different dropdown choice each time, ClickSaver turns that into a question. Those shortcuts appear here.</p></div>
      ) : !busy && (
        <fieldset className="card stack" disabled={!data.pro.unlocked}>
          <label className="field"><span>Shortcut</span>
            <select value={shortcut.id} onChange={(event) => setChosen(event.target.value)}>
              {usable.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.host})</option>)}
            </select></label>
          <label className="field"><span>{shortcut.variables.length === 1 ? `${shortcut.variables[0].name}, one per line`
            : `One line per run: ${shortcut.variables.map(({ name }) => name).join(', ')}`}</span>
            <textarea rows={7} value={text} spellCheck={false} onChange={(event) => setText(event.target.value)}
              placeholder={shortcut.variables.map((variable) => variable.kind === 'choice' ? variable.options[0].label : `${variable.name} 1`).join(', ')} />
            <small>{shortcut.variables.length > 1 ? 'Paste columns straight from a spreadsheet, or separate them with commas. ' : ''}The
              list is kept in memory while it runs and never saved.</small></label>
          {rows.length > 0 && (
            <div className="scroll"><table>
              <thead><tr><th scope="col" className="num">#</th>{shortcut.variables.map((variable) => <th scope="col" key={variable.index}>{variable.name}</th>)}<th scope="col">Check</th></tr></thead>
              <tbody>{rows.slice(0, 50).map((row, index) => (
                <tr key={index} className={row.problem ? 'bad' : ''}><td className="num">{index + 1}</td>
                  {shortcut.variables.map((variable, column) => <td key={variable.index}>{row.cells[column] ?? ''}</td>)}
                  <td>{row.problem ?? 'Ready'}</td></tr>
              ))}</tbody></table>
              {rows.length > 50 && <p className="fine">And {rows.length - 50} more.</p>}</div>
          )}
          <div className="actions">
            <button type="button" className="primary" disabled={!rows.length || problems > 0 || rows.length > MAX_ROWS} onClick={() => void start()}>
              {rows.length ? `Run ${plural(rows.length, 'time')}` : 'Run'}</button>
            {problems > 0 && <span className="warn">Fix {plural(problems, 'line')} first.</span>}
            {rows.length > MAX_ROWS && <span className="warn">Up to {MAX_ROWS} lines at a time.</span>}
            {!problems && rows.length > 0 && rows.length <= MAX_ROWS && <span className="fine">Opens one tab and reuses it for every line.</span>}
          </div>
        </fieldset>
      )}
    </>
  );
}

function Progress({ list, labels }: { list: ListView; labels?: string[] }) {
  const { reload } = usePage();
  const done = list.rows.filter((row) => row.state === 'done').length;
  const act = (type: string) => void send({ type }).then(reload);
  const heading = { running: `Running line ${list.at + 1} of ${list.rows.length}`, paused: `Paused at line ${list.at + 1}`,
    completed: 'List finished', canceled: 'List canceled', interrupted: 'List interrupted' }[list.stage];
  return (
    <section className="card" aria-label="List progress">
      <div className="between"><h2 aria-live="polite">{heading}</h2><span className="fine">{done} of {list.rows.length} done</span></div>
      <div className="bar" aria-hidden="true"><i style={{ width: `${(done / list.rows.length) * 100}%` }} /></div>
      {list.stage === 'paused' && <p>Look at the page before going on. If this line is really finished, or you want to leave it, continue with the next one.</p>}
      {list.stage === 'interrupted' && <p>Chrome restarted ClickSaver, and the list was only in memory. Lines marked Done are done; paste the rest again.</p>}
      <div className="scroll"><table>
        <thead><tr><th scope="col" className="num">#</th><th scope="col">{labels ? 'Line' : list.name}</th><th scope="col">Result</th></tr></thead>
        <tbody>{list.rows.map((row, index) => (
          <tr key={index} className={row.state === 'stopped' ? 'bad' : ''} aria-current={index === list.at && list.stage === 'running' ? 'true' : undefined}>
            <td className="num">{index + 1}</td><td>{labels?.[index] ?? ''}</td>
            <td>{STATES[row.state]}{row.reason ? `. ${REASONS[row.reason]}` : ''}</td></tr>
        ))}</tbody></table></div>
      <div className="actions">
        {list.stage === 'paused' && list.at + 1 < list.rows.length && <button type="button" className="primary" onClick={() => act('CONTINUE_LIST')}>Continue with line {list.at + 2}</button>}
        {(list.stage === 'running' || list.stage === 'paused') ? <button type="button" className="ghost" onClick={() => act('CANCEL_LIST')}>Cancel the list</button>
          : <button type="button" className="ghost" onClick={() => act('CLOSE_LIST')}>Clear results</button>}
      </div>
    </section>
  );
}
