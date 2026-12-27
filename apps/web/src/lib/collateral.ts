// "Collateral" view: one row per asset (address + chain) used as collateral in a tracked market.
// Non-stable (Pendle PTs excluded): collateral score from the scoring, half 24 h volume and half
// deposit / volume (R8); stable: stability score and grade from an external source. Two different measures on 0-100.
import type { AssetData, Key, MarketScore } from '@morphowatcher/core/types.ts';
import { config } from '@morphowatcher/core/config.ts';
import { collateralLiquidityScore } from '@morphowatcher/core/scoring/collateral.ts';
import type { Suspension } from '@morphowatcher/core/scoring/context.ts';
import { isPendlePT } from '@morphowatcher/core/scoring/pt.ts';
import type { Data } from './data.ts';
import { CHAINS, isAddress } from './links.ts';

type CS = NonNullable<MarketScore['collateralScore']>;

/** Asset types of the breakdown, in display order. */
export const TYPES = ['stable', 'btc', 'eth', 'pt', 'other'] as const;
export type CollateralType = (typeof TYPES)[number];
export const TYPE_LABEL: Record<CollateralType, string> = {
  stable: 'Stablecoins',
  btc: 'BTC',
  eth: 'ETH and staked ETH',
  pt: 'Pendle PTs',
  other: 'Other',
};

/**
 * Type from data attached to the address: stablecoin flag (identified by address), tags of Morpho's
 * token record (btc, eth), Pendle PT (core's isPendlePT: symbol and name of the same record). Anything else: other.
 * The stablecoin flag always comes first.
 */
export function collateralType(a: AssetData | null): CollateralType {
  if (!a) return 'other';
  if (a.isStablecoin) return 'stable';
  if (isPendlePT(a)) return 'pt';
  const tags = new Set(a.tags.map((t) => t.toLowerCase()));
  if (tags.has('btc')) return 'btc';
  if (tags.has('eth')) return 'eth';
  return 'other';
}

/** The two parts of a non-stable collateral score (R8), with the config weights. Same function as the scoring. */
export interface LiquidityParts { score: number; volumePart: number; ratioPart: number; volumeUsd: number; ratio: number }
export function liquidityParts(volumeUsd: number, ratio: number): LiquidityParts {
  const r = collateralLiquidityScore(config, volumeUsd, ratio);
  return { ...r, volumeUsd, ratio };
}

/**
 * Why a non-stable collateral is "Not rated" (R8), in the order the scoring checks it; null if it is rated.
 * Mirrors scoring/collateral.ts nonStableScore, for display only (the score itself comes from scores.json).
 */
export function notRatedReason(a: AssetData | null): string | null {
  if (!a) return 'asset missing from the data';
  if (a.isStablecoin) return null;
  const v = a.volume;
  if (isPendlePT(a)) return 'Pendle principal token (PT)';
  // Same order as the scoring (scoring/collateral.ts nonStableScore).
  if (!v || v.status === 'unavailable') return '24 h volume unavailable';
  if (v.status === 'none') return 'no trading volume found';
  if (v.status === 'stale') return 'only a cached 24 h volume, not reliable';
  if (v.usd24h === null) return '24 h volume unavailable';
  if (a.collateralTotalUsd === null) return 'total deposited unavailable';
  if (v.usd24h <= 0) return 'zero 24 h volume reported';
  return null;
}

export interface CollateralMarket { market: Key; loanSymbol: string; lltv: number | null; supplyUsd: number | null; cs: CS | null }

export interface CollateralRow {
  key: Key;
  asset: AssetData | null;
  symbol: string;
  type: CollateralType;
  stable: boolean;
  chainId: number;
  /** Deposited as collateral on this chain (tracked markets). Null if unknown. */
  depositedUsd: number | null;
  /** Deposited on all chains for the same asset (same CoinGecko id); equals depositedUsd for a single-chain asset. */
  totalUsd: number | null;
  /** Number of rows (chains) of the same asset. */
  chainsOfAsset: number;
  volume: AssetData['volume'] | null;
  /** Total deposited on all chains / 24 h volume. */
  ratio: number | null;
  /** Score shown: non-stable = collateral score (volume and deposit / volume, R8); stable = external stability score. */
  score: number | null;
  /** Non-stable, rated: the two parts of the score. */
  parts: LiquidityParts | null;
  /** Active entry of the withdrawal suspension registry. */
  suspension: Suspension | null;
  /** Stable: external stability grade (letter). */
  grade: string | null;
  /** Why there is no score. */
  unrated: string | null;
  annualVol: number | null;
  loanSymbol: string | null;
  /** Stable: page of the external source (validated https URL, trailing slash). */
  extUrl: string | null;
  /** Tracked markets of the asset, by decreasing supply. */
  markets: CollateralMarket[];
  vaults: Key[];
}

const cs = (m: MarketScore): CS | null => (m as { collateralScore?: CS | null }).collateralScore ?? null;

/** Page of the stability source for a stablecoin: https on the expected host only, with a trailing slash. */
export function stabilityPageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 300) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.hostname !== 'pharos.watch' || u.username || u.password || u.port) return null;
  if (!/^\/stablecoin\/[a-z0-9-]{1,120}\/?$/.test(u.pathname) || u.search || u.hash) return null;
  return `https://pharos.watch${u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`}`;
}

/** Same asset on several chains: CoinGecko id (the key the data uses to add up across chains). */
const groupOf = (a: AssetData | null, key: Key) => (a?.volume?.source === 'coingecko' && a.volume.id ? `cg:${a.volume.id}` : key);

/** Page of one collateral (R10), relative to the site base: collateral/{chainId}/{address}/. */
export function collateralPath(key: Key): string {
  const [c, a] = key.split(':');
  return `collateral/${Number(c)}/${(a ?? '').toLowerCase()}/`;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** Maturity of a Pendle PT from its symbol (…-26NOV2026…), as an ISO date; null if absent or invalid. */
export function ptMaturity(symbol: string): string | null {
  const m = /-(\d{1,2})([A-Z]{3})(\d{4})(?:-|$)/.exec(symbol);
  if (!m) return null;
  const mo = MONTHS.indexOf(m[2]!);
  const day = Number(m[1]), y = Number(m[3]);
  if (mo < 0 || day < 1 || day > 31) return null;
  const t = Date.UTC(y, mo, day);
  if (new Date(t).getUTCDate() !== day) return null;
  return new Date(t).toISOString().slice(0, 10);
}

/** Annualized volatility of the USD price over the last `days` daily points (log returns); null below 20 returns. */
export function usdVolatility(h: { t: number; p: number }[], days: number): number | null {
  const pts = h.slice(-(days + 1)).filter((x) => x.p > 0);
  if (pts.length < 21) return null;
  const r: number[] = [];
  for (let i = 1; i < pts.length; i++) r.push(Math.log(pts[i]!.p / pts[i - 1]!.p));
  const m = r.reduce((t, x) => t + x, 0) / r.length;
  const v = r.reduce((t, x) => t + (x - m) ** 2, 0) / (r.length - 1);
  return Math.sqrt(v * 365);
}

const rowsCache = new WeakMap<Data, CollateralRow[]>();
/** collateralRows, computed once per data load (one page per collateral reads it). */
export function collateralRowsCached(d: Data): CollateralRow[] {
  let r = rowsCache.get(d);
  if (!r) { r = collateralRows(d); rowsCache.set(d, r); }
  return r;
}

export function collateralRows(d: Data): CollateralRow[] {
  // Every asset used as collateral in a tracked market, with its markets and the vaults lending to them.
  const byAsset = new Map<Key, { markets: Map<Key, CS | null>; vaults: Set<Key>; marketUsd: number | null }>();
  const entry = (k: Key) => {
    let g = byAsset.get(k);
    if (!g) { g = { markets: new Map(), vaults: new Set(), marketUsd: null }; byAsset.set(k, g); }
    return g;
  };
  for (const m of Object.values(d.snapshot.markets)) {
    if (!m.collateral) continue;
    const g = entry(m.collateral);
    if (!g.markets.has(m.key)) g.markets.set(m.key, null);
    if (m.collateralUsd !== null && Number.isFinite(m.collateralUsd)) g.marketUsd = (g.marketUsd ?? 0) + m.collateralUsd;
  }
  for (const { data: v, score: s } of d.vaults) {
    for (const ms of s.markets) {
      const m = d.market(ms.market);
      if (!m || !m.collateral) continue;
      const g = entry(m.collateral);
      if (g.markets.get(ms.market) == null) g.markets.set(ms.market, cs(ms));
      if (ms.share > 0) g.vaults.add(v.key);
    }
  }
  const groups = new Map<string, Key[]>();
  for (const k of byAsset.keys()) {
    const gk = groupOf(d.asset(k), k);
    groups.set(gk, [...(groups.get(gk) ?? []), k]);
  }
  return [...byAsset.entries()].map(([key, g]) => {
    const asset = d.asset(key);
    const type = collateralType(asset);
    const stable = type === 'stable';
    const markets: CollateralMarket[] = [...g.markets.entries()].map(([market, c]) => {
      const m = d.market(market);
      return { market, loanSymbol: m ? d.asset(m.loan)?.symbol ?? '?' : '?', lltv: m?.lltv ?? null, supplyUsd: m?.supplyUsd ?? null, cs: c };
    }).sort((a, b) => (b.supplyUsd ?? -1) - (a.supplyUsd ?? -1));
    // Main market: the largest supply among those with a score; otherwise the largest supply.
    const main = markets.find((x) => x.cs?.score != null) ?? markets[0] ?? null;
    const volume = asset?.volume ?? null;
    const totalUsd = asset?.collateralTotalUsd ?? null;
    const siblings = groups.get(groupOf(asset, key)) ?? [key];
    // Single chain: the asset's total. Several chains: this chain's markets, so that the sum over rows counts each dollar once.
    const depositedUsd = siblings.length > 1 ? g.marketUsd : totalUsd ?? g.marketUsd;
    const ratio = totalUsd !== null && volume?.usd24h ? totalUsd / volume.usd24h : null;
    const ph = asset?.pharos ?? null;
    let score: number | null;
    let unrated: string | null = null;
    if (stable) {
      score = ph?.grade && ph.score !== null && Number.isFinite(ph.score) ? ph.score : null;
      if (score === null) unrated = !ph ? 'not covered by the stability source' : ph.ratingStatus === 'not-rated' ? 'not rated by the stability source' : 'no stability score published';
    } else {
      // R8: the score belongs to the asset (volume and deposits), the same in all its markets.
      score = main?.cs?.score ?? null;
      if (score === null) unrated = notRatedReason(asset) ?? 'not scored at this date';
    }
    const parts = !stable && score !== null && volume?.usd24h && totalUsd !== null ? liquidityParts(volume.usd24h, totalUsd / volume.usd24h) : null;
    return {
      key, asset, symbol: asset?.symbol ?? key, type, stable, chainId: Number(key.split(':')[0]),
      depositedUsd, totalUsd, chainsOfAsset: siblings.length, volume, ratio,
      score, parts, suspension: d.suspensionOf(key), grade: stable ? ph?.grade ?? null : null, unrated,
      annualVol: stable ? null : main?.cs?.annualVol ?? null,
      loanSymbol: stable ? null : main?.loanSymbol ?? null,
      extUrl: stable ? stabilityPageUrl(ph?.url) : null,
      markets, vaults: [...g.vaults],
    };
  });
}

export interface Breakdown<K extends string> { key: K; n: number; usd: number; unknownUsd: number }

/** Count and dollars per key; rows without a known amount are counted, their dollars are not. */
export function breakdownBy<K extends string>(rows: CollateralRow[], keys: readonly K[], keyOf: (r: CollateralRow) => K): Breakdown<K>[] {
  return keys.map((key) => {
    const rs = rows.filter((r) => keyOf(r) === key);
    return { key, n: rs.length, usd: rs.reduce((t, r) => t + (r.depositedUsd ?? 0), 0), unknownUsd: rs.filter((r) => r.depositedUsd === null).length };
  });
}

/** Link to the volume source: the asset's CoinGecko page, or the DexScreener pair. Identifiers validated. */
export function volumeSourceUrl(v: AssetData['volume'], chainId: number): string | null {
  if (!v || !v.id) return null;
  if (v.source === 'coingecko' && /^[a-z0-9-]{1,100}$/.test(v.id)) return `https://www.coingecko.com/en/coins/${v.id}`;
  if (v.source === 'dexscreener' && isAddress(v.id)) {
    const chain = CHAINS[chainId]?.morpho;
    return chain ? `https://dexscreener.com/${chain}/${v.id.toLowerCase()}` : null;
  }
  return null;
}
