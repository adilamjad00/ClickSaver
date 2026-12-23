import { parseShortcut, SHORTCUT_VERSION } from './shortcut';
import type { Shortcut } from './shortcut';

export const MAX_IMPORT = 200;
const MAX_IMPORT_CHARS = 2_000_000;
const CODE_PREFIX = 'CS1.';

/** The shareable part of a shortcut: what it does, not how or when its owner uses it. */
export function portable(shortcut: Shortcut) {
  const { version, origin, startRoute, name, autoName, steps, manualMs, folder, tags, loop, createdAt, fingerprint } = shortcut;
  return { version, origin, startRoute, name, autoName, steps, manualMs, folder, tags, loop, createdAt, fingerprint };
}

export function exportFile(shortcuts: readonly Shortcut[]): string {
  return `${JSON.stringify({ app: 'ClickSaver', format: 1, shortcuts: shortcuts.map(portable) }, null, 2)}\n`;
}

export function shareCode(shortcut: Shortcut): string {
  const bytes = new TextEncoder().encode(JSON.stringify(portable(shortcut)));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return CODE_PREFIX + btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function readCode(code: string): unknown {
  const binary = atob(code.slice(CODE_PREFIX.length).replaceAll('-', '+').replaceAll('_', '/'));
  return { shortcuts: [JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0))))] };
}

/**
 * Reads an exported file or a share code. Every record goes through the same validation as
 * stored shortcuts and gets a fresh identity, so an import can only add shortcuts.
 */
export function readImport(text: string, newId: () => string, now: number): { shortcuts: Shortcut[]; rejected: number } | undefined {
  const source = text.trim();
  if (!source || source.length > MAX_IMPORT_CHARS) return;
  let data: unknown;
  try {
    data = source.startsWith(CODE_PREFIX) ? readCode(source) : JSON.parse(source);
  } catch {
    return;
  }
  const items = data && typeof data === 'object' && 'shortcuts' in data ? data.shortcuts : undefined;
  if (!Array.isArray(items) || !items.length || items.length > MAX_IMPORT) return;
  const shortcuts = items.map((item) => {
    if (!item || typeof item !== 'object') return;
    const id = newId();
    // Only shareable fields are read back, so a file cannot switch on reminders or offers.
    const { version, origin, startRoute, name, autoName, steps, manualMs, folder, tags, loop, fingerprint } = item as Record<string, unknown>;
    if (version !== 2 && version !== SHORTCUT_VERSION) return;
    return parseShortcut({ version, origin, startRoute, name, autoName, steps, manualMs, folder, tags, loop,
      fingerprint: typeof fingerprint === 'string' && /^[0-9a-f]{64}$/.test(fingerprint) ? fingerprint : id,
      id, sourceId: id, createdAt: now, updatedAt: now });
  }).filter((item): item is Shortcut => item !== undefined);
  return { shortcuts, rejected: items.length - shortcuts.length };
}
