import { describe, expect, it } from 'vitest';
import { flattenVault, type LoadedVault } from '../../src/normalize/allocations.js';

const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);
const m1 = '0x' + '1'.repeat(64);
const m2 = '0x' + '2'.repeat(64);
const idleM = '0x' + '0'.repeat(63) + '9';

function ctx(vaults: LoadedVault[]) {
  return {
    vaults: new Map(vaults.map((v) => [`1:${v.address}`, v])),
    isIdleMarket: (mk: string) => (mk === `1:${idleM}` ? true : mk === `1:${m1}` || mk === `1:${m2}` ? false : undefined),
    label: (mk: string) => mk,
    maxDepth: 4,
  };
}

describe('flattenVault', () => {
  it('unfolds a V2 adapter into a V1 vault pro rata; shares sum to 1', () => {
    const v1: LoadedVault = { version: 'v1', chainId: 1, address: B, totalAssets: 200n, legs: [
      { kind: 'market', marketId: m1, assets: 150 },
      { kind: 'market', marketId: idleM, assets: 50 },
    ] };
    const v2: LoadedVault = { version: 'v2', chainId: 1, address: A, totalAssets: 100n, legs: [
      { kind: 'idle', assets: 10 },
      { kind: 'market', marketId: m2, assets: 50 },
      { kind: 'vault', version: 'v1', address: B, assets: 40, adapter: C },
    ] };
    const flat = flattenVault(ctx([v1, v2]), `1:${A}`, 100);
    const sum = flat.reduce((s, f) => s + f.assets, 0);
    expect(sum).toBeCloseTo(100, 9);
    const viaB = flat.filter((f) => f.via.length === 1);
    expect(viaB.find((f) => f.market === `1:${m1}`)!.assets).toBeCloseTo(30, 9);
    expect(viaB.find((f) => f.cls === 'idle')!.assets).toBeCloseTo(10, 9);
    expect(viaB[0]!.via).toEqual([`1:${B}`]);
  });
  it('guards against adapter cycles (V2 -> V2 -> V2 back to itself)', () => {
    const a: LoadedVault = { version: 'v2', chainId: 1, address: A, totalAssets: 100n, legs: [
      { kind: 'market', marketId: m1, assets: 60 },
      { kind: 'vault', version: 'v2', address: B, assets: 40, adapter: C },
    ] };
    const b: LoadedVault = { version: 'v2', chainId: 1, address: B, totalAssets: 80n, legs: [
      { kind: 'vault', version: 'v2', address: A, assets: 80, adapter: C },
    ] };
    const flat = flattenVault(ctx([a, b]), `1:${A}`, 100);
    expect(flat.reduce((s, f) => s + f.assets, 0)).toBeCloseTo(100, 9);
    const cyc = flat.find((f) => f.label.startsWith('adapter cycle'))!;
    expect(cyc.cls).toBe('unknown');
    expect(cyc.assets).toBeCloseTo(40, 9);
  });
  it('unreadable nested vault becomes unknown, not dropped', () => {
    const a: LoadedVault = { version: 'v2', chainId: 1, address: A, totalAssets: 100n, legs: [
      { kind: 'vault', version: 'v1', address: B, assets: 100, adapter: C },
    ] };
    const flat = flattenVault(ctx([a]), `1:${A}`, 100);
    expect(flat).toHaveLength(1);
    expect(flat[0]!.cls).toBe('unknown');
  });

  it('keeps a totalAssets surplus over allocations as an explicit unknown leg (V1 lost assets)', () => {
    const v: LoadedVault = { version: 'v1', chainId: 1, address: A, totalAssets: 100n, legs: [{ kind: 'market', marketId: m1, assets: 70 }] };
    const flat = flattenVault(ctx([v]), `1:${A}`, 100);
    expect(flat.reduce((s, f) => s + f.assets, 0)).toBeCloseTo(100, 9);
    expect(flat.find((f) => f.cls === 'unknown')!.assets).toBeCloseTo(30, 9);
  });
  it('takes composition over real legs when totalAssets lags them (V2)', () => {
    const v: LoadedVault = { version: 'v2', chainId: 1, address: A, totalAssets: 1n, legs: [
      { kind: 'idle', assets: 6 },
      { kind: 'market', marketId: m1, assets: 110 },
    ] };
    const flat = flattenVault(ctx([v]), `1:${A}`, 1);
    expect(flat.reduce((s, f) => s + f.assets, 0)).toBeCloseTo(1, 9);
    expect(flat.find((f) => f.cls === 'market')!.assets).toBeCloseTo(110 / 116, 9);
  });
});
