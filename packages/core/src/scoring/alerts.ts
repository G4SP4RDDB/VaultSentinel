import type { Config } from '../config.js';
import type { Alert, Axis, Key } from '../types.js';
import { num, sum } from './math.js';

export type Severity = Alert['severity'];

/** Pénalité avant attribution : `points` est exprimé sur l'échelle de son contenant (marché ou axe, 0-100). */
export interface Pen {
  id: string;
  axis: Axis | 'cap';
  message: string;
  value: number | null;
  points: number;
  market: Key | null;
  /** Sévérité imposée (données indisponibles, plafonds). Sinon déduite des points. */
  severity?: Severity;
}

export function severityOf(cfg: Config, points: number): Severity {
  if (points >= cfg.severity.critical.value) return 'critical';
  if (points >= cfg.severity.warning.value) return 'warning';
  return 'info';
}

/** Alerte « donnée indisponible » : 0 point, sévérité info, sauf pénalité explicite de la config. */
export function unavailable(id: string, axis: Axis | 'cap', message: string, market: Key | null = null, points = 0): Pen {
  return { id, axis, message: `${message}: data unavailable`, value: null, points, market, severity: points > 0 ? undefined : 'info' };
}

/**
 * Si la somme des pénalités dépasse `budget` (100), on les réduit au prorata pour que
 * le contenant reste à 0 au minimum et que la somme des points reste exacte.
 */
export const PRORATE_TAG = ' [reduced pro rata: combined penalties > ';

export function prorate(pens: Pen[], budget = 100): Pen[] {
  const total = sum(pens.map((p) => p.points));
  if (total <= budget) return pens;
  const k = budget / total;
  return pens.map((p) => ({ ...p, points: p.points * k, message: p.points > 0 ? `${p.message}${PRORATE_TAG}${budget}]` : p.message }));
}

export function toAlert(cfg: Config, p: Pen, axisPoints: number, finalPoints: number, severityPoints = axisPoints): Alert {
  return {
    id: p.id,
    axis: p.axis,
    severity: p.severity ?? severityOf(cfg, severityPoints),
    message: p.message,
    value: p.value,
    axisPoints,
    finalPoints,
    market: p.market,
  };
}

/**
 * Plafonds : le plus bas s'applique et porte l'écart restant ; les autres restent
 * visibles avec 0 point. Un plafond déjà au-dessus de la note ne retire rien.
 */
export function applyCaps(caps: { id: string; max: number; message: string }[], score: number, axis: Pen['axis'], mk: Key | null, name: string | null): Pen[] {
  if (caps.length === 0) return [];
  const sorted = [...caps].sort((a, b) => a.max - b.max);
  const low = sorted[0]!;
  const suffix = name ? ` (${name})` : '';
  const capTxt = (x: number) => num(x, Number.isInteger(x) ? 0 : 2);
  return sorted.map((cp, i) => {
    const binds = i === 0 && score > low.max;
    const pts = binds ? score - low.max : 0;
    const why = binds ? '' : i === 0 ? ' — no effect, score already lower' : ` — no effect, lower cap (${capTxt(low.max)}) applied`;
    return { id: cp.id, axis, market: mk, value: cp.max, points: pts, severity: binds ? 'critical' : 'warning', message: `cap ${capTxt(cp.max)}: ${cp.message}${why}${suffix}` } satisfies Pen;
  });
}

