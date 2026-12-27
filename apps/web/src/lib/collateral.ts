// "Collateral" view: one row per asset (address + chain) used as collateral in a tracked market, with the
// quality given by the scoring (asset check). Non-stable: detail of the market depth measure (24 h volume
// and deposit / volume). Stable: stability score and grade from an external source.
import type { AssetData, Key, Quality, Suspension } from '@morphowatcher/core/types.ts';
import { config } from '@morphowatcher/core/config.ts';
import { isPendlePT } from '@morphowatcher/core/scoring/pt.ts';
import { combine, marketDepth } from '@morphowatcher/core/scoring/quality.ts';
import type { Data } from './data.ts';
import { fmtNum, fmtUsd } from './format.ts';
import { CHAINS, isAddress } from './links.ts';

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

/** The two parts of the market depth of a non-stable asset. Same function as the scoring. */
export interface DepthParts { depth: number; volumePart: number; ratioPart: number; volumeUsd: number; ratio: number }
export function depthParts(volumeUsd: number, ratio: number): DepthParts {
  return { ...marketDepth(config, volumeUsd, ratio), volumeUsd, ratio };
}

/** The depth formula in words, with the parameters of the config. */
export function depthFormula(): { depth: string; volume: string; ratio: string } {
  const D = config.asset.depth;
  const w = D.volumeWeight.value + D.ratioWeight.value;
  const pct = (x: number) => `${fmtNum((x / w) * 100, 0)}%`;
  return {
    depth: `${pct(D.volumeWeight.value)} volume part + ${pct(D.ratioWeight.value)} deposit to volume part`,
    volume: `100 × log(V / ${fmtUsd(D.volumeFloorUsd.value)}) / log(${fmtUsd(D.volumeCeilingUsd.value)} / ${fmtUsd(D.volumeFloorUsd.value)}), limited to a range of 0 to 100`,
    ratio: `100 × 0.5 ^ ((R / ${fmtNum(D.ratioHalfDays.value, 0)}) ^ ${fmtNum(D.ratioExponent.value, 2)})`,
  };
}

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
  /** Quality of the asset check, all its markets combined, with the reasons given by the scoring. */
  quality: Quality;
  reasons: string[];
  /** Non-stable, measured: the two parts of the market depth. */
  parts: DepthParts | null;
  /** Active entry of the withdrawal suspension registry. */
  suspension: Suspension | null;
  /** Stable: external stability score (0-100) and grade (letter). */
  stability: number | null;
  grade: string | null;
  /** Stable: page of the external source (validated https URL, trailing slash). */
  extUrl: string | null;
}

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

/** Page of one collateral, relative to the site base: collateral/{chainId}/{address}/. */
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

const rowsCache = new WeakMap<Data, CollateralRow[]>();
/** collateralRows, computed once per data load (one page per collateral reads it). */
export function collateralRowsCached(d: Data): CollateralRow[] {
  let r = rowsCache.get(d);
  if (!r) { r = collateralRows(d); rowsCache.set(d, r); }
  return r;
}

export function collateralRows(d: Data): CollateralRow[] {
  // Every asset used as collateral in a tracked market, with its markets.
  const byAsset = new Map<Key, { markets: Set<Key>; marketUsd: number | null }>();
  const entry = (k: Key) => {
    let g = byAsset.get(k);
    if (!g) { g = { markets: new Set(), marketUsd: null }; byAsset.set(k, g); }
    return g;
  };
  for (const m of Object.values(d.snapshot.markets)) {
    if (!m.collateral) continue;
    const g = entry(m.collateral);
    g.markets.add(m.key);
    if (m.collateralUsd !== null && Number.isFinite(m.collateralUsd)) g.marketUsd = (g.marketUsd ?? 0) + m.collateralUsd;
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
    const volume = asset?.volume ?? null;
    const totalUsd = asset?.collateralTotalUsd ?? null;
    const siblings = groups.get(groupOf(asset, key)) ?? [key];
    // Single chain: the asset's total. Several chains: this chain's markets, so that the sum over rows counts each dollar once.
    const depositedUsd = siblings.length > 1 ? g.marketUsd : totalUsd ?? g.marketUsd;
    const ratio = totalUsd !== null && volume?.usd24h ? totalUsd / volume.usd24h : null;
    const ph = asset?.pharos ?? null;
    const checks = [...g.markets].map((k) => d.rating(k)?.checks.asset).filter((c) => c !== undefined);
    const quality = checks.length > 0 ? combine(...checks.map((c) => c.quality)) : 'ungraded';
    const parts = !stable && ratio !== null && volume?.usd24h && volume.status === 'ok' && type !== 'pt' ? depthParts(volume.usd24h, ratio) : null;
    return {
      key, asset, symbol: asset?.symbol ?? key, type, stable, chainId: Number(key.split(':')[0]),
      depositedUsd, totalUsd, chainsOfAsset: siblings.length, volume, ratio,
      quality, reasons: [...new Set(checks.filter((c) => c.quality === quality).map((c) => c.reason))], parts,
      suspension: d.suspensionOf(key), stability: stable && ph?.grade ? ph.score : null, grade: stable ? ph?.grade ?? null : null,
      extUrl: stable ? stabilityPageUrl(ph?.url) : null,
    };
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
