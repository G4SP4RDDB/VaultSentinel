export const DAY_SECONDS = 86_400;

export function median(values: number[]): number {
  if (values.length === 0) throw new Error('median of an empty series');
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function round(x: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(x * f) / f;
}

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

/** History time in seconds: accepts seconds or milliseconds. */
export function toSeconds(t: number): number { return t > 1e11 ? t / 1000 : t; }
export function dayIndex(t: number): number { return Math.floor(toSeconds(t) / DAY_SECONDS); }

// ---------- English formatting (reasons shown on the site) ----------
const MINUS = '−';

function fmt(x: number, maxDigits: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: maxDigits }).format(x).replace('-', MINUS);
}

/** 0.34 -> "34%"; more digits for small values. */
export function pct(ratio: number): string {
  const v = ratio * 100;
  const a = Math.abs(v);
  return `${fmt(v, a >= 10 ? 0 : a >= 1 ? 1 : 2)}%`;
}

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

/** English date from a history time (seconds or milliseconds): "December 16, 2026". */
export function dateEn(t: number): string {
  return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(toSeconds(t) * 1000));
}
