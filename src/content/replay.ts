import { rolesFor } from '../shared/capture';
import { routeOf, siteOrigin } from '../shared/site';
import { decodeStep, hasTarget, MAX_TEXT, STEP_PORT, STEP_TIMEOUT_MS } from '../shared/shortcut';
import type { ActionStep, StepResult, TargetStep } from '../shared/shortcut';
import { isInput, isSelect } from './dom';
import { guess, resolve, resolveNth } from './targets';
import type { Resolution } from './targets';

const RECHECK_MS = 200;
/** Busy pages change constantly, so lookups after a change are spaced out. */
const CHECK_GAP_MS = 80;

/** Results that more waiting could still change. */
const pending = ({ status }: Resolution) => status === 'missing' || status === 'disabled' || status === 'changed';

/** Waits for a unique, enabled target within the bound. Aborting guarantees no dispatch. */
function waitForTarget(find: () => Resolution, timeout: number, signal: AbortSignal) {
  return new Promise<Resolution>((done) => {
    let latest = find();
    if (!pending(latest)) {
      done(latest);
      return;
    }
    let checkedAt = performance.now();
    const finish = (value: Resolution) => {
      observer.disconnect();
      clearInterval(interval);
      clearTimeout(deadline);
      signal.removeEventListener('abort', onAbort);
      done(value);
    };
    const check = () => {
      checkedAt = performance.now();
      latest = find();
      if (!pending(latest)) finish(latest);
    };
    const onAbort = () => finish({ status: 'missing' });
    const observer = new MutationObserver(() => {
      if (performance.now() - checkedAt >= CHECK_GAP_MS) check();
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
    const interval = setInterval(check, RECHECK_MS);
    const deadline = setTimeout(() => finish(latest), timeout);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

// Frameworks track input values through the native setter, so set it the same way.
function setNativeValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const prototype = isSelect(element) ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

function isChecked(element: HTMLElement) {
  return isInput(element) ? element.checked : element.getAttribute('aria-checked') === 'true';
}

function press(element: Element, init: KeyboardEventInit) {
  for (const type of ['keydown', 'keypress', 'keyup']) {
    if (type === 'keypress' && (init.ctrlKey || init.altKey || init.metaKey)) continue;
    element.dispatchEvent(new KeyboardEvent(type, { ...init, bubbles: true, composed: true, cancelable: true }));
  }
}

/** Sends a named keyboard shortcut to whatever has focus, as a real key press would go. */
function pressCombo(combo: string) {
  const parts = combo.split('+');
  const name = parts.pop()!;
  const key = /^[A-Z]$/.test(name) && !parts.includes('Shift') ? name.toLowerCase() : name;
  const code = /^[A-Z]$/.test(name) ? `Key${name}` : /^\d$/.test(name) ? `Digit${name}`
    : name === '/' ? 'Slash' : name === '.' ? 'Period' : name;
  const keyCode = /^[A-Z0-9]$/.test(name) ? name.charCodeAt(0)
    : { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, '/': 191, '.': 190 }[name]
      ?? (/^F\d+$/.test(name) ? 111 + Number(name.slice(1)) : 0);
  press(document.activeElement ?? document.body, { key, code, keyCode, ctrlKey: parts.includes('Ctrl'),
    altKey: parts.includes('Alt'), metaKey: parts.includes('Meta'), shiftKey: parts.includes('Shift') });
}

/** Performs one step. Returns false when the page cannot take this value. */
function dispatch(step: TargetStep, element: HTMLElement, value: string | undefined): boolean {
  if (step.kind === 'select') {
    if (!isSelect(element)) return false;
    const wanted = value ?? step.value;
    const option = [...element.options].find((item) => item.value === wanted);
    if (!option) return false;
    setNativeValue(element, option.value);
    return true;
  }
  if (step.kind === 'text') {
    if (!isInput(element) || value === undefined) return false;
    element.focus();
    setNativeValue(element, value);
    // Date, time and number fields silently drop text they cannot hold.
    return element.value !== '';
  }
  if (step.kind === 'check') {
    if (isChecked(element) !== step.checked) element.click();
    return true;
  }
  if (step.kind === 'enter') {
    if (isInput(element) && element.form) element.form.requestSubmit();
    else press(element, { key: 'Enter', code: 'Enter', keyCode: 13 });
    return true;
  }
  element.click();
  return true;
}

const integer = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;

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
      const here = (item: ActionStep) => routeOf(location.href) === item.route
        && (item.origin === undefined || siteOrigin(location.href) === item.origin);
      if (!hasTarget(step)) {
        if (!here(step)) return reply({ actionId, status: 'stopped', reason: 'route' });
        pressCombo(step.combo);
        return reply({ actionId, status: 'done' });
      }
      const handoff = 'mode' in message && message.mode === 'handoff';
      const value = 'value' in message && typeof message.value === 'string' && message.value.length <= MAX_TEXT
        ? message.value : undefined;
      const nth = 'nth' in message ? integer(message.nth) : undefined;
      const expect = 'expect' in message ? integer(message.expect) : undefined;
      const timeout = 'timeout' in message && typeof message.timeout === 'number'
        ? Math.min(Math.max(message.timeout, 0), 30_000) : STEP_TIMEOUT_MS;
      const find = nth === undefined ? () => resolve(step.target) : () => resolveNth(step.target, nth, expect);
      const found = await waitForTarget(find, timeout, aborted.signal);
      if (aborted.signal.aborted || signal.aborted) return;
      // Revalidate the page context in the same task as dispatch.
      if (!here(step)) {
        reply({ actionId, status: 'stopped', reason: 'route' });
        return;
      }
      if (found.status === 'end') {
        reply({ actionId, status: 'end' });
        return;
      }
      if (found.status === 'ok' && handoff) {
        onHighlight(found.element, 'Your call: click this yourself');
        reply({ actionId, status: 'stopped', reason: 'handoff' });
        return;
      }
      if (found.status === 'ok') {
        reply(dispatch(step, found.element, value)
          ? { actionId, status: 'done', ...(found.count !== undefined ? { count: found.count } : {}) }
          : { actionId, status: 'stopped', reason: 'value' });
        return;
      }
      // A step that may be skipped needs neither a highlight nor a proposal.
      if (found.status === 'disabled' && !step.onMissing) onHighlight(found.element, 'Finish this step here');
      const proposal = !step.onMissing && nth === undefined && (found.status === 'missing' || found.status === 'ambiguous')
        ? guess(step.target, rolesFor(step.kind)) : undefined;
      if (proposal) onHighlight(proposal.element, 'Is it this one now?');
      reply({ actionId, status: 'stopped', reason: found.status, ...(proposal ? { guess: proposal.target } : {}) });
    });
  };

  chrome.runtime.onConnect.addListener(onConnect);
  signal.addEventListener('abort', () => chrome.runtime?.onConnect?.removeListener(onConnect), { once: true });
}
