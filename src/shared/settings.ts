import { siteOrigin } from './site';

export type Theme = 'system' | 'light' | 'dark';
export type Settings = {
  /** Matching repeats before a suggestion. */
  repeats: number;
  /** Pause that ends a task, in seconds. */
  idleSeconds: number;
  theme: Theme;
  /** Copy shortcuts to other computers through the user's own Chrome sync. */
  sync: boolean;
};

export const DEFAULT_SETTINGS: Settings = { repeats: 3, idleSeconds: 8, theme: 'system', sync: false };

const within = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback;

export function decodeSettings(value: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
  const item = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    repeats: within(item.repeats, 2, 5, base.repeats),
    idleSeconds: within(item.idleSeconds, 5, 30, base.idleSeconds),
    theme: item.theme === 'system' || item.theme === 'light' || item.theme === 'dark' ? item.theme : base.theme,
    sync: typeof item.sync === 'boolean' ? item.sync : base.sync,
  };
}

/** Limits an administrator can set through Chrome's managed storage. Empty for everyone else. */
export type Policy = { allowedSites?: string[]; disableSharing?: boolean; disableSync?: boolean };

export function decodePolicy(value: unknown): Policy {
  const item = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    // A list that is present but malformed still restricts, so a typo cannot open every site.
    ...(item.allowedSites !== undefined ? { allowedSites: Array.isArray(item.allowedSites)
      ? item.allowedSites.filter((site): site is string => typeof site === 'string').map((site) => site.trim().toLowerCase()) : [] } : {}),
    ...(item.disableSharing === true ? { disableSharing: true } : {}),
    ...(item.disableSync === true ? { disableSync: true } : {}),
  };
}

/** Entries are hostnames. `*.example.com` also covers its subdomains. */
export function siteAllowed(policy: Policy, origin: string): boolean {
  if (!policy.allowedSites) return true;
  if (siteOrigin(origin) !== origin) return false;
  const host = new URL(origin).hostname;
  return policy.allowedSites.some((site) => site.startsWith('*.')
    ? host === site.slice(2) || host.endsWith(site.slice(1)) : host === site);
}
