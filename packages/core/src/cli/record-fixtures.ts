// Records real API responses for offline tests: runs the normal pipeline on a few vaults and
// stores every JSON response it used (from the live APIs, or from the disk cache filled by them).
// Trimming is done only by selecting rows (vault lists, Pharos rows, Pharos contracts),
// never by editing values.
//
// Usage: pnpm run record-fixtures [chainId:vault ...]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HttpClient } from '../sources/http.js';
import { CACHE_DIR, REPO_ROOT } from '../sources/config.js';
import { buildSnapshot } from '../normalize/build-snapshot.js';
import type { PharosContracts } from '../sources/pharos.js';
import { loadDotEnv } from '../sources/env.js';

export const FIXTURE_DIR = path.join(REPO_ROOT, 'packages/core/test/fixtures');
export interface RecordedResponse {
  url: string;
  method: string;
  body: string | null;
  status: number;
  data: unknown;
}
export interface FixtureFile {
  recordedAt: string;
  vaults: string[];
  responses: RecordedResponse[];
  pharosContracts: PharosContracts | null;
}

const DEFAULT_VAULTS = process.argv.slice(2);

async function main() {
  const wanted = new Set(DEFAULT_VAULTS.map((s) => s.toLowerCase()));
  if (wanted.size === 0) throw new Error('give vault selectors: chainId:address ...');
  loadDotEnv();
  const responses = new Map<string, RecordedResponse>();
  const http = new HttpClient(CACHE_DIR, {
    onResponse: (r) => responses.set(`${r.method} ${r.url} ${r.body ?? ''}`, { url: r.url, method: r.method, body: r.body ?? null, status: r.status, data: r.data }),
  });
  const now = new Date();
  const histDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-rec-hist-'));
  const { snapshot } = await buildSnapshot({
    http,
    now,
    historyDir: histDir, // do not touch data/history from the recorder
    volumeHistoryDir: path.join(histDir, 'volumes'),
    writeHistory: true,
    selectVaults: (v1, v2) => ({
      v1: v1.filter((v) => wanted.has(`${v.chain_id}:${v.vault_address}`.toLowerCase())),
      v2: v2.filter((v) => wanted.has(`${v.chain_id}:${v.vault_address}`.toLowerCase())),
    }),
  });
  http.close();

  const assetKeys = new Set(Object.keys(snapshot.assets));
  const vaultAddrs = new Set([...wanted].map((w) => w.split(':')[1]));
  // Select rows (never edit values).
  for (const r of responses.values()) {
    const d = r.data as { data?: unknown[]; rows?: unknown[]; grades?: unknown[] } | null;
    if (!d) continue;
    if (/\/v0\/vaults-v[12]\?/.test(r.url) && Array.isArray(d.data))
      d.data = d.data.filter((x) => vaultAddrs.has(String((x as { vault_address: string }).vault_address).toLowerCase()));
  }
  // CoinGecko coin list: keep the coins listing one of the snapshot's assets on a tracked platform.
  for (const r of responses.values()) {
    if (!r.url.includes('/coins/list') || !Array.isArray(r.data)) continue;
    r.data = (r.data as { platforms?: Record<string, string | null> | null }[]).filter((c) =>
      Object.entries(c.platforms ?? {}).some(([pf, a]) => a && ((pf === 'ethereum' && assetKeys.has(`1:${a.toLowerCase()}`)) || (pf === 'base' && assetKeys.has(`8453:${a.toLowerCase()}`)))),
    );
  }
  // Pharos: keep rows of the stablecoins matched by the snapshot.
  let pharosContracts: PharosContracts | null = null;
  try {
    const full = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, 'pharos-contracts.json'), 'utf8')) as PharosContracts;
    const byKey = Object.fromEntries(Object.entries(full.byKey).filter(([k]) => assetKeys.has(k)));
    pharosContracts = { ...full, byKey };
  } catch {
    /* pharos not cached */
  }
  const ids = new Set(Object.values(pharosContracts?.byKey ?? {}));
  for (const r of responses.values()) {
    const d = r.data as { rows?: { id?: string; stablecoinId?: string }[]; grades?: { id: string }[] } | null;
    if (!d) continue;
    if (r.url.includes('pharos.watch/datasets/') && Array.isArray(d.rows)) d.rows = d.rows.filter((x) => ids.has(x.stablecoinId ?? x.id ?? ''));
    if (r.url.includes('/api/safety-grades') && Array.isArray(d.grades)) d.grades = d.grades.filter((x) => ids.has(x.id));
    // Report cards (~10 MB): keep the sections we read (asOfSec, methodology) and the cards of the
    // snapshot's stablecoins, whole and unedited; other top-level sections are dropped.
    const rc = r.data as { cards?: { id: string }[]; asOfSec?: unknown; methodology?: unknown } | null;
    if (r.url.includes('/api/report-cards/') && rc && Array.isArray(rc.cards))
      r.data = { asOfSec: rc.asOfSec, methodology: rc.methodology, cards: rc.cards.filter((x) => ids.has(x.id)) };
  }
  const out: FixtureFile = { recordedAt: now.toISOString(), vaults: [...wanted], responses: [...responses.values()], pharosContracts };
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  const file = path.join(FIXTURE_DIR, 'pipeline.json');
  fs.writeFileSync(file, JSON.stringify(out) + '\n');
  fs.rmSync(histDir, { recursive: true, force: true });
  console.log(
    `recorded ${out.responses.length} responses (${(fs.statSync(file).size / 1024).toFixed(0)} KiB) for ${snapshot.vaults.length} vaults, ${Object.keys(snapshot.markets).length} markets -> ${path.relative(process.cwd(), file)}`,
  );
  console.log(`http: ${JSON.stringify(http.stats)}`);
}

await main();
