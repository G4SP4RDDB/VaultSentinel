// Markets list: one item per pair. A pair with several markets unfolds; its figures are those of the markets that match the filters.
import type { Letter } from '@morphowatcher/core/types.ts';
import { letterText } from '../lib/grade.ts';
import { limitsText, searchWords, summarize, totalText, type PairMarket, type PairSummary } from '../lib/market.ts';
import { attrNum } from '../lib/positions.ts';
import { mountList, sortValue, type Item } from './list-core.ts';

const marketOf = (row: HTMLElement): PairMarket => ({
  letter: row.dataset['fLetter'] === letterText(null) ? null : row.dataset['fLetter'] as Letter,
  limit: Number(sortValue(row, 'limit')),
  borrowed: attrNum(sortValue(row, 'borrowed')),
  deposits: attrNum(sortValue(row, 'deposits')),
});

function single(body: HTMLTableSectionElement, row: HTMLElement): Item {
  return {
    match: (ok) => ok(row),
    show: (visible) => { body.hidden = !visible; },
    value: (key) => sortValue(row, key),
    place: () => body.parentElement?.append(body),
  };
}

function several(head: HTMLTableSectionElement, button: HTMLButtonElement, inner: HTMLTableSectionElement): Item {
  const rows = Array.from(inner.rows);
  const row = head.rows[0] as HTMLTableRowElement;
  const cell = (name: string) => head.querySelector(`[data-v="${name}"]`) as HTMLElement;
  let visible = true;
  let sum: PairSummary = summarize(rows.map(marketOf));

  const fill = (name: string, text: string | null) => {
    const el = cell(name);
    if (el.textContent === (text ?? 'n/a')) return;
    el.textContent = text ?? 'n/a';
    el.classList.toggle('nd', text === null);
  };
  const open = () => button.ariaExpanded === 'true';
  const render = () => { head.hidden = !visible; inner.hidden = !visible || !open(); };
  button.disabled = false;
  row.addEventListener('click', (e) => {
    // A click that ends a text selection is not a click on the row; the button has no other use.
    const sel = window.getSelection();
    if (!button.contains(e.target as Node) && sel && !sel.isCollapsed && row.contains(sel.anchorNode)) return;
    button.ariaExpanded = String(!open());
    render();
  });

  return {
    match(ok) {
      const kept = rows.filter((r) => { r.hidden = !ok(r); return !r.hidden; });
      if (kept.length === 0) return false;
      sum = summarize(kept.map(marketOf));
      const shown = new Set(sum.letters.map(letterText));
      for (const chip of Array.from(head.querySelectorAll<HTMLElement>('[data-letter]'))) chip.hidden = !shown.has(chip.dataset['letter'] ?? '');
      fill('limit', limitsText(sum.limits));
      fill('borrowed', totalText(sum.borrowed));
      fill('deposits', totalText(sum.deposits));
      return true;
    },
    show(v) { visible = v; render(); },
    // Rating: the best letter for "A first", the worst for "E first". Threshold: the lowest or the highest.
    value(key, ascending) {
      if (key === 'letter') {
        const known = rows.filter((r) => !r.hidden).map((r) => sortValue(r, key)).filter((x) => x !== '').map(Number);
        return known.length === 0 ? '' : String(ascending ? Math.min(...known) : Math.max(...known));
      }
      if (key === 'limit') return String(sum.limits[ascending ? 0 : 1]);
      if (key === 'borrowed' || key === 'deposits') return String(sum[key].usd ?? '');
      return sortValue(row, key);
    },
    place(key, compare) {
      // `rows` keeps the default order, so that equal markets stay sorted by deposits.
      inner.append(...[...rows].sort((a, b) => compare(sortValue(a, key), sortValue(b, key))));
      head.parentElement?.append(head, inner);
    },
  };
}

for (const root of Array.from(document.querySelectorAll<HTMLElement>('[data-list-root]'))) {
  mountList(root, (table) => Array.from(table.tBodies).flatMap((body) => {
    const row = body.rows[0];
    if (!row || body.classList.contains('in')) return [];
    const button = body.querySelector<HTMLButtonElement>('button[aria-controls]');
    const inner = button && document.getElementById(button.getAttribute('aria-controls') ?? '');
    return [button && inner instanceof HTMLTableSectionElement ? several(body, button, inner) : single(body, row)];
  }), { words: searchWords, resort: true });
}
