import type { CaptureEvent, Role, Target } from '../shared/capture';
import { cleanLabel, routeOf, siteOrigin } from '../shared/site';
import type { Theme } from '../shared/settings';
import type { OfferView, RunView, SuggestionView } from '../shared/shortcut';
import { COMBO } from '../shared/capture';
import { closest, frameDocument, isElement, isInput, isSelect, scopes } from './dom';
import { listenForSteps } from './replay';
import { ACTIONABLE, compatible, describe, isGeneric, isPrivate, roleOf } from './targets';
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

  /** After an extension update this copy is cut off and a new one takes over, so it stops listening. */
  function connected() {
    if (chrome.runtime?.id) return true;
    controller.abort();
    return false;
  }

  function emit(event: CaptureEvent) {
    if (document.hidden || signal.aborted || picking || !connected()) return;
    const route = routeOf(location.href) ?? null;
    void chrome.runtime.sendMessage({ type: 'OBSERVE', event, route }).catch(() => {});
  }

  let lastRoute = routeOf(location.href);
  function announceRoute() {
    const route = routeOf(location.href);
    // Single-page apps reach a start page without a new document, so ask again what to show there.
    if (route !== lastRoute) setTimeout(() => void refreshUi(), 400);
    lastRoute = route;
    emit(routeOf(location.href) ? { kind: 'navigation' } : { kind: 'boundary' });
  }

  // Text fields are tracked as changed or not. Their values are never read for learning.
  const edited = new WeakSet<Element>();

  function action(element: Element): Target | 'private' | undefined {
    if (isPrivate(element)) return 'private';
    return describe(element);
  }

  /** The element the user really touched, inside shadow roots too. */
  function origin(event: Event): Element | undefined {
    const [target] = event.composedPath();
    return event.isTrusted && isElement(target) && !document.hidden && !ui.owns(target) ? target : undefined;
  }

  function onClick(event: MouseEvent) {
    const target = origin(event);
    const control = target && closest(target, `${ACTIONABLE}, textarea, [contenteditable], [data-sensitive]`);
    if (!control) return;
    const role = roleOf(control);
    if (isPrivate(control)) return emit({ kind: 'boundary' });
    if (!role && isGeneric(control)) return;
    // Fields and dropdowns report on change. Native checkboxes too.
    if (role === 'textbox' || role === 'select' || isInput(control) && (role === 'checkbox' || role === 'radio')) return;
    // A modified click opens another tab, which is outside a single-tab shortcut.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return emit({ kind: 'boundary' });
    const described = action(control);
    if (!described || described === 'private') return emit({ kind: 'boundary' });
    if (role === 'checkbox' || role === 'radio' || role === 'switch') {
      // ARIA toggles flip after this capture-phase listener, so record the state they move to.
      const next = role === 'radio' ? true : control.getAttribute('aria-checked') !== 'true';
      return emit({ kind: 'check', target: described, checked: next });
    }
    emit({ kind: 'click', target: described });
  }

  function onChange(event: Event) {
    const control = origin(event);
    if (!control) return;
    const target = action(control);
    if (target === 'private') return emit({ kind: 'boundary' });
    if (isSelect(control)) {
      const option = control.selectedOptions[0];
      const label = option ? describeOption(option) : undefined;
      if (!target || !option || !label || !option.value) return emit({ kind: 'boundary' });
      return emit({ kind: 'select', target, value: option.value, label });
    }
    if (isInput(control) && (control.type === 'checkbox' || control.type === 'radio')) {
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
    const control = origin(event);
    if (!control) return;
    if (isPrivate(control)) return emit({ kind: 'boundary' });
    if (roleOf(control) === 'textbox') edited.add(control);
  }

  function onKeydown(event: KeyboardEvent) {
    const control = origin(event);
    if (!control || event.key !== 'Enter' || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (roleOf(control) !== 'textbox' || isPrivate(control)) return;
    const target = describe(control);
    if (!target) return emit({ kind: 'boundary' });
    if (edited.has(control)) {
      edited.delete(control);
      emit({ kind: 'text', target });
    }
    emit({ kind: 'enter', target });
  }

  /**
   * Learns keyboard shortcuts the page itself answers to. Only a modifier plus one key, or a
   * function key, is ever recorded, so ordinary typing cannot be. Clipboard keys are left out.
   */
  function onShortcut(event: KeyboardEvent) {
    const control = origin(event);
    if (!control || !event.defaultPrevented || event.repeat || event.getModifierState('AltGraph')
      || Number(event.ctrlKey) + Number(event.metaKey) + Number(event.altKey) > 1) return;
    const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
    const modifier = event.ctrlKey ? 'Ctrl+' : event.metaKey ? 'Meta+' : event.altKey ? 'Alt+' : '';
    const combo = `${modifier}${modifier && event.shiftKey ? 'Shift+' : ''}${key}`;
    if (!COMBO.test(combo) || (!event.altKey && /^(Ctrl|Meta)\+[CVX]$/.test(combo)) || isPrivate(control)) return;
    emit({ kind: 'keys', combo });
  }

  const send = async (message: object): Promise<unknown> => connected() && chrome.runtime.sendMessage(message).catch(() => false);
  const ui = createUi({
    save: async (id) => await send({ type: 'SAVE_CANDIDATE', id }) === true,
    dismiss: (id) => void send({ type: 'DISMISS_CANDIDATE', id }),
    cancel: () => void send({ type: 'CANCEL_RUN' }),
    close: () => void send({ type: 'CLOSE_RUN' }),
    repair: (roles) => pick(roles),
    resume: () => void send({ type: 'RESUME_RUN' }),
    accept: () => void send({ type: 'ACCEPT_GUESS' }),
    runOffer: async (id, values) => {
      const result: unknown = await send({ type: 'RUN_OFFER', id, values });
      return !!result && typeof result === 'object' && 'ok' in result && result.ok === true;
    },
    dismissOffer: () => void send({ type: 'DISMISS_OFFER' }),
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
      const target = origin(event);
      if (!target) return;
      const element = closest(target, ACTIONABLE);
      candidate = element && compatible(element, roles) && describe(element) ? element : undefined;
      if (candidate) ui.highlight(candidate as HTMLElement, 'Use this one');
      else ui.clearHighlight();
    };
    const block = (event: Event) => {
      if (!event.isTrusted || !origin(event)) return;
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
    for (const view of new Set(scopes().map((scope) => scope.ownerDocument?.defaultView ?? (scope as Document).defaultView))) {
      if (!view) continue;
      view.addEventListener('pointermove', hover, options);
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick']) {
        view.addEventListener(type, block, options);
      }
      view.addEventListener('keydown', escape, options);
    }
    signal.addEventListener('abort', finish, { once: true, signal: done.signal });
    ui.pickHint('Click the control this step should use. Press Esc to cancel.');
  }

  let ready = false;
  function render(message: unknown) {
    if (!message || typeof message !== 'object' || !('type' in message)) return;
    // Worker views carry screened labels only and are rendered as text.
    if (message.type === 'SHOW_SUGGESTION' && 'suggestion' in message) ui.showSuggestion(message.suggestion as SuggestionView);
    if (message.type === 'SHOW_OFFER' && 'offer' in message) ui.showOffer(message.offer as OfferView);
    if (message.type === 'RUN_STATUS' && 'run' in message) {
      if (message.run) ui.showRun(message.run as RunView);
      else ui.hide();
    }
  }

  async function refreshUi() {
    const current: unknown = await send({ type: 'UI_STATE' });
    if (!current || typeof current !== 'object' || signal.aborted) return;
    if ('theme' in current) ui.setTheme(current.theme as Theme);
    if (ui.busy() && !('run' in current && current.run)) return;
    if ('run' in current && current.run) render({ type: 'RUN_STATUS', run: current.run });
    else if ('suggestion' in current && current.suggestion) render({ type: 'SHOW_SUGGESTION', suggestion: current.suggestion });
    else if ('offer' in current && current.offer) render({ type: 'SHOW_OFFER', offer: current.offer });
  }

  // `change` stops at a shadow root, so each root the user enters gets its own listener.
  const watched = new WeakSet<Node>();
  function watchRoots(event: Event) {
    for (const node of event.composedPath() as Node[]) {
      if (node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE || watched.has(node)) continue;
      watched.add(node);
      node.addEventListener('change', onChange, { capture: true, passive: true, signal });
    }
  }

  /** Listens in one document. Same-origin frames are part of the page the user enabled. */
  function watch(doc: Document) {
    if (watched.has(doc)) return;
    watched.add(doc);
    const options = { capture: true, passive: true, signal };
    doc.addEventListener('pointerdown', watchRoots, options);
    doc.addEventListener('focusin', watchRoots, options);
    doc.addEventListener('click', onClick, options);
    doc.addEventListener('change', onChange, options);
    doc.addEventListener('input', onInput, options);
    doc.addEventListener('keydown', onKeydown, options);
    // Runs after the page's own handlers, to see whether the page used the key.
    doc.defaultView?.addEventListener('keydown', onShortcut, { passive: true, signal });
    const enter = (frame: Element) => {
      const inner = frameDocument(frame);
      if (inner) watch(inner);
    };
    doc.addEventListener('load', (event) => {
      if (isElement(event.target) && /^i?frame$/.test(event.target.localName)) enter(event.target);
    }, { capture: true, signal });
    doc.querySelectorAll('iframe, frame').forEach(enter);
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
  signal.addEventListener('abort', () => chrome.runtime?.onMessage?.removeListener(listener), { once: true });

  // The worker stores a page checkpoint only for a consented, foreground document.
  // No input listeners are installed on other origins, even if Chrome granted the host pattern.
  void chrome.runtime.sendMessage({ type: 'CAPTURE_READY' }).then((enabled: unknown) => {
    if (enabled !== true || signal.aborted) {
      controller.abort();
      return;
    }
    listenForSteps(signal, (element, text) => {
      element.scrollIntoView({ block: 'center', behavior: 'instant' });
      ui.highlight(element, text);
    });
    ready = true;
    void refreshUi();
    watch(document);
    document.addEventListener('visibilitychange', announceRoute, { signal });
    window.addEventListener('pageshow', announceRoute, { signal });
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    navigation?.addEventListener('currententrychange', announceRoute, { signal });
    window.addEventListener('popstate', announceRoute, { signal });
    announceRoute();
  }).catch(() => controller.abort());
}
