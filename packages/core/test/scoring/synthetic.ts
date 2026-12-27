// DONNÉES SYNTHÉTIQUES : petits snapshots construits à la main pour tester les formules.
// Ils ne représentent aucun vault, marché ou actif réel.

import type { AssetData, CuratorData, MarketData, PharosInfo, Snapshot, VaultData } from '../../src/types.js';

export const NOW = '2026-12-16T00:00:00Z';
export const NOW_S = Date.parse(NOW) / 1000;
const DAY = 86_400;

export function prices(n: number, f: (i: number) => number): { t: number; p: number }[] {
  return Array.from({ length: n }, (_, i) => ({ t: NOW_S - (n - 1 - i) * DAY, p: f(i) }));
}

export function pharos(over: Partial<PharosInfo> = {}): PharosInfo {
  return {
    id: 'synthetic-stable', symbol: 'SYN', grade: 'A', score: 85, ratingStatus: 'rated', pegCurrency: 'USD', listingClass: 'core-stablecoin',
    dewsScore: 5, dewsBand: 'CALM', priceUsd: 1, activeDepeg: null, depegs90d: [], asOf: NOW, url: 'https://pharos.watch/synthetic', nrReasons: [], breakdown: null, ...over,
  };
}

export function asset(key: string, over: Partial<AssetData> = {}): AssetData {
  const [c, a] = key.split(':');
  return {
    key, chainId: Number(c), address: a!, symbol: a!.toUpperCase().slice(0, 6), name: `Synthetic ${a}`, decimals: 18, tags: [],
    priceUsd: 1, priceHistory: prices(365, () => 1), isStablecoin: false, pharos: null,
    volume: { usd24h: 1e9, source: 'coingecko', id: 'synthetic', status: 'ok', asOf: NOW }, collateralTotalUsd: 1e7, ...over,
  };
}

export function mkt(key: string, collateral: string | null, loan: string, over: Partial<MarketData> = {}): MarketData {
  return {
    key, chainId: 1, marketId: key.split(':')[1]!, loan, collateral, lltv: 0.86,
    oracle: { address: '0xoracle', type: 'ChainlinkOracleV2', price: 1 },
    supplyUsd: 10_000_000, borrowUsd: 8_000_000, liquidityUsd: 2_000_000, reallocatableUsd: 0, utilization: 0.8, collateralUsd: 12_000_000,
    borrowerCount: 50, borrowHhi: 0.1, topBorrowerShare: 0.2,
    ltvHistogram: [{ ltv: 0.5, debtShare: 0.7 }, { ltv: 0.8, debtShare: 0.3 }], positionsCoverage: 1,
    unrealizedBadDebtUsd: 0, realizedBadDebtUsd: 0, warnings: [],
    exitQuotes: [{ sizeUsd: 100_000, slippage: 0.001, status: 'ok' }, { sizeUsd: 1_000_000, slippage: 0.003, status: 'ok' }, { sizeUsd: 10_000_000, slippage: 0.02, status: 'ok' }],
    ...over,
  };
}

export function vault(key: string, asset: string, allocations: VaultData['allocations'], over: Partial<VaultData> = {}): VaultData {
  return {
    key, version: 'v1', chainId: 1, address: key.split(':')[1]!, name: `Synthetic vault ${key}`, symbol: 'synV', asset,
    curatorId: 'cur-a', createdAt: NOW_S - 800 * DAY, tvlUsd: 50_000_000, withdrawableUsd: 25_000_000, idleShare: 0, unknownShare: 0,
    apy: { current: 0.05, avg30d: 0.05, avg90d: 0.05, daily: Array.from({ length: 90 }, (_, i) => ({ t: NOW_S - i * DAY, apy: 0.05 })), rewards: 0 },
    timelocks: [{ name: 'timelock', seconds: 7 * DAY, abdicated: false }], warnings: [], allocations, ...over,
  };
}

export function curator(id: string, over: Partial<CuratorData> = {}): CuratorData {
  return { id, name: `Curator ${id}`, verified: true, known: true, vaults: [], aumUsd: 500_000_000, oldestVaultAt: NOW_S - 1000 * DAY, ...over };
}

export function snapshot(parts: { assets: AssetData[]; markets: MarketData[]; vaults: VaultData[]; curators?: CuratorData[] }): Snapshot {
  const curators = parts.curators ?? [curator('cur-a', { vaults: parts.vaults.map((v) => v.key) })];
  return {
    generatedAt: NOW, dataAsOf: NOW, chains: [1], sources: [],
    assets: Object.fromEntries(parts.assets.map((a) => [a.key, a])),
    markets: Object.fromEntries(parts.markets.map((m) => [m.key, m])),
    vaults: parts.vaults, curators, uncoveredStablecoins: [],
  };
}

/** PRNG déterministe (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
