// Pure computations on raw API data: APY from share price, borrower statistics, unit conversions.

export const WAD = 10n ** 18n;
export const E36 = 10n ** 36n;
const YEAR = 365 * 86400;

/** Raw integer amount -> whole units (float). Precision loss is at the 1e-16 relative level. */
export function units(raw: bigint, decimals: number): number {
  return Number(raw) / 10 ** decimals;
}
/** a / b as a float, exact to ~1e-15 even for very large integers. */
export function ratio(a: bigint, b: bigint): number {
  if (b === 0n) return NaN;
  return Number((a * WAD) / b) / 1e18;
}

// ---------- APY from share_price_ray ----------

export interface SharePricePoint {
  timestamp: number;
  share_price_ray: string | null;
}
export interface ApyResult {
  current: number | null;
  avg30d: number | null;
  avg90d: number | null;
  daily: { t: number; apy: number }[];
}

const annualize = (r: number, dt: number) => Math.pow(r, YEAR / dt) - 1;

/**
 * Net APY (fees deducted, rewards excluded) from the vault share price.
 * - daily: one point per consecutive pair of samples at least 12 h apart (the API gives daily
 *   samples plus a last "now" sample; the partial last segment is skipped when < 12 h);
 * - current: last sample vs the most recent sample at least 24 h older (24-48 h window), null if none;
 * - avg30d / avg90d: last sample vs the sample closest to 30 / 90 days earlier; null if the
 *   history does not reach back that far (within 2 days).
 */
export function computeApy(points: SharePricePoint[]): ApyResult {
  const pts = points
    .filter((p) => p.share_price_ray !== null && BigInt(p.share_price_ray) > 0n)
    .map((p) => ({ t: p.timestamp, sp: BigInt(p.share_price_ray!) }))
    .sort((a, b) => a.t - b.t);
  const daily: { t: number; apy: number }[] = [];
  let prev: { t: number; sp: bigint } | undefined;
  for (const p of pts) {
    if (prev && p.t - prev.t >= 12 * 3600) {
      daily.push({ t: p.t, apy: annualize(ratio(p.sp, prev.sp), p.t - prev.t) });
      prev = p;
    } else if (!prev) prev = p;
  }
  const last = pts[pts.length - 1];
  const back = (sec: number, tolerance: number) => {
    if (!last) return null;
    const target = last.t - sec;
    let best: { t: number; sp: bigint } | null = null;
    for (const p of pts) if (p.t <= last.t - 1 && (!best || Math.abs(p.t - target) < Math.abs(best.t - target))) best = p;
    if (!best || Math.abs(best.t - target) > tolerance) return null;
    const dt = last.t - best.t;
    return dt > 0 ? annualize(ratio(last.sp, best.sp), dt) : null;
  };
  // Last sample vs the most recent sample at least 24 h older (the API's daily samples are at
  // 00:00 UTC plus one "now" sample, so the window is 24-48 h), annualized on the real elapsed time.
  const lastDay = () => {
    if (!last) return null;
    const prevs = pts.filter((p) => p.t <= last.t - 24 * 3600);
    const b = prevs[prevs.length - 1];
    return b && last.t - b.t <= 48 * 3600 ? annualize(ratio(last.sp, b.sp), last.t - b.t) : null;
  };
  return {
    current: lastDay(),
    avg30d: back(30 * 86400, 2 * 86400),
    avg90d: back(90 * 86400, 2 * 86400),
    daily,
  };
}

// ---------- borrowers ----------

export interface PositionLike {
  borrow_assets: string;
  collateral_assets: string;
}
export interface PositionStats {
  borrowerCount: number | null;
  borrowHhi: number | null;
  topBorrowerShare: number | null;
  /** debtShare sums to 1 over the positions read (see positionsCoverage for what was read). */
  ltvHistogram: { ltv: number; debtShare: number }[];
  positionsCoverage: number | null;
  /** In loan-token raw units. null if the oracle price is unknown. */
  unrealizedBadDebtRaw: bigint | null;
}

/** LTV buckets are 1 point wide, keyed by their lower bound; LTV >= 200 % (or no collateral) goes in the 2.00 bucket. */
export const LTV_BUCKET_MAX = 2;

/**
 * Borrower concentration and LTV distribution at the oracle price.
 * oraclePrice is Morpho's: loan raw units per collateral raw unit, scaled by 1e36
 * (i.e. 1e36 * 10^(loanDecimals - collateralDecimals) per whole token), so
 * collateral value in loan raw units = collateral_assets * price / 1e36.
 * HHI and top share are relative to the market's total borrow (state), so an incomplete read
 * yields lower bounds; coverage tells how much was read.
 */
export function positionStats(
  positions: PositionLike[],
  totalBorrow: bigint,
  oraclePrice: bigint | null,
  complete: boolean,
): PositionStats {
  const debts = positions.map((p) => ({ debt: BigInt(p.borrow_assets), coll: BigInt(p.collateral_assets) })).filter((p) => p.debt > 0n);
  const read = debts.reduce((s, p) => s + p.debt, 0n);
  const denom = totalBorrow > read ? totalBorrow : read; // state and positions can differ by accrued interest
  const coverage = denom === 0n ? (complete ? 1 : null) : Math.min(1, ratio(read, denom));
  let hhi: number | null = null;
  let top: number | null = null;
  if (denom === 0n) {
    if (complete) {
      hhi = 0;
      top = 0;
    }
  } else {
    hhi = debts.reduce((s, p) => s + ratio(p.debt, denom) ** 2, 0);
    top = debts.reduce((m, p) => Math.max(m, ratio(p.debt, denom)), 0);
  }
  const hist = new Map<number, bigint>();
  let bad: bigint | null = null;
  if (oraclePrice !== null && oraclePrice > 0n) {
    bad = 0n;
    for (const p of debts) {
      const value = (p.coll * oraclePrice) / E36;
      if (p.debt > value) bad += p.debt - value;
      let bucket: number;
      if (value === 0n) bucket = LTV_BUCKET_MAX;
      else {
        const ltv = ratio(p.debt, value);
        bucket = ltv >= LTV_BUCKET_MAX ? LTV_BUCKET_MAX : Math.floor(ltv * 100 + 1e-9) / 100;
      }
      hist.set(bucket, (hist.get(bucket) ?? 0n) + p.debt);
    }
  }
  return {
    borrowerCount: complete ? debts.length : null,
    borrowHhi: hhi,
    topBorrowerShare: top,
    ltvHistogram:
      read === 0n
        ? []
        : [...hist.entries()].sort((a, b) => a[0] - b[0]).map(([ltv, d]) => ({ ltv, debtShare: ratio(d, read) })),
    positionsCoverage: coverage,
    unrealizedBadDebtRaw: bad,
  };
}

/** Oracle price as "loan per collateral in whole units". */
export function oracleWholePrice(price: bigint, loanDecimals: number, collateralDecimals: number): number {
  return Number(price) / 1e36 / 10 ** (loanDecimals - collateralDecimals);
}

export async function pMap<T, R>(items: T[], concurrency: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i]!, i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}
