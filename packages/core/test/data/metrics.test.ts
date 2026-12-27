import { describe, expect, it } from 'vitest';
import { computeApy, oracleWholePrice, positionStats, LTV_BUCKET_MAX } from '../../src/normalize/metrics.js';

const RAY = 10n ** 27n;
const sp = (x: number) => (BigInt(Math.round(x * 1e12)) * RAY / 10n ** 12n).toString();

describe('computeApy', () => {
  it('annualizes the daily share-price growth and averages over 30/90 days', () => {
    const daily = 1.0001; // ~3.72 %/y
    const t0 = 1_700_000_000 - (1_700_000_000 % 86400);
    const pts = Array.from({ length: 92 }, (_, i) => ({ timestamp: t0 + i * 86400, share_price_ray: sp(daily ** i) }));
    const r = computeApy(pts);
    const expected = daily ** 365 - 1;
    expect(r.current).toBeCloseTo(expected, 6);
    expect(r.avg30d).toBeCloseTo(expected, 6);
    expect(r.avg90d).toBeCloseTo(expected, 6);
    expect(r.daily).toHaveLength(91);
    expect(r.daily[0]!.apy).toBeCloseTo(expected, 6);
  });
  it('current APY works with the real shape: midnight samples plus a 14:17 UTC "now" sample', () => {
    const mid = 1_797_379_200; // 2026-12-16 00:00 UTC
    const daily = 1.0001;
    const pts = Array.from({ length: 40 }, (_, i) => ({ timestamp: mid - (39 - i) * 86400, share_price_ray: sp(daily ** i) }));
    const nowT = mid + 14 * 3600 + 17 * 60;
    const grow = daily ** (39 + (14 * 3600 + 17 * 60) / 86400);
    pts.push({ timestamp: nowT, share_price_ray: sp(grow) });
    const r = computeApy(pts);
    // Compared with yesterday 00:00 (38h17 earlier), annualized on the real elapsed time.
    expect(r.current).not.toBeNull();
    expect(r.current!).toBeCloseTo(daily ** 365 - 1, 5);
  });
  it('returns null averages when history is too short, skips null share prices', () => {
    const t0 = 1_700_000_000;
    const pts = [
      { timestamp: t0 - 86400, share_price_ray: null },
      ...Array.from({ length: 10 }, (_, i) => ({ timestamp: t0 + i * 86400, share_price_ray: sp(1 + i * 1e-4) })),
    ];
    const r = computeApy(pts);
    expect(r.avg30d).toBeNull();
    expect(r.avg90d).toBeNull();
    expect(r.current).not.toBeNull();
    expect(r.daily).toHaveLength(9);
  });
  it('skips a partial last segment shorter than 12 h in the daily series', () => {
    const t0 = 1_700_000_000;
    const pts = [
      { timestamp: t0, share_price_ray: sp(1) },
      { timestamp: t0 + 86400, share_price_ray: sp(1.0001) },
      { timestamp: t0 + 86400 + 3600, share_price_ray: sp(1.00011) },
    ];
    expect(computeApy(pts).daily).toHaveLength(1);
  });
});

describe('positionStats and oracle scaling', () => {
  // WBTC (8 dec) collateral, WETH (18 dec) loan: oracle price = 31.8555 WETH per WBTC
  // scaled 1e36 * 10^(18-8)  -> 3.18555e47 (real value seen on 1:0x138e...8a40).
  const price = 318555520000000000000000000000000000000000000000n;
  it('converts the oracle price to whole units with decimals', () => {
    expect(oracleWholePrice(price, 18, 8)).toBeCloseTo(31.855552, 6);
  });
  it('computes LTV buckets, HHI, top share and unrealized bad debt in loan units', () => {
    const positions = [
      // 1 WBTC (31.86 WETH) for 15.9 WETH debt -> LTV ~0.4991
      { borrow_assets: (159n * 10n ** 17n).toString(), collateral_assets: (10n ** 8n).toString() },
      // 0.1 WBTC (3.186 WETH) for 4 WETH debt -> underwater by ~0.814 WETH, LTV > 1
      { borrow_assets: (4n * 10n ** 18n).toString(), collateral_assets: (10n ** 7n).toString() },
      // no collateral at all
      { borrow_assets: (1n * 10n ** 17n).toString(), collateral_assets: '0' },
    ];
    const total = 20n * 10n ** 18n;
    const s = positionStats(positions, total, price, true);
    expect(s.borrowerCount).toBe(3);
    expect(s.positionsCoverage).toBeCloseTo(1, 9);
    expect(s.topBorrowerShare).toBeCloseTo(15.9 / 20, 9);
    expect(s.borrowHhi).toBeCloseTo((15.9 / 20) ** 2 + (4 / 20) ** 2 + (0.1 / 20) ** 2, 9);
    const buckets = Object.fromEntries(s.ltvHistogram.map((b) => [b.ltv, b.debtShare]));
    expect(buckets[0.49]).toBeCloseTo(15.9 / 20, 9);
    expect(buckets[1.25]).toBeCloseTo(4 / 20, 9);
    expect(buckets[LTV_BUCKET_MAX]).toBeCloseTo(0.1 / 20, 9);
    const bad = Number(s.unrealizedBadDebtRaw!) / 1e18;
    expect(bad).toBeCloseTo(4 - 3.1855552 + 0.1, 6);
  });
  it('flags partial reads: no borrower count, coverage < 1', () => {
    const s = positionStats([{ borrow_assets: '90', collateral_assets: '1000' }], 100n, price, false);
    expect(s.borrowerCount).toBeNull();
    expect(s.positionsCoverage).toBeCloseTo(0.9, 9);
  });
  it('unknown oracle price -> null bad debt and empty histogram', () => {
    const s = positionStats([{ borrow_assets: '90', collateral_assets: '1000' }], 90n, null, true);
    expect(s.unrealizedBadDebtRaw).toBeNull();
    expect(s.ltvHistogram).toEqual([]);
  });
});
