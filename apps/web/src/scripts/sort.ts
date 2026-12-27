// Generic sort of a static table: <table data-sortable>, headers <th data-key data-type="num|text"><button class="sort">,
// rows <tr data-k-{key}="value">. Empty value = missing, always last.
// Grouped tables (class "xt", expandable rows): each <tbody class="xg"> carries the data-k-* and moves
// as a whole, so an open row keeps its details.
for (const table of Array.from(document.querySelectorAll<HTMLTableElement>('table[data-sortable]'))) {
  const tbody = table.tBodies[0];
  const head = table.tHead?.rows[0];
  if (!tbody || !head) continue;
  const grouped = table.classList.contains('xt');
  const rows: HTMLElement[] = grouped ? Array.from(table.tBodies) : Array.from(tbody.rows);
  const ths = Array.from(head.cells);
  const sortBy = (th: HTMLTableCellElement, dir: 1 | -1) => {
    const key = th.dataset['key']!;
    const num = th.dataset['type'] !== 'text';
    const val = (r: HTMLElement) => r.dataset[`k${key.charAt(0).toUpperCase()}${key.slice(1)}`] ?? '';
    rows.sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === '' && y === '') return 0;
      if (x === '') return 1;
      if (y === '') return -1;
      return dir * (num ? Number(x) - Number(y) : x.localeCompare(y, 'en'));
    });
    if (grouped) { const foot = table.tFoot; for (const g of rows) table.insertBefore(g, foot); } else tbody.append(...rows);
    for (const o of ths) o.removeAttribute('aria-sort');
    th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');
  };
  for (const th of ths) {
    const btn = th.querySelector('button.sort');
    if (!btn || !th.dataset['key']) continue;
    btn.addEventListener('click', () => {
      const cur = th.getAttribute('aria-sort');
      const first: 1 | -1 = th.dataset['first'] === 'asc' ? 1 : -1;
      sortBy(th, cur === null ? first : cur === 'ascending' ? -1 : 1);
    });
  }
}
