// Display calculations for a vault page: score breakdown and exposure rows.
// No risk calculation here: we only group and add up what the scoring produces.
import type { Alert, Axis, Key, MarketData, MarketScore, VaultData, VaultScore } from '@morphowatcher/core/types.ts';
import { config } from '@morphowatcher/core/config.ts';
import { activeAxes, axisWeights } from '@morphowatcher/core/scoring/position.ts';

/** Axes that count in the score (R6: no liquidity axis while config.useLiquidityScores is false). */
export const AXES: Axis[] = activeAxes(config);
/** Effective weights from the config, renormalised over the active axes. */
export const WEIGHTS: Record<Axis, number> = axisWeights(config);

/** Score of an axis; NaN if the axis is switched off in this vault's scores. */
export const axisScore = (s: VaultScore, a: Axis): number => s.axes[a]?.score ?? Number.NaN;

export interface AxisBreakdown {
  axis: Axis;
  score: number;
  weight: number;
  /** (100 − axis score) × weight: what the axis takes off the score. */
  expectedLoss: number;
  /** Sum of the finalPoints of the axis alerts. */
  alertsLoss: number;
  alerts: Alert[];
}

export interface Breakdown {
  axes: AxisBreakdown[];
  caps: Alert[];
  capLoss: number;
  totalLoss: number;
  /** 100 − Σ finalPoints, to compare with the published score. */
  computed: number;
  /** |computed − score| ≤ 0.01 (explainability invariant). */
  consistent: boolean;
}

const byPoints = (a: Alert, b: Alert) => b.finalPoints - a.finalPoints || b.axisPoints - a.axisPoints || a.id.localeCompare(b.id);

export function breakdown(s: VaultScore): Breakdown {
  const axes = AXES.map((axis) => {
    const alerts = s.alerts.filter((a) => a.axis === axis).sort(byPoints);
    const ax = s.axes[axis];
    const score = ax?.score ?? Number.NaN;
    const weight = ax?.weight ?? 0;
    return { axis, score, weight, expectedLoss: (100 - score) * weight, alertsLoss: alerts.reduce((t, a) => t + a.finalPoints, 0), alerts };
  });
  const caps = s.alerts.filter((a) => a.axis === 'cap').sort(byPoints);
  const capLoss = caps.reduce((t, a) => t + a.finalPoints, 0);
  const totalLoss = s.alerts.reduce((t, a) => t + a.finalPoints, 0);
  const computed = 100 - totalLoss;
  return { axes, caps, capLoss, totalLoss, computed, consistent: Math.abs(computed - s.score) <= 0.01 };
}

export interface ExposureRow {
  id: string;            // ancre HTML
  kind: 'market' | 'idle' | 'unknown' | 'missing';
  market: Key | null;
  data: MarketData | null;
  score: MarketScore | null;
  label: string;         // API label for rows without a market
  share: number;
  supplyUsd: number | null;
  via: Key[];
}

/** Groups allocations by market; rows without a market stay separate, by label. */
export function exposure(v: VaultData, s: VaultScore, market: (k: Key) => MarketData | null): ExposureRow[] {
  const scores = new Map(s.markets.map((m) => [m.market, m] as const));
  const rows = new Map<string, ExposureRow>();
  for (const a of v.allocations) {
    const data = a.market ? market(a.market) : null;
    const kind: ExposureRow['kind'] = a.market === null ? 'unknown' : !data ? 'missing' : data.collateral === null ? 'idle' : 'market';
    const id = a.market ?? `${kind}:${a.label}`;
    const r = rows.get(id);
    if (r) {
      r.share += a.share;
      r.supplyUsd = r.supplyUsd === null || !Number.isFinite(a.supplyUsd) ? null : r.supplyUsd + a.supplyUsd;
      for (const x of a.via) if (!r.via.includes(x)) r.via.push(x);
    } else {
      rows.set(id, {
        id: `m-${id.replace(/[^a-z0-9]+/gi, '-').slice(0, 90)}`,
        kind: kind === 'unknown' && /idle/i.test(a.label) ? 'idle' : kind,
        market: a.market, data, score: a.market ? scores.get(a.market) ?? null : null,
        label: a.label, share: a.share, supplyUsd: Number.isFinite(a.supplyUsd) ? a.supplyUsd : null, via: [...a.via],
      });
    }
  }
  return [...rows.values()].sort((a, b) => b.share - a.share);
}

/** Anchor of a market's exposure row, to link an alert to its market. */
export function marketAnchor(k: Key): string {
  return `m-${k.replace(/[^a-z0-9]+/gi, '-').slice(0, 90)}`;
}

/** Delay used by the scoring: V1 "timelock", V2 the shortest of the non-abdicated risk functions. */
export function effectiveTimelock(v: VaultData, names: string[]): number | null {
  const t = v.timelocks.filter((x) => names.includes(x.name) && !x.abdicated);
  return t.length ? Math.min(...t.map((x) => x.seconds)) : null;
}

/** Share of the vault not lent: declared idle + allocations to markets with no collateral (idle). */
export function cashShare(v: VaultData, market: (k: Key) => MarketData | null): number {
  let s = Math.max(0, v.idleShare);
  for (const a of v.allocations) {
    if (!a.market) continue;
    const m = market(a.market);
    if (m && m.collateral === null) s += a.share;
  }
  return Math.min(1, s);
}

/** Median per axis: vaults on the same asset (address + chain) if there are at least `minPeers`, otherwise all. */
export function axisMedians(
  target: VaultData,
  all: { data: VaultData; score: VaultScore }[],
  minPeers = 5,
): { scope: 'asset' | 'all'; n: number; values: Partial<Record<Axis, number>> } {
  const peers = all.filter((v) => v.data.asset === target.asset);
  const pool = peers.length >= minPeers ? peers : all;
  const med = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
  };
  const values = Object.fromEntries(AXES.map((a) => [a, med(pool.map((v) => axisScore(v.score, a)).filter(Number.isFinite))])) as Partial<Record<Axis, number>>;
  return { scope: peers.length >= minPeers ? 'asset' : 'all', n: pool.length, values };
}
