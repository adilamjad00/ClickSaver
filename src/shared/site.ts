/** Site identity and page routes for any website the user enables. */

/** The origin of an ordinary web page, or undefined for browser, file and credentialed URLs. */
export function siteOrigin(url: string | undefined): string | undefined {
  if (!url) return;
  const address = URL.parse(url);
  if (!address || (address.protocol !== 'http:' && address.protocol !== 'https:')) return;
  if (address.username || address.password || !address.hostname) return;
  return address.origin;
}

/**
 * Chrome host patterns cannot name a port, so access is granted per host and scheme.
 * ClickSaver still checks consent for the exact origin before it listens.
 */
export function hostPattern(origin: string): string {
  const address = new URL(origin);
  return `${address.protocol}//${address.hostname}/*`;
}

// Segments that identify a record or a person are replaced, so routes hold page shapes only.
function segment(raw: string): string {
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return ':id';
  }
  if (!value) return value;
  if (value.length > 32 || /\d{3,}/.test(value) || /^\d+$/.test(value) || value.includes('@')
    || /^[0-9a-f]{8,}$/i.test(value) || /^[0-9a-f-]{16,}$/i.test(value)) return ':id';
  return value.replace(/[^\w.~-]/g, '');
}

function normalizePath(path: string): string {
  const parts = path.split('/').map(segment);
  const joined = parts.join('/').replace(/\/{2,}/g, '/');
  return joined.startsWith('/') ? joined : `/${joined}`;
}

/** The page shape of a URL: path plus a hash route, with IDs replaced and the query dropped. */
export function routeOf(url: string | undefined): string | undefined {
  if (!url || !siteOrigin(url)) return;
  const address = new URL(url);
  let route = normalizePath(address.pathname);
  const hash = address.hash.match(/^#!?(\/[^?]*)/);
  if (hash) route += `#${normalizePath(hash[1])}`;
  return route.slice(0, 200);
}

/** A readable name for a route, derived from its shape. */
export function pageLabel(route: string): string {
  const parts = route.replace('#', '/').split('/').filter(Boolean);
  const named = parts.filter((part) => part !== ':id');
  const last = named.at(-1);
  if (!last) return 'Home';
  const words = last.replace(/\.[a-z0-9]+$/i, '').replace(/[-_.~]+/g, ' ').trim() || 'Home';
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  return parts.at(-1) === ':id' ? `${label} item` : label;
}

/** True when a route can be opened directly, which needs a concrete path. */
export function openableRoute(route: string): boolean {
  return !route.includes(':id');
}

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;

/**
 * Normalizes a page label and screens it for personal data. Returns undefined for empty
 * text, email addresses and anything with six or more digits, such as phone, card or order numbers.
 */
export function cleanLabel(text: string | null | undefined, max = 80): string | undefined {
  const value = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!value || EMAIL.test(value) || (value.match(/\d/g)?.length ?? 0) >= 6) return;
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}
