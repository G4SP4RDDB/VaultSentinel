import type { Config } from '../config.js';
import type { AssetData, DepegEvent, Incident, Key, MarketData, Snapshot, Suspension } from '../types.js';
import { DAY_SECONDS } from './math.js';

export interface Ctx {
  cfg: Config;
  snap: Snapshot;
  incidents: Incident[];
  /** Registre des suspensions de retrait (data/suspensions.json) ; null : registre indisponible (alerte info). */
  suspensions: Suspension[] | null;
  /** Horloge du scoring, en secondes, tirée de snapshot.generatedAt (jamais de l'horloge système). */
  now: number;
  cache: Map<string, unknown>;
}

/** Registre data/suspensions.json (R9) : type défini par l'agent données dans types.ts. */
export type { Suspension };

export function makeCtx(snap: Snapshot, incidents: Incident[], cfg: Config, suspensions: Suspension[] | null = []): Ctx {
  const now = Date.parse(snap.generatedAt) / 1000;
  if (!Number.isFinite(now)) throw new Error(`snapshot.generatedAt illisible : ${snap.generatedAt}`);
  return { cfg, snap, incidents, suspensions, now, cache: new Map() };
}

export function asset(ctx: Ctx, key: Key | null): AssetData | null {
  if (!key) return null;
  return ctx.snap.assets[key] ?? null;
}

export function market(ctx: Ctx, key: Key | null): MarketData | null {
  if (!key) return null;
  return ctx.snap.markets[key] ?? null;
}

/** Nom d'affichage d'un marché : symboles seulement pour l'affichage, jamais pour la logique. */
export function marketName(ctx: Ctx, m: MarketData): string {
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  if (!m.collateral) return `idle ${l?.symbol ?? ''}`.trim();
  return `${c?.symbol ?? m.collateral.slice(0, 12)}/${l?.symbol ?? m.loan.slice(0, 12)}`;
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
  return ctx.cfg.collateral.pharos.belowDirections.values.includes(d.direction.toLowerCase()) ? d : null;
}

/** Pire depeg à la baisse sur la fenêtre (bps, en valeur absolue), ou null si aucun. */
export function worstRecentDownDepegBps(ctx: Ctx, a: AssetData): DepegEvent | null {
  const p = a.pharos;
  if (!p) return null;
  const since = ctx.now - ctx.cfg.collateral.pharos.depegLookbackDays.value * DAY_SECONDS;
  const below = ctx.cfg.collateral.pharos.belowDirections.values;
  const events = [...p.depegs90d, ...(p.activeDepeg ? [p.activeDepeg] : [])].filter((e) => {
    if (!below.includes(e.direction.toLowerCase())) return false;
    const end = e.endedAt === null ? ctx.now : Date.parse(e.endedAt) / 1000;
    return !(end < since);
  });
  let worst: DepegEvent | null = null;
  for (const e of events) if (!worst || Math.abs(e.peakBps) > Math.abs(worst.peakBps)) worst = e;
  return worst;
}

/** Paire de même devise : pegCurrency Pharos connu, comparable et identique des deux côtés. */
export function samePeg(ctx: Ctx, c: AssetData | null, l: AssetData | null): boolean {
  const pc = c?.pharos?.pegCurrency ?? null;
  const pl = l?.pharos?.pegCurrency ?? null;
  if (!pc || !pl) return false;
  const bad = ctx.cfg.collateral.pharos.nonComparablePegs.values;
  if (bad.includes(pc.toUpperCase()) || bad.includes(pl.toUpperCase())) return false;
  return pc.toUpperCase() === pl.toUpperCase();
}
