import { useState } from 'react';
import { SITE_URL } from '../shared/pro';
import type { Settings as Values } from '../shared/settings';
import { ago } from '../shared/stats';
import { newer } from '../shared/version';
import { plural, send } from '../ui/common';
import { usePage } from './page';
import { ProNote } from './pro';
import { NumberField } from './shortcuts';

export function Settings() {
  const { data, reload, toast } = usePage();
  const { settings, sites, policy, sync } = data;

  async function set(change: Partial<Values>) {
    if (!await send({ type: 'SET_SETTINGS', settings: change })) toast({ text: 'That setting could not be saved.', bad: true });
    await reload();
  }
  const act = async (message: object, done: string) => {
    const ok = await send(message);
    await reload();
    toast(ok ? { text: done } : { text: 'That did not work. Try again.', bad: true });
  };

  return (
    <>
      <h1>Settings</h1>
      <section className="card">
        <h2>Learning</h2>
        <div className="grid">
          <label className="field"><span>Offer a shortcut after</span>
            <select value={settings.repeats} onChange={(event) => void set({ repeats: Number(event.target.value) })}>
              {[2, 3, 4, 5].map((count) => <option key={count} value={count}>{count} repeats{count === 3 ? ' (default)' : ''}</option>)}
            </select></label>
          <NumberField label="A task ends after a pause of" unit="seconds" value={settings.idleSeconds} min={5} max={30} onSave={(idleSeconds) => void set({ idleSeconds })} />
        </div>
        <p className="fine">What you did in the last 30 minutes is kept in memory to spot repeats, then dropped.</p>
        <div className="actions"><button type="button" className="ghost" onClick={() => void act({ type: 'CLEAR_LEARNING' }, 'Forgot what was being learned. Your shortcuts are untouched.')}>Forget what is being learned</button></div>
      </section>

      <section className="card">
        <h2>Sites</h2>
        {policy.allowedSites && <p>Your organization limits ClickSaver to: {policy.allowedSites.join(', ') || 'no sites'}.</p>}
        {!sites.length ? <p>ClickSaver is not on anywhere yet. Turn it on from the toolbar while you are on a site.</p> : (
          <ul className="rows">{sites.map((site) => (
            <li key={site.origin}><span><b>{new URL(site.origin).host}</b><small>{!site.enabled ? 'Not allowed by Chrome or your organization'
              : site.pausedUntil ? 'Learning paused' : 'On'}</small></span>
              <span className="actions">
                {site.enabled && <button type="button" className="link" onClick={() => void send({ type: 'PAUSE_SITE', origin: site.origin, paused: !site.pausedUntil }).then(reload)}>{site.pausedUntil ? 'Resume' : 'Pause for 1 hour'}</button>}
                <button type="button" className="link" onClick={() => void act({ type: 'SITE_OFF', origin: site.origin }, `Off on ${new URL(site.origin).host}. Its shortcuts are still saved.`)}>Turn off</button>
              </span></li>
          ))}</ul>
        )}
      </section>

      <section className="card">
        <h2>Appearance</h2>
        <div className="chips" role="group" aria-label="Theme">
          {([['system', 'Match my computer'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([value, label]) => (
            <button type="button" key={value} aria-pressed={settings.theme === value} onClick={() => void set({ theme: value })}>{label}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Sync between computers</h2>
        <ProNote />
        {policy.disableSync ? <p>Your organization has turned sync off.</p> : (
          <fieldset disabled={!data.pro.unlocked} className="stack">
            <label className="switch"><input type="checkbox" role="switch" checked={settings.sync} onChange={(event) => void set({ sync: event.target.checked })} />
              <span>Copy my shortcuts through Chrome sync<small>Google carries them between Chromes signed in to your account. ClickSaver has no server.
                Remembered answers and statistics stay on each computer.</small></span></label>
            {settings.sync && <>
              <p className="fine">{sync?.error ? `Last try failed: ${sync.error}` : sync ? `Synced ${ago(sync.at, Date.now())}.` : 'Not synced yet.'}
                {sync?.tooLarge ? ` ${plural(sync.tooLarge, 'shortcut')} did not fit in Chrome’s sync space and stay on this computer.` : ''}</p>
              <div className="actions"><button type="button" className="ghost" onClick={() => void send({ type: 'SYNC_NOW' }).then(reload)}>Sync now</button></div>
            </>}
            {!settings.sync && sync && <div className="actions"><button type="button" className="link danger" onClick={() => void act({ type: 'CLEAR_REMOTE' }, 'Removed the synced copies. Shortcuts on this computer are untouched.')}>Remove the copies in Chrome sync</button></div>}
          </fieldset>
        )}
      </section>

      <Updates />

      <section className="card">
        <h2>Statistics</h2>
        <p>Run counts and time saved, kept on this computer. Clearing them leaves your shortcuts alone.</p>
        <div className="actions"><button type="button" className="ghost" disabled={!data.stats.runs} onClick={() => {
          if (confirm('Clear all run counts by day and the time saved? This cannot be undone.')) void act({ type: 'CLEAR_STATS' }, 'Statistics cleared.');
        }}>Clear statistics</button></div>
      </section>
    </>
  );
}

function Updates() {
  const { version } = usePage().data;
  const [state, setState] = useState<{ text: string; url?: string }>();
  async function check() {
    setState({ text: 'Checking…' });
    try {
      const response = await fetch(`${SITE_URL}/version.json`, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10_000) });
      const latest = (await response.json() as { version?: unknown }).version;
      if (!response.ok || typeof latest !== 'string') throw new Error('Unexpected answer');
      setState(newer(latest, version) ? { text: `Version ${latest} is available.`, url: `${SITE_URL}/#install` } : { text: 'You have the latest version.' });
    } catch {
      setState({ text: 'The ClickSaver website could not be reached. Try again later.' });
    }
  }
  return (
    <section className="card">
      <h2>Updates</h2>
      <p>You have version {version}. Copies from the Chrome Web Store update by themselves. If you installed the ZIP, check here. The check asks the
        ClickSaver website for its version number, only when you press the button.</p>
      <div className="actions"><button type="button" className="ghost" onClick={() => void check()}>Check for updates</button>
        {state && <span role="status">{state.text} {state.url && <a href={state.url} target="_blank" rel="noreferrer">Get it</a>}</span>}</div>
    </section>
  );
}
