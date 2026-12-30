import type { Config } from '../config.js';
import type { AssetData, DepegEvent, ExitEntry, Incident, Key, MarketData, Snapshot, Suspension } from '../types.js';

export interface Ctx {
  cfg: Config;
  snap: Snapshot;
  incidents: Incident[];
  /** Actifs défaillants du registre d'incidents, clés en minuscules. */
  defaulted: Set<Key>;
  /** Entrée active (« suspended ») du registre des suspensions, par clé d'actif. */
  suspended: Map<Key, Suspension>;
  /** Entrées du registre des sorties, par clé d'actif, dans l'ordre du fichier. */
  exits: Map<Key, ExitEntry[]>;
  /** Horloge du scoring, en secondes, tirée de snapshot.generatedAt (jamais de l'horloge système). */
  now: number;
  cache: Map<string, unknown>;
}

/** Entrées actives du registre des suspensions, par clé d'actif (chaîne et adresse, jamais le symbole). */
export function activeSuspensions(entries: Suspension[]): Map<Key, Suspension> {
  const out = new Map<Key, Suspension>();
  for (const e of entries) {
    if (e.status !== 'suspended') continue;
    for (const a of e.assets) {
      const k = `${a.chainId}:${a.address.toLowerCase()}`;
      if (!out.has(k)) out.set(k, e);
    }
  }
  return out;
}

export const assetKey = (a: { chainId: number; address: string }): Key => `${a.chainId}:${a.address.toLowerCase()}`;

function exitsByAsset(entries: ExitEntry[]): Map<Key, ExitEntry[]> {
  const out = new Map<Key, ExitEntry[]>();
  for (const e of entries) for (const a of e.assets) out.set(assetKey(a), [...(out.get(assetKey(a)) ?? []), e]);
  return out;
}

export function makeCtx(snap: Snapshot, incidents: Incident[], suspensions: Suspension[], exits: ExitEntry[], cfg: Config): Ctx {
  const now = Date.parse(snap.generatedAt) / 1000;
  if (!Number.isFinite(now)) throw new Error(`snapshot.generatedAt illisible : ${snap.generatedAt}`);
  const defaulted = new Set(incidents.flatMap((i) => i.assets.filter((a) => a.defaulted).map((a) => a.key.toLowerCase())));
  return { cfg, snap, incidents, defaulted, suspended: activeSuspensions(suspensions), exits: exitsByAsset(exits), now, cache: new Map() };
}

export function asset(ctx: Ctx, key: Key | null): AssetData | null {
  if (!key) return null;
  return ctx.snap.assets[key] ?? null;
}

export function market(ctx: Ctx, key: Key | null): MarketData | null {
  if (!key) return null;
  return ctx.snap.markets[key] ?? null;
}

export function normGrade(g: string | null): string | null {
  if (g === null) return null;
  const s = g.trim().replace(/−|–/g, '-').toUpperCase();
  return s === '' || s === 'NR' ? null : s;
}

/** Depeg actif à la baisse ; une prime n'est jamais un depeg. */
export function activeDownDepeg(ctx: Ctx, a: AssetData | null): DepegEvent | null {
  const d = a?.pharos?.activeDepeg ?? null;
  if (!d || d.endedAt !== null) return null;
  return ctx.cfg.asset.stable.depegDirections.values.includes(d.direction.toLowerCase()) ? d : null;
}

/** Paire de même devise : pegCurrency connu, comparable et identique des deux côtés. */
export function samePeg(ctx: Ctx, c: AssetData | null, l: AssetData | null): boolean {
  const pc = c?.pharos?.pegCurrency?.toUpperCase() ?? null;
  const pl = l?.pharos?.pegCurrency?.toUpperCase() ?? null;
  if (!pc || !pl || pc !== pl) return false;
  return !ctx.cfg.crashLoss.nonComparablePegs.values.includes(pc);
}
