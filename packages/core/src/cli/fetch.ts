// pnpm run fetch  -> data/snapshot.json (+ data/history/prices/*.json)
// Env: MW_FRESH=1 (refetch everything but static metadata), MW_OFFLINE=1 (cache only), MW_NO_KYBER=1, MW_NO_PHAROS=1,
// PHAROS_API_KEY (optional; read from the environment or from .env at the repo root, sent only to api.pharos.watch).

import fs from 'node:fs';
import path from 'node:path';
import { HttpClient, HostBlockedError } from '../sources/http.js';
import { SNAPSHOT_PATH, DATA_DIR, PHAROS_API_HOST } from '../sources/config.js';
import { loadDotEnv } from '../sources/env.js';
import { buildSnapshot } from '../normalize/build-snapshot.js';

async function main() {
  loadDotEnv();
  const http = new HttpClient();
  console.log(`Pharos API key: ${http.hasSecretFor(PHAROS_API_HOST) ? 'present (sent to ' + PHAROS_API_HOST + ' only)' : 'absent (public access)'}`);
  const started = Date.now();
  try {
    const { snapshot, report } = await buildSnapshot({
      http,
      kyber: process.env.MW_NO_KYBER !== '1',
      pharos: process.env.MW_NO_PHAROS !== '1',
    });
    fs.mkdirSync(path.dirname(SNAPSHOT_PATH), { recursive: true });
    const tmp = `${SNAPSHOT_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 1) + '\n');
    fs.renameSync(tmp, SNAPSHOT_PATH);
    fs.writeFileSync(
      path.join(DATA_DIR, 'cache', 'fetch-report.json'),
      JSON.stringify({ at: snapshot.generatedAt, httpStats: http.stats, ...report }, null, 1),
    );
    const sums = report.allocationShareSums.map((s) => s.sum);
    console.log(
      `\nsnapshot written: ${path.relative(process.cwd(), SNAPSHOT_PATH)}  vaults=${snapshot.vaults.length} markets=${Object.keys(snapshot.markets).length} assets=${Object.keys(snapshot.assets).length} curators=${snapshot.curators.length}`,
    );
    for (const s of snapshot.sources) console.log(`  source ${s.id}: ${s.status}${s.note ? ` - ${s.note.slice(0, 300)}` : ''}`);
    console.log(`  allocation share sums: min=${Math.min(...sums).toFixed(4)} max=${Math.max(...sums).toFixed(4)}`);
    console.log(`  generatedAt ${snapshot.generatedAt}  dataAsOf ${snapshot.dataAsOf}  mode ${http.offline ? 'offline' : http.fresh ? 'fresh (MW_FRESH=1)' : 'cached'}`);
    const hosts = [...new Set([...Object.keys(http.stats.network), ...Object.keys(http.stats.cacheHits)])].sort();
    let net = 0;
    let hit = 0;
    for (const h of hosts) {
      const n = http.stats.network[h] ?? 0;
      const c = http.stats.cacheHits[h] ?? 0;
      net += n;
      hit += c;
      console.log(`  ${h}: ${n} from network, ${c} from cache${http.stats.errors[h] ? `, ${http.stats.errors[h]} error(s)` : ''}`);
    }
    console.log(`  total: ${net} from network, ${hit} from cache, in ${Math.round((Date.now() - started) / 1000)} s`);
  } catch (e) {
    if (e instanceof HostBlockedError) console.error(`\nFETCH STOPPED: ${e.message}. Not retrying; snapshot not written.`);
    else console.error('\nFETCH FAILED:', e);
    process.exitCode = 1;
  } finally {
    http.close();
  }
}

await main();
