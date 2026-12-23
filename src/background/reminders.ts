import { nextReminder } from '../shared/schedule';
import { openableRoute } from '../shared/site';
import type { Shortcut } from '../shared/shortcut';
import { getShortcut, listShortcuts } from './shortcuts';

/** Reminders notify and open the start page. They never run a shortcut. */
const PREFIX = 'reminder:';

export async function syncReminders(now = Date.now()) {
  const { shortcuts } = await listShortcuts();
  const wanted = new Map(shortcuts.flatMap((item) => item.reminder ? [[PREFIX + item.id, nextReminder(item.reminder, now)]] : []));
  for (const alarm of await chrome.alarms.getAll()) {
    if (!alarm.name.startsWith(PREFIX)) continue;
    const when = wanted.get(alarm.name);
    // An alarm that is already due is left to fire rather than moved to next week.
    if (when !== undefined && (alarm.scheduledTime === when || alarm.scheduledTime <= now)) wanted.delete(alarm.name);
    else if (when === undefined) await chrome.alarms.clear(alarm.name);
  }
  for (const [name, when] of wanted) await chrome.alarms.create(name, { when });
}

async function remind(name: string) {
  const shortcut = await getShortcut(name.slice(PREFIX.length));
  if (!shortcut?.reminder) return;
  await chrome.alarms.create(name, { when: nextReminder(shortcut.reminder, Date.now()) });
  // Notifications are an optional permission the user can take back at any time.
  await chrome.notifications?.create(name, {
    type: 'basic', iconUrl: 'icons/icon-128.png', title: shortcut.name,
    message: openableRoute(shortcut.startRoute) ? 'Time to run this shortcut. Click to open its start page.'
      : 'Time to run this shortcut. Open its start page when you are ready.',
    requireInteraction: true,
  });
}

let listening = false;
function listenForClicks(open: (shortcut: Shortcut) => Promise<void>) {
  if (listening || !chrome.notifications) return;
  listening = true;
  chrome.notifications.onClicked.addListener((id) => {
    if (!id.startsWith(PREFIX)) return;
    void chrome.notifications.clear(id);
    void getShortcut(id.slice(PREFIX.length)).then((shortcut) => shortcut && open(shortcut)).catch(() => {});
  });
}

export function startReminders(open: (shortcut: Shortcut) => Promise<void>) {
  chrome.alarms.onAlarm.addListener(({ name }) => {
    if (name.startsWith(PREFIX)) void remind(name).catch(() => {});
  });
  listenForClicks(open);
  chrome.permissions.onAdded.addListener(() => listenForClicks(open));
  void syncReminders().catch(() => {});
}
