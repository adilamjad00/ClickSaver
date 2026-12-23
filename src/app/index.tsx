import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { PageData } from '../shared/messages';
import { applyTheme, loadLibrary, Mark, useTheme } from '../ui/common';
import { Backup } from './backup';
import { Lists } from './lists';
import { PageContext } from './page';
import type { Page, Toast } from './page';
import { Pro } from './pro';
import { Settings } from './settings';
import { Shortcuts } from './shortcuts';
import { Saved } from './saved';
import { Welcome } from './welcome';
import './app.css';

applyTheme();

const PAGES = [
  { id: 'shortcuts', label: 'Shortcuts', View: Shortcuts },
  { id: 'saved', label: 'Time saved', View: Saved },
  { id: 'lists', label: 'Run over a list', View: Lists },
  { id: 'backup', label: 'Backup and share', View: Backup },
  { id: 'settings', label: 'Settings', View: Settings },
  { id: 'pro', label: 'Pro', View: Pro },
] as const;

const routeNow = () => location.hash.slice(1) || 'shortcuts';

function App() {
  const [route, setRoute] = useState(routeNow);
  const [data, setData] = useState<PageData>();
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<Toast>();
  useTheme(data?.settings.theme);

  const reload = useCallback(async () => {
    const result = await loadLibrary();
    setFailed(!result);
    if (result) setData(result);
  }, []);

  useEffect(() => {
    void reload();
    const onRoute = () => {
      setRoute(routeNow());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', onRoute);
    // Shortcuts, runs and list progress also change from the popup and the worker.
    let timer: ReturnType<typeof setTimeout>;
    const onChange = (changes: Record<string, unknown>) => {
      if (!['shortcutsV1', 'listV1', 'statsV1', 'settingsV1', 'licenseV1', 'syncStatusV1', 'captureOriginsV1', 'pausedV1']
        .some((key) => key in changes)) return;
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 80);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      removeEventListener('hashchange', onRoute);
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, [reload]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), message.undo ? 8_000 : 5_000);
    return () => clearTimeout(timer);
  }, [message]);

  const page = useMemo<Page | null>(() => data ? {
    data, reload, toast: setMessage, go: (next) => { location.hash = next; },
  } : null, [data, reload]);

  const [section] = route.split('/');
  if (section === 'welcome' && page) {
    return <PageContext value={page}><Welcome /></PageContext>;
  }
  const current = PAGES.find(({ id }) => id === section) ?? PAGES[0];
  return (
    <div className="shell">
      <aside>
        <a className="brand" href="#shortcuts"><Mark /><span>ClickSaver</span></a>
        <nav aria-label="Dashboard">
          {PAGES.map(({ id, label }) => (
            <a key={id} href={`#${id}`} aria-current={id === current.id ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        <p className="fine">Everything here stays on this computer{data?.settings.sync ? ' and in your Chrome sync' : ''}.</p>
        {data && <p className="fine">Version {data.version} · <a href="#welcome">How it works</a></p>}
      </aside>
      <main>
        {page ? <PageContext value={page}><current.View key={current.id} detail={route.split('/')[1]} /></PageContext>
          : failed && <p role="alert">ClickSaver is not responding. Close this page and open it again from the toolbar.</p>}
      </main>
      {message && (
        <div className="toast" role={message.bad ? 'alert' : 'status'}>
          <span>{message.text}</span>
          {message.undo && <button type="button" onClick={() => { message.undo!(); setMessage(undefined); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
