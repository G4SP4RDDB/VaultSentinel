// List with one item per table row.
import { mountList, sortValue } from './list-core.ts';

for (const root of Array.from(document.querySelectorAll<HTMLElement>('[data-list-root]'))) {
  mountList(root, (table) => {
    const body = table.tBodies[0];
    return Array.from(body?.rows ?? []).map((row) => ({
      match: (ok) => ok(row),
      show: (visible) => { row.hidden = !visible; },
      value: (key) => sortValue(row, key),
      place: () => body?.append(row),
    }));
  });
}
