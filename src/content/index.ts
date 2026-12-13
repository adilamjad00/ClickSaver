import type { CaptureEvent, Role, Target } from '../shared/capture';
import { cleanLabel, routeOf, siteOrigin } from '../shared/site';
import type { RunView, SuggestionView } from '../shared/shortcut';
import { listenForSteps } from './replay';
import { ACTIONABLE, compatible, describe, isPrivate, roleOf } from './targets';
import { createUi } from './ui';

const state = globalThis as typeof globalThis & { clicksaverCapture?: AbortController };

// A same-page enable can run alongside the dynamically registered script.
if (!state.clicksaverCapture || state.clicksaverCapture.signal.aborted) startCapture();

function startCapture() {
  if (!siteOrigin(location.href) || window !== window.top) return;
  const controller = new AbortController();
  state.clicksaverCapture = controller;
  const { signal } = controller;
  let picking = false;

  function emit(event: CaptureEvent) {
    if (document.hidden || signal.aborted || picking) return;
    const route = routeOf(location.href) ?? null;
    void chrome.runtime.sendMessage({ type: 'OBSERVE', event, route }).catch(() => {});
  }

  function announceRoute() {
    emit(routeOf(location.href) ? { kind: 'navigation' } : { kind: 'boundary' });
  }

  // Text fields are tracked as changed or not. Their values are never read for learning.
  const edited = new WeakSet<Element>();

  function action(element: Element): Target | 'private' | undefined {
    if (isPrivate(element)) return 'private';
    return describe(element);
  }

  function onClick(event: MouseEvent) {
    if (!event.isTrusted || !(event.target instanceof Element) || document.hidden || ui.owns(event.target)) return;
    const control = event.target.closest(`${ACTIONABLE}, textarea, [contenteditable], [data-sensitive]`);
    if (!control) return;
    const role = roleOf(control);
    if (isPrivate(control)) return emit({ kind: 'boundary' });
    // Fields and dropdowns report on change. Native checkboxes too.
    if (role === 'textbox' || role === 'select' || control instanceof HTMLInputElement && (role === 'checkbox' || role === 'radio')) return;
    // A modified click opens another tab, which is outside a single-tab shortcut.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return emit({ kind: 'boundary' });
    const target = action(control);
    if (!target || target === 'private') return emit({ kind: 'boundary' });
    if (role === 'checkbox' || role === 'radio' || role === 'switch') {
      // ARIA toggles flip after this capture-phase listener, so record the state they move to.
      const next = role === 'radio' ? true : control.getAttribute('aria-checked') !== 'true';
      return emit({ kind: 'check', target, checked: next });
    }
    emit({ kind: 'click', target });
  }

  function onChange(event: Event) {
    if (!event.isTrusted || !(event.target instanceof Element) || document.hidden) return;
    const control = event.target;
    const target = action(control);
    if (target === 'private') return emit({ kind: 'boundary' });
    if (control instanceof HTMLSelectElement) {
      const option = control.selectedOptions[0];
      const label = option ? describeOption(option) : undefined;
      if (!target || !option || !label || !option.value) return emit({ kind: 'boundary' });
      return emit({ kind: 'select', target, value: option.value, label });
    }
    if (control instanceof HTMLInputElement && (control.type === 'checkbox' || control.type === 'radio')) {
      if (!target) return emit({ kind: 'boundary' });
      return emit({ kind: 'check', target, checked: control.checked });
    }
    if (roleOf(control) === 'textbox' && edited.has(control)) {
      edited.delete(control);
      if (!target) return emit({ kind: 'boundary' });
      emit({ kind: 'text', target });
    }
  }

  // An option whose label or value fails screening ends learning instead of being stored.
  function describeOption(option: HTMLOptionElement) {
    const label = cleanLabel(option.label || option.textContent);
    return label && cleanLabel(option.value, 100) === option.value ? label : undefined;
  }

  function onInput(event: Event) {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    if (isPrivate(event.target)) return emit({ kind: 'boundary' });
    if (roleOf(event.target) === 'textbox') edited.add(event.target);
  }

  function onKeydown(event: KeyboardEvent) {
    if (!event.isTrusted || event.key !== 'Enter' || event.isComposing || !(event.target instanceof Element)) return;
    const control = event.target;
    if (roleOf(control) !== 'textbox' || isPrivate(control)) return;
    const target = describe(control);
    if (!target) return emit({ kind: 'boundary' });
    if (edited.has(control)) {
      edited.delete(control);
      emit({ kind: 'text', target });
    }
    emit({ kind: 'enter', target });
  }

  const send = (message: object) => chrome.runtime.sendMessage(message).catch(() => false);
  const ui = createUi({
    save: async (id) => await send({ type: 'SAVE_CANDIDATE', id }) === true,
    dismiss: (id) => void send({ type: 'DISMISS_CANDIDATE', id }),
    cancel: () => void send({ type: 'CANCEL_RUN' }),
    close: () => void send({ type: 'CLOSE_RUN' }),
    repair: (roles) => pick(roles),
    resume: () => void send({ type: 'RESUME_RUN' }),
  });
  signal.addEventListener('abort', () => ui.destroy(), { once: true });

  /** Lets the user point at the control a stopped step should use. The click itself does nothing on the page. */
  function pick(roles: Role[]) {
    picking = true;
    const done = new AbortController();
    let candidate: Element | undefined;
    const finish = () => {
      picking = false;
      done.abort();
      ui.clearHighlight();
    };
    const hover = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || ui.owns(event.target)) return;
      const element = event.target.closest(ACTIONABLE);
      candidate = element && compatible(element, roles) && describe(element) ? element : undefined;
      if (candidate) ui.highlight(candidate as HTMLElement, 'Use this one');
      else ui.clearHighlight();
    };
    const block = (event: Event) => {
      if (!event.isTrusted || (event.target instanceof Element && ui.owns(event.target))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type !== 'click') return;
      const target = candidate && describe(candidate);
      if (!target) {
        ui.pickHint('That control can’t be used for this step. Pick a highlighted one.');
        return;
      }
      finish();
      void send({ type: 'REPAIR_STEP', target }).then((fixed) => ui.repaired(fixed === true));
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      finish();
      ui.repaired(false, true);
    };
    const options = { capture: true, signal: done.signal };
    window.addEventListener('pointermove', hover, options);
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick']) {
      window.addEventListener(type, block, options);
    }
    window.addEventListener('keydown', escape, options);
    signal.addEventListener('abort', finish, { once: true, signal: done.signal });
    ui.pickHint('Click the control this step should use. Press Esc to cancel.');
  }

  let ready = false;
  function render(message: unknown) {
    if (!message || typeof message !== 'object' || !('type' in message)) return;
    // Worker views carry screened labels only and are rendered as text.
    if (message.type === 'SHOW_SUGGESTION' && 'suggestion' in message) ui.showSuggestion(message.suggestion as SuggestionView);
    if (message.type === 'RUN_STATUS' && 'run' in message) {
      if (message.run) ui.showRun(message.run as RunView);
      else ui.hide();
    }
  }

  const listener = (message: unknown, sender: chrome.runtime.MessageSender, respond: (value: unknown) => void) => {
    if (sender.id !== chrome.runtime.id || sender.tab) return;
    if (message === 'STOP_CAPTURE') controller.abort();
    if (message === 'CAPTURE_ROUTE_CHANGED') announceRoute();
    if (signal.aborted || !ready) return;
    if (message === 'PING') respond(routeOf(location.href) ?? null);
    render(message);
  };
  chrome.runtime.onMessage.addListener(listener);
  signal.addEventListener('abort', () => chrome.runtime.onMessage.removeListener(listener), { once: true });

  // The worker stores a page checkpoint only for a consented, foreground document.
  // No input listeners are installed on other origins, even if Chrome granted the host pattern.
  void chrome.runtime.sendMessage({ type: 'CAPTURE_READY' }).then((enabled: unknown) => {
    if (enabled !== true || signal.aborted) {
      controller.abort();
      return;
    }
    listenForSteps(signal, (element, text) => ui.highlight(element, text));
    ready = true;
    void send({ type: 'UI_STATE' }).then((current: unknown) => {
      if (!current || typeof current !== 'object' || signal.aborted) return;
      if ('run' in current && current.run) render({ type: 'RUN_STATUS', run: current.run });
      else if ('suggestion' in current && current.suggestion) render({ type: 'SHOW_SUGGESTION', suggestion: current.suggestion });
    });
    const options = { capture: true, passive: true, signal };
    document.addEventListener('click', onClick, options);
    document.addEventListener('change', onChange, options);
    document.addEventListener('input', onInput, options);
    document.addEventListener('keydown', onKeydown, options);
    document.addEventListener('visibilitychange', announceRoute, { signal });
    window.addEventListener('pageshow', announceRoute, { signal });
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    navigation?.addEventListener('currententrychange', announceRoute, { signal });
    window.addEventListener('popstate', announceRoute, { signal });
    announceRoute();
  }).catch(() => controller.abort());
}
