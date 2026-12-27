// English number and date formatting. A missing value is never shown as 0: callers test
// `null` and show "n/a" (ND component) with the reason when it is known.

const LOCALE = 'en-US';

const nf = (min: number, max: number) => new Intl.NumberFormat(LOCALE, { minimumFractionDigits: min, maximumFractionDigits: max });
const NF0 = nf(0, 0);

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

/** Axis or overall score out of 100: whole number, one decimal if it has one. */
export function fmtScore(x: number): string {
  return nf(0, 1).format(x);
}

/** Share of a vault: "<0.1%" for dust, ">99.9%" when not quite all, 1 decimal below 10%, whole percent above. */
export function fmtShare(x: number): string {
  if (x > 0 && x < 0.001) return '<0.1%';
  if (x < 1 && x > 0.999) return '>99.9%';
  if (x < 1 && x >= 0.995) return `${(Math.floor(x * 1000) / 10).toFixed(1)}%`;
  return `${(x * 100).toFixed(x < 0.0995 && x > 0 ? 1 : 0)}%`;
}

export function fmtNum(x: number, digits = 2): string {
  return nf(0, digits).format(x);
}

const DATE = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function fmtDate(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? DATE.format(t) : iso;
}

export function fmtUnixDate(sec: number): string {
  return DATE.format(sec * 1000);
}

export function shortAddr(a: string): string {
  return a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}

/** Whole days between an ISO date and the data date; null if unreadable. */
export function ageDaysIso(iso: string, now: string): number | null {
  const a = Date.parse(iso), b = Date.parse(now);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.floor((b - a) / 86_400_000) : null;
}
