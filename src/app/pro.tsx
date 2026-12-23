import { useState } from 'react';
import type { LicenseError } from '../shared/pro';
import { BILLING_ORIGIN } from '../shared/pro';
import { send } from '../ui/common';
import { usePage } from './page';

const FEATURES = [
  ['Run from anywhere', 'Search every shortcut on every site and run it without opening the page first.'],
  ['Run over a list', 'Paste order numbers, names or links and run the shortcut once per line.'],
  ['Repeat and fallback rules', 'Work through every row or page, and decide what happens when something is not there.'],
  ['Reminders and offers', 'A nudge on Monday at 9:00, or a small card when the start page opens.'],
  ['Remembered answers', 'Last choices filled in for you. Typed text only where you say so.'],
  ['Backup, sharing and sync', 'Import a file, send a teammate a code, and keep your computers in step through Chrome sync.'],
  ['Folders, tags and variants', 'Keep many shortcuts tidy, and make versions of the same task.'],
] as const;

const ERRORS: Record<LicenseError, string> = {
  invalid: 'That key was not recognised. Check it against your receipt.',
  limit: 'That key is already in use on all its computers. Remove it from one of them first.',
  offline: 'The license service could not be reached. Check your connection and try again.',
};

/** Shown above Pro-only controls while they are locked. */
export function ProNote() {
  const { pro } = usePage().data;
  if (pro.unlocked) return null;
  return <p className="pronote">Part of <a href="#pro">ClickSaver Pro</a>, {pro.price} once.</p>;
}

export function Pro() {
  const { data, reload, toast } = usePage();
  const { pro } = data;
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Access to the license service is asked for on the button press and given back right after.
  const allow = () => chrome.permissions.request({ origins: [BILLING_ORIGIN] }).catch(() => false);
  const giveBack = () => chrome.permissions.remove({ origins: [BILLING_ORIGIN] }).catch(() => false);

  async function activate() {
    setError('');
    if (!await allow()) return setError('Chrome needs your OK to contact the license service once.');
    setBusy(true);
    const result = await send<true | LicenseError>({ type: 'ACTIVATE', key: key.trim() });
    await giveBack();
    setBusy(false);
    if (result !== true) return setError(ERRORS[result || 'offline']);
    setKey('');
    await reload();
    toast({ text: 'ClickSaver Pro is active on this computer. Thank you.' });
  }

  async function remove() {
    if (!await allow()) return;
    const done = await send({ type: 'REMOVE_LICENSE' });
    await giveBack();
    await reload();
    toast(done === true ? { text: 'The key was removed. You can use it on another computer.' } : { text: ERRORS.offline, bad: true });
  }

  return (
    <>
      <h1>{pro.state === 'locked' ? `ClickSaver Pro, ${pro.price} once` : 'ClickSaver Pro'}</h1>
      <p className="lead">{pro.state === 'early-access' ? `Everything in Pro is open while ClickSaver is in early access. Later it will cost ${pro.price} once, with no subscription.`
        : pro.state === 'licensed' ? `Active on this computer with the key ending in ${pro.keyEnd}.`
        : 'Learning, saving, running, questions and repairs stay free. Pro adds speed and volume for people who live in admin panels.'}</p>
      <dl className="features">{FEATURES.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
      {pro.state === 'locked' && (
        <div className="card">
          <div className="actions"><a className="button primary" href={pro.checkoutUrl} target="_blank" rel="noreferrer">Buy Pro for {pro.price}</a>
            <span className="fine">Pay once. The checkout opens in a new tab.</span></div>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); void activate(); }}>
            <label className="field"><span>License key</span>
              <input type="text" value={key} autoComplete="off" spellCheck={false} maxLength={200} onChange={(event) => setKey(event.target.value)} />
              <small>Sent to the payment provider once to check it, with the label “ClickSaver”. Nothing about you, your sites or your shortcuts goes with it.</small></label>
            <div className="actions"><button type="submit" className="ghost" disabled={!key.trim() || busy}>{busy ? 'Checking…' : 'Activate'}</button></div>
            {error && <p role="alert">{error}</p>}
          </form>
        </div>
      )}
      {pro.state === 'licensed' && <div className="actions"><button type="button" className="ghost" onClick={() => void remove()}>Remove the key from this computer</button></div>}
    </>
  );
}
