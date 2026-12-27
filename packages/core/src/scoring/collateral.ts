import type { Config } from '../config.js';
import type { AssetData, ExitQuote, Key, MarketData, MarketScore, VaultData } from '../types.js';
import { applyCaps, prorate, toAlert, unavailable, type Pen } from './alerts.js';
export { applyCaps } from './alerts.js';
import { activeDownDepeg, asset, market, marketName, normGrade, samePeg, worstRecentDownDepegBps, type Ctx } from './context.js';
import { isPendlePT } from './pt.js';
import { dateEn, dayIndex, drop, interpolate, median, num, pct, quantile, stdev, sum, times, usd } from './math.js';

const AX = 'collateral' as const;

/** Résultat d'un marché, indépendant du vault (mis en cache). `pens` somme exactement à 100 − score. */
export interface MarketEval {
  key: Key;
  name: string;
  score: number;
  cap: number | null;
  pens: Pen[];
  plausibleShock: number | null;
  severeShock: number | null;
  expectedLoss: number | null;
  collateralAtRisk: { drop: number; share: number }[];
  exitSlippage: number | null;
  collateralScore: MarketScore['collateralScore'];
  /** Collatéral non stable « Not rated » (R8) : raison affichable ; null sinon. */
  notRated: string | null;
}

/** Élément de la composition du vault : un marché, l'idle ou la part inconnue. */
export interface Element {
  key: string;
  market: Key | null;
  share: number;          // part brute
  w: number;              // part normalisée
  score: number;
  pens: Pen[];
  eval: MarketEval | null;
  supplyUsd: number | null; // dépôt du vault dans ce marché (somme des chemins), null si un chemin n'a pas de valeur USD
  via: Key[];
}

export interface CollateralResult {
  score: number;
  /** Pénalités d'axe : `points` = points retirés à l'axe (déjà pondérés). */
  pens: { pen: Pen; axisPoints: number; marketPoints: number; element: Element }[];
  elements: Element[];
  markets: MarketScore[];
}

export function lif(ctx: Ctx, lltv: number): number {
  const { max, cursor } = ctx.cfg.collateral.lif;
  return Math.min(max.value, 1 / (cursor.value * lltv + (1 - cursor.value)));
}

// ---------- Historique de prix ----------

export interface CleanHistory {
  points: { t: number; p: number }[];
  /** Points ignorés : premier et dernier temps, nombre. */
  ignored: { from: number; to: number; count: number }[];
  /** Série ambiguë : à traiter comme un historique insuffisant. */
  insufficient: string | null;
}

/**
 * Écarte les points de prix aberrants (erreur d'unité, pic isolé) sans effacer un vrai effondrement.
 * Voir config.collateral.history.maxDailyPriceFactor et unitErrorFactor.
 */
export function cleanHistory(ctx: Ctx, a: AssetData): CleanHistory {
  const key = `h:${a.key}`;
  const hit = ctx.cache.get(key) as CleanHistory | undefined;
  if (hit) return hit;
  const H = ctx.cfg.collateral.history;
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
  const since = dayIndex(ctx.now) - ctx.cfg.collateral.history.lookbackDays.value;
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

/** Alertes d'information sur les points de prix ignorés ou une série ambiguë (0 point). */
function historyPens(ctx: Ctx, a: AssetData, role: 'collateral' | 'loan', mk: Key, name: string): Pen[] {
  const h = cleanHistory(ctx, a);
  const pens: Pen[] = [];
  const n = h.ignored.reduce((t, x) => t + x.count, 0);
  if (n > 0 && !h.insufficient) {
    const spans = h.ignored.map((x) => (x.count === 1 ? `on ${dateEn(x.from)}` : `from ${dateEn(x.from)} to ${dateEn(x.to)}`)).join(', ');
    pens.push({ id: `${AX}.price-glitch-${role}:${mk}`, axis: AX, market: mk, value: n, points: 0, severity: 'info',
      message: `${a.symbol}: ${n} aberrant price point${n > 1 ? 's' : ''} ignored (${spans}) when computing shocks and volatility (${name})` });
  }
  if (h.insufficient) pens.push({ id: `${AX}.price-glitch-${role}:${mk}`, axis: AX, market: mk, value: null, points: 0, severity: 'info',
    message: `${a.symbol}: ${h.insufficient}, history treated as insufficient (${name})` });
  return pens;
}

export function shocks(ctx: Ctx, series: { day: number; r: number }[]): { plausible: number; severe: number; vol: number | null; volLong: number | null } | null {
  const h = ctx.cfg.collateral.history;
  if (series.length < h.minPoints.value) return null;
  const daily: number[] = [];
  for (let i = 1; i < series.length; i++) {
    if (series[i]!.day - series[i - 1]!.day !== 1) continue;
    daily.push(1 - series[i]!.r / series[i - 1]!.r);
  }
  if (daily.length === 0) return null;
  const plausible = Math.max(0, quantile(daily, h.plausibleQuantile.value));
  let severe = 0;
  const win = h.severeWindowDays.value;
  for (let i = 0; i < series.length; i++) {
    for (let j = i + 1; j < series.length && series[j]!.day - series[i]!.day <= win; j++) {
      severe = Math.max(severe, 1 - series[j]!.r / series[i]!.r);
    }
  }
  const volOver = (windowDays: number): number | null => {
    const since = series[series.length - 1]!.day - windowDays;
    const logs: number[] = [];
    for (let i = 1; i < series.length; i++) {
      if (series[i - 1]!.day < since || series[i]!.day - series[i - 1]!.day !== 1) continue;
      logs.push(Math.log(series[i]!.r / series[i - 1]!.r));
    }
    return logs.length >= 2 ? stdev(logs) * Math.sqrt(h.annualizationDays.value) : null;
  };
  return { plausible, severe: Math.max(severe, plausible), vol: volOver(h.volatilityWindowDays.value), volLong: volOver(h.lookbackDays.value) };
}

// ---------- Positions ----------

/** Histogramme normalisé : les parts sont rapportées à la dette lue (positionsCoverage). */
function histogram(m: MarketData): { ltv: number; debtShare: number }[] {
  const total = sum(m.ltvHistogram.map((b) => b.debtShare));
  if (total <= 0) return [];
  return m.ltvHistogram.map((b) => ({ ltv: b.ltv, debtShare: b.debtShare / total }));
}

export function liquidableShare(hist: { ltv: number; debtShare: number }[], lltv: number, d: number): number {
  return sum(hist.filter((b) => b.ltv >= lltv * (1 - d)).map((b) => b.debtShare));
}

/**
 * Slippage interpolé entre les quotes mesurées (nombre de tailles libre). Slippage négatif ramené à 0.
 * Si la quote immédiatement au-dessus de la taille voulue est `no_route`, le résultat est `no_route`.
 */
export function slippageAt(quotes: ExitQuote[], size: number): { slippage: number; extrapolated: boolean } | 'no_route' | 'unavailable' {
  const isOk = (q: ExitQuote) => (q.status === 'ok' || q.status === 'stale') && q.slippage !== null;
  const ok = quotes.filter(isOk).sort((a, b) => a.sizeUsd - b.sizeUsd);
  const slip = (q: ExitQuote) => Math.max(0, q.slippage!);
  if (ok.length === 0) return quotes.some((q) => q.status === 'no_route') ? 'no_route' : 'unavailable';
  const first = ok[0]!;
  if (size <= first.sizeUsd) return { slippage: slip(first), extrapolated: false };
  const below = ok.filter((q) => q.sizeUsd <= size);
  const lo = below[below.length - 1]!;
  // Première quote utile (ok ou no_route) au-dessus de la taille voulue.
  const above = quotes.filter((q) => q.sizeUsd > size && (isOk(q) || q.status === 'no_route')).sort((a, b) => a.sizeUsd - b.sizeUsd)[0];
  if (above && above.status === 'no_route') return 'no_route';
  // Au-delà de toutes les quotes : no_route si une taille plus petite mais supérieure à la dernière ok est déjà sans route.
  if (!above) return quotes.some((q) => q.status === 'no_route' && q.sizeUsd > lo.sizeUsd) ? 'no_route' : { slippage: slip(lo), extrapolated: size > lo.sizeUsd };
  const t = above.sizeUsd === lo.sizeUsd ? 1 : (size - lo.sizeUsd) / (above.sizeUsd - lo.sizeUsd);
  return { slippage: slip(lo) + t * (slip(above) - slip(lo)), extrapolated: false };
}

// ---------- Note de stabilité (source externe : Pharos ; nom jamais affiché) ----------

/** Constat de stabilité sur un stablecoin, à pleine pénalité. `points: null` = donnée indisponible (0 point). */
interface PharosPart { kind: 'grade' | 'depeg' | 'dews'; points: number | null; text: string; value: number | null }

function pharosParts(ctx: Ctx, a: AssetData): PharosPart[] {
  if (!a.isStablecoin || !ctx.cfg.usePharos) return [];
  const P = ctx.cfg.collateral.pharos;
  const ph = a.pharos;
  if (!ph) return [{ kind: 'grade', points: P.notCovered.value, text: 'stablecoin without a stability grade (not covered by the external source)', value: null }];
  const parts: PharosPart[] = [];
  const g = normGrade(ph.grade);
  const gp = g === null ? undefined : P.grades.values[g];
  if (g === null || gp === undefined) parts.push({ kind: 'grade', points: P.notRated.value, text: `stablecoin without a stability grade${g ? ` (unrecognized grade "${ph.grade}")` : ' (not rated by the external source)'}`, value: null });
  else if (gp > 0) parts.push({ kind: 'grade', points: gp, text: `stability grade ${g} (external source)`, value: ph.score });
  const dp = worstRecentDownDepegBps(ctx, a);
  if (dp) {
    const bps = Math.abs(dp.peakBps);
    const p = interpolate(P.depeg, bps);
    if (p > 0) parts.push({ kind: 'depeg', points: p, text: `depeg of ${num(bps, 0)} bps below the peg within ${P.depegLookbackDays.value} days${dp.endedAt === null ? ', still active' : ''}`, value: bps });
  }
  if (ph.dewsBand === null) parts.push({ kind: 'dews', points: null, text: 'depeg early warning (external source)', value: null });
  else {
    const band = ph.dewsBand.toUpperCase();
    const dpts = P.dews.values[band];
    if (dpts === undefined) parts.push({ kind: 'dews', points: null, text: `unrecognized depeg early-warning band "${ph.dewsBand}"`, value: null });
    else if (dpts > 0) parts.push({ kind: 'dews', points: dpts, text: `depeg early warning in band ${band}${ph.dewsScore !== null ? ` (${num(ph.dewsScore, 0)}/100)` : ''}, external source`, value: ph.dewsScore });
  }
  return parts;
}

function pharosPens(ctx: Ctx, a: AssetData, role: 'collateral' | 'loan', mk: Key, name: string): Pen[] {
  const f = role === 'loan' ? ctx.cfg.collateral.pharos.loanFactor.value : 1;
  const who = role === 'loan' ? `loan asset ${a.symbol}` : `collateral ${a.symbol}`;
  const tag = role === 'loan' ? ' (at half weight: loan asset)' : '';
  return pharosParts(ctx, a).map((x): Pen => {
    const id = `${AX}.stability-${x.kind === 'dews' ? 'early-warning' : x.kind}-${role}:${mk}`;
    if (x.points === null) return unavailable(id, AX, `${who}: ${x.text} (${name})`, mk);
    return { id, axis: AX, market: mk, value: x.value, points: x.points * f, message: `${who}: ${x.text}${tag} (${name})` };
  });
}

/**
 * Idle : 100 moins la moitié des pénalités de stabilité de l'actif du vault (note, depegs, DEWS),
 * fusionnées en une seule alerte par vault.
 */
export function idlePens(ctx: Ctx, v: VaultData, idleShare: number): Pen[] {
  const A = ctx.cfg.collateral.aggregation;
  const pens: Pen[] = [];
  const base = 100 - A.idleScore.value;
  if (base > 0) pens.push({ id: `${AX}.idle`, axis: AX, market: null, value: idleShare, points: base, message: `${pct(idleShare)} of the vault is idle` });
  const a = asset(ctx, v.asset);
  if (!a) return [...pens, ...(ctx.cfg.usePharos ? [unavailable(`${AX}.idle-stability`, AX, `stability of the vault asset held idle (asset missing from the snapshot)`)] : [])];
  const parts = pharosParts(ctx, a);
  const scored = parts.filter((x) => x.points !== null && x.points > 0);
  const missing = parts.filter((x) => x.points === null);
  const f = ctx.cfg.collateral.pharos.loanFactor.value;
  if (scored.length > 0) {
    pens.push({
      id: `${AX}.idle-stability`, axis: AX, market: null, value: idleShare, points: f * scored.reduce((t, x) => t + x.points!, 0),
      message: `${pct(idleShare)} of the vault is idle in ${a.symbol}: ${scored.map((x) => x.text).join(', ')} (at half weight, like a loan asset)${missing.length ? `; ${missing.map((x) => x.text).join(', ')}: data unavailable` : ''}`,
    });
  } else if (missing.length > 0) {
    pens.push(unavailable(`${AX}.idle-stability`, AX, `idle in ${a.symbol}: ${missing.map((x) => x.text).join(', ')}`));
  }
  return pens;
}

// ---------- Note du collatéral non stable ----------

/** Note de liquidité : 100 × 0,5^((R / demi)^exposant). */
export function liquidityScoreOf(ctx: Ctx, ratio: number): number {
  const N = ctx.cfg.collateral.nonStable;
  if (!Number.isFinite(ratio)) return 0;
  return 100 * 0.5 ** ((Math.max(0, ratio) / N.liquidityHalfRatio.value) ** N.ratioExponent.value);
}

/**
 * R8 : note d'un collatéral non stable rated = poids volume × part volume + poids ratio × part dépôt / volume.
 * Part volume = 100 × clamp(log10(volume / plancher) / log10(plafond / plancher), 0, 1).
 * Part ratio = 100 × 0,5^((R / ratioHalfDays)^exposant), R = dépôt total / volume 24 h.
 */
export function collateralLiquidityScore(cfg: Config, volumeUsd: number, ratio: number): { score: number; volumePart: number; ratioPart: number } {
  const N = cfg.collateral.nonStable;
  const span = Math.log10(N.volumeCeilingUsd.value / N.volumeFloorUsd.value);
  const volumePart = volumeUsd > 0 ? 100 * Math.min(1, Math.max(0, Math.log10(volumeUsd / N.volumeFloorUsd.value) / span)) : 0;
  const ratioPart = Number.isFinite(ratio) ? 100 * 0.5 ** ((Math.max(0, ratio) / N.ratioHalfDays.value) ** N.ratioCurveExponent.value) : 0;
  const wv = N.volumeWeight.value, wr = N.ratioWeight.value;
  return { score: (wv * volumePart + wr * ratioPart) / (wv + wr), volumePart, ratioPart };
}

/**
 * Collatéral non stable.
 * - R8 (useCollateralLiquidity) : note = liquidité seule (collatéral total / volume 24 h), pénalité
 *   maxPenalty × (1 − note / 100) en une alerte. PT Pendle, volume absent, périmé, indisponible ou nul :
 *   « Not rated », note null, 0 point, une alerte info. La volatilité reste une donnée (annualVol).
 * - Sinon : règle précédente (volatilité seule, R6 ; ou liquidité + volatilité quand useLiquidityScores).
 * `notRated` : raison affichable quand la note est null au sens R8 (sert au plafond du vault).
 */
export function nonStableScore(ctx: Ctx, c: AssetData, vol90: number | null, vol365: number | null, mk: Key, name: string): { score: NonNullable<MarketScore['collateralScore']>; pens: Pen[]; notRated: string | null } {
  const N = ctx.cfg.collateral.nonStable;
  const max = N.maxPenalty.value;
  const pens: Pen[] = [];
  const idL = `${AX}.collateral-liquidity:${mk}`;
  const idV = `${AX}.collateral-volatility:${mk}`;
  const idNR = `${AX}.collateral-not-rated:${mk}`;
  const v = c.volume;
  const total = c.collateralTotalUsd;
  const vols = [vol90, vol365].filter((x): x is number => x !== null);
  const annualVol = vols.length > 0 ? Math.max(...vols) : null;
  const notes: string[] = [];
  if (v?.status === 'stale') notes.push(`cached volume${v.asOf ? ` from ${dateEn(Date.parse(v.asOf) / 1000)}` : ''}`);
  if (v?.source === 'dexscreener') notes.push('DEX volume only (DexScreener)');
  const note = notes.length ? ` [${notes.join(', ')}]` : '';

  if (ctx.cfg.useCollateralLiquidity) {
    // Ratio affiché dès qu'un volume positif existe (même périmé), sans effet sur la note s'il n'est pas fiable.
    const ratioData = v && (v.status === 'ok' || v.status === 'stale') && v.usd24h !== null && v.usd24h > 0 && total !== null ? total / v.usd24h : null;
    const data = (score: number | null) => ({ score, liquidity: score, volatility: null, ratio: ratioData, annualVol });
    let why: string | null = null;
    if (isPendlePT(c)) why = 'Pendle principal token, no scoring method adopted yet';
    else if (!v || v.status === 'unavailable') why = '24h trading volume: data unavailable';
    else if (v.status === 'none') why = 'no trading volume found';
    else if (v.status === 'stale') why = `only a cached 24h volume${v.asOf ? ` from ${dateEn(Date.parse(v.asOf) / 1000)}` : ''}, not reliable`;
    else if (v.usd24h === null) why = '24h trading volume: data unavailable';
    else if (total === null) why = 'total collateral deposited: data unavailable';
    else if (v.usd24h <= 0) why = 'zero 24h trading volume reported';
    if (why !== null) {
      pens.push({ id: idNR, axis: AX, market: mk, value: null, points: 0, severity: 'info', message: `${c.symbol}: ${why} → Not rated, no points (${name})` });
      return { score: data(null), pens, notRated: why };
    }
    const ratio = total! / v!.usd24h!;
    const ls = collateralLiquidityScore(ctx.cfg, v!.usd24h!, ratio);
    const liquidity = ls.score;
    const p = max * (1 - liquidity / 100);
    if (p > 0) pens.push({ id: idL, axis: AX, market: mk, value: ratio, points: p, message: `${c.symbol}: 24h volume ${usd(v!.usd24h!)} → volume part ${num(ls.volumePart, 0)}/100; ${usd(total!)} of collateral deposited, ${num(ratio, ratio >= 10 ? 0 : 1)} days of volume → deposit / volume part ${num(ls.ratioPart, 0)}/100; collateral score ${num(liquidity, 0)}/100${note} (${name})` });
    return { score: data(liquidity), pens, notRated: null };
  }

  // Règle précédente (R6 / liquidité + volatilité).
  const wL = N.liquidityWeight.value / (N.liquidityWeight.value + N.volatilityWeight.value);
  const wV = 1 - wL;
  let liquidity: number | null = null;
  let ratio: number | null = null;
  const liqOn = ctx.cfg.useLiquidityScores;
  if (!liqOn) {
    // R6 : liquidité hors du score ; le ratio reste une donnée affichée, sans alerte ni point.
    if (v && (v.status === 'ok' || v.status === 'stale') && v.usd24h !== null && v.usd24h > 0 && total !== null) ratio = total / v.usd24h;
  } else if (v && v.status === 'none') {
    liquidity = 0;
    pens.push({ id: idL, axis: AX, market: mk, value: null, points: max * wL, message: `${c.symbol}: no trading volume found → liquidity 0/100 (${name})` });
  } else if (!v || v.status === 'unavailable' || v.usd24h === null || total === null) {
    const what = total === null && v && v.usd24h !== null ? 'total collateral deposited' : '24h trading volume';
    pens.push({ id: idL, axis: AX, market: mk, value: null, points: N.unavailablePenalty.value, severity: 'warning', message: `${c.symbol}: ${what}, data unavailable → no liquidity score (${name})` });
  } else {
    ratio = v.usd24h > 0 ? total / v.usd24h : Infinity;
    liquidity = liquidityScoreOf(ctx, ratio);
    const p = max * wL * (1 - liquidity / 100);
    const r = Number.isFinite(ratio) ? `a ratio of ${times(ratio, ratio >= 10 ? 0 : 1)}` : 'zero volume';
    if (p > 0) pens.push({ id: idL, axis: AX, market: mk, value: Number.isFinite(ratio) ? ratio : null, points: p, message: `${c.symbol}: ${usd(total)} of collateral for ${usd(v.usd24h)} of 24h volume, ${r} → liquidity ${num(liquidity, 0)}/100${note} (${name})` });
  }
  // Volatilité : la pire des volatilités annualisées 90 et 365 jours du ratio collatéral/prêt.
  let volatility: number | null = null;
  if (annualVol !== null) {
    volatility = 100 * 0.5 ** (annualVol / N.volatilityHalf.value);
    const p = max * wV * (1 - volatility / 100);
    const which = vol90 !== null && vol365 !== null ? (vol90 >= vol365 ? '90 days, worse than 365' : '365 days, worse than 90') : vol90 !== null ? '90 days' : '365 days';
    if (p > 0) pens.push({ id: idV, axis: AX, market: mk, value: annualVol, points: p, message: `annualized volatility of the ${name} ratio: ${pct(annualVol)} (${which}) → volatility ${num(volatility, 0)}/100 (${name})` });
  }
  const score = !liqOn ? volatility : liquidity !== null && volatility !== null ? wL * liquidity + wV * volatility : null;
  return { score: { score, liquidity, volatility, ratio: ratio !== null && Number.isFinite(ratio) ? ratio : null, annualVol }, pens, notRated: null };
}

/** Collatéral stable : note de stabilité seule ; volume, ratio et volatilité affichés pour information. */
function stableInfo(c: AssetData, vol90: number | null, vol365: number | null): NonNullable<MarketScore['collateralScore']> {
  const v = c.volume;
  const total = c.collateralTotalUsd;
  const ratio = v && (v.status === 'ok' || v.status === 'stale') && v.usd24h !== null && v.usd24h > 0 && total !== null ? total / v.usd24h : null;
  const vols = [vol90, vol365].filter((x): x is number => x !== null);
  return { score: null, liquidity: null, volatility: null, ratio, annualVol: vols.length ? Math.max(...vols) : null };
}

// ---------- Note d'un marché ----------

export function evalMarket(ctx: Ctx, m: MarketData): MarketEval {
  const cached = ctx.cache.get(`m:${m.key}`) as MarketEval | undefined;
  if (cached) return cached;
  const C = ctx.cfg.collateral;
  const mk = m.key;
  const name = marketName(ctx, m);
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  const pens: Pen[] = [];
  const id = (r: string) => `${AX}.${r}:${mk}`;
  const L = lif(ctx, m.lltv);
  const margin = 1 - m.lltv * L;
  const same = samePeg(ctx, c, l);
  const nonStable = c !== null && !c.isStablecoin;

  let plausible: number | null = null;
  let severe: number | null = null;
  let vol: number | null = null;
  let volLong: number | null = null;
  if (!c || !l) {
    pens.push(unavailable(id('history'), AX, `price history (asset missing from the snapshot), counted as insufficient history (${name})`, mk, C.history.insufficientPenalty.value));
  } else {
    pens.push(...historyPens(ctx, c, 'collateral', mk, name), ...(l.key !== c.key ? historyPens(ctx, l, 'loan', mk, name) : []));
    const series = ratioSeries(ctx, c, l);
    const sh = shocks(ctx, series);
    if (sh) { plausible = sh.plausible; severe = sh.severe; vol = sh.vol; volLong = sh.volLong; }
    else if (!same) pens.push({ id: id('history'), axis: AX, market: mk, value: series.length, points: C.history.insufficientPenalty.value, message: `insufficient price history (${series.length} common days, ${C.history.minPoints.value} required): shock, margin, expected loss and volatility not measured (${name})` });
  }

  const hist = histogram(m);
  const hasDebt = m.borrowUsd !== null && m.borrowUsd > 0;
  const histOk = hist.length > 0;
  const atRisk = histOk ? C.collateralAtRisk.drops.values.map((d) => ({ drop: d, share: liquidableShare(hist, m.lltv, d) })) : [];

  // Slippage de sortie : information seulement (aucun point). Hypothèse d'affichage : le collatéral
  // liquidable sous le choc sévère est vendu en tranches égales, `tranchesPerDay` par jour pendant le choc.
  let exitSlip: number | null = null;
  {
    const days = C.history.severeWindowDays.value;
    const perDay = C.exit.tranchesPerDay.value;
    const debtLiq = hasDebt && histOk && severe !== null ? m.borrowUsd! * liquidableShare(hist, m.lltv, severe) : 0;
    const want = debtLiq * L;
    const total = m.collateralUsd !== null ? Math.min(want, m.collateralUsd) : want;
    const tranche = severe !== null ? total / (days * perDay) : 0;
    const s = slippageAt(m.exitQuotes, Math.max(C.exit.floorUsd.value, tranche));
    if (typeof s === 'object') exitSlip = s.slippage;
  }

  // Marge et perte attendue (choc de prix seul) : hors paires de même devise.
  let expectedLoss: number | null = null;
  if (!same) {
    if (plausible !== null) {
      const ratio = plausible / margin;
      const p = interpolate(C.margin, ratio);
      if (p > 0) pens.push({ id: id('margin'), axis: AX, market: mk, value: ratio, points: p, message: `plausible shock of ${drop(plausible)} in 1 day against a real margin of ${pct(margin)} (LLTV ${pct(m.lltv)}): ${times(ratio, 2)} the margin (${name})` });
    }
    if (!hasDebt) {
      if (m.borrowUsd === 0) expectedLoss = 0;
      else pens.push(unavailable(id('expected-loss'), AX, `expected loss (market debt) (${name})`, mk));
    } else if (!histOk) {
      pens.push(unavailable(id('expected-loss'), AX, `expected loss (borrower positions) (${name})`, mk));
    } else {
      if (severe !== null) {
        if (m.supplyUsd === null || m.supplyUsd <= 0) pens.push(unavailable(id('expected-loss'), AX, `expected loss (market supply) (${name})`, mk));
        else {
          const lossOfDebt = sum(hist.map((b) => b.ltv <= 0 ? 0 : b.debtShare * Math.max(0, 1 - (1 - severe!) / (b.ltv * L))));
          expectedLoss = (lossOfDebt * m.borrowUsd!) / m.supplyUsd;
          const p = interpolate(C.expectedLoss, expectedLoss);
          if (p > 0) pens.push({ id: id('expected-loss'), axis: AX, market: mk, value: expectedLoss, points: p, message: `severe shock of ${drop(severe)} over ${C.history.severeWindowDays.value} days → expected loss of ${pct(expectedLoss)} of supply (${name})` });
        }
      }
    }
  }

  // Collatéral non stable : R8, collatéral total / volume 24 h (ou règle précédente, voir nonStableScore).
  // Collatéral stable : note de stabilité seule (plus bas), le reste pour information.
  let collateralScore: MarketEval['collateralScore'] = null;
  let notRated: string | null = null;
  if (nonStable && c) {
    const cs = nonStableScore(ctx, c, vol, volLong, mk, name);
    collateralScore = cs.score;
    notRated = cs.notRated;
    pens.push(...cs.pens);
  } else if (c) {
    collateralScore = stableInfo(c, vol, volLong);
  }

  // Oracle
  if (m.warnings === null) {
    pens.push(unavailable(id('warnings'), AX, `Morpho market warnings (${name})`, mk));
  } else {
    for (const w of m.warnings) {
      const p = C.oracle.warnings.values[w.type.toLowerCase()];
      if (p !== undefined && p > 0) pens.push({ id: id(`oracle-${w.type.toLowerCase()}`), axis: AX, market: mk, value: null, points: p, message: `Morpho flags the oracle: ${w.type} (${w.level}) (${name})` });
    }
  }
  if (m.oracle.type === null) {
    pens.push({ id: id('oracle-type'), axis: AX, market: mk, value: null, points: C.oracle.riskyTypePenalty.value, message: `oracle type: data unavailable, counted as unknown (${name})` });
  } else if (C.oracle.riskyTypes.values.includes(m.oracle.type)) {
    pens.push({ id: id('oracle-type'), axis: AX, market: mk, value: null, points: C.oracle.riskyTypePenalty.value, message: `${m.oracle.type} oracle (${name})` });
  }

  // Bad debt
  for (const [kind, v, cv, label] of [
    ['unrealized', m.unrealizedBadDebtUsd, C.badDebt.unrealized, 'unrealized'],
    ['realized', m.realizedBadDebtUsd, C.badDebt.realized, 'realized'],
  ] as const) {
    if (v === null || m.supplyUsd === null) { pens.push(unavailable(id(`bad-debt-${kind}`), AX, `${label} bad debt (${name})`, mk)); continue; }
    if (v < C.badDebt.minAlertUsd.value) continue;
    const r = m.supplyUsd > 0 ? v / m.supplyUsd : Infinity;
    const p = interpolate(cv, r);
    if (p > 0) pens.push({ id: id(`bad-debt-${kind}`), axis: AX, market: mk, value: r, points: p, message: `${label} bad debt of ${usd(v)}, ${Number.isFinite(r) ? `${pct(r)} of` : 'more than'} supply (${name})` });
  }

  // Note de stabilité (source externe)
  if (c) pens.push(...pharosPens(ctx, c, 'collateral', mk, name));
  if (l) pens.push(...pharosPens(ctx, l, 'loan', mk, name));

  // Réduction au prorata puis plafonds de marché.
  const scaled = prorate(pens);
  let score = 100 - sum(scaled.map((p) => p.points));
  const caps: { id: string; max: number; message: string }[] = [];
  if (c && c.isStablecoin && ctx.cfg.usePharos) {
    const g = normGrade(c.pharos?.grade ?? null);
    if (g === 'F') caps.push({ id: id('cap-grade-f'), max: C.marketCaps.gradeF.value, message: `collateral ${c.symbol} has stability grade F (external source)` });
    else if (g === 'D') caps.push({ id: id('cap-grade-d'), max: C.marketCaps.gradeD.value, message: `collateral ${c.symbol} has stability grade D (external source)` });
    const dep = activeDownDepeg(ctx, c);
    if (dep) caps.push({ id: id('cap-depeg'), max: C.marketCaps.activeDepeg.value, message: `collateral ${c.symbol} in an active depeg (${num(Math.abs(dep.peakBps), 0)} bps below the peg)` });
  }
  const capPens = applyCaps(caps, score, AX, mk, name);
  score -= sum(capPens.map((p) => p.points));
  const binding = caps.length > 0 ? Math.min(...caps.map((x) => x.max)) : null;
  const all = [...scaled, ...capPens];
  const res: MarketEval = {
    key: mk, name, score, cap: binding !== null && capPens.some((p) => p.points > 0) ? binding : null, pens: all,
    plausibleShock: same ? null : plausible, severeShock: severe, expectedLoss, collateralAtRisk: atRisk, exitSlippage: exitSlip, collateralScore, notRated,
  };
  ctx.cache.set(`m:${m.key}`, res);
  return res;
}

// ---------- Axe collatéral du vault ----------

export function collateralAxis(ctx: Ctx, v: VaultData): CollateralResult {
  const A = ctx.cfg.collateral.aggregation;
  const elements: Element[] = [];
  const merged = new Map<Key, { share: number; supplyUsd: number | null; via: Key[] }>();
  for (const a of v.allocations) {
    if (a.market === null || !(a.share > 0)) continue; // null : déjà compté dans idleShare / unknownShare
    const e = merged.get(a.market) ?? { share: 0, supplyUsd: 0, via: [] };
    e.share += a.share; e.via.push(...a.via);
    // supplyUsd est typé number mais vaut null quand le prix de l'actif est inconnu.
    e.supplyUsd = e.supplyUsd === null || typeof a.supplyUsd !== 'number' ? null : e.supplyUsd + a.supplyUsd;
    merged.set(a.market, e);
  }
  let idle = Math.max(0, v.idleShare);
  let unknown = Math.max(0, v.unknownShare);
  const unknownPens: Pen[] = [];
  for (const [mk, e] of merged) {
    const m = market(ctx, mk);
    if (!m) {
      elements.push({ key: mk, market: mk, share: e.share, w: 0, score: A.unknownScore.value, eval: null, supplyUsd: e.supplyUsd, via: e.via,
        pens: [{ id: `${AX}.market-missing:${mk}`, axis: AX, market: mk, value: e.share, points: 100 - A.unknownScore.value, message: `market missing from the data, scored as an unknown allocation (${mk})` }] });
      continue;
    }
    if (m.collateral === null) { idle += e.share; continue; }
    const ev = evalMarket(ctx, m);
    elements.push({ key: mk, market: mk, share: e.share, w: 0, score: ev.score, eval: ev, supplyUsd: e.supplyUsd, via: e.via, pens: ev.pens });
  }
  let marketShare = sum(elements.map((e) => e.share));
  if (marketShare + idle + unknown <= 0) {
    unknown = 1;
    unknownPens.push({ id: `${AX}.no-allocation`, axis: AX, market: null, value: null, points: 100 - A.unknownScore.value, message: 'no readable allocation: vault composition unknown, scored as an unknown allocation' });
  } else if (unknown > 0) {
    unknownPens.push({ id: `${AX}.unknown-share`, axis: AX, market: null, value: unknown, points: 100 - A.unknownScore.value, message: `${pct(unknown)} of the vault in unreadable adapters, scored as an unknown allocation` });
  }
  if (idle > 0) {
    const ip = prorate(idlePens(ctx, v, idle));
    elements.push({ key: 'idle', market: null, share: idle, w: 0, score: 100 - sum(ip.map((p) => p.points)), eval: null, supplyUsd: 0, via: [], pens: ip });
  }
  if (unknown > 0) elements.push({ key: 'unknown', market: null, share: unknown, w: 0, score: A.unknownScore.value, eval: null, supplyUsd: 0, via: [], pens: unknownPens });
  const S = sum(elements.map((e) => e.share));
  for (const e of elements) e.w = e.share / S;
  marketShare = S;

  const meanW = A.meanWeight.value / (A.meanWeight.value + A.worstWeight.value);
  const worstW = 1 - meanW;
  const candidates = elements.filter((e) => e.w >= A.worstMinShare.value)
    .sort((a, b) => a.score - b.score || b.w - a.w || a.key.localeCompare(b.key));
  const worst = candidates[0] ?? null;
  const coef = (e: Element) => (worst ? meanW * e.w + (e === worst ? worstW : 0) : e.w);

  const pens: CollateralResult['pens'] = [];
  for (const e of elements) for (const p of e.pens) pens.push({ pen: p, axisPoints: p.points * coef(e), marketPoints: p.points, element: e });
  const score = 100 - sum(elements.map((e) => coef(e) * (100 - e.score)));

  const markets: MarketScore[] = elements.filter((e) => e.eval).map((e) => {
    const ev = e.eval!;
    return {
      market: ev.key, score: ev.score, cap: ev.cap, share: e.w, plausibleShock: ev.plausibleShock, expectedLoss: ev.expectedLoss,
      collateralAtRisk: ev.collateralAtRisk, exitSlippage: ev.exitSlippage, collateralScore: ev.collateralScore,
      alerts: ev.pens.map((p) => toAlert(ctx.cfg, p, p.points, 0, p.points)),
    };
  });
  return { score, pens, elements, markets };
}

