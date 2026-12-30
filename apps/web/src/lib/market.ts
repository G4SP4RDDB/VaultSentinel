// Markets on the site: name, pairs, and the rated vaults that lend in them. No Node import (also used in the browser).
import type { AssetData, Key, Letter, MarketData } from '@morphowatcher/core/types.ts';
import type { Data } from './data.ts';
import { fmtPct, fmtUsd } from './format.ts';

/** Markets with a collateral, the only ones that are rated, by deposits. */
export function ratedMarkets(d: Data): MarketData[] {
  return Object.values(d.snapshot.markets).filter((m) => m.collateral !== null)
    .sort((a, b) => (b.supplyUsd ?? -1) - (a.supplyUsd ?? -1) || a.key.localeCompare(b.key));
}

export function marketName(d: Data, m: MarketData): string {
  return `${d.asset(m.collateral)?.symbol ?? '?'} / ${d.asset(m.loan)?.symbol ?? '?'}`;
}

/** Vaults with money in at least one of these markets, by amount lent. */
export function vaultsIn(d: Data, markets: Set<Key>): { key: Key; share: number; usd: number | null }[] {
  return d.vaults.map((v) => {
    const share = v.score.markets.filter((m) => markets.has(m.market)).reduce((t, m) => t + m.share, 0);
    return { key: v.data.key, share, usd: v.data.tvlUsd !== null ? share * v.data.tvlUsd : null };
  }).filter((x) => x.share > 0).sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));
}

/**
 * Same asset on two chains although its CoinGecko ids differ. By address, checked by hand:
 * WETH: the Base one is the predeploy of the chain, https://docs.base.org/base-chain/network-information/base-contracts
 * wstETH: https://docs.lido.fi/deployed-contracts/
 */
const SAME_ASSET: Key[][] = [
  ['1:0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', '8453:0x4200000000000000000000000000000000000006'],
  ['1:0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0', '8453:0xc1cba3fcea344f92d9239c08c0568f6f2f0ee452'],
];

/** Markets grouped by pair of collateral and loan asset, across chains, in the order given: pairs by their first market.
 * The same asset on two chains: same CoinGecko id, same stability source id, or SAME_ASSET. Never the symbol, which anyone can reuse. */
export function groupPairs(markets: MarketData[], asset: (k: Key) => Pick<AssetData, 'volume' | 'pharos'> | null): MarketData[][] {
  const parent = new Map<string, string>();
  const root = (x: string): string => { const p = parent.get(x); return p === undefined || p === x ? x : root(p); };
  const join = (a: string, b: string) => { parent.set(root(a), root(b)); };
  for (const [first, ...others] of SAME_ASSET) for (const k of others) join(k, first!);
  for (const k of new Set(markets.flatMap((m) => [m.collateral, m.loan]))) {
    const a = k && asset(k);
    if (!k || !a) continue;
    if (a.volume?.id) join(`volume ${a.volume.id}`, k);
    if (a.pharos?.id) join(`stability ${a.pharos.id}`, k);
  }
  const out = new Map<string, MarketData[]>();
  for (const m of markets) {
    const pair = `${root(m.collateral ?? '')} ${root(m.loan)}`;
    const list = out.get(pair);
    if (list) list.push(m); else out.set(pair, [m]);
  }
  return [...out.values()];
}

export interface PairMarket { letter: Letter | null; limit: number; borrowed: number | null; deposits: number | null }
/** `usd`: sum of the known amounts, null if none is known. */
export interface Total { usd: number | null; partial: boolean }
export interface PairSummary { letters: (Letter | null)[]; limits: [number, number]; borrowed: Total; deposits: Total }

function total(xs: (number | null)[]): Total {
  const known = xs.filter((x) => x !== null);
  return { usd: known.length > 0 ? known.reduce((t, x) => t + x, 0) : null, partial: known.length < xs.length };
}

/** Figures of a pair, from at least one market. Letters: distinct, best first, ungraded last. */
export function summarize(markets: PairMarket[]): PairSummary {
  const limits = markets.map((m) => m.limit);
  return {
    letters: [...new Set(markets.map((m) => m.letter))].sort((a, b) => (a ?? 'Z').localeCompare(b ?? 'Z')),
    limits: [Math.min(...limits), Math.max(...limits)],
    borrowed: total(markets.map((m) => m.borrowed)),
    deposits: total(markets.map((m) => m.deposits)),
  };
}

export const limitsText = ([min, max]: [number, number]): string => (min === max ? fmtPct(min) : `${fmtPct(min)} to ${fmtPct(max)}`);
/** Null when nothing is known. */
export const totalText = (t: Total): string | null => (t.usd === null ? null : `${t.partial ? 'At least ' : ''}${fmtUsd(t.usd)}`);

/** Search text and queries: "cbBTC / USDC" and "cbbtc/usdc" are the same word. */
export const searchText = (s: string): string => s.toLowerCase().trim().replace(/\s*\/\s*/g, '/');
export const searchWords = (query: string): string[] => searchText(query).split(/\s+/);
