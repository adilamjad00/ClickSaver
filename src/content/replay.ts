import { routeOf } from '../shared/site';
import { decodeStep, MAX_TEXT, STEP_PORT, STEP_TIMEOUT_MS } from '../shared/shortcut';
import type { ActionStep, StepResult } from '../shared/shortcut';
import { resolve } from './targets';
import type { Resolution } from './targets';

const RECHECK_MS = 200;

const settled = (resolution: Resolution) => resolution.status === 'ok' || resolution.status === 'ambiguous'
  || resolution.status === 'unsupported';

/** Waits for a unique, enabled target within the bound. Aborting guarantees no dispatch. */
function waitForTarget(step: ActionStep, timeout: number, signal: AbortSignal) {
  return new Promise<Resolution>((done) => {
    let latest = resolve(step.target);
    if (settled(latest)) {
      done(latest);
      return;
    }
    const finish = (value: Resolution) => {
      observer.disconnect();
      clearInterval(interval);
      clearTimeout(deadline);
      signal.removeEventListener('abort', onAbort);
      done(value);
    };
    const check = () => {
      latest = resolve(step.target);
      if (settled(latest)) finish(latest);
    };
    const onAbort = () => finish({ status: 'missing' });
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
    const interval = setInterval(check, RECHECK_MS);
    const deadline = setTimeout(() => finish(latest), timeout);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

// Frameworks track input values through the native setter, so set it the same way.
function setNativeValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

function isChecked(element: HTMLElement) {
  if (element instanceof HTMLInputElement) return element.checked;
  return element.getAttribute('aria-checked') === 'true';
}

/** Performs one step. Returns false when the page cannot take this value. */
function dispatch(step: ActionStep, element: HTMLElement, value: string | undefined): boolean {
  if (step.kind === 'select') {
    if (!(element instanceof HTMLSelectElement)) return false;
    const wanted = value ?? step.value;
    const option = [...element.options].find((item) => item.value === wanted);
    if (!option) return false;
    setNativeValue(element, option.value);
    return true;
  }
  if (step.kind === 'text') {
    if (!(element instanceof HTMLInputElement) || value === undefined) return false;
    element.focus();
    setNativeValue(element, value);
    return true;
  }
  if (step.kind === 'check') {
    if (isChecked(element) !== step.checked) element.click();
    return true;
  }
  if (step.kind === 'enter') {
    if (element instanceof HTMLInputElement && element.form) {
      element.form.requestSubmit();
      return true;
    }
    for (const type of ['keydown', 'keypress', 'keyup']) {
      element.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    }
    return true;
  }
  element.click();
  return true;
}

/**
 * Executes worker-issued steps over a per-action port. Each action ID runs at most once
 * per document, and a closed port before dispatch cancels the action. In `handoff` mode
 * the control is found and highlighted but never clicked.
 */
export function listenForSteps(signal: AbortSignal, onHighlight: (element: HTMLElement, text: string) => void) {
  const executed = new Set<string>();

  const onConnect = (port: chrome.runtime.Port) => {
    if (port.name !== STEP_PORT || port.sender?.id !== chrome.runtime.id || port.sender.tab) return;
    const aborted = new AbortController();
    port.onDisconnect.addListener(() => aborted.abort());
    signal.addEventListener('abort', () => port.disconnect(), { once: true, signal: aborted.signal });

    port.onMessage.addListener(async (message: unknown) => {
      if (!message || typeof message !== 'object' || !('actionId' in message) || !('step' in message)
        || typeof message.actionId !== 'string' || message.actionId.length > 64) return;
      const { actionId } = message;
      const reply = (result: StepResult) => {
        if (!aborted.signal.aborted) port.postMessage(result);
      };
      const step = decodeStep(message.step);
      if (executed.has(actionId)) {
        reply({ actionId, status: 'stopped', reason: 'uncertain' });
        return;
      }
      executed.add(actionId);
      if (!step || step.kind === 'navigation') {
        reply({ actionId, status: 'stopped', reason: 'unsupported' });
        return;
      }
      const handoff = 'mode' in message && message.mode === 'handoff';
      const value = 'value' in message && typeof message.value === 'string' && message.value.length <= MAX_TEXT
        ? message.value : undefined;
      const timeout = 'timeout' in message && typeof message.timeout === 'number'
        ? Math.min(Math.max(message.timeout, 0), 30_000) : STEP_TIMEOUT_MS;
      const found = await waitForTarget(step, timeout, aborted.signal);
      if (aborted.signal.aborted || signal.aborted) return;
      // Revalidate the page context in the same task as dispatch.
      if (routeOf(location.href) !== step.route) {
        reply({ actionId, status: 'stopped', reason: 'route' });
        return;
      }
      if (found.status === 'ok' && handoff) {
        onHighlight(found.element, 'Your call: click this yourself');
        reply({ actionId, status: 'stopped', reason: 'handoff' });
        return;
      }
      if (found.status === 'ok') {
        reply(dispatch(step, found.element, value) ? { actionId, status: 'done' }
          : { actionId, status: 'stopped', reason: 'value' });
        return;
      }
      if (found.status === 'disabled') onHighlight(found.element, 'Finish this step here');
      reply({ actionId, status: 'stopped', reason: found.status });
    });
  };

  chrome.runtime.onConnect.addListener(onConnect);
  signal.addEventListener('abort', () => chrome.runtime.onConnect.removeListener(onConnect), { once: true });
}
