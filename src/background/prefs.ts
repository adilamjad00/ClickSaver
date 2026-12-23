import { decodePolicy, decodeSettings, siteAllowed } from '../shared/settings';
import type { Policy, Settings } from '../shared/settings';
import { activate, CHECKOUT_URL, deactivate, forSale, PRICE } from '../shared/pro';
import type { License, LicenseError, ProView } from '../shared/pro';

const SETTINGS_KEY = 'settingsV1';
const PAUSED_KEY = 'pausedV1';
const LICENSE_KEY = 'licenseV1';
export const PAUSE_MS = 3_600_000;

export async function readSettings(): Promise<Settings> {
  return decodeSettings((await chrome.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]);
}

export async function writeSettings(change: unknown): Promise<Settings> {
  const next = decodeSettings(change, await readSettings());
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export async function readPolicy(): Promise<Policy> {
  return decodePolicy(await chrome.storage.managed.get().catch(() => ({})));
}

export const allowedByPolicy = async (origin: string) => siteAllowed(await readPolicy(), origin);

async function pauses(): Promise<Record<string, number>> {
  return ((await chrome.storage.session.get(PAUSED_KEY))[PAUSED_KEY] as Record<string, number> | undefined) ?? {};
}

/** When learning resumes on a site, or undefined if it is not paused. Shortcuts still run while paused. */
export async function pausedUntil(origin: string): Promise<number | undefined> {
  const until = (await pauses())[origin];
  return until && until > Date.now() ? until : undefined;
}

export async function setPaused(origin: string, paused: boolean) {
  const { [origin]: _current, ...others } = await pauses();
  await chrome.storage.session.set({ [PAUSED_KEY]: paused ? { ...others, [origin]: Date.now() + PAUSE_MS } : others });
}

async function license(): Promise<License | undefined> {
  return (await chrome.storage.local.get(LICENSE_KEY))[LICENSE_KEY] as License | undefined;
}

/** An activated install stays unlocked. Nothing re-checks the key, so being offline never matters. */
export async function proView(): Promise<ProView> {
  const current = await license();
  if (current) return { unlocked: true, state: 'licensed', price: PRICE, keyEnd: current.key.slice(-6) };
  if (!forSale()) return { unlocked: true, state: 'early-access', price: PRICE };
  return { unlocked: false, state: 'locked', price: PRICE, checkoutUrl: CHECKOUT_URL };
}

export async function activateLicense(key: string): Promise<true | LicenseError> {
  const result = await activate(key, Date.now());
  if (typeof result === 'string') return result;
  await chrome.storage.local.set({ [LICENSE_KEY]: result });
  return true;
}

export async function removeLicense(): Promise<boolean> {
  const current = await license();
  if (!current || !await deactivate(current)) return false;
  await chrome.storage.local.remove(LICENSE_KEY);
  return true;
}
