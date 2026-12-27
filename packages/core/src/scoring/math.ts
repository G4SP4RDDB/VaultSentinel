import type { Curve } from '../config.js';

export const DAY_SECONDS = 86_400;

/** Linear interpolation over [x, penalty] points, clamped at both ends. */
export function interpolate(c: Curve, x: number): number {
  const pts = [...c.points].sort((a, b) => a[0] - b[0]);
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last) throw new Error(`empty curve: ${c.label}`);
  if (Number.isNaN(x)) throw new Error(`NaN value for curve ${c.label}`);
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x0, y0] = pts[i - 1]!;
    if (x <= x1) return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return last[1];
}

/** Quantile with linear interpolation (R-7 method). */
export function quantile(values: number[], q: number): number {
  if (values.length === 0) throw new Error('quantile of an empty series');
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

export function median(values: number[]): number { return quantile(values, 0.5); }

export function stdev(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const m = values.reduce((a, b) => a + b, 0) / n;
  return Math.sqrt(values.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
}

export function round(x: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(x * f) / f;
}

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

/** History time in seconds: accepts seconds or milliseconds. */
export function toSeconds(t: number): number { return t > 1e11 ? t / 1000 : t; }
export function dayIndex(t: number): number { return Math.floor(toSeconds(t) / DAY_SECONDS); }

// ---------- English formatting (messages shown on the site) ----------
const MINUS = '−';

function fmt(x: number, maxDigits: number, minDigits = 0): string {
  const s = new Intl.NumberFormat('en-US', { maximumFractionDigits: maxDigits, minimumFractionDigits: minDigits }).format(x);
  return s.replace('-', MINUS);
}

/** 0.34 -> "34%"; more digits for small values. */
export function pct(ratio: number, digits?: number): string {
  const v = ratio * 100;
  const d = digits ?? (Math.abs(v) >= 10 ? 0 : Math.abs(v) >= 1 ? 1 : 2);
  return `${fmt(v, d)}%`;
}

/** Signed drop: 0.2 -> "−20%". */
export function drop(ratio: number): string { return `${MINUS}${pct(ratio)}`; }

/** 1,234,567 -> "$1.2M". */
export function usd(x: number): string {
  const a = Math.abs(x);
  const sign = x < 0 ? MINUS : '';
  if (a >= 1e9) return `${sign}$${fmt(a / 1e9, 1)}B`;
  if (a >= 1e6) return `${sign}$${fmt(a / 1e6, 1)}M`;
  if (a >= 1e3) return `${sign}$${fmt(a / 1e3, 0)}k`;
  return `${sign}$${fmt(a, 0)}`;
}

export function num(x: number, digits = 2): string { return fmt(x, digits); }

/** Multiple: 5.54 -> "5.5x". */
export function times(x: number, digits = 1): string { return `${fmt(x, digits)}x`; }

/** APY points: 0.012 -> "1.2 points". */
export function apyPoints(x: number): string {
  const v = x * 100;
  return `${fmt(v, Math.abs(v) >= 10 ? 0 : 1)} point${Math.abs(v) === 1 ? '' : 's'}`;
}

export function days(d: number): string {
  const v = Math.round(d);
  return `${fmt(v, 0)} day${v === 1 ? '' : 's'}`;
}

export function duration(seconds: number): string {
  if (seconds < 3600) return `${fmt(seconds / 60, 0)} min`;
  if (seconds < DAY_SECONDS) return `${fmt(seconds / 3600, 1)} h`;
  const d = seconds / DAY_SECONDS;
  return `${fmt(d, 1)} day${d === 1 ? '' : 's'}`;
}

export function pts(x: number): string { return `${fmt(x, 1)} pt${Math.abs(x) === 1 ? '' : 's'}`; }

/** English date from a history time (seconds or milliseconds): "December 16, 2026". */
export function dateEn(t: number): string {
  return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(toSeconds(t) * 1000));
}
