// Unfolding vault allocations down to Morpho Blue markets.
// V1: each market's supply_assets. V2: idle assets, market_v1 caps of blue-market adapters, and
// adapters targeting a MetaMorpho V1 or another V2, unfolded pro rata to that vault's own
// allocations (recursively, with a cycle guard and a depth bound). Midnight/unknown adapters are
// kept as unknown (market null).

import type { Key } from '../types.js';

export type Leg =
  | { kind: 'market'; marketId: string; assets: number }
  | { kind: 'idle'; assets: number }
  | { kind: 'vault'; version: 'v1' | 'v2'; address: string; assets: number; adapter: string }
  | { kind: 'unknown'; assets: number; label: string };

export interface LoadedVault {
  version: 'v1' | 'v2';
  chainId: number;
  address: string;
  /** Raw units of the vault asset. */
  totalAssets: bigint | null;
  /** null = allocations unreadable. Leg amounts in raw units of the vault asset. */
  legs: Leg[] | null;
}

export interface FlatLeg {
  market: Key | null;
  label: string;
  assets: number;
  via: Key[];
  cls: 'market' | 'idle' | 'unknown';
}

export interface FlattenCtx {
  vaults: Map<Key, LoadedVault>;
  /** Market key -> true if idle market (no collateral), false if a regular market, undefined if unknown. */
  isIdleMarket: (mk: Key) => boolean | undefined;
  label: (mk: Key) => string;
  maxDepth: number;
}

/** Relative gap between totalAssets and allocations tolerated as rounding/accrual lag. */
export const UNACCOUNTED_TOLERANCE = 0.005;

export const vkey = (chainId: number, a: string): Key => `${chainId}:${a.toLowerCase()}`;

/**
 * Flattens `vk` holding `amount` raw units. At the top level pass amount = totalAssets, so the
 * legs keep their raw amounts; nested vaults are scaled by amount / their totalAssets.
 */
export function flattenVault(ctx: FlattenCtx, vk: Key, amount: number, via: Key[] = [], stack: Set<Key> = new Set([vk])): FlatLeg[] {
  const v = ctx.vaults.get(vk);
  if (!v || !v.legs || v.totalAssets === null || v.totalAssets === 0n)
    return [{ market: null, label: `unreadable vault ${vk}`, assets: amount, via, cls: 'unknown' }];
  // Denominator: the larger of totalAssets and the sum of legs. Seen live (2026-12-16):
  // - V1 whose totalAssets exceeds its market supply (e.g. MetaMorpho 1.1 lostAssets): the gap is
  //   kept as an explicit unknown leg, not spread over the markets;
  // - V2 whose totalAssets is below idle + allocated (totalAssets lags real assets): composition
  //   is taken over the real legs.
  const total = Number(v.totalAssets);
  const legsSum = v.legs.reduce((s, l) => s + l.assets, 0);
  const legs: Leg[] = [...v.legs];
  if (total - legsSum > UNACCOUNTED_TOLERANCE * total)
    legs.push({ kind: 'unknown', assets: total - legsSum, label: `unaccounted: totalAssets exceeds allocations of ${vk}` });
  const f = amount / Math.max(total, legsSum);
  const out: FlatLeg[] = [];
  for (const l of legs) {
    const amt = l.assets * f;
    if (l.kind === 'market') {
      const mk = vkey(v.chainId, l.marketId);
      const idle = ctx.isIdleMarket(mk);
      if (idle === true) out.push({ market: null, label: 'idle', assets: amt, via, cls: 'idle' });
      else if (idle === false) out.push({ market: mk, label: ctx.label(mk), assets: amt, via, cls: 'market' });
      else out.push({ market: null, label: `market ${mk} (unreadable)`, assets: amt, via, cls: 'unknown' });
    } else if (l.kind === 'idle') out.push({ market: null, label: 'idle', assets: amt, via, cls: 'idle' });
    else if (l.kind === 'unknown') out.push({ market: null, label: l.label, assets: amt, via, cls: 'unknown' });
    else {
      const sub = vkey(v.chainId, l.address);
      if (stack.has(sub)) {
        out.push({ market: null, label: `adapter cycle at ${sub}`, assets: amt, via: [...via, sub], cls: 'unknown' });
        continue;
      }
      if (via.length + 1 > ctx.maxDepth) {
        out.push({ market: null, label: `adapter depth limit at ${sub}`, assets: amt, via: [...via, sub], cls: 'unknown' });
        continue;
      }
      out.push(...flattenVault(ctx, sub, amt, [...via, sub], new Set([...stack, sub])));
    }
  }
  return out;
}
