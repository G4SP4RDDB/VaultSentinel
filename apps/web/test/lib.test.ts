import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { VaultScore } from '@morphowatcher/core/types.ts';
import { fmtPct, fmtUsd, fmtDuration } from '../src/lib/format.ts';
import { explorerAddress, morphoVaultUrl, safeUrl, slug } from '../src/lib/links.ts';
import { breakdown } from '../src/lib/vault.ts';
import { DataError, loadData } from '../src/lib/data.ts';
import { curvePath, fmtUnit } from '../src/lib/methodology.ts';

describe('format', () => {
  it('formats in English', () => {
    expect(fmtUsd(12_345_678)).toBe('$12.3M');
    expect(fmtUsd(950)).toBe('$950');
    expect(fmtPct(0.1234)).toBe('12.3%');
    expect(fmtDuration(0)).toBe('none');
    expect(fmtDuration(259200)).toBe('3 d');
    expect(fmtUnit(0.005, 'apyPoints')).toBe('0.5 APY pt');
  });
});

describe('links', () => {
  it('rejects non-http(s) URLs and disallowed hosts', () => {
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
    expect(safeUrl('https://user:pw@example.com')).toBeNull();
    expect(safeUrl('https://example.com/a')).toBe('https://example.com/a');
  });
  it('builds an explorer link only for a valid address', () => {
    expect(explorerAddress(1, '0x' + 'a'.repeat(40))).toBe('https://etherscan.io/address/0x' + 'a'.repeat(40));
    expect(explorerAddress(1, '0x123"><script>')).toBeNull();
    expect(explorerAddress(10, '0x' + 'a'.repeat(40))).toBeNull();
    expect(morphoVaultUrl(8453, '0x' + 'B'.repeat(40))).toBe('https://app.morpho.org/base/vault/0x' + 'b'.repeat(40));
    expect(slug('Steakhouse <Financial>')).toBe('steakhouse-financial');
  });
});

describe('score breakdown', () => {
  const alert = (axis: VaultScore['alerts'][number]['axis'], finalPoints: number) => ({ id: `${axis}.${finalPoints}`, axis, severity: 'info' as const, message: '', value: null, axisPoints: finalPoints, finalPoints, market: null });
  it('100 − Σ finalPoints = score', () => {
    const s: VaultScore = {
      key: '1:0x', score: 70, grade: 'B', rawScore: 75,
      axes: { collateral: { score: 80, weight: 0.35 / 0.75 }, liquidity: null, yield: { score: 87, weight: 0.2 / 0.75 }, curator: { score: 75, weight: 0.2 / 0.75 } },
      caps: [{ id: 'cap.x', max: 70, message: '' }],
      alerts: [alert('collateral', 7), alert('curator', 5), alert('cap', 5), alert('yield', 0)], markets: [], positions: [],
    };
    const b = breakdown(s);
    expect(b.computed).toBeCloseTo(83);
    expect(b.consistent).toBe(false);
    s.alerts.push(alert('yield', 13));
    const b2 = breakdown(s);
    expect(b2.computed).toBeCloseTo(70);
    expect(b2.consistent).toBe(true);
    expect(b2.capLoss).toBe(5);
    expect(b2.axes.find((a) => a.axis === 'collateral')!.expectedLoss).toBeCloseTo(20 * 0.35 / 0.75);
    expect(b2.axes.map((a) => a.axis)).toEqual(['collateral', 'yield', 'curator']);
  });
});

describe('curves', () => {
  it('draws a curve inside its box', () => {
    const p = curvePath([[0, 0], [1, 10]]);
    expect(p.dots).toHaveLength(2);
    expect(p.d.startsWith('M')).toBe(true);
  });
});

describe('data', () => {
  it('fails clearly when a file is missing, with no fallback', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'mw-'));
    writeFileSync(path.join(dir, 'incidents.json'), '[]');
    process.env['MW_DATA_DIR'] = dir;
    expect(() => loadData()).toThrow(DataError);
    expect(() => loadData()).toThrow(/snapshot\.json/);
  });
  it('requires a readable dataAsOf', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'mw-'));
    writeFileSync(path.join(dir, 'incidents.json'), '[]');
    const gen = '2026-12-16T15:00:00.000Z';
    const snap = { generatedAt: gen, chains: [1], sources: [], assets: {}, markets: {}, vaults: [], curators: [], uncoveredStablecoins: [] };
    writeFileSync(path.join(dir, 'scores.json'), JSON.stringify({ generatedAt: gen, configVersion: 'x', vaults: [], curators: [] }));
    process.env['MW_DATA_DIR'] = dir;
    writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify(snap));
    expect(() => loadData()).toThrow(/dataAsOf/);
    writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify({ ...snap, dataAsOf: 'not a date' }));
    expect(() => loadData()).toThrow(/dataAsOf/);
  });
});

import type { AssetData } from '@morphowatcher/core/types.ts';
import { collateralType, liquidityParts, notRatedReason, stabilityPageUrl } from '../src/lib/collateral.ts';
import { bandOf } from '../src/lib/score-band.ts';
describe('collateral', () => {
  const asset = (x: Partial<AssetData>): AssetData => ({ key: '1:0x', chainId: 1, address: '0x', symbol: '', name: '', decimals: 18, tags: [], priceUsd: null, priceHistory: [], isStablecoin: false, pharos: null, volume: null, collateralTotalUsd: null, ...x });
  it('types an asset from its address data, never from the symbol alone', () => {
    expect(collateralType(asset({ isStablecoin: true, symbol: 'PT-sUSDe-25FEB2027', name: 'PT sUSDe 25FEB2027' }))).toBe('stable');
    expect(collateralType(asset({ symbol: 'PT-sUSDe-25FEB2027', name: 'PT Ethena sUSDE 25FEB2027' }))).toBe('pt');
    expect(collateralType(asset({ symbol: 'PT-USDai-18JUN2026-(ARB)', name: 'PT USDai 18JUN2026 (ARB)' }))).toBe('pt');
    expect(collateralType(asset({ symbol: 'PT-fake-1JAN2027', name: 'Fake token' }))).toBe('other');
    expect(collateralType(asset({ symbol: 'WBTC', tags: ['btc'] }))).toBe('btc');
    expect(collateralType(asset({ symbol: 'LBTC', tags: ['btc', 'lst'] }))).toBe('btc');
    expect(collateralType(asset({ symbol: 'wstETH', tags: ['lst', 'eth'] }))).toBe('eth');
    expect(collateralType(asset({ symbol: 'yoETH', tags: [] }))).toBe('other');
    expect(collateralType(asset({ symbol: 'WBTC', tags: [] }))).toBe('other');
    // The stablecoin flag comes before the tags (sUSDat case: stablecoin tagged eth).
    expect(collateralType(asset({ isStablecoin: true, symbol: 'sUSDat', tags: ['eth'] }))).toBe('stable');
    expect(collateralType(asset({ isStablecoin: true, symbol: 'X', tags: ['btc'] }))).toBe('stable');
  });
  it('splits the non-stable score into its two parts with the config parameters (R8)', () => {
    const at = (vol: number, r: number) => liquidityParts(vol, r);
    expect(at(1e5, 0).volumePart).toBeCloseTo(0, 6);
    expect(at(1e8, 0).volumePart).toBeCloseTo(100, 6);
    expect(at(1e10, 0).volumePart).toBeCloseTo(100, 6);
    expect(at(1e3, 0).volumePart).toBeCloseTo(0, 6);
    expect(at(1e8, 30).ratioPart).toBeCloseTo(50, 6);
    expect(at(1e8, 30).score).toBeCloseTo(75, 6);
  });
  it('gives the not-rated reason, Pendle PTs first', () => {
    const vol = (status: 'ok' | 'stale' | 'none' | 'unavailable', usd24h: number | null) => ({ usd24h, status } as unknown as AssetData['volume']);
    expect(notRatedReason(asset({ symbol: 'PT-sUSDe-25FEB2027', name: 'PT Ethena sUSDE 25FEB2027', volume: vol('ok', 1e9), collateralTotalUsd: 1 }))).toMatch(/Pendle principal token/);
    expect(notRatedReason(asset({ symbol: 'X', volume: vol('stale', 1e6), collateralTotalUsd: 1 }))).toMatch(/cached/);
    expect(notRatedReason(asset({ symbol: 'X', volume: null }))).toMatch(/unavailable/);
    expect(notRatedReason(asset({ symbol: 'X', volume: vol('ok', 1e6), collateralTotalUsd: 1e6 }))).toBeNull();
    expect(notRatedReason(asset({ isStablecoin: true, symbol: 'USDC' }))).toBeNull();
  });
  it('links to a stability page only over https on the expected host, with a trailing slash', () => {
    expect(stabilityPageUrl('https://pharos.watch/stablecoin/usdt-tether')).toBe('https://pharos.watch/stablecoin/usdt-tether/');
    expect(stabilityPageUrl('https://pharos.watch/stablecoin/usdt-tether/')).toBe('https://pharos.watch/stablecoin/usdt-tether/');
    expect(stabilityPageUrl('http://pharos.watch/stablecoin/usdt-tether')).toBeNull();
    expect(stabilityPageUrl('https://evil.example/stablecoin/usdt')).toBeNull();
    expect(stabilityPageUrl('javascript:alert(1)')).toBeNull();
    expect(stabilityPageUrl('https://pharos.watch/stablecoin/a"onmouseover=x')).toBeNull();
    expect(stabilityPageUrl(null)).toBeNull();
  });
  it('bands a score on the number displayed, with no score never counted as 0', () => {
    expect(bandOf(null)).toBe('none');
    expect(bandOf(Number.NaN)).toBe('none');
    expect(bandOf(0)).toBe('low');
    expect(bandOf(49.4)).toBe('low');
    expect(bandOf(49.5)).toBe('mid');
    expect(bandOf(74.6)).toBe('high');
    expect(bandOf(100)).toBe('high');
  });
});

import { collateralPath, ptMaturity } from '../src/lib/collateral.ts';
import { stabilityRows } from '../src/lib/stability.ts';
import type { PharosBreakdown, PharosInfo } from '@morphowatcher/core/types.ts';
describe('collateral page (R10)', () => {
  it('builds the page path from chain and lowercase address', () => {
    expect(collateralPath('1:0xABCdef0000000000000000000000000000000001')).toBe('collateral/1/0xabcdef0000000000000000000000000000000001/');
  });
  it('reads a PT maturity from the symbol, rejecting impossible dates', () => {
    expect(ptMaturity('PT-siUSD-7JAN2027')).toBe('2027-01-07');
    expect(ptMaturity('PT-USDai-18JUN2026-(ARB)')).toBe('2026-06-18');
    expect(ptMaturity('PT-x-31FEB2027')).toBeNull();
    expect(ptMaturity('WETH')).toBeNull();
  });
  const bd = (x: Partial<PharosBreakdown> = {}): PharosBreakdown => ({
    asOf: '2026-12-16', methodology: '10.64',
    pillars: [{ pillar: 'backing', weight: 0.4, score: 70 }, { pillar: 'exit', weight: 0.35, score: 65 }, { pillar: 'control', weight: 0.25, score: 60 }],
    pillarsPricedUnknown: [], weightedMean: 65.75, headroom: { weakestPillar: 'control', weakestScore: 60, points: 10, method: 'soft' },
    qualityScore: 65.75, pegMultiplier: 0.98, baseScore: 64.435, deploymentPoints: 0, deploymentAdjustedScore: 64.435, adjustments: [],
    preCapScore: 64.435, caps: [{ kind: 'custody', limit: 46, reason: 'single custodian', binding: true }], bindingCap: { kind: 'custody', limit: 46, reason: 'single custodian' },
    finalScore: 46, weakestPillar: { pillar: 'control', score: 60 }, ...x,
  });
  const withPh = (score: number, b: PharosBreakdown | null) => ({ key: '1:0x', chainId: 1, address: '0x', symbol: 'X', name: '', decimals: 18, tags: [], priceUsd: null, priceHistory: [], volume: null, collateralTotalUsd: null, isStablecoin: true, pharos: { score, breakdown: b } as unknown as PharosInfo }) as AssetData;
  it('lays out a stability breakdown that lands on the published score', () => {
    const r = stabilityRows(withPh(46, bd()));
    expect(r).not.toBeNull();
    expect(r!.rows.filter((x) => x.kind === 'pillar').map((x) => x.label)).toEqual(['Backing', 'Exit', 'Control']);
    expect(r!.rows.find((x) => x.kind === 'cap')?.binding).toBe(true);
    expect(r!.rows[r!.rows.length - 1]!.after).toBe(46);
  });
  it('shows no detail when it is absent or does not land on the score', () => {
    expect(stabilityRows(withPh(46, null))).toBeNull();
    expect(stabilityRows(withPh(47, bd()))).toBeNull();
    expect(stabilityRows(withPh(46, bd({ weightedMean: 70 })))).toBeNull();
  });
});
