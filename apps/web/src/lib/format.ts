// English number and date formatting. A missing value is never shown as 0: callers test
// `null` and show "n/a" (ND component) with the reason when it is known.

const LOCALE = 'en-US';

const nf = (min: number, max: number) => new Intl.NumberFormat(LOCALE, { minimumFractionDigits: min, maximumFractionDigits: max });
const NF0 = nf(0, 0);
const NF1 = nf(1, 1);
const NF2 = nf(2, 2);

export function isNum(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x);
}

/** Compact dollar amount: $12.3M, $512k, $950. */
export function fmtUsd(x: number): string {
  const a = Math.abs(x);
  const sign = x < 0 ? '−' : '';
  if (a >= 1e9) return `${sign}$${nf(0, a >= 1e10 ? 1 : 2).format(a / 1e9)}B`;
  if (a >= 1e6) return `${sign}$${nf(0, a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2).format(a / 1e6)}M`;
  if (a >= 1e3) return `${sign}$${nf(0, a >= 1e5 ? 0 : 1).format(a / 1e3)}k`;
  return `${sign}$${NF0.format(a)}`;
}

/** Fraction as a percentage: 0.1234 -> "12.3%". */
export function fmtPct(r: number, digits = 1): string {
  const a = Math.abs(r * 100);
  const d = a !== 0 && a < 1 && digits < 2 ? 2 : digits;
  return `${nf(d, d).format(r * 100)}%`;
}

/** Penalty points or score, 2 decimals. */
export function fmtPts(x: number): string {
  return NF2.format(x);
}

export function fmtScore(x: number): string {
  return NF1.format(x);
}

export function fmtNum(x: number, digits = 2): string {
  return nf(0, digits).format(x);
}

/** HHI (0-1) shown with 2 decimals. */
export function fmtHhi(x: number): string {
  return NF2.format(x);
}

const DATE = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });

export function fmtDate(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? DATE.format(t) : iso;
}

/** "Dec 16, 2026, 15:33 UTC". */
export function fmtDateTime(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? `${DATE.format(t)}, ${TIME.format(t)} UTC` : iso;
}

export function fmtUnixDate(sec: number): string {
  return DATE.format(sec * 1000);
}

/** Duration in seconds: "3 d", "12 h", "45 min", "none". */
export function fmtDuration(sec: number): string {
  if (sec <= 0) return 'none';
  const d = sec / 86400;
  if (d >= 1) return `${fmtNum(d, 1)} d`;
  const h = sec / 3600;
  if (h >= 1) return `${fmtNum(h, 1)} h`;
  return `${fmtNum(sec / 60, 0)} min`;
}

/** Age in days from a Unix timestamp, relative to the data date. */
export function ageDays(sec: number, nowIso: string): number {
  return Math.max(0, Math.floor((Date.parse(nowIso) / 1000 - sec) / 86400));
}

export function shortAddr(a: string): string {
  return a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}
