// Detail of an external stability score (Revision 4, R10), from core's PharosBreakdown, laid out as the
// rows of a table whose arithmetic lands on the published score:
//   pillars (weight × score) → weighted mean → headroom → × peg multiplier → − deployment
//   → + adjustments → pre-cap score → caps → final score (rounded).
// Core already checks each equality (otherwise breakdown = null); the site checks again that the chain
// lands on the published score and shows "detail unavailable" otherwise. All text in it is untrusted.
import type { AssetData, PharosBreakdown } from '@morphowatcher/core/types.ts';

export const PILLAR_LABEL: Record<string, string> = { backing: 'Backing', exit: 'Exit', control: 'Control' };
export const pillarLabel = (p: string) => PILLAR_LABEL[p] ?? p.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

export interface StabilityRow {
  kind: 'pillar' | 'unknown-pillar' | 'subtotal' | 'step' | 'cap' | 'final';
  label: string;
  /** Pillars: score out of 100 (shown as a bar). */
  score?: number;
  weight?: number;
  /** Change brought by this row (pillar: weight × score). */
  points?: number;
  /** Running score after this row. */
  after?: number;
  detail?: string;
  reason?: string | null;
  binding?: boolean;
}

const close = (a: number, b: number, tol = 0.011) => Math.abs(a - b) <= tol;

/** The rows, or null when the detail is absent or does not land on the published score. */
export function stabilityRows(a: AssetData | null): { rows: StabilityRow[]; b: PharosBreakdown } | null {
  const p = a?.pharos;
  const b = p?.breakdown ?? null;
  if (!p || !b || p.score === null) return null;
  if (b.finalScore !== p.score) return null;
  const sumP = [...b.pillars, ...b.pillarsPricedUnknown].reduce((t, x) => t + x.weight * x.score, 0);
  if (!close(sumP, b.weightedMean)) return null;
  if (!close(b.qualityScore * b.pegMultiplier, b.baseScore)) return null;
  if (!close(b.baseScore - b.deploymentPoints, b.deploymentAdjustedScore)) return null;
  if (!close(b.deploymentAdjustedScore + b.adjustments.reduce((t, x) => t + x.points, 0), b.preCapScore)) return null;
  const capped = Math.min(b.preCapScore, ...b.caps.map((c) => c.limit));
  if (Math.round(capped) !== b.finalScore) return null;

  const rows: StabilityRow[] = [];
  for (const x of b.pillars) rows.push({ kind: 'pillar', label: pillarLabel(x.pillar), score: x.score, weight: x.weight, points: x.weight * x.score });
  for (const x of b.pillarsPricedUnknown) rows.push({ kind: 'unknown-pillar', label: pillarLabel(x.pillar), score: x.score, weight: x.weight, points: x.weight * x.score, reason: x.reason });
  rows.push({ kind: 'subtotal', label: 'Weighted mean', after: b.weightedMean });
  if (!close(b.qualityScore, b.weightedMean, 0.005)) {
    rows.push({ kind: 'step', label: 'Headroom', points: b.qualityScore - b.weightedMean, after: b.qualityScore,
      detail: `brought toward the weakest pillar (${pillarLabel(b.headroom.weakestPillar)}, ${fmt(b.headroom.weakestScore)}) + ${fmt(b.headroom.points)}` });
  }
  if (b.pegMultiplier !== 1) rows.push({ kind: 'step', label: 'Peg multiplier', points: b.baseScore - b.qualityScore, after: b.baseScore, detail: `× ${b.pegMultiplier}` });
  if (b.deploymentPoints !== 0) rows.push({ kind: 'step', label: 'Deployment', points: -b.deploymentPoints, after: b.deploymentAdjustedScore });
  let cur = b.deploymentAdjustedScore;
  for (const x of b.adjustments) { cur += x.points; rows.push({ kind: 'step', label: x.label, points: x.points, after: cur }); }
  if (b.adjustments.length > 0 || rows[rows.length - 1]?.after !== b.preCapScore) rows.push({ kind: 'subtotal', label: 'Before caps', after: b.preCapScore });
  for (const c of b.caps) rows.push({ kind: 'cap', label: `Cap: ${c.kind.replace(/[-_]+/g, ' ')}`, after: c.limit, binding: c.binding, reason: c.reason, detail: `at most ${fmt(c.limit)}` });
  rows.push({ kind: 'final', label: 'Final score (rounded)', after: b.finalScore });
  return { rows, b };
}

function fmt(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(1);
}
