// Scoring pur : (Snapshot, Incident[], Config) -> ScoreOutput. Ni réseau, ni horloge.
//
// Invariant d'explicabilité : pour chaque vault, 100 − Σ alerts[].finalPoints = score (à 0,01 près).
//  - marché : pénalités réduites au prorata si leur somme dépasse 100, puis plafond de marché
//    (alerte qui porte l'écart restant) ; Σ pénalités du marché = 100 − note du marché ;
//  - axe collatéral : chaque pénalité p d'un marché pèse p × (0,7 × part + 0,3 si pire marché) ;
//  - autres axes : réduction au prorata si la somme dépasse 100 ;
//  - axe liquidité et plafonds : selon le montant déposé (position.ts), position de référence 10 000 $ ;
//  - note brute = Σ poids × note d'axe ; finalPoints = axisPoints × poids de l'axe ;
//  - plafonds du vault : le plus bas porte l'écart note brute − plafond, les autres 0 point.

import type { Config } from '../config.js';
import type { Alert, Axis, Incident, ScoreOutput, Snapshot, VaultData, VaultScore } from '../types.js';
import { applyCaps, prorate, toAlert, type Pen } from './alerts.js';
import { vaultCaps } from './caps.js';
import { collateralAxis } from './collateral.js';
import { makeCtx, type Ctx, type Suspension } from './context.js';
import { curatorScore, evalCurator, timelockPen } from './curator.js';
import { liquidityBase } from './liquidity.js';
import { round, sum } from './math.js';
import { AXES, axisWeights, gradeOf, scorePosition, type PositionInputs } from './position.js';
import { yieldPens } from './yield.js';

export { AXES, axisWeights, gradeOf } from './position.js';

/** Entrées de la note par position, calculées une fois par vault. */
export function positionInputs(ctx: Ctx, v: VaultData): { inputs: PositionInputs; col: ReturnType<typeof collateralAxis>; flat: Record<'yield' | 'curator', Pen[]>; info: Pen[] } {
  const col = collateralAxis(ctx, v);
  const flat = {
    yield: prorate(yieldPens(ctx, v, col.elements)),
    curator: prorate([...evalCurator(ctx, v.curatorId).pens, ...[timelockPen(ctx, v)].filter((p): p is Pen => p !== null)]),
  };
  const { caps, info } = vaultCaps(ctx, v, col.elements);
  const base = liquidityBase(ctx, v, col.elements);
  const inputs: PositionInputs = {
    withdrawableUsd: v.withdrawableUsd, tvlUsd: v.tvlUsd, ...base,
    axes: { collateral: col.score, yield: 100 - sum(flat.yield.map((p) => p.points)), curator: 100 - sum(flat.curator.map((p) => p.points)) },
    caps,
  };
  return { inputs, col, flat, info };
}

export function scoreVault(ctx: Ctx, v: VaultData): VaultScore {
  const cfg = ctx.cfg;
  const d = cfg.rounding.decimals.value;
  const W = axisWeights(cfg);
  const r = (x: number) => round(x, d);

  const { inputs, col, flat, info } = positionInputs(ctx, v);
  const liqOn = cfg.useLiquidityScores;
  const positions = liqOn ? cfg.liquidity.presetsUsd.values.map((amt) => scorePosition(cfg, inputs, amt)) : [];
  let ref: { score: number; grade: string; rawScore: number; liquidityScore: number | null; alerts: Alert[] };
  if (liqOn) {
    ref = positions.find((p) => p.amountUsd === cfg.liquidity.referenceUsd.value) ?? scorePosition(cfg, inputs, cfg.liquidity.referenceUsd.value);
  } else {
    // R6 : pas d'axe liquidité ; note brute sur les trois autres axes (poids renormalisés), puis plafonds.
    const raw = W.collateral * inputs.axes.collateral + W.yield * inputs.axes.yield + W.curator * inputs.axes.curator;
    const capPens = applyCaps(inputs.caps, raw, 'cap', null, null);
    const sc = r(raw - sum(capPens.map((p) => p.points)));
    ref = { score: sc, grade: gradeOf(cfg, sc), rawScore: r(raw), liquidityScore: null, alerts: capPens.map((p) => toAlert(cfg, p, r(p.points), r(p.points))) };
  }

  const alerts: Alert[] = [];
  const marketFinal = new Map<string, number>();
  for (const x of col.pens) {
    const fp = x.axisPoints * W.collateral;
    alerts.push(toAlert(cfg, x.pen, r(x.axisPoints), r(fp)));
    marketFinal.set(x.pen.id, fp);
  }
  for (const ax of ['yield', 'curator'] as const) {
    for (const p of flat[ax]) alerts.push(toAlert(cfg, p, r(p.points), r(p.points * W[ax])));
  }
  alerts.push(...ref.alerts);
  for (const p of info) alerts.push(toAlert(cfg, p, 0, 0));

  const axisScore: Record<Axis, number | null> = { collateral: inputs.axes.collateral, liquidity: ref.liquidityScore, yield: inputs.axes.yield, curator: inputs.axes.curator };
  alerts.sort((a, b) => b.finalPoints - a.finalPoints || a.id.localeCompare(b.id));
  return {
    key: v.key,
    score: ref.score,
    grade: ref.grade,
    rawScore: ref.rawScore,
    axes: Object.fromEntries(AXES.map((a) => { const s = axisScore[a]; return [a, s === null ? null : { score: r(s), weight: W[a] }]; })) as VaultScore['axes'],
    caps: inputs.caps.map((c) => ({ id: c.id, max: c.max, message: c.message })),
    alerts,
    markets: col.markets.map((m) => ({
      ...m,
      score: r(m.score),
      alerts: m.alerts.map((a) => ({ ...a, axisPoints: r(a.axisPoints), finalPoints: r(marketFinal.get(a.id) ?? 0) })),
    })).sort((a, b) => b.share - a.share),
    positions: positions.map((p) => ({ amountUsd: p.amountUsd, score: p.score, grade: p.grade, liquidityScore: p.liquidityScore, rawScore: p.rawScore })),
  };
}

/**
 * `suspensions` : registre data/suspensions.json (R9), passé en entrée pour garder le scoring pur.
 * null : registre indisponible, signalé dans chaque vault par une alerte info.
 */
export function scoreSnapshot(snap: Snapshot, incidents: Incident[], cfg: Config, suspensions: Suspension[] | null = []): ScoreOutput {
  const ctx = makeCtx(snap, incidents, cfg, suspensions);
  const vaults = snap.vaults.map((v) => scoreVault(ctx, v));
  const curatorIds = [...new Set([...snap.curators.map((c) => c.id), ...snap.vaults.map((v) => v.curatorId)])].sort();
  return { generatedAt: snap.generatedAt, configVersion: cfg.version, vaults, curators: curatorIds.map((id) => curatorScore(ctx, id)) };
}

export { makeCtx, type Suspension } from './context.js';
export { isPendlePT } from './pt.js';
