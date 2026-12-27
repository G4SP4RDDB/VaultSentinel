// Note selon le montant déposé (axe liquidité dépendant de la position).
//
// Module pur, sans import Node : utilisé par le scoring (positions publiées dans scores.json)
// et par le navigateur (recalcul pour un montant saisi). Seule dépendance : la config et
// les helpers de formatage, eux aussi purs.
//
// Axe liquidité pour un dépôt P :
//  - sortie normale : P / montant retirable immédiatement (courbe normalExit ; rien de retirable → zeroWithdrawable) ;
//  - sortie en panique : part du vault retirable immédiatement (courbe panicExit), identique pour tous ;
//  - utilisation pondérée des marchés : indépendante de P, calculée par le scoring ;
//  - réduction au prorata si la somme dépasse 100 ; P > TVL : alerte d'information.
// Puis note brute = Σ poids × note d'axe, plafonds du vault (le plus bas porte l'écart), lettre.
// Invariant : 100 − Σ finalPoints (autres axes + alertes de position) = note, pour tout P.

import type { Config } from '../config.js';
import type { Alert, Axis, VaultData, VaultScore } from '../types.js';
import { applyCaps, PRORATE_TAG, prorate, toAlert, unavailable, type Pen } from './alerts.js';
import { interpolate, pct, round, sum, times, usd } from './math.js';

export const AXES: Axis[] = ['collateral', 'liquidity', 'yield', 'curator'];

/** Identifiants des alertes calculées ici (les autres alertes de liquidité ne dépendent pas de P). */
export const POSITION_ALERT_IDS = ['liquidity.normal-exit', 'liquidity.panic-exit', 'liquidity.above-tvl'] as const;
const UTILIZATION_ID = 'liquidity.utilization';

/** Axes that count in the score: liquidity only when liquidity scores are on (R6). */
export function activeAxes(cfg: Config): Axis[] {
  return AXES.filter((a) => a !== 'liquidity' || cfg.useLiquidityScores);
}

/** Effective weights, renormalised over the active axes; 0 for a switched-off axis. */
export function axisWeights(cfg: Config): Record<Axis, number> {
  const on = activeAxes(cfg);
  const total = sum(on.map((a) => cfg.axes[a].weight.value));
  return Object.fromEntries(AXES.map((a) => [a, on.includes(a) ? cfg.axes[a].weight.value / total : 0])) as Record<Axis, number>;
}

export function gradeOf(cfg: Config, score: number): string {
  for (const b of [...cfg.grades.boundaries].sort((x, y) => y.min - x.min)) if (score >= b.min) return b.grade;
  return cfg.grades.lowest;
}

export interface PositionInputs {
  withdrawableUsd: number | null;
  tvlUsd: number | null;
  /** Pénalité d'utilisation brute (avant prorata), null si non mesurée ou nulle. */
  utilization: { value: number; points: number; message: string } | null;
  /** Autres alertes de l'axe liquidité, indépendantes de P (données indisponibles, 0 point). */
  liquidityInfo: Pen[];
  /** Notes des trois autres axes (0-100). */
  axes: { collateral: number; yield: number; curator: number };
  /** Plafonds du vault déclenchés (qu'ils s'appliquent ou non). */
  caps: { id: string; max: number; message: string }[];
}

export interface PositionResult {
  amountUsd: number;
  liquidityScore: number;
  rawScore: number;
  score: number;
  grade: string;
  /** Alertes de l'axe liquidité puis des plafonds, points non arrondis dans `pens`, arrondis dans `alerts`. */
  pens: { pen: Pen; axisPoints: number; finalPoints: number }[];
  alerts: Alert[];
}

/** Pénalités de l'axe liquidité pour un dépôt de `amountUsd` (avant prorata). */
export function positionLiquidityPens(cfg: Config, inp: PositionInputs, amountUsd: number): Pen[] {
  const L = cfg.liquidity;
  const AX = 'liquidity' as const;
  const pens: Pen[] = [];
  const P = usd(amountUsd);
  const w = inp.withdrawableUsd;
  const tvl = inp.tvlUsd;

  // Sortie normale
  if (w === null) pens.push(unavailable('liquidity.normal-exit', AX, `amount withdrawable right now, exit of a ${P} deposit not measured`));
  else if (w <= 0) pens.push({ id: 'liquidity.normal-exit', axis: AX, market: null, value: null, points: L.zeroWithdrawable.value, message: `nothing is withdrawable right now: a ${P} deposit cannot exit immediately` });
  else {
    const ratio = amountUsd / w;
    const p = interpolate(L.normalExit, ratio);
    const how = ratio < 1 ? `${pct(ratio)} of the amount withdrawable right now (${usd(w)})` : `${times(ratio, ratio >= 10 ? 0 : 1)} the amount withdrawable right now (${usd(w)}): cannot exit in one go`;
    if (p > 0) pens.push({ id: 'liquidity.normal-exit', axis: AX, market: null, value: ratio, points: p, message: `${P} deposit: ${how}` });
  }

  // Sortie en panique
  if (w === null || tvl === null) pens.push(unavailable('liquidity.panic-exit', AX, 'share withdrawable right now'));
  else if (tvl <= 0) pens.push(unavailable('liquidity.panic-exit', AX, 'share withdrawable right now (zero TVL)'));
  else {
    const share = Math.min(1, Math.max(0, w / tvl));
    const p = interpolate(L.panicExit, share);
    if (p > 0) pens.push({ id: 'liquidity.panic-exit', axis: AX, market: null, value: share, points: p, message: `only ${pct(share)} of the vault is withdrawable right now (${usd(w)} of ${usd(tvl)}): in a bank run, this liquidity goes first` });
  }

  // Utilisation (indépendante de P)
  if (inp.utilization) pens.push({ id: UTILIZATION_ID, axis: AX, market: null, value: inp.utilization.value, points: inp.utilization.points, message: inp.utilization.message });
  pens.push(...inp.liquidityInfo);

  // Dépôt supérieur à la TVL
  if (tvl !== null && amountUsd > tvl) pens.push({ id: 'liquidity.above-tvl', axis: AX, market: null, value: amountUsd, points: 0, severity: 'info', message: `${P} deposit exceeds the vault's TVL (${usd(tvl)}): it would become most of the vault` });
  return pens;
}

export function scorePosition(cfg: Config, inp: PositionInputs, amountUsd: number): PositionResult {
  const W = axisWeights(cfg);
  const d = cfg.rounding.decimals.value;
  const r = (x: number) => round(x, d);
  const liq = prorate(positionLiquidityPens(cfg, inp, amountUsd));
  const liquidityScore = 100 - sum(liq.map((p) => p.points));
  const raw = W.collateral * inp.axes.collateral + W.liquidity * liquidityScore + W.yield * inp.axes.yield + W.curator * inp.axes.curator;
  const capPens = applyCaps(inp.caps, raw, 'cap', null, null);
  const score = raw - sum(capPens.map((p) => p.points));
  const pens = [
    ...liq.map((p) => ({ pen: p, axisPoints: p.points, finalPoints: p.points * W.liquidity })),
    ...capPens.map((p) => ({ pen: p, axisPoints: p.points, finalPoints: p.points })),
  ];
  const sc = r(score);
  return {
    amountUsd, liquidityScore: r(liquidityScore), rawScore: r(raw), score: sc, grade: gradeOf(cfg, sc), pens,
    alerts: pens.map((x) => toAlert(cfg, x.pen, r(x.axisPoints), r(x.finalPoints))),
  };
}

/**
 * Reconstitue les entrées à partir d'un vault publié (scores.json) et de ses données (snapshot),
 * pour recalculer la note à n'importe quel montant dans le navigateur.
 */
export function positionInputsFrom(cfg: Config, v: Pick<VaultData, 'withdrawableUsd' | 'tvlUsd'>, vs: Pick<VaultScore, 'axes' | 'alerts' | 'caps'>): PositionInputs {
  const managed = new Set<string>(POSITION_ALERT_IDS);
  let utilization: PositionInputs['utilization'] = null;
  const liquidityInfo: Pen[] = [];
  for (const a of vs.alerts) {
    if (a.axis !== 'liquidity' || managed.has(a.id)) continue;
    const message = a.message.includes(PRORATE_TAG) ? a.message.slice(0, a.message.indexOf(PRORATE_TAG)) : a.message;
    if (a.id === UTILIZATION_ID && a.value !== null) utilization = { value: a.value, points: interpolate(cfg.liquidity.utilization, a.value), message };
    else liquidityInfo.push({ id: a.id, axis: 'liquidity', message, value: a.value, points: 0, market: a.market, severity: a.severity });
  }
  return {
    withdrawableUsd: v.withdrawableUsd, tvlUsd: v.tvlUsd, utilization, liquidityInfo,
    axes: { collateral: vs.axes.collateral?.score ?? 0, yield: vs.axes.yield?.score ?? 0, curator: vs.axes.curator?.score ?? 0 },
    caps: vs.caps.map((c) => ({ id: c.id, max: c.max, message: c.message })),
  };
}
