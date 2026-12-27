import { describe, expect, it } from 'vitest';
import { checkSeries, DAY, mergePoints, window, type StoredPoint } from '../../src/normalize/price-history.js';

const D0 = 1_765_843_200; // a UTC midnight
describe('price history', () => {
  it('keeps one point per day, never rewrites past days, replaces today with the latest REST point', () => {
    const existing: StoredPoint[] = [
      { t: D0, p: 1, src: 'gql' },
      { t: D0 + DAY, p: 2, src: 'gql' },
    ];
    const today = D0 + 2 * DAY;
    const merged = mergePoints(
      existing,
      [
        { t: D0 + DAY + 3600, p: 99, src: 'rest' }, // past day: ignored
        { t: today + 100, p: 3, src: 'rest' },
        { t: today + 5000, p: 3.1, src: 'rest' }, // same day, later: wins
        { t: today + 2 * DAY, p: 5, src: 'rest' }, // future: ignored
      ],
      today,
    );
    expect(merged).toEqual([
      { t: D0, p: 1, src: 'gql' },
      { t: D0 + DAY, p: 2, src: 'gql' },
      { t: today, p: 3.1, src: 'rest' },
    ]);
  });
  it('reports gaps, non-positive values and jumps without altering the series', () => {
    const pts: StoredPoint[] = [
      { t: D0, p: 1, src: 'gql' },
      { t: D0 + DAY, p: 1.01, src: 'gql' },
      { t: D0 + 4 * DAY, p: 1.02, src: 'gql' },
      { t: D0 + 5 * DAY, p: 0, src: 'gql' },
      { t: D0 + 6 * DAY, p: 3, src: 'gql' },
    ];
    const copy = JSON.parse(JSON.stringify(pts));
    const issues = checkSeries('1:0xabc', pts);
    expect(issues.map((i) => i.kind).sort()).toEqual(['gap', 'non_positive']);
    expect(issues.find((i) => i.kind === 'gap')!.detail).toBe('2 missing day(s)');
    expect(checkSeries('k', [{ t: D0, p: 1, src: 'gql' }, { t: D0 + DAY, p: 1.6, src: 'gql' }])[0]!.kind).toBe('jump');
    expect(pts).toEqual(copy);
  });
  it('windows the last N days', () => {
    const pts: StoredPoint[] = Array.from({ length: 400 }, (_, i) => ({ t: D0 + i * DAY, p: i, src: 'gql' }));
    const w = window(pts, D0 + 399 * DAY + 10, 365);
    expect(w).toHaveLength(365);
    expect(w[w.length - 1]).toEqual({ t: D0 + 399 * DAY, p: 399 });
  });
});
