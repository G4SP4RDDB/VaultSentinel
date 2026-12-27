// Whole row clickable: the only real link is still the one marked a.row-link (keyboard, screen readers).
// Clicks on another link or control, and clicks that end a text selection, are ignored.
export function rowClick(tbody: Element | null): void {
  const follow = (e: MouseEvent) => {
    const t = e.target as Element | null;
    if (!t || t.closest('a, button, input, select, textarea, summary, label, details')) return;
    const tr = t.closest('tr.row-click');
    const link = tr?.querySelector<HTMLAnchorElement>('a.row-link');
    if (!tr || !link) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim() !== '' && tr.contains(sel.anchorNode)) return;
    if (e.button === 1 || e.ctrlKey || e.metaKey || e.shiftKey) window.open(link.href, '_blank', 'noopener');
    else if (e.button === 0) window.location.assign(link.href);
  };
  tbody?.addEventListener('click', (e) => follow(e as MouseEvent));
  tbody?.addEventListener('auxclick', (e) => { if ((e as MouseEvent).button === 1) follow(e as MouseEvent); });
}
