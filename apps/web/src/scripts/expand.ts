// Expandable rows (R11). Markup, rendered on the server and readable without JavaScript:
//   <table class="xt" id=…>
//     <tbody class="xg">                 one group per collateral (sorting moves the whole group)
//       <tr class="xs">…<button class="xbtn" aria-expanded aria-controls={detail id} hidden>…</button>…</tr>
//       <tr class="xd" id=…>…every market…</tr>
//     </tbody>
// Without JavaScript the details stay visible and the buttons hidden. With it, every group starts
// closed; the chevron button (keyboard) or a click on the summary row (mouse, touch) opens or closes
// it; links and controls inside the row keep their own action. Several groups can stay open.
const set = (g: HTMLElement, open: boolean) => {
  const btn = g.querySelector<HTMLButtonElement>('button.xbtn');
  const det = g.querySelector<HTMLElement>('tr.xd');
  if (!btn || !det) return;
  btn.setAttribute('aria-expanded', String(open));
  det.hidden = !open;
  g.classList.toggle('open', open);
};
const groups = (t: Element) => Array.from(t.querySelectorAll<HTMLElement>('tbody.xg')).filter((g) => g.querySelector('tr.xd'));

for (const t of Array.from(document.querySelectorAll<HTMLTableElement>('table.xt'))) {
  for (const g of groups(t)) { g.querySelector<HTMLButtonElement>('button.xbtn')!.hidden = false; set(g, false); }
  t.classList.add('xt-js');
  t.addEventListener('click', (e) => {
    const el = e.target as Element | null;
    if (!el) return;
    const btn = el.closest('button.xbtn');
    const row = el.closest('tr.xs');
    const g = el.closest<HTMLElement>('tbody.xg');
    if (!g || !g.querySelector('tr.xd') || !t.contains(g)) return;
    if (!btn) {
      if (!row) return;
      if (el.closest('a, button, input, select, textarea, summary, label, details')) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim() !== '' && row.contains(sel.anchorNode)) return;
    }
    set(g, !g.classList.contains('open'));
  });
}
for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-xt-all]'))) {
  const t = document.getElementById(b.dataset['xtTarget'] ?? '');
  if (!t) continue;
  b.hidden = false;
  b.addEventListener('click', () => {
    const open = b.dataset['xtAll'] === 'open';
    // Filtered-out groups stay as they are.
    for (const g of groups(t)) if (!g.hidden) set(g, open);
  });
}
// A link to an anchor inside a closed group (alerts link to their market) opens it first.
const reveal = () => {
  const id = decodeURIComponent(location.hash.slice(1));
  const el = id ? document.getElementById(id) : null;
  const g = el?.closest<HTMLElement>('table.xt tbody.xg');
  if (el && g && !g.classList.contains('open')) { set(g, true); el.scrollIntoView(); }
};
window.addEventListener('hashchange', reveal);
reveal();
