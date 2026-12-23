import billing from '../../billing.config.json';

export type Billing = { api: string; organizationId: string; checkoutUrl: string };

/**
 * Pro is locked only once it can be bought. Until `billing.config.json` names an organization
 * and a checkout page, every Pro feature is open as early access.
 */
export const forSale = (config: Billing = billing) => Boolean(config.organizationId && config.checkoutUrl);

export type ProView = {
  unlocked: boolean;
  /** Why it is unlocked, or that it is not. */
  state: 'early-access' | 'licensed' | 'locked';
  checkoutUrl?: string;
  price: string;
  /** Last characters of the active key, for recognising it. */
  keyEnd?: string;
};

export type License = { key: string; activationId?: string; activatedAt: number };
export type LicenseError = 'invalid' | 'limit' | 'offline';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Checks a key with the payment provider, once. The request holds the key, the shop's ID and
 * the fixed label "ClickSaver". Nothing about the user, their sites or shortcuts is sent.
 */
export async function activate(key: string, now: number, config: Billing = billing, send: Fetch = fetch)
  : Promise<License | LicenseError> {
  const post = (path: string, body: object) => send(`${config.api}/v1/customer-portal/license-keys/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
    body: JSON.stringify({ key, organization_id: config.organizationId, ...body }), signal: AbortSignal.timeout(15_000),
  });
  try {
    const activation = await post('activate', { label: 'ClickSaver' });
    if (activation.ok) {
      const { id } = await activation.json() as { id?: unknown };
      return typeof id === 'string' ? { key, activationId: id, activatedAt: now } : 'invalid';
    }
    if (activation.status !== 403) return activation.status >= 500 ? 'offline' : 'invalid';
    // 403 means the key has no device slots: either it is unlimited, or all its devices are used.
    const check = await post('validate', {});
    if (!check.ok) return check.status >= 500 ? 'offline' : 'invalid';
    const { status, limit_activations: limit } = await check.json() as { status?: unknown; limit_activations?: unknown };
    if (status !== 'granted') return 'invalid';
    return typeof limit === 'number' ? 'limit' : { key, activatedAt: now };
  } catch {
    return 'offline';
  }
}

/** Frees this computer's device slot. Returns false when the provider could not be reached. */
export async function deactivate(license: License, config: Billing = billing, send: Fetch = fetch): Promise<boolean> {
  if (!license.activationId) return true;
  try {
    const response = await send(`${config.api}/v1/customer-portal/license-keys/deactivate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
      body: JSON.stringify({ key: license.key, organization_id: config.organizationId, activation_id: license.activationId }),
      signal: AbortSignal.timeout(15_000),
    });
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

export const PRICE = billing.price;
export const CHECKOUT_URL = billing.checkoutUrl;
export const BILLING_ORIGIN = `${new URL(billing.api).origin}/*`;
export const SITE_URL = 'https://clicksaver123xyz.vercel.app';
