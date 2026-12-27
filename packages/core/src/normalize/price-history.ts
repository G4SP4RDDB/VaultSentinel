// Daily USD price history per asset, in data/history/prices/{chainId}-{address}.json.
// Backfilled once from GraphQL (365 days), then completed daily from the REST price.
// One point per UTC day. Past days are never rewritten; only the current (incomplete) day is
// replaced by a newer REST observation. Gaps and suspicious points are reported, never altered.

import fs from 'node:fs';
import path from 'node:path';
import { PRICE_JUMP_SUSPICIOUS } from '../sources/config.js';

export const DAY = 86400;
export const dayStart = (tSec: number) => Math.floor(tSec / DAY) * DAY;

export interface StoredPoint {
  t: number; // UTC day start, seconds
  p: number;
  src: 'gql' | 'rest';
}
export interface PriceFile {
  key: string;
  symbol: string;
  /** Set once a GraphQL backfill succeeded for this asset (even if it returned fewer than 365 days). */
  backfilledAt: string | null;
  points: StoredPoint[];
}

export interface HistoryIssue {
  key: string;
  kind: 'gap' | 'non_positive' | 'jump';
  t: number;
  detail: string;
}

export function fileFor(dir: string, key: string): string {
  const [c, a] = key.split(':');
  return path.join(dir, `${c}-${a}.json`);
}

export function readPriceFile(dir: string, key: string, symbol: string): PriceFile {
  try {
    const j = JSON.parse(fs.readFileSync(fileFor(dir, key), 'utf8')) as PriceFile;
    if (Array.isArray(j.points)) return j;
  } catch {
    /* new file */
  }
  return { key, symbol, backfilledAt: null, points: [] };
}

export function writePriceFile(dir: string, f: PriceFile) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(fileFor(dir, f.key), JSON.stringify(f, null, 0) + '\n');
}

/**
 * Merge new points into a series, one per UTC day.
 * - an existing past day is kept as is (first writer wins);
 * - the current day (todayStart) is replaced by an incoming REST point (latest observation);
 * - several incoming points on the same day: the last one wins for today, the first otherwise.
 */
export function mergePoints(existing: StoredPoint[], incoming: StoredPoint[], todayStart: number): StoredPoint[] {
  const m = new Map<number, StoredPoint>();
  for (const p of existing) {
    const d = dayStart(p.t);
    if (!m.has(d)) m.set(d, { ...p, t: d });
  }
  for (const p of incoming) {
    if (!Number.isFinite(p.p)) continue;
    const d = dayStart(p.t);
    if (d > todayStart) continue; // future-dated: ignore
    const cur = m.get(d);
    if (!cur || (d === todayStart && p.src === 'rest')) m.set(d, { ...p, t: d });
  }
  return [...m.values()].sort((a, b) => a.t - b.t);
}

/** Report gaps (missing days inside the series), non-positive prices and day-over-day jumps. */
export function checkSeries(key: string, pts: StoredPoint[]): HistoryIssue[] {
  const out: HistoryIssue[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    if (!(p.p > 0)) out.push({ key, kind: 'non_positive', t: p.t, detail: `price ${p.p}` });
    const prev = pts[i - 1];
    if (!prev) continue;
    const days = Math.round((p.t - prev.t) / DAY);
    if (days > 1) out.push({ key, kind: 'gap', t: prev.t + DAY, detail: `${days - 1} missing day(s)` });
    if (prev.p > 0 && p.p > 0) {
      const r = p.p / prev.p;
      if (r > 1 + PRICE_JUMP_SUSPICIOUS || r < 1 / (1 + PRICE_JUMP_SUSPICIOUS))
        out.push({ key, kind: 'jump', t: p.t, detail: `x${r.toFixed(3)} vs previous day (${prev.p} -> ${p.p})` });
    }
  }
  return out;
}

/** Last `days` days, as {t, p} ascending, for the snapshot. */
export function window(pts: StoredPoint[], nowSec: number, days: number): { t: number; p: number }[] {
  const from = dayStart(nowSec) - (days - 1) * DAY;
  return pts.filter((p) => p.t >= from).map((p) => ({ t: p.t, p: p.p }));
}

/** True when the file lacks the GraphQL backfill (never succeeded). */
export function needsBackfill(f: PriceFile): boolean {
  return f.backfilledAt === null;
}
