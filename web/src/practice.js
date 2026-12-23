import './site.js';

const find = (selector) => document.querySelector(selector);
const page = location.pathname.replace(/^\/practice\/|\/$/g, '');

/* The round count stays in this tab. It only guides the person; ClickSaver counts for itself. */
const key = `rounds-${page}`;
const finished = () => Number(sessionStorage.getItem(key) ?? 0);
function showRounds() {
  const label = find('[data-round-label]');
  if (!label) return;
  const done = finished();
  label.textContent = done >= 3 ? 'Three rounds done. Look for the card, bottom right.' : `Round ${done + 1} of 3`;
  document.querySelectorAll('.rounds i').forEach((dot, index) => dot.classList.toggle('on', index < done));
}
function finishRound() {
  sessionStorage.setItem(key, String(finished() + 1));
  showRounds();
}
showRounds();

function fill(body, rows) {
  body.replaceChildren(...rows.map((cells) => {
    const row = document.createElement('tr');
    for (const cell of cells) row.insertCell().append(cell);
    return row;
  }));
}

if (page === 'reports') {
  const reports = [['Inbox volume', 'Support', 2], ['Refund reasons', 'Billing', 4], ['New leads', 'Sales', 6], ['Escalations', 'Support', 18], ['Late payments', 'Billing', 41]];
  const show = () => {
    const days = find('#date-range').value;
    const queue = find('#queue').value;
    const rows = reports.filter(([, name, age]) => (days === 'all' || age <= Number(days)) && (queue === 'all' || name === queue));
    fill(find('#report-rows'), rows.map((row) => row.map(String)));
    find('#summary').textContent = `${rows.length} ${rows.length === 1 ? 'report' : 'reports'}`;
  };
  show();
  find('#report-filters').addEventListener('submit', (event) => {
    event.preventDefault();
    show();
    finishRound();
  });
}

if (page === 'orders') {
  const checked = [];
  let current = '';
  find('#look-up').addEventListener('click', () => {
    current = find('#order-number').value.trim();
    find('#order-result').textContent = current ? `Order ${current}: paid, waiting to be packed.` : 'Type an order number first.';
    find('#mark-checked').disabled = !current;
  });
  find('#mark-checked').addEventListener('click', () => {
    checked.push(current);
    find('#checked').textContent = checked.join(', ');
    find('#order-result').textContent = `Order ${current} checked.`;
    find('#order-number').value = '';
    find('#mark-checked').disabled = true;
    finishRound();
  });
}

if (page === 'invoices') {
  const names = ['Northwind', 'Fabrikam', 'Contoso', 'Tailspin', 'Wingtip', 'Litware'];
  const invoices = Array.from({ length: 18 }, (_, index) => ({ id: `INV-${201 + index}`, customer: names[index % 6], status: index % 3 === 2 ? 'Paid' : 'Unpaid' }));
  const exported = [];
  let current = 0;
  const show = () => {
    const status = find('#status').value;
    const rows = invoices.slice(current * 6, current * 6 + 6).filter((item) => status === 'All' || item.status === status);
    fill(find('#invoice-rows'), rows.map((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-light btn-sm';
      button.textContent = 'Export';
      button.addEventListener('click', () => {
        exported.push(item.id);
        find('#exported').textContent = `Exported: ${exported.join(', ')}`;
      });
      return [item.id, item.customer, item.status, button];
    }));
    find('#next-page').hidden = current === 2;
  };
  show();
  find('#status').addEventListener('change', show);
  find('#next-page').addEventListener('click', () => {
    current += 1;
    show();
    if (current === 1) finishRound();
  });
}
