import type { Role } from '../shared/capture';
import { MAX_TEXT } from '../shared/shortcut';
import type { Theme } from '../shared/settings';
import type { OfferView, RunView, StopReason, SuggestionView } from '../shared/shortcut';
import { pageRect } from './dom';

const MARK = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#111311"/><path d="M11 8.5l11 6.2-4.9 1.4 2.9 5.3-2.4 1.3-2.9-5.3-3.7 3.5z" fill="#d4ff3f"/><circle cx="23.5" cy="23.5" r="1.6" fill="#d4ff3f"/><circle cx="19" cy="25.2" r="1.3" fill="#d4ff3f" opacity=".7"/><circle cx="25.2" cy="19" r="1.3" fill="#d4ff3f" opacity=".7"/></svg>`;

const STYLE = `
:host { all: initial; }
* { box-sizing: border-box; }
.card { position: fixed; z-index: 2147483647; right: 20px; bottom: 20px; width: 344px; max-height: calc(100vh - 40px);
  overflow: auto; padding: 16px; border-radius: 20px; color-scheme: light dark;
  font: 14px/1.45 "Inter", "Segoe UI Variable Text", "Segoe UI", -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  color: light-dark(#111311, #f2f4ee); background: light-dark(#ffffff, #171916);
  border: 1px solid light-dark(rgb(17 19 17 / 0.08), rgb(255 255 255 / 0.1));
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.06), 0 18px 48px -12px rgb(17 19 17 / 0.28);
  animation: rise 220ms cubic-bezier(.2,.8,.2,1); }
@keyframes rise { from { opacity: 0; transform: translateY(10px) scale(.98); } }
@media (prefers-reduced-motion: reduce) { .card, .bar i { animation: none !important; transition: none !important; } }
.top { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.top svg { width: 22px; height: 22px; flex: none; }
.brand { font-size: 12px; font-weight: 600; letter-spacing: -0.01em; color: light-dark(#5c605a, #a6aba2); flex: 1; }
.x { width: 28px; height: 28px; padding: 0; border-radius: 99px; border: 0; background: transparent; color: inherit;
  font-size: 18px; line-height: 28px; cursor: pointer; opacity: .55; }
.x:hover { opacity: 1; background: light-dark(#f1f2ef, #252823); }
h2 { margin: 0 0 4px; font-size: 18px; line-height: 1.2; font-weight: 700; letter-spacing: -0.025em; }
h2 span { color: light-dark(#8a8e86, #7d8279); }
p { margin: 0 0 10px; color: light-dark(#4b4f49, #c3c7be); }
.muted { color: light-dark(#7a7e76, #8f948b); font-size: 13px; }
ol { list-style: none; margin: 4px 0 14px; padding: 0; display: grid; gap: 6px; max-height: 220px; overflow: auto; }
li { display: flex; gap: 10px; align-items: flex-start; padding: 8px 10px; border-radius: 12px;
  background: light-dark(#f6f7f4, #20231f); font-size: 13px; }
li b { flex: none; width: 20px; height: 20px; border-radius: 99px; display: grid; place-items: center; font-size: 11px;
  background: light-dark(#ffffff, #2c2f2a); border: 1px solid light-dark(#e4e6e0, #363a34); }
li .tag { margin-left: auto; flex: none; font-size: 11px; font-weight: 600; padding: 1px 7px; border-radius: 99px;
  background: #d4ff3f; color: #111311; }
li .tag.you { background: light-dark(#ffe9d6, #4a2f17); color: light-dark(#8a3c00, #ffc28a); }
.actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
button.btn { font: inherit; font-weight: 600; font-size: 13.5px; padding: 9px 16px; border-radius: 99px; cursor: pointer;
  border: 1px solid light-dark(#dfe1dc, #3a3e37); background: light-dark(#ffffff, #1f221e); color: inherit;
  transition: transform 120ms, background 120ms; }
button.btn:hover { background: light-dark(#f4f5f2, #272a25); }
button.btn:active { transform: scale(.97); }
button.primary { background: light-dark(#111311, #d4ff3f); border-color: transparent; color: light-dark(#ffffff, #111311); }
button.primary:hover { background: light-dark(#262925, #c6f230); }
button:disabled { opacity: .5; cursor: default; }
button:focus-visible { outline: 3px solid #7aa900; outline-offset: 2px; }
.bar { height: 6px; border-radius: 99px; background: light-dark(#eef0eb, #262923); overflow: hidden; margin: 10px 0 12px; }
.bar i { display: block; height: 100%; border-radius: inherit; background: light-dark(#111311, #d4ff3f); transition: width 260ms ease; }
.state { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; padding: 3px 9px;
  border-radius: 99px; margin-bottom: 8px; background: light-dark(#f1f2ef, #252823); }
.state.ok { background: #d4ff3f; color: #111311; }
.state.warn { background: light-dark(#ffe9d6, #4a2f17); color: light-dark(#8a3c00, #ffc28a); }
.field { border: 0; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; }
.field legend, .field span { padding: 0; font-size: 12px; font-weight: 600; color: light-dark(#5c605a, #a6aba2); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.chips button { font: inherit; font-size: 12.5px; font-weight: 600; padding: 6px 12px; border-radius: 99px; cursor: pointer; color: inherit;
  border: 1px solid light-dark(#dfe1dc, #3a3e37); background: light-dark(#ffffff, #1f221e); }
.chips button[aria-pressed="true"] { background: light-dark(#111311, #d4ff3f); border-color: transparent; color: light-dark(#ffffff, #111311); }
.field input { font: inherit; padding: 9px 12px; border-radius: 12px; color: inherit; width: 100%;
  border: 1px solid light-dark(#dfe1dc, #3a3e37); background: light-dark(#ffffff, #1f221e); }
.field input:focus-visible { outline: 3px solid #7aa900; outline-offset: 1px; }
.error { color: light-dark(#a3260b, #ffb4a3); }
.hint { position: fixed; z-index: 2147483647; left: 50%; top: 16px; transform: translateX(-50%); padding: 10px 16px;
  border-radius: 99px; background: #111311; color: #fff; font: 600 13px/1.3 "Segoe UI", system-ui, sans-serif;
  box-shadow: 0 10px 30px rgb(0 0 0 / .3); animation: rise 200ms ease; }
.hint kbd { font: inherit; padding: 1px 6px; border-radius: 6px; background: #2b2e2a; margin: 0 2px; }
.highlight { position: absolute; z-index: 2147483646; pointer-events: none; border: 3px solid #b5e000;
  border-radius: 10px; box-shadow: 0 0 0 4px rgb(212 255 63 / 0.35); transition: all 90ms ease; }
.highlight span { position: absolute; left: -3px; top: calc(100% + 6px); white-space: nowrap; padding: 3px 9px;
  border-radius: 99px; font: 600 12px/1.4 "Segoe UI", system-ui, sans-serif; color: #111311; background: #d4ff3f; }
`;

const REASONS: Record<StopReason, string> = {
  missing: 'The control for this step did not show up. If the site changed, point ClickSaver at the new one.',
  ambiguous: 'More than one control matched this step, so nothing was clicked. Point at the right one.',
  disabled: 'The control for this step is unavailable. Finish it yourself at the highlight.',
  unsupported: 'This step needs an action ClickSaver does not replay.',
  route: 'The page changed to an unexpected location.',
  navigation: 'The expected page did not open in time.',
  context: 'The tab left the enabled site or lost site access.',
  deleted: 'The shortcut was deleted.',
  uncertain: 'The last action may have already happened. Check the page before continuing.',
  restarted: 'ClickSaver restarted during the run. The last action may have already happened.',
  handoff: 'This step sends, pays or deletes something, so it stays your call. Click the highlighted control yourself.',
  value: 'The page did not accept the value for this step.',
  changed: 'The list on this page changed while it was being worked through, so rows no longer line up. Nothing else was clicked.',
};

export type UiHandlers = {
  save(id: string): Promise<boolean>;
  dismiss(id: string): void;
  cancel(): void;
  close(): void;
  repair(roles: Role[]): void;
  resume(): void;
  accept(): void;
  runOffer(id: string, values: Record<number, string>): Promise<boolean>;
  dismissOffer(): void;
};

export function createUi(handlers: UiHandlers) {
  const host = document.createElement('clicksaver-ui');
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  const card = document.createElement('section');
  card.className = 'card';
  card.hidden = true;
  const live = document.createElement('p');
  live.className = 'muted';
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('role', 'status');
  const body = document.createElement('div');
  card.append(body, live);
  const marker = document.createElement('div');
  marker.className = 'highlight';
  marker.hidden = true;
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.hidden = true;
  hint.setAttribute('role', 'status');
  root.append(style, card, marker, hint);

  let returnFocus: Element | null = null;
  let onEscape: (() => void) | undefined;
  let keyboard = false;
  host.addEventListener('focusin', (event) => {
    const from = (event as FocusEvent).relatedTarget;
    if (!returnFocus && from instanceof Element && !host.contains(from)) returnFocus = from;
  });
  root.addEventListener('keydown', () => { keyboard = true; }, true);
  root.addEventListener('pointerdown', () => { keyboard = false; }, true);

  function mount() {
    if (!host.isConnected) document.documentElement.append(host);
  }

  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  // Only real user clicks or key presses on the extension's own controls count.
  function button(text: string, action: () => void, primary = false) {
    const node = element('button', text, primary ? 'btn primary' : 'btn');
    node.type = 'button';
    node.addEventListener('click', (event) => {
      if (event.isTrusted) action();
    });
    return node;
  }

  function header(onClose?: () => void) {
    const row = element('div', undefined, 'top');
    const mark = element('span');
    mark.innerHTML = MARK; // Static extension-owned markup, no page data.
    row.append(mark.firstChild!, element('span', 'ClickSaver', 'brand'));
    if (onClose) {
      const close = button('×', onClose);
      close.className = 'x';
      close.setAttribute('aria-label', 'Close');
      row.append(close);
    }
    return row;
  }

  function title(main: string, rest?: string) {
    const heading = element('h2', main);
    if (rest) heading.append(' ', element('span', rest));
    return heading;
  }

  function hide() {
    onEscape = undefined;
    card.hidden = true;
    card.removeAttribute('aria-label');
    body.replaceChildren();
    live.textContent = '';
    clearHighlight();
    hint.hidden = true;
    if (keyboard && returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus();
    returnFocus = null;
  }

  function stepList(labels: string[]) {
    const list = element('ol');
    list.append(...labels.map((label, index) => {
      const item = element('li');
      const [text, tag] = label.split(' · ');
      const you = label.startsWith('You click');
      item.append(element('b', String(index + 1)), element('span', text));
      if (tag || you) item.append(element('span', you ? 'you click' : tag, you ? 'tag you' : 'tag'));
      return item;
    }));
    return list;
  }

  function actions(...buttons: HTMLButtonElement[]) {
    const row = element('div', undefined, 'actions');
    row.append(...buttons);
    return row;
  }

  function show(label: string, nodes: Node[], escape?: () => void) {
    mount();
    card.hidden = false;
    card.setAttribute('aria-label', label);
    body.replaceChildren(...nodes);
    onEscape = escape;
  }

  function showSuggestion(view: SuggestionView) {
    const dismiss = () => {
      handlers.dismiss(view.id);
      hide();
    };
    const save = button('Save shortcut', () => {
      save.disabled = true;
      live.className = 'muted';
      live.textContent = 'Saving…';
      void handlers.save(view.id).then((saved) => {
        if (saved) {
          const done = () => hide();
          show('ClickSaver shortcut saved', [header(done), element('span', 'Saved', 'state ok'),
            title('One click from now on.'),
            element('p', `Run “${view.name}” from the toolbar, or press Alt+Shift+K.`),
            actions(button('Done', done, true))], done);
          live.textContent = 'Shortcut saved.';
        } else {
          save.disabled = false;
          live.className = 'error';
          live.textContent = 'Could not save the shortcut. Try again.';
        }
      });
    }, true);
    const asks = view.variables.length ? ` It will ask for ${view.variables.map((item) => item.name).join(' and ')} each time.` : '';
    show('ClickSaver suggestion', [
      header(dismiss),
      title(`You did this ${view.repeats} times.`, 'Save it?'),
      element('p', `“${view.name}” · ${view.steps.length} steps on ${new URL(view.origin).host}.${asks}`),
      stepList(view.steps),
      actions(save, button('Not now', dismiss)),
    ], dismiss);
    live.textContent = 'ClickSaver found a repeated task. Save it as a shortcut?';
  }

  /** Offers a shortcut on its start page. It runs only if the user presses Run. */
  function showOffer(view: OfferView) {
    const dismiss = () => {
      handlers.dismissOffer();
      hide();
    };
    const values: Record<number, string> = {};
    const run = button('Run', () => {
      run.disabled = true;
      void handlers.runOffer(view.id, values).then((started) => {
        if (started) return;
        run.disabled = false;
        live.className = 'error';
        live.textContent = 'The shortcut could not start. Reload the page and try again.';
      });
    }, true);
    const check = () => { run.disabled = view.variables.some(({ index }) => !values[index]?.trim()); };
    const questions = view.variables.map((variable) => {
      const { index, name } = variable;
      if (variable.kind === 'text') {
        values[index] = view.defaults[index] ?? '';
        const label = element('label', undefined, 'field');
        const input = element('input');
        Object.assign(input, { type: 'text', value: values[index], maxLength: MAX_TEXT, autocomplete: 'off' });
        input.addEventListener('input', () => {
          values[index] = input.value;
          check();
        });
        // Keys typed into the card should not trigger the page's own shortcuts.
        input.addEventListener('keydown', (event) => { if (event.key !== 'Escape') event.stopPropagation(); });
        label.append(element('span', name), input);
        return label;
      }
      const remembered = variable.options.find(({ value }) => value === view.defaults[index]);
      values[index] = (remembered ?? variable.options[0]).value;
      const group = element('fieldset', undefined, 'field');
      const chips = element('div', undefined, 'chips');
      const buttons = variable.options.map((option) => {
        const chip = button(option.label, () => {
          values[index] = option.value;
          buttons.forEach((item, at) => item.setAttribute('aria-pressed', String(variable.options[at].value === option.value)));
        });
        chip.className = '';
        chip.setAttribute('aria-pressed', String(option.value === values[index]));
        return chip;
      });
      chips.append(...buttons);
      group.append(element('legend', name), chips);
      return group;
    });
    check();
    show('ClickSaver offer', [header(dismiss), title(view.name, 'Run it now?'),
      element('p', `${view.steps.length} steps, starting on this page.`), ...questions,
      actions(run, button('Not now', dismiss))], dismiss);
    live.textContent = '';
  }

  function showRun(run: RunView) {
    hint.hidden = true;
    const position = `Step ${Math.min(run.completed + 1, run.total)} of ${run.total}${run.round ? `, round ${run.round}` : ''}`;
    const skipped = run.skipped ? ` ${run.skipped} skipped because ${run.skipped === 1 ? 'its control was' : 'their controls were'} not there.` : '';
    const bar = element('div', undefined, 'bar');
    const fill = element('i');
    fill.style.width = `${Math.round((run.completed / Math.max(run.total, 1)) * 100)}%`;
    bar.append(fill);
    if (run.stage === 'running' || run.stage === 'dispatching') {
      clearHighlight();
      show('ClickSaver run status', [header(), title(run.name), bar,
        element('p', `${position}${run.step ? ` · ${run.step}` : ''}`, 'muted'),
        actions(button('Cancel', handlers.cancel))]);
      live.textContent = `Running ${position}.`;
      return;
    }
    const close = () => {
      handlers.close();
      hide();
    };
    if (run.resumable) {
      show('ClickSaver run status', [header(close), element('span', 'Step fixed', 'state ok'),
        title('Fixed. Keep going?'), bar,
        element('p', `ClickSaver will use the control you picked from now on. ${run.completed} of ${run.total} steps are done.`),
        actions(button('Continue run', handlers.resume, true), button('Close', close))], close);
      live.textContent = 'Step fixed. Continue the run?';
      return;
    }
    const headings = {
      completed: ['Done', 'All steps ran.'],
      canceled: ['Canceled', 'Nothing else will run.'],
      stopped: ['Stopped', 'ClickSaver stopped safely.'],
      interrupted: ['Interrupted', 'Check the page.'],
    } as const;
    const [badge, lead] = headings[run.stage];
    const nodes: Node[] = [header(close),
      element('span', badge, run.stage === 'completed' ? 'state ok' : 'state warn'), title(run.name), bar];
    if (run.stage === 'completed') nodes.push(element('p', skipped || run.completed < run.total ? `Finished after step ${Math.min(run.completed + 1, run.total)} of ${run.total}.${skipped}`
      : `${lead} ${run.total} of ${run.total} steps.`));
    else {
      nodes.push(element('p', `${run.completed} of ${run.total} steps finished.${run.step ? ` Waiting on: ${run.step}.` : ''}`));
      if (run.guess) nodes.push(element('p', `It may be called “${run.guess}” now. Nothing was clicked.`));
      else if (run.reason) nodes.push(element('p', REASONS[run.reason], 'muted'));
    }
    const buttons = [];
    if (run.guess) buttons.push(button('Use it and continue', handlers.accept, true));
    if (run.pick) buttons.push(button('Fix this step', () => handlers.repair(run.pick!), !run.guess));
    buttons.push(button(run.stage === 'completed' ? 'Done' : 'Close', close, !run.pick));
    nodes.push(actions(...buttons));
    show('ClickSaver run status', nodes, close);
    live.textContent = run.stage === 'completed' ? 'Shortcut finished.' : `Shortcut ${run.stage}.`;
  }

  function highlight(target: HTMLElement, text: string) {
    mount();
    const rect = pageRect(target);
    Object.assign(marker.style, {
      left: `${rect.left + scrollX - 5}px`, top: `${rect.top + scrollY - 5}px`,
      width: `${rect.width + 10}px`, height: `${rect.height + 10}px`,
    });
    marker.replaceChildren(element('span', text));
    marker.hidden = false;
  }

  function clearHighlight() {
    marker.hidden = true;
  }

  /** Shows the pointing banner while the user picks a replacement control. */
  function pickHint(text: string) {
    mount();
    card.hidden = true;
    hint.textContent = text;
    hint.hidden = false;
  }

  function repaired(fixed: boolean, canceled = false) {
    hint.hidden = true;
    card.hidden = false;
    live.className = fixed ? 'muted' : 'error';
    live.textContent = fixed ? 'Step fixed.' : canceled ? 'Fix canceled.' : 'That control could not be used. Try again.';
  }

  function owns(node: Node) {
    return node === host || host.contains(node);
  }

  function destroy() {
    host.remove();
  }

  root.addEventListener('keydown', (event) => {
    if (event.isTrusted && (event as KeyboardEvent).key === 'Escape' && !card.hidden) onEscape?.();
  });

  function setTheme(theme: Theme) {
    card.style.colorScheme = theme === 'system' ? '' : theme;
  }

  /** True while the card holds something the user has not answered. */
  const busy = () => host.isConnected && (!card.hidden || !hint.hidden);

  return { showSuggestion, showOffer, busy, setTheme, showRun, highlight, clearHighlight, pickHint, repaired, owns, hide, destroy };
}
