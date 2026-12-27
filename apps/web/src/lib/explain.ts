// Methodology explanations: alert -> rule link, and a worked example taken from the data.
import type { Alert, Axis, VaultData, VaultScore } from '@morphowatcher/core/types.ts';
import { config } from '@morphowatcher/core/config.ts';
import { AXES, axisScore } from './vault.ts';
import { fmtNum, fmtPct, fmtUsd } from './format.ts';

export { ruleAnchor } from './rules.ts';

export interface ExampleAxis {
  axis: Axis;
  score: number;
  weight: number;
  alerts: Alert[];
  lossOnAxis: number;   // 100 − axis score
  lossOnScore: number;  // Σ finalPoints of the axis
}

export interface Example {
  key: string;
  axes: ExampleAxis[];
  caps: Alert[];
  /** Coefficient applied to each market in the collateral axis (0.7 × share + 0.3 if worst market), derived from the alerts. */
  marketCoef: Map<string, number>;
}

/**
 * Picks a readable example vault: TVL ≥ $1M, every scored axis losing points, few alerts,
 * no cap (caps have their own example). Largest first.
 */
export function pickExample(vaults: { data: VaultData; score: VaultScore }[]): { data: VaultData; score: VaultScore } | null {
  const ok = (v: { data: VaultData; score: VaultScore }, maxAlerts: number, allAxes: boolean) => {
    const s = v.score;
    const active = s.alerts.filter((a) => a.finalPoints > 0.005);
    if (s.alerts.some((a) => a.axis === 'cap' && a.finalPoints > 0)) return false;
    if ((v.data.tvlUsd ?? 0) < 1e6 || active.length > maxAlerts || active.length < 3) return false;
    const losing = AXES.filter((ax) => axisScore(s, ax) < 99.995).length;
    return allAxes ? losing === AXES.length : losing >= AXES.length - 1;
  };
  const byTvl = [...vaults].sort((a, b) => (b.data.tvlUsd ?? 0) - (a.data.tvlUsd ?? 0));
  return byTvl.find((v) => ok(v, 12, true)) ?? byTvl.find((v) => ok(v, 16, false)) ?? byTvl[0] ?? null;
}

export function explainScore(s: VaultScore): Example {
  const axes = AXES.map((axis) => {
    const alerts = s.alerts.filter((a) => a.axis === axis && (a.finalPoints > 0 || a.axisPoints > 0)).sort((a, b) => b.finalPoints - a.finalPoints);
    const score = axisScore(s, axis);
    return { axis, score, weight: s.axes[axis]?.weight ?? 0, alerts, lossOnAxis: 100 - score, lossOnScore: alerts.reduce((t, a) => t + a.finalPoints, 0) };
  });
  const marketCoef = new Map<string, number>();
  for (const m of s.markets) {
    for (const ma of m.alerts) {
      const va = s.alerts.find((a) => a.id === ma.id);
      if (va && ma.axisPoints > 0.01) { marketCoef.set(m.market, va.axisPoints / ma.axisPoints); break; }
    }
  }
  return { key: s.key, axes, caps: s.alerts.filter((a) => a.axis === 'cap' && a.finalPoints > 0), marketCoef };
}

export interface AggMarket { market: string; share: number; w: number; score: number; eligible: boolean }
export interface AggExample {
  key: string;
  markets: AggMarket[];
  mean: number;
  worst: AggMarket | null;
  computed: number;
  published: number;
  /** What the worst-market term costs compared with the mean alone, in axis points. */
  worstCost: number;
}

/**
 * Recomputes a vault's collateral axis from the published market scores
 * (vaults with no idle and no unknown allocation, so the markets are the whole composition).
 */
export function aggregate(s: VaultScore, meanW: number, worstW: number, minShare: number): AggExample | null {
  const total = s.markets.reduce((t, m) => t + m.share, 0);
  if (!(total > 0)) return null;
  const markets = s.markets.map((m) => ({ market: m.market, share: m.share, w: m.share / total, score: m.score, eligible: m.share / total >= minShare }));
  const mean = markets.reduce((t, m) => t + m.w * m.score, 0);
  const worst = markets.filter((m) => m.eligible).sort((a, b) => a.score - b.score)[0] ?? null;
  const computed = worst ? meanW * mean + worstW * worst.score : mean;
  return { key: s.key, markets: [...markets].sort((a, b) => b.w - a.w), mean, worst, computed, published: axisScore(s, 'collateral'), worstCost: mean - computed };
}

/** Vaults made only of scored markets (no idle, nothing unknown). */
function marketsOnly(v: VaultData): boolean {
  return v.idleShare <= 0 && v.unknownShare <= 0 && v.allocations.every((a) => a.market !== null);
}

/** Real example: the largest vault where the worst market costs at least `minCost` axis points, recomputation checked. */
export function pickAggregationExample(vaults: { data: VaultData; score: VaultScore }[], meanW: number, worstW: number, minShare: number, minCost = 3) {
  const cands = [...vaults].filter((v) => marketsOnly(v.data)).sort((a, b) => (b.data.tvlUsd ?? 0) - (a.data.tvlUsd ?? 0));
  for (const v of cands) {
    const a = aggregate(v.score, meanW, worstW, minShare);
    if (a && a.markets.length >= 2 && a.markets.length <= 8 && a.worstCost >= minCost && Math.abs(a.computed - a.published) < 0.05) return { v, a };
  }
  return null;
}

/** Limit: a market below the threshold, scored worse than the chosen worst market, escapes the worst-market term. */
export function pickThresholdEscape(vaults: { data: VaultData; score: VaultScore }[], meanW: number, worstW: number, minShare: number, prefer?: RegExp) {
  const found: { v: { data: VaultData; score: VaultScore }; a: AggExample; escaped: AggMarket[] }[] = [];
  for (const v of vaults) {
    if (!marketsOnly(v.data)) continue;
    const a = aggregate(v.score, meanW, worstW, minShare);
    if (!a || Math.abs(a.computed - a.published) >= 0.05) continue;
    const ref = a.worst?.score ?? Infinity;
    const escaped = a.markets.filter((m) => !m.eligible && m.score < ref && m.w >= minShare * 0.5);
    if (escaped.length > 0) found.push({ v, a, escaped });
  }
  found.sort((x, y) => Number(prefer?.test(y.v.data.name) ?? 0) - Number(prefer?.test(x.v.data.name) ?? 0) || (y.v.data.tvlUsd ?? 0) - (x.v.data.tvlUsd ?? 0));
  return found[0] ?? null;
}

/** R8 non-stable collateral formula, every number read from the config. */
export function nonStableFormula(): { score: string; volume: string; ratio: string } {
  const N = config.collateral.nonStable;
  const wv = N.volumeWeight.value, wr = N.ratioWeight.value;
  const t = wv + wr;
  const exp = N.ratioCurveExponent.value;
  const inner = `R / ${fmtNum(N.ratioHalfDays.value, 0)}`;
  return {
    score: `${fmtPct(wv / t, 0)} volume part + ${fmtPct(wr / t, 0)} deposit / volume part`,
    volume: `100 × log10(V / ${fmtUsd(N.volumeFloorUsd.value)}) / log10(${fmtUsd(N.volumeCeilingUsd.value)} / ${fmtUsd(N.volumeFloorUsd.value)}), between 0 and 100`,
    ratio: `100 × 0.5^(${exp === 1 ? inner : `(${inner})^${fmtNum(exp, 2)}`})`,
  };
}
