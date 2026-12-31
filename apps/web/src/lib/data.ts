// Reads the data at build time. No fallback data: a missing or unreadable file fails
// the build with an explicit message.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  AssetData, CuratorData, CuratorFacts, ExitEntry, Incident, Key, MarketData, MarketRating, ScoreOutput, Snapshot, Suspension, VaultData, VaultScore,
} from '@morphowatcher/core/types.ts';
import { config } from '@morphowatcher/core/config.ts';
import { activeSuspensions } from '@morphowatcher/core/scoring/context.ts';
import { invariantErrors } from '@morphowatcher/core/scoring/invariant.ts';
import { slug } from './links.ts';

export class DataError extends Error {
  override name = 'DataError';
}

/** Data folder: MW_DATA_DIR, otherwise <repo root>/data (the build runs in apps/web). */
export function dataDir(): string {
  const env = process.env['MW_DATA_DIR'];
  return path.resolve(env && env.trim() !== '' ? env : path.resolve(process.cwd(), '../../data'));
}

function readJson<T>(file: string, hint: string): T {
  const p = path.join(dataDir(), file);
  if (!existsSync(p)) {
    throw new DataError(`[MorphoWatcher] Data file not found: ${p}\n  ${hint}\n  (folder read: ${dataDir()}; override it with MW_DATA_DIR)`);
  }
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as T;
  } catch (e) {
    throw new DataError(`[MorphoWatcher] Unreadable JSON: ${p} (${(e as Error).message})`);
  }
}

function must(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new DataError(`[MorphoWatcher] Invalid data: ${msg}`);
}

export interface Data {
  snapshot: Snapshot;
  scores: ScoreOutput;
  incidents: Incident[];
  /** Hand-kept registry of suspended withdrawals (data/suspensions.json). */
  suspensions: Suspension[];
  /** Hand-kept registry of redemptions and bridges (data/exits.json), by id. */
  exits: Map<string, ExitEntry>;
  /** Active ("suspended") registry entry for a collateral key. */
  suspensionOf(key: Key | null): Suspension | null;
  vaults: { data: VaultData; score: VaultScore }[];
  vaultByKey: Map<Key, { data: VaultData; score: VaultScore }>;
  curators: { data: CuratorData; facts: CuratorFacts | null; slug: string }[];
  curatorById: Map<string, { data: CuratorData; facts: CuratorFacts | null; slug: string }>;
  asset(key: Key | null): AssetData | null;
  market(key: Key | null): MarketData | null;
  /** Evaluation of a market (null: no collateral, or missing from the data). */
  rating(key: Key | null): MarketRating | null;
}

let cache: Data | null = null;

export function loadData(): Data {
  if (cache) return cache;
  const snapshot = readJson<Snapshot>('snapshot.json', 'Run "pnpm run fetch" (not "pnpm fetch", a built-in pnpm command that does nothing here).');
  const scores = readJson<ScoreOutput>('scores.json', 'Run "pnpm score" after "pnpm run fetch".');
  const incidents = readJson<Incident[]>('incidents.json', 'The incident registry data/incidents.json is required (even empty: []).');

  must(typeof snapshot.generatedAt === 'string' && Number.isFinite(Date.parse(snapshot.generatedAt)), 'snapshot.generatedAt missing or unreadable');
  must(typeof snapshot.dataAsOf === 'string' && Number.isFinite(Date.parse(snapshot.dataAsOf)), 'snapshot.dataAsOf missing or unreadable: run "pnpm run fetch" again');
  must(Array.isArray(snapshot.vaults) && Array.isArray(snapshot.curators) && Array.isArray(snapshot.sources), 'snapshot: vaults, curators or sources missing');
  must(snapshot.assets && typeof snapshot.assets === 'object' && snapshot.markets && typeof snapshot.markets === 'object', 'snapshot: assets or markets missing');
  must(Array.isArray(scores.vaults) && Array.isArray(scores.curators) && scores.markets && typeof scores.markets === 'object', 'scores: vaults, curators or markets missing: run "pnpm score" again');
  must(Array.isArray(incidents), 'incidents.json must be an array');
  const suspensions = readJson<Suspension[]>('suspensions.json', 'The suspension registry data/suspensions.json is required (even empty: []).');
  must(Array.isArray(suspensions), 'suspensions.json must be an array');
  for (const e of suspensions) {
    must(e && typeof e.id === 'string' && (e.status === 'suspended' || e.status === 'lifted') && Array.isArray(e.assets) && Array.isArray(e.sources)
      && typeof e.since === 'string' && typeof e.checkedAt === 'string' && typeof e.summary === 'string', `suspensions.json: invalid entry ${JSON.stringify(e).slice(0, 120)}`);
    for (const a of e.assets) must(Number.isInteger(a.chainId) && typeof a.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a.address), `suspensions.json ${e.id}: invalid asset ${JSON.stringify(a).slice(0, 120)}`);
  }
  const exitList = readJson<ExitEntry[]>('exits.json', 'The registry of redemptions and bridges data/exits.json is required (even empty: []).');
  must(Array.isArray(exitList), 'exits.json must be an array');
  for (const e of exitList) must(e && typeof e.id === 'string' && (e.kind === 'bridge' || e.kind === 'redemption') && Array.isArray(e.sources) && e.sources.length > 0, `exits.json: invalid entry ${JSON.stringify(e).slice(0, 120)}`);
  const exits = new Map(exitList.map((e) => [e.id, e] as const));
  const suspendedBy = activeSuspensions(suspensions);
  must(scores.generatedAt === snapshot.generatedAt,
    `scores.json (${scores.generatedAt}) does not match snapshot.json (${snapshot.generatedAt}): run "pnpm score" again`);

  const dataByKey = new Map(snapshot.vaults.map((v) => [v.key, v] as const));
  must(dataByKey.size === snapshot.vaults.length, `snapshot: ${snapshot.vaults.length - dataByKey.size} duplicate vault key(s)`);
  must(new Set(scores.vaults.map((v) => v.key)).size === scores.vaults.length, 'scores: duplicate vault keys');
  const vaults: Data['vaults'] = [];
  for (const score of scores.vaults) {
    const data = dataByKey.get(score.key);
    must(data, `scored vault missing from the snapshot: ${score.key}`);
    vaults.push({ data, score });
  }
  must(vaults.length > 0, 'no scored vault');

  must(scores.configVersion === config.version,
    `scores.json was computed with config ${scores.configVersion}, the site is built with config ${config.version}: run "pnpm score" again`);
  for (const m of Object.values(snapshot.markets)) {
    if (m.collateral !== null) must(scores.markets[m.key]?.letter !== undefined && scores.markets[m.key]?.components, `scores.json has no letter for market ${m.key}: run "pnpm score" again`);
  }
  // Every letter, axis and share on the site must follow from the published market checks.
  const errs = invariantErrors(config, scores);
  must(errs.length === 0, `scores.json is inconsistent (${errs.length} error(s)): ${errs.slice(0, 3).join('; ')}`);
  // The registry shown and the scores must come from the same run.
  for (const m of Object.values(snapshot.markets)) {
    const r = scores.markets[m.key];
    if (m.collateral && suspendedBy.has(m.collateral.toLowerCase())) must(r?.checks.asset.quality === 'low', `market ${m.key}: its collateral is in suspensions.json but the scores ignore it: run "pnpm score" again`);
  }

  for (const [k, r] of Object.entries(scores.markets)) {
    for (const id of [r.components.collateral.conversion?.id, r.components.badDebt.history?.id]) must(!id || exits.get(id)?.into, `market ${k}: its conversion ${id} does not match exits.json: run "pnpm score" again`);
    const x = r.components.badDebt.exit;
    if (!x || x.id === null) continue;
    const e = exits.get(x.id);
    must(e && e.kind === x.kind && e.delayDays === x.delayDays && e.access === x.access, `market ${k}: its exit ${x.id} does not match exits.json: run "pnpm score" again`);
  }

  const facts = new Map(scores.curators.map((c) => [c.id, c] as const));
  const used = new Set<string>();
  const curators: Data['curators'] = [];
  const seen = new Set<string>();
  const ids = [...snapshot.curators.map((c) => c.id), ...snapshot.vaults.map((v) => v.curatorId)];
  const byId = new Map(snapshot.curators.map((c) => [c.id, c] as const));
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    // Curator referenced by a vault but missing from the list: shown as is, without inventing values.
    const data: CuratorData = byId.get(id) ?? { id, name: id, verified: false, known: false, vaults: snapshot.vaults.filter((v) => v.curatorId === id).map((v) => v.key), aumUsd: Number.NaN, oldestVaultAt: null };
    let s = slug(id);
    for (let i = 2; used.has(s); i++) s = `${slug(id)}-${i}`;
    used.add(s);
    curators.push({ data, facts: facts.get(id) ?? null, slug: s });
  }

  cache = {
    snapshot, scores, incidents, vaults, suspensions, exits,
    suspensionOf: (k) => (k ? suspendedBy.get(k.toLowerCase()) ?? null : null),
    vaultByKey: new Map(vaults.map((v) => [v.data.key, v] as const)),
    curators,
    curatorById: new Map(curators.map((c) => [c.data.id, c] as const)),
    asset: (k) => (k ? snapshot.assets[k] ?? null : null),
    market: (k) => (k ? snapshot.markets[k] ?? null : null),
    rating: (k) => (k ? scores.markets[k] ?? null : null),
  };
  return cache;
}
