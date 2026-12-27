// Post-build check: the name of the stability grade source may appear on the Collateral page and on
// the page of each collateral only (Revision 3, R7; Revision 4, R10). Anywhere else in the published site
// (text, attributes, links, anchors, scripts, other pages) the build fails, with the places found,
// so they can be fixed at the source (core, data or site).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Optional argument: another build directory (checks of a scratch build).
const dist = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const FORBIDDEN = /pharos/i;
/** Files (relative to dist, with "/") where the name is allowed. */
const ALLOWED_PAGES = [/^collateral\/index\.html$/, /^collateral\/\d+\/0x[0-9a-f]{40}\/index\.html$/];
const allowed = (rel) => ALLOWED_PAGES.some((re) => re.test(rel));
let allowedFiles = 0;
const hits = new Map();
let allowedHits = 0;
function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!/\.(html|js|css|json|xml|txt|svg|webmanifest)$/.test(f)) continue;
    const text = readFileSync(p, 'utf8');
    const rel = path.relative(dist, p).split(path.sep).join('/');
    if (allowed(rel)) { allowedFiles++; allowedHits += (text.match(new RegExp(FORBIDDEN.source, 'gi')) ?? []).length; continue; }
    const re = new RegExp(FORBIDDEN.source, 'gi');
    let m;
    while ((m = re.exec(text))) {
      const ctx = text.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, ' ');
      const key = ctx.replace(/[A-Za-z0-9_-]*\/?index\.html/, '');
      const e = hits.get(key) ?? { n: 0, file: path.relative(dist, p) };
      e.n++;
      hits.set(key, e);
    }
  }
}
walk(dist);
if (hits.size > 0) {
  const total = [...hits.values()].reduce((t, e) => t + e.n, 0);
  console.error(`\n✘ Forbidden name found ${total} times in the built site (${hits.size} distinct contexts). Examples:`);
  for (const [ctx, e] of [...hits.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 25)) console.error(`  ${String(e.n).padStart(4)} × ${e.file} : …${ctx}…`);
  process.exit(1);
}
console.log(`✓ Forbidden name absent from the built site outside collateral/ and collateral/{chain}/{address}/ (${allowedHits} allowed occurrences in ${allowedFiles} pages).`);
