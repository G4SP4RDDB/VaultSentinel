// Reads the data at build time. No fallback data: a missing or unreadable file fails
// the build with an explicit message.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  AssetData, CuratorData, CuratorScore, Incident, Key, MarketData, ScoreOutput, Snapshot, VaultData, VaultScore,
} from '@morphowatcher/core/types.ts';
import { config } from '@morphowatcher/core/config.ts';
import type { Suspension } from '@morphowatcher/core/scoring/context.ts';
import { positionInputsFrom, scorePosition } from '@morphowatcher/core/scoring/position.ts';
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
  /** Withdrawal suspension registry (data/suspensions.json, R9); null if the file is absent, as in the scoring. */
  suspensions: Suspension[] | null;
  /** Active ("suspended") registry entry for a collateral key. */
  suspensionOf(key: Key | null): Suspension | null;
  vaults: { data: VaultData; score: VaultScore }[];
  vaultByKey: Map<Key, { data: VaultData; score: VaultScore }>;
  curators: { data: CuratorData; score: CuratorScore | null; slug: string }[];
  curatorById: Map<string, { data: CuratorData; score: CuratorScore | null; slug: string }>;
  asset(key: Key | null): AssetData | null;
  market(key: Key | null): MarketData | null;
  /** Status of a source, to explain an "n/a". */
  sourceStatus(id: string): Snapshot['sources'][number] | null;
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
  must(Array.isArray(scores.vaults) && Array.isArray(scores.curators), 'scores: vaults or curators missing');
  must(Array.isArray(incidents), 'incidents.json must be an array');
  // Optional, like in the scoring: absent = registry unavailable (each vault then carries an info alert).
  const supPath = path.join(dataDir(), 'suspensions.json');
  const suspensions = existsSync(supPath) ? readJson<Suspension[]>('suspensions.json', '') : null;
  if (suspensions !== null) {
    must(Array.isArray(suspensions), 'suspensions.json must be an array');
    for (const e of suspensions) {
      must(e && typeof e.id === 'string' && (e.status === 'suspended' || e.status === 'lifted') && Array.isArray(e.assets) && Array.isArray(e.sources)
        && typeof e.since === 'string' && typeof e.checkedAt === 'string' && typeof e.summary === 'string', `suspensions.json: invalid entry ${JSON.stringify(e).slice(0, 120)}`);
      for (const a of e.assets) must(Number.isInteger(a.chainId) && typeof a.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a.address), `suspensions.json ${e.id}: invalid asset ${JSON.stringify(a).slice(0, 120)}`);
    }
  }
  // The registry and the scores must come from the same run: otherwise the site would show suspensions
  // that the grades ignore, or the reverse.
  {
    const unavailable = scores.vaults.some((v) => v.alerts.some((a) => a.id === 'cap.withdrawals-suspended' && a.value === null && /data unavailable/.test(a.message)));
    must(!(suspensions !== null && unavailable), 'scores.json was computed without data/suspensions.json, which is now present: rerun "pnpm score" before building.');
    must(!(suspensions === null && scores.vaults.length > 0 && !unavailable), 'scores.json was computed with a withdrawal suspension registry, but data/suspensions.json is missing.');
  }
  const suspendedBy = new Map<Key, Suspension>();
  for (const e of suspensions ?? []) {
    if (e.status !== 'suspended') continue;
    for (const a of e.assets) { const k = `${a.chainId}:${a.address.toLowerCase()}`; if (!suspendedBy.has(k)) suspendedBy.set(k, e); }
  }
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

  // Position-dependent scores, only when liquidity scores are on (R6 switches them off): check that
  // core's scoring/position.ts gives back exactly the published scores.
  for (const { score } of vaults) {
    must(score.axes && typeof score.axes === 'object', `vault ${score.key}: axes missing`);
    for (const [a, x] of Object.entries(score.axes)) {
      if (a === 'liquidity' && !config.useLiquidityScores) must(x === null, `vault ${score.key}: liquidity axis scored while config.useLiquidityScores is false: run "pnpm run score" again`);
      else must(x !== null && Number.isFinite(x.score) && Number.isFinite(x.weight), `vault ${score.key}: axis ${a} missing or unreadable`);
    }
  }
  if (config.useLiquidityScores) {
    const presets = config.liquidity.presetsUsd.values;
    const reference = config.liquidity.referenceUsd.value;
    for (const { data, score } of vaults) {
      must(Array.isArray(score.positions) && score.positions.length > 0, `scores.json has no position scores (vault ${score.key}): run "pnpm run score" again with an up-to-date core`);
      const inputs = positionInputsFrom(config, data, score);
      for (const amount of presets) {
        const pub = score.positions.find((p) => p.amountUsd === amount);
        must(pub, `vault ${score.key}: score at $${amount} missing from scores.json`);
        const r = scorePosition(config, inputs, amount);
        must(Math.abs(r.score - pub.score) <= 0.011 && r.grade === pub.grade,
          `vault ${score.key} at $${amount}: the recomputation gives ${r.score} (${r.grade}), scores.json ${pub.score} (${pub.grade}); config or core differ from the ones used for scoring`);
      }
      const ref = score.positions.find((p) => p.amountUsd === reference);
      must(ref && Math.abs(ref.score - score.score) <= 0.011 && ref.grade === score.grade, `vault ${score.key}: the published score is not the reference position's score`);
    }
  }
  must(scores.configVersion === config.version,
    `scores.json was computed with config ${scores.configVersion}, the site is built with config ${config.version}: run "pnpm run score" again`);

  const curScore = new Map(scores.curators.map((c) => [c.id, c] as const));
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
    curators.push({ data, score: curScore.get(id) ?? null, slug: s });
  }

  const sources = new Map(snapshot.sources.map((s) => [s.id, s] as const));
  cache = {
    snapshot, scores, incidents, vaults, suspensions,
    suspensionOf: (k) => (k ? suspendedBy.get(k.toLowerCase()) ?? null : null),
    vaultByKey: new Map(vaults.map((v) => [v.data.key, v] as const)),
    curators,
    curatorById: new Map(curators.map((c) => [c.data.id, c] as const)),
    asset: (k) => (k ? snapshot.assets[k] ?? null : null),
    market: (k) => (k ? snapshot.markets[k] ?? null : null),
    sourceStatus: (id) => sources.get(id) ?? null,
  };
  return cache;
}

/** Number of critical alerts of the vault (caps included). */
export function criticalCount(s: VaultScore): number {
  return s.alerts.filter((a) => a.severity === 'critical').length;
}

export { gradeFamily, gradeRank } from './grade.ts';
