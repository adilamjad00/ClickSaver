import { useState } from 'react';
import type { ShortcutView } from '../shared/shortcut';
import { plural, send } from '../ui/common';
import { download, usePage } from './page';
import { ProNote } from './pro';

type Preview = { text: string; shortcuts: ShortcutView[]; rejected: number };

export function Backup() {
  const { data, reload, toast } = usePage();
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<Preview>();
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState('');

  async function save() {
    const file = await send<string>({ type: 'EXPORT' });
    if (!file) return toast({ text: 'The backup could not be made. Try again.', bad: true });
    download(`clicksaver-${new Date().toISOString().slice(0, 10)}.json`, file);
  }

  async function check(source: string) {
    setError('');
    const result = await send<Omit<Preview, 'text'>>({ type: 'IMPORT_PREVIEW', text: source });
    if (!result || !result.shortcuts.length) {
      setPreview(undefined);
      return setError('No shortcuts were found in that. Use a file saved from this page, or a code that starts with “CS1.”.');
    }
    setPreview({ text: source, ...result });
    setPicked(result.shortcuts.map((_, index) => index));
  }

  async function add() {
    const result = await send<{ added: number; duplicates: number; full: boolean }>({ type: 'IMPORT', text: preview!.text, picked });
    if (!result) return toast({ text: 'Nothing was imported. Try again.', bad: true });
    setPreview(undefined);
    setText('');
    await reload();
    toast({ text: `${plural(result.added, 'shortcut')} added.${result.duplicates ? ` ${result.duplicates} you already had.` : ''}${result.full ? ' The library is full, so some were left out.' : ''}` });
  }

  return (
    <>
      <h1>Backup and share</h1>
      <section className="card">
        <h2>Save a backup</h2>
        <p>One file with every shortcut: the steps, labels and site addresses. Remembered answers and your statistics are not in it.</p>
        <div className="actions"><button type="button" className="primary" disabled={!data.shortcuts.length} onClick={() => void save()}>Download {plural(data.shortcuts.length, 'shortcut')}</button></div>
      </section>
      <section className="card">
        <h2>Bring shortcuts in</h2>
        <p>Open a backup file, or paste a share code from a teammate. You see every step before anything is saved.</p>
        <ProNote />
        <fieldset disabled={!data.pro.unlocked} className="stack">
          <label className="field"><span>Backup file</span>
            <input type="file" accept=".json,application/json" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void file.text().then(check, () => setError('That file could not be read.'));
            }} /></label>
          <label className="field"><span>Share code</span>
            <textarea rows={3} value={text} spellCheck={false} placeholder="CS1.…" onChange={(event) => setText(event.target.value)} /></label>
          <div className="actions"><button type="button" className="ghost" disabled={!text.trim()} onClick={() => void check(text)}>Look inside</button></div>
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </section>
      {preview && (
        <section className="card" aria-label="Import preview">
          <h2>{plural(preview.shortcuts.length, 'shortcut')} found</h2>
          <p>Only add shortcuts from people you trust. ClickSaver still asks for access to a site before it runs anything there.</p>
          {preview.rejected > 0 && <p className="warn">{plural(preview.rejected, 'record')} could not be read and will be left out.</p>}
          <ul className="imports">{preview.shortcuts.map((item, index) => (
            <li key={index}>
              <label className="switch"><input type="checkbox" checked={picked.includes(index)}
                onChange={(event) => setPicked(event.target.checked ? [...picked, index] : picked.filter((at) => at !== index))} />
                <span>{item.name}<small>{item.origins.map((origin) => new URL(origin).host).join(' → ')}</small></span></label>
              <ol className="plain">{item.details.map((step, at) => <li key={at} className={step.risky ? 'risky' : ''}>{step.label}{step.skip ? ' (left out)' : ''}</li>)}</ol>
              {item.loop && <p className="fine">Steps {item.loop.from + 1} to {item.loop.to + 1} repeat, up to {item.loop.max} times.</p>}
            </li>
          ))}</ul>
          <div className="actions">
            <button type="button" className="primary" disabled={!picked.length} onClick={() => void add()}>Add {plural(picked.length, 'shortcut')}</button>
            <button type="button" className="ghost" onClick={() => setPreview(undefined)}>Cancel</button>
          </div>
        </section>
      )}
    </>
  );
}
