// Generic reading of packages/core/src/config.ts for the Methodology page:
// any parameter added to the config shows up without touching the site.
import type { Curve, ListParam, NumListParam, Param, TableParam, Unit } from '@morphowatcher/core/config.ts';
import { fmtDuration, fmtNum, fmtPct, fmtUsd } from './format.ts';

const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function isCurve(x: unknown): x is Curve {
  return obj(x) && Array.isArray(x['points']) && typeof x['label'] === 'string';
}
export function isParam(x: unknown): x is Param {
  return obj(x) && typeof x['value'] === 'number' && typeof x['unit'] === 'string' && typeof x['label'] === 'string';
}
export function isTable(x: unknown): x is TableParam {
  return obj(x) && obj(x['values']) && typeof x['label'] === 'string';
}
export function isList(x: unknown): x is ListParam {
  return obj(x) && Array.isArray(x['values']) && (x['values'] as unknown[]).every((v) => typeof v === 'string') && typeof x['label'] === 'string';
}
export function isNumList(x: unknown): x is NumListParam {
  return obj(x) && Array.isArray(x['values']) && (x['values'] as unknown[]).every((v) => typeof v === 'number') && typeof x['unit'] === 'string';
}
export function isGroup(x: unknown): x is Record<string, unknown> {
  return obj(x) && !isCurve(x) && !isParam(x) && !isTable(x) && !isList(x) && !isNumList(x);
}

export function fmtUnit(v: number, unit: Unit | string): string {
  switch (unit) {
    case 'ratio': return fmtPct(v, Math.abs(v) < 0.01 && v !== 0 ? 2 : Number.isInteger(v * 100) ? 0 : 1);
    case 'usd': return v === 0 ? '$0' : fmtUsd(v);
    case 'days': return `${fmtNum(v, 1)} d`;
    case 'apyPoints': return `${fmtNum(v * 100, 2)} APY pt`;
    case 'bps': return `${fmtNum(v, 0)} bps`;
    case 'multiple': return `${fmtNum(v, 2)}×`;
    case 'score': return `${fmtNum(v, 2)}/100`;
    case 'points': return `${fmtNum(v, 2)} pts`;
    case 'seconds': return fmtDuration(v);
    default: return fmtNum(v, 4);
  }
}

/** SVG path of a curve [x, penalty], in a w × h box with margins. */
export function curvePath(points: [number, number][], w = 220, h = 90): { d: string; dots: { x: number; y: number }[]; maxY: number } {
  const pad = { l: 26, r: 8, t: 8, b: 16 };
  const xs = points.map((p) => p[0]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const maxY = Math.max(1, ...points.map((p) => p[1]));
  const sx = (x: number) => pad.l + (maxX === minX ? 0 : ((x - minX) / (maxX - minX)) * (w - pad.l - pad.r));
  const sy = (y: number) => h - pad.b - (y / maxY) * (h - pad.t - pad.b);
  const dots = points.map(([x, y]) => ({ x: sx(x), y: sy(y) }));
  // Clamped at both ends: flat before the first point and after the last.
  const d = dots.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return { d, dots, maxY };
}

/** Titles of the config groups (leaves carry their own label). */
export const GROUP_TITLES: Record<string, string> = {
  aggregation: 'Market aggregation',
  history: 'Price history and shocks',
  lif: 'Liquidation incentive (LIF)',
  collateralAtRisk: 'Collateral at risk',
  exit: 'Exit liquidity',
  oracle: 'Oracle',
  badDebt: 'Bad debt',
  pharos: 'Stablecoins (stability grade, external source)',
  usePharos: 'Stability grades from an external source in use',
  nonStable: 'Non-stable collateral',
  marketCaps: 'Market caps',
  spike: 'Yield spike',
  surplus: 'Surplus over peers',
  volatility: 'Volatility',
  incidents: 'Incidents',
  timelock: 'Timelock',
  unrecognizedCollateral: 'Unrecognized collateral',
  unrealizedBadDebt: 'Unrealized bad debt',
  defaultedAsset: 'Defaulted asset',
  activeDepeg: 'Active depeg',
  severity: 'Alert severity',
  rounding: 'Rounding',
  vaultCaps: 'Vault caps',
};

/** First group whose key matches, breadth-first (for sections added to the config). */
export function findGroup(root: unknown, re: RegExp): { path: string; node: Record<string, unknown> } | null {
  const queue: { path: string; node: unknown }[] = [{ path: '', node: root }];
  while (queue.length) {
    const { path, node } = queue.shift()!;
    if (!isGroup(node)) continue;
    for (const [k, v] of Object.entries(node)) {
      const p = path ? `${path}.${k}` : k;
      if (re.test(k) && isGroup(v)) return { path: p, node: v };
      queue.push({ path: p, node: v });
    }
  }
  return null;
}

/** First scalar parameter whose full path matches. */
export function findParam(root: unknown, re: RegExp, path = ''): Param | null {
  if (isParam(root)) return re.test(path) ? root : null;
  if (!isGroup(root)) return null;
  for (const [k, v] of Object.entries(root)) {
    const r = findParam(v, re, path ? `${path}.${k}` : k);
    if (r) return r;
  }
  return null;
}

/**
 * Config path as displayed (anchors and <code>): the stability grade source is never
 * named on the site, not even in technical identifiers.
 */
export function displayPath(path: string): string {
  return path.replace(/pharos/gi, (m) => (m[0] === 'P' ? 'Stability' : 'stability'));
}

/**
 * Source status notes written by the data collection name the stability grade source;
 * the site never does.
 */
export function neutralSourceText(text: string): string {
  return text
    .replace(/\s*data:\s*pharos\s*\(MIT\)\s*;?/gi, ' ')
    .replace(/not covered by pharos/gi, 'not covered by the stability source')
    .replace(/pharos/gi, 'stability source')
    .trim();
}
