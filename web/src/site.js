import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './style.css';
import billing from './billing.json';
import release from './release.json';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  if (!nav) return;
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

/* The buy button appears only when a checkout exists. Until then every Pro feature is open. */
function setupPro() {
  const plan = document.querySelector('[data-pro]');
  if (!plan || !billing.checkoutUrl || !billing.organizationId) return;
  plan.querySelector('[data-pro-tag]').textContent = 'Lifetime';
  plan.querySelector('[data-pro-note]').textContent = 'Pay once. No subscription.';
  const button = plan.querySelector('[data-pro-button]');
  button.textContent = `Buy Pro for ${billing.price}`;
  button.href = billing.checkoutUrl;
}

applyRelease();
setupPro();
setupNav();
setupReveal();
setupCopy();
