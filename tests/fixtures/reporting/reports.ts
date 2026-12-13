const reports = [
  { name: 'Inbox volume', queue: 'Support', daysAgo: 2 },
  { name: 'Fulfillment summary', queue: 'Operations', daysAgo: 5 },
  { name: 'Escalation trends', queue: 'Support', daysAgo: 18 },
];

const form = document.querySelector<HTMLFormElement>('#report-filters');
const summary = document.querySelector('#summary');
const rows = document.querySelector('#report-rows');

if (!form || !summary || !rows) throw new Error('The report fixture is incomplete.');

function renderReport(filters: HTMLFormElement, output: Element, table: Element) {
  const values = new FormData(filters);
  const days = Number(values.get('date-range'));
  const queue = values.get('queue');
  const search = String(values.get('search') ?? '').trim().toLowerCase();
  const matches = reports.filter((report) => report.daysAgo <= days
    && (queue === 'all' || report.queue.toLowerCase() === queue)
    && (!search || report.name.toLowerCase().includes(search)));

  table.replaceChildren(...matches.map((report) => {
    const row = document.createElement('tr');

    for (const value of [report.name, report.queue]) {
      const cell = row.insertCell();
      cell.textContent = value;
    }

    return row;
  }));

  output.textContent = matches.length === 1 ? '1 matching report' : `${matches.length} matching reports`;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  renderReport(form, summary, rows);
});

renderReport(form, summary, rows);

const preview = document.querySelector<HTMLButtonElement>('#preview-report');
if (!preview) throw new Error('The report preview control is missing.');
preview.addEventListener('click', () => {
  history.pushState(null, '', '/reports-preview.html');
});

// Replay test modes. Tests set the mode in session storage so it survives same-tab navigation.
const apply = document.querySelector<HTMLButtonElement>('#apply-filters');
if (!apply) throw new Error('The apply control is missing.');
form.addEventListener('submit', () => {
  document.body.dataset.applyCount = String(Number(document.body.dataset.applyCount ?? 0) + 1);
});
const [mode, delay] = (sessionStorage.getItem('clicksaver-fixture-mode') ?? '').split(':');
if (mode === 'delayed') {
  apply.remove();
  setTimeout(() => form.append(apply), Number(delay) || 1_500);
} else if (mode === 'missing') {
  apply.remove();
} else if (mode === 'disabled') {
  apply.disabled = true;
} else if (mode === 'renamed') {
  // A redesign renamed the control, so the saved step no longer finds it.
  apply.id = 'run-report';
  apply.textContent = 'Run report';
} else if (mode === 'duplicate') {
  const copy = apply.cloneNode(true);
  form.append(copy);
}

document.querySelector('#send-report')?.addEventListener('click', () => {
  document.body.dataset.sendCount = String(Number(document.body.dataset.sendCount ?? 0) + 1);
});
