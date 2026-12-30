// Filters, sorting and "show all" of a table: <table data-list>, inside a [data-list-root].
// Table rows: data-q (search text), data-f-{name} (exact filter), data-k-{key} (sort value, empty = missing, always last).
// Filters and sorting live in the URL. Without JavaScript the whole table is readable, in its default order.

/** What the list filters, sorts and counts: a row (list.ts) or a pair and its markets (pairs.ts). */
export interface Item {
  /** Whether it has a row accepted by the filters. */
  match(ok: (row: HTMLElement) => boolean): boolean;
  show(visible: boolean): void;
  value(key: string, ascending: boolean): string;
  /** Moves it to the end of the table. */
  place(key: string, compare: (x: string, y: string) => number): void;
}
interface Options {
  /** Search words of a query. */
  words?: (query: string) => string[];
  /** The sort values depend on the filters: sort again after each of them. */
  resort?: boolean;
}

export const sortValue = (row: HTMLElement, key: string): string => row.getAttribute(`data-k-${key}`) ?? '';
const spaced = (query: string) => query.toLowerCase().trim().split(/\s+/);

export function mountList(root: HTMLElement, itemsOf: (table: HTMLTableElement) => Item[], { words = spaced, resort = false }: Options = {}): void {
  const table = root.querySelector<HTMLTableElement>('table[data-list]');
  if (!table) return;
  const form = root.querySelector<HTMLFormElement>('form');
  const none = root.querySelector<HTMLElement>('.none');
  const all = root.querySelector<HTMLButtonElement>('.show-all');
  const clear = root.querySelector<HTMLButtonElement>('button[type="reset"]');
  const items = itemsOf(table);
  const limit = Number(table.dataset['list']) || Infinity;
  const DEFAULT = table.dataset['sort'] ?? '';
  const ths = Array.from(table.tHead?.rows[0]?.cells ?? []).filter((th) => th.dataset['key']);
  const fields = form ? Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]')) : [];
  const sortField = fields.find((f) => f.name === 'sort') ?? null;
  const filters = fields.filter((f) => f !== sortField);
  let sort = DEFAULT;
  let expanded = false;

  const order = () => {
    const [key = '', dir] = sort.split(':');
    const text = ths.find((t) => t.dataset['key'] === key)?.dataset['type'] === 'text';
    const s = dir === 'asc' ? 1 : -1;
    const compare = (x: string, y: string) => {
      if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1;
      return s * (text ? x.localeCompare(y, 'en') : Number(x) - Number(y));
    };
    items.sort((a, b) => compare(a.value(key, s === 1), b.value(key, s === 1)));
    for (const x of items) x.place(key, compare);
    for (const th of ths) {
      if (th.dataset['key'] === key) th.setAttribute('aria-sort', s === 1 ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
    }
    if (sortField) sortField.value = sort;
  };
  const apply = () => {
    const active = filters.filter((f) => f.value.trim() !== '');
    const ok = (r: HTMLElement) => active.every((f) => f.name === 'q'
      ? words(f.value).every((t) => (r.dataset['q'] ?? '').includes(t))
      : r.getAttribute(`data-f-${f.name}`) === f.value);
    const matching = new Set(items.filter((x) => x.match(ok)));
    if (resort) order();
    let n = 0;
    for (const x of items) {
      if (matching.has(x)) n++;
      x.show(matching.has(x) && (expanded || n <= limit));
    }
    if (none) none.hidden = n > 0;
    if (all) { all.hidden = expanded || n <= limit; all.textContent = `Show all ${n} ${all.dataset['what']}`; }
    if (clear) clear.style.visibility = active.length > 0 ? 'visible' : 'hidden';
    if (!form) return;
    const out = new URLSearchParams();
    for (const f of active) out.set(f.name, f.value.trim());
    if (sort !== DEFAULT) out.set('sort', sort);
    const qs = out.toString();
    history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
  };

  if (form) {
    const url = new URLSearchParams(location.search);
    for (const f of filters) { const v = url.get(f.name); if (v) f.value = v; if (f instanceof HTMLSelectElement && f.selectedIndex < 0) f.value = ''; }
    const s = url.get('sort') ?? '';
    if (/^[a-z]+:(asc|desc)$/.test(s) && ths.some((t) => t.dataset['key'] === s.split(':')[0])) sort = s;
    form.hidden = false;
    form.addEventListener('input', (e) => { if (e.target === sortField && sortField) { sort = sortField.value; order(); } apply(); });
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('reset', () => setTimeout(() => { order(); apply(); }, 0));
  }
  for (const th of ths) {
    th.querySelector('button')?.addEventListener('click', () => {
      const [key, dir] = sort.split(':');
      sort = `${th.dataset['key']}:${key === th.dataset['key'] ? (dir === 'asc' ? 'desc' : 'asc') : th.dataset['first'] ?? 'desc'}`;
      order();
      apply();
    });
  }
  all?.addEventListener('click', () => { expanded = true; apply(); });
  if (sort !== DEFAULT) order();
  apply();
}
