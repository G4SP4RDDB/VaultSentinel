// Text and links of the manually maintained registries. The stability source is named on the collateral pages only:
// elsewhere its name and its links become "external source" (scripts/check-names.mjs checks the built site).
import { neutralSourceText } from './methodology.ts';
import { safeUrl } from './links.ts';

const EXT = /pharos/i;
export const neutral = (t: string): string => neutralSourceText(t.replace(/https?:\/\/\S*pharos\S*/gi, '(external source)'));

export function sourceLink(x: { title: string; url: string; date: string }, named = false): { title: string; url: string | null; date: string } {
  const url = safeUrl(x.url);
  if (!named && (EXT.test(x.title) || (url && EXT.test(url)))) return { title: 'External source', url: null, date: x.date };
  return { title: x.title, url, date: x.date };
}
