// Positions page: rated vaults and markets in which the connected wallet has deposits. The rows come ready-made from <template>s.
import { attrNum, byUsd, deposit, fetchPortfolio, fmtDeposit, unratedText, type Portfolio, type Position } from '../lib/positions.ts';
import { disconnect, onAddress } from './wallet.ts';

const SKELETON_ROWS = 3;
const el = (id: string) => document.getElementById(id) as HTMLElement;
const status = el('pos-status'), reload = el('pos-reload'), leave = el('pos-disconnect');

/** One section: its heading, its table, and the template row of each key. */
function group(id: string) {
  const section = el(id);
  const panel = section.querySelector('.panel') as HTMLElement;
  const source = (section.querySelector('template') as HTMLTemplateElement).content.querySelector('table') as HTMLTableElement;
  const rowOf = new Map(Array.from(source.tBodies[0]?.rows ?? []).map((r) => [r.dataset['key'] ?? '', r] as const));
  const show = (rows: HTMLElement[], busy = false) => {
    const table = source.cloneNode() as HTMLTableElement;
    const body = document.createElement('tbody');
    body.append(...rows);
    if (source.tHead) table.append(source.tHead.cloneNode(true));
    table.append(body);
    panel.replaceChildren(table);
    section.hidden = rows.length === 0;
    section.setAttribute('aria-busy', String(busy));
  };
  return { rowOf, show };
}
const vaults = group('pos-vaults'), markets = group('pos-markets');

let address: string | null = null;
let request: AbortController | null = null;

/** `quiet`: only announced to screen readers, the screen already shows it. */
function say(text: string, o: { quiet?: boolean; error?: boolean } = {}) {
  status.textContent = text;
  status.classList.toggle('sr', o.quiet ?? false);
  reload.hidden = !o.error;
}

function clear() {
  vaults.show([]);
  markets.show([]);
}

function skeleton(): HTMLElement[] {
  const [first] = vaults.rowOf.values();
  if (!first) return [];
  return Array.from({ length: SKELETON_ROWS }, () => {
    const tr = first.cloneNode(true) as HTMLTableRowElement;
    tr.ariaHidden = 'true';
    for (const td of Array.from(tr.cells)) {
      const bar = document.createElement('span');
      bar.className = 'sk';
      td.replaceChildren(bar);
    }
    return tr;
  });
}

/** Rows of the rated positions, largest first. */
function rowsOf(positions: Position[], rowOf: Map<string, HTMLTableRowElement>): HTMLElement[] {
  return positions.flatMap((p) => {
    const row = rowOf.get(p.key);
    return row ? [{ row, ...deposit(p.assets, attrNum(row.dataset['decimals']), attrNum(row.dataset['price'])) }] : [];
  }).sort(byUsd).map((h) => {
    const tr = h.row.cloneNode(true) as HTMLTableRowElement;
    const text = fmtDeposit(h, tr.dataset['symbol'] ?? '');
    const cell = tr.querySelector('.go');
    // Otherwise the cell keeps its "n/a".
    if (cell && text !== null) cell.textContent = text;
    return tr;
  });
}

function render(p: Portfolio) {
  const v = rowsOf(p.vaults, vaults.rowOf), m = rowsOf(p.markets, markets.rowOf);
  vaults.show(v);
  markets.show(m);
  const unrated = p.vaults.length - v.length + p.unratedMarkets;
  if (unrated > 0) say(unratedText(unrated));
  else if (v.length + m.length === 0) say('This wallet has no deposits in Morpho vaults or markets.');
  else say('Positions loaded', { quiet: true });
}

async function load() {
  request?.abort();
  request = null;
  leave.hidden = address === null;
  if (address === null) {
    clear();
    say('Connect a wallet to see its deposits in Morpho vaults and markets, with their ratings.');
    return;
  }
  const mine = new AbortController();
  request = mine;
  vaults.show(skeleton(), true);
  markets.show([]);
  say('Loading positions', { quiet: true });
  try {
    const p = await fetchPortfolio(address, (k) => markets.rowOf.has(k), mine.signal);
    if (request === mine) render(p);
  } catch {
    if (request !== mine) return;
    clear();
    say('The positions could not be loaded.', { error: true });
  }
}

reload.addEventListener('click', () => void load());
leave.addEventListener('click', disconnect);
onAddress((a) => { address = a; void load(); });
