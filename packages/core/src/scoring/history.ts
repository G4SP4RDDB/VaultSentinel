// Historique de prix : nettoyage des points aberrants, ratio collatéral/prêt, pire baisse.
import type { AssetData } from '../types.js';
import type { Ctx } from './context.js';
import { dayIndex, median } from './math.js';

export interface CleanHistory {
  points: { t: number; p: number }[];
  /** Points ignorés : premier et dernier temps, nombre. */
  ignored: { from: number; to: number; count: number }[];
  /** Série ambiguë : à traiter comme un historique insuffisant. */
  insufficient: string | null;
}

/**
 * Écarte les points de prix aberrants (erreur d'unité, pic isolé) sans effacer un vrai effondrement.
 * Voir config.crashLoss.maxDailyPriceFactor et unitErrorFactor.
 */
export function cleanHistory(ctx: Ctx, a: AssetData): CleanHistory {
  const key = `h:${a.key}`;
  const hit = ctx.cache.get(key) as CleanHistory | undefined;
  if (hit) return hit;
  const H = ctx.cfg.crashLoss;
  const F = H.maxDailyPriceFactor.value;
  const pts = a.priceHistory.filter((x) => x.p > 0).sort((x, y) => x.t - y.t);
  const factor = (x: number, y: number) => Math.max(x / y, y / x);
  const agree = (x: number, y: number) => factor(x, y) < F;
  // Segments séparés par des sauts >= F.
  const segs: { t: number; p: number }[][] = [];
  let maxJump = 1;
  for (const x of pts) {
    const cur = segs[segs.length - 1];
    const prev = cur?.[cur.length - 1];
    if (!cur || !prev || factor(x.p, prev.p) >= F) { if (prev) maxJump = Math.max(maxJump, factor(x.p, prev.p)); segs.push([x]); }
    else cur.push(x);
  }
  const level = (s: { p: number }[]) => median(s.map((x) => x.p));
  const done = (keep: boolean[], insufficient: string | null): CleanHistory => {
    const res: CleanHistory = {
      points: segs.filter((_, i) => keep[i]).flat(),
      ignored: segs.filter((_, i) => !keep[i]).map((s) => ({ from: s[0]!.t, to: s[s.length - 1]!.t, count: s.length })),
      insufficient,
    };
    ctx.cache.set(key, res);
    return res;
  };
  if (segs.length <= 1) return done(segs.map(() => true), null);
  const pu = a.priceUsd;
  if (maxJump >= H.unitErrorFactor.value) {
    if (pu === null || !(pu > 0)) return done(segs.map(() => false), 'unit jump in the price history and no current price');
    const keep = segs.map((s) => agree(level(s), pu));
    if (!keep.some(Boolean)) return done(keep, 'unit jump in the price history, no segment matches the current price');
    return done(keep, null);
  }
  // Sauts entre F et unitErrorFactor : pics isolés (retour au niveau précédent) écartés.
  const keep = segs.map(() => true);
  for (let i = 1; i < segs.length - 1; i++) {
    if (!agree(level(segs[i]!), level(segs[i - 1]!)) && agree(level(segs[i - 1]!), level(segs[i + 1]!))) keep[i] = false;
  }
  const n = segs.length;
  if (pu !== null && pu > 0 && !agree(level(segs[n - 1]!), pu) && agree(level(segs[n - 2]!), pu)) keep[n - 1] = false;
  const kept = segs.filter((_, i) => keep[i]);
  const jumps = kept.some((s, i) => i > 0 && !agree(level(s), level(kept[i - 1]!)));
  if (jumps) {
    const last = kept[kept.length - 1]!;
    // Vrai effondrement : le nouveau niveau dure jusqu'au dernier prix et concorde avec le prix actuel.
    if (pu !== null && pu > 0 && agree(level(last), pu) && last[last.length - 1] === pts[pts.length - 1]) return done(keep, null);
    return done(keep, 'ambiguous price jumps in the history');
  }
  return done(keep, null);
}

export function ratioSeries(ctx: Ctx, c: AssetData, l: AssetData): { day: number; r: number }[] {
  const since = dayIndex(ctx.now) - ctx.cfg.crashLoss.lookbackDays.value;
  const ch = cleanHistory(ctx, c);
  const lh = cleanHistory(ctx, l);
  if (ch.insufficient || lh.insufficient) return [];
  const loan = new Map<number, number>();
  for (const pt of lh.points) loan.set(dayIndex(pt.t), pt.p);
  const out = new Map<number, number>();
  for (const pt of ch.points) {
    const d = dayIndex(pt.t);
    const pl = loan.get(d);
    if (d < since || d > dayIndex(ctx.now) || pl === undefined) continue;
    out.set(d, pt.p / pl);
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([day, r]) => ({ day, r }));
}

/** Pire baisse du ratio sur `windowDays` jours au plus ; null si l'historique est trop court. */
export function worstFall(ctx: Ctx, series: { day: number; r: number }[]): number | null {
  const { minPoints, windowDays } = ctx.cfg.crashLoss;
  if (series.length < minPoints.value) return null;
  let worst = 0;
  let pairs = 0;
  for (let i = 0; i < series.length; i++) {
    for (let j = i + 1; j < series.length && series[j]!.day - series[i]!.day <= windowDays.value; j++) {
      pairs++;
      worst = Math.max(worst, 1 - series[j]!.r / series[i]!.r);
    }
  }
  return pairs > 0 ? worst : null;
}
