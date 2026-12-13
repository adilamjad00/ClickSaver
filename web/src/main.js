import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './style.css';
import release from './release.json';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Release details come from the packaged build, so the page never advertises a file it doesn't ship. */
function applyRelease() {
  const href = `/downloads/${release.file}`;
  for (const link of document.querySelectorAll('[data-download]')) link.href = href;
  for (const node of document.querySelectorAll('[data-version]')) node.textContent = `v${release.version}`;
  const size = document.querySelector('[data-size]');
  if (size) size.textContent = `· ${(release.bytes / 1024).toFixed(0)} KB`;
  const checksum = document.querySelector('[data-checksum]');
  if (checksum && release.sha256) {
    checksum.textContent = release.sha256;
    document.querySelector('[data-checksum-row]').hidden = false;
  }
}

function setupNav() {
  const nav = document.getElementById('nav');
  const update = () => nav.classList.toggle('scrolled', window.scrollY > 40);
  update();
  window.addEventListener('scroll', update, { passive: true });
}

function setupReveal() {
  const items = [...document.querySelectorAll('.reveal')];
  if (reducedMotion || !('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('in'));
    return;
  }
  // Siblings that enter together cascade instead of popping in as a block.
  for (const item of items) {
    const siblings = [...item.parentElement.children].filter((node) => node.classList.contains('reveal'));
    item.style.transitionDelay = `${Math.min(siblings.indexOf(item), 5) * 70}ms`;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in');
      entry.target.closest('.step')?.classList.add('in');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  items.forEach((item) => observer.observe(item));
}

function setupCopy() {
  for (const button of document.querySelectorAll('[data-copy]')) {
    const label = button.querySelector('[data-copy-label]');
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        label.textContent = 'Copied';
        button.classList.add('done');
      } catch {
        label.textContent = 'Select and copy';
      }
      setTimeout(() => {
        label.textContent = 'Copy';
        button.classList.remove('done');
      }, 1800);
    });
  }
}

/* ---------- Hero demo: three manual repeats, a suggestion, then a one-click run ---------- */

function setupDemo() {
  const demo = document.getElementById('demo');
  if (!demo) return;
  const el = Object.fromEntries([...demo.querySelectorAll('[data-el]')].map((node) => [node.dataset.el, node]));
  const dots = [...el.repeat.querySelectorAll('.repeat-dots i')];

  const state = {
    range: () => { el['range-value'].textContent = 'Last 7 days'; },
    queue: () => { el['queue-value'].textContent = 'Support'; },
    filter: () => el.rows.classList.add('filtered'),
    clear() {
      el['range-value'].textContent = 'All time';
      el['queue-value'].textContent = 'All queues';
      el.rows.classList.remove('filtered');
    },
    count(value) {
      el.count.textContent = String(value);
      dots.forEach((dot, index) => dot.classList.toggle('on', index < value));
      el.repeat.classList.toggle('done', value === 3);
    },
    card({ kicker = 'ClickSaver', title, sub, actions = true, running = false, progress = 0 }) {
      el['card-kicker'].textContent = kicker;
      el['card-title'].textContent = title;
      el['card-sub'].textContent = sub;
      el['card-actions'].style.display = actions ? '' : 'none';
      el.card.classList.toggle('running', running);
      el['card-bar'].firstElementChild.style.width = `${progress}%`;
      el.card.classList.add('show');
    },
  };

  if (reducedMotion) {
    state.range();
    state.queue();
    state.filter();
    state.count(3);
    state.card({ title: 'You did this 3 times. Save it?', sub: '3 steps on helpdesk.example.com' });
    el.cursor.style.display = 'none';
    el.caption.textContent = 'Third time. ClickSaver noticed.';
    return;
  }

  // The loop pauses while the demo is off screen or the tab is hidden.
  let visible = false;
  let wake = () => {};
  const gate = () => (visible && !document.hidden ? Promise.resolve() : new Promise((resolve) => { wake = resolve; }));
  const refresh = (isVisible) => {
    visible = isVisible;
    if (visible && !document.hidden) wake();
  };
  new IntersectionObserver(([entry]) => refresh(entry.isIntersecting), { threshold: 0.25 }).observe(demo);
  document.addEventListener('visibilitychange', () => refresh(visible));

  const sleep = async (ms) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await gate();
  };

  function point(target, dx = 0.5, dy = 0.55) {
    const box = demo.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    // The arrow's tip sits a few pixels inside its 26px box.
    return { x: rect.left - box.left + rect.width * dx - 5, y: rect.top - box.top + rect.height * dy - 3 };
  }
  function place({ x, y }) {
    el.cursor.style.setProperty('--x', `${x}px`);
    el.cursor.style.setProperty('--y', `${y}px`);
  }
  async function moveTo(target, fast = false) {
    el.cursor.classList.toggle('fast', fast);
    place(point(target));
    await sleep(fast ? 460 : 800);
  }
  async function click(target) {
    const { x, y } = point(target);
    el.ripple.style.setProperty('--x', `${x + 5}px`);
    el.ripple.style.setProperty('--y', `${y + 3}px`);
    el.ripple.classList.remove('go');
    void el.ripple.offsetWidth;
    el.ripple.classList.add('go');
    target.classList.add('press', 'focus');
    await sleep(160);
    target.classList.remove('press');
    setTimeout(() => target.classList.remove('focus'), 500);
  }
  const caption = (text) => { el.caption.textContent = text; };

  async function manualRepeat(number) {
    const fast = number > 1;
    caption(`Repeat ${number}: filtering the report by hand`);
    await moveTo(el.range, fast);
    await click(el.range);
    state.range();
    await sleep(fast ? 160 : 320);
    await moveTo(el.queue, fast);
    await click(el.queue);
    state.queue();
    await sleep(fast ? 160 : 320);
    await moveTo(el.apply, fast);
    await click(el.apply);
    state.filter();
    state.count(number);
    await sleep(fast ? 700 : 1100);
    if (number < 3) {
      caption('Back to all reports…');
      state.clear();
      await sleep(500);
    }
  }

  async function oneClickRun() {
    caption('Next week: one click.');
    await moveTo(el.ext);
    await click(el.ext);
    el.ext.classList.add('pressed');
    el.popup.classList.add('show');
    await sleep(500);
    await moveTo(el.run);
    await click(el.run);
    el.popup.classList.remove('show');
    el.ext.classList.remove('pressed');
    place({ x: demo.clientWidth * 0.12, y: demo.clientHeight * 0.86 });

    const steps = [
      [el.range, state.range, 'Set Date range to “Last 7 days”'],
      [el.queue, state.queue, 'Set Queue to “Support”'],
      [el.apply, state.filter, 'Click “Apply filters”'],
    ];
    state.card({ kicker: 'Running shortcut', title: 'Weekly report', sub: 'Opening Reports', actions: false, running: true, progress: 10 });
    caption('Replaying the saved steps…');
    await sleep(450);
    for (const [index, [target, apply, label]] of steps.entries()) {
      target.classList.add('auto');
      apply();
      state.card({ kicker: 'Running shortcut', title: 'Weekly report', sub: label, actions: false, running: true,
        progress: 10 + (index + 1) * 30 });
      await sleep(420);
      target.classList.remove('auto');
    }
    state.card({ kicker: 'Shortcut finished', title: 'Done. 3 steps, 1 click.', sub: 'Same result. No clicking around.',
      actions: false, running: true, progress: 100 });
    caption('Done. Same result, one click.');
    await sleep(2800);
  }

  async function cycle() {
    state.clear();
    state.count(0);
    el.card.classList.remove('show', 'running');
    caption('Watching for repeats…');
    place({ x: demo.clientWidth * 0.62, y: demo.clientHeight * 0.8 });
    await sleep(900);
    for (let number = 1; number <= 3; number += 1) await manualRepeat(number);

    caption('Third time. ClickSaver noticed.');
    state.card({ title: 'You did this 3 times. Save it?', sub: '3 steps on helpdesk.example.com' });
    await sleep(1300);
    await moveTo(el.save);
    await click(el.save);
    state.card({ kicker: 'Shortcut saved', title: 'One click from now on.', sub: 'Run it from the toolbar or Alt+Shift+K', actions: false });
    await sleep(1700);
    el.card.classList.remove('show');
    state.clear();
    state.count(0);
    await sleep(600);
    await oneClickRun();
    el.card.classList.remove('show');
    await sleep(700);
  }

  (async () => {
    await gate();
    for (;;) await cycle();
  })();
}

applyRelease();
setupNav();
setupReveal();
setupCopy();
setupDemo();
