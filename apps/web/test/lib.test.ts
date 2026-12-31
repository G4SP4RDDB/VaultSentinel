import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { config } from '@morphowatcher/core/config.ts';
import type { Letter, MarketData, Quality, Shares, VaultScore } from '@morphowatcher/core/types.ts';
import { fmtPct, fmtShare, fmtUsd } from '../src/lib/format.ts';
import { explorerToken, morphoVaultUrl, safeUrl, slug } from '../src/lib/links.ts';
import { chainLogo, LOGO_FILES, tokenLogo } from '../src/lib/logos.ts';
import { letterText } from '../src/lib/grade.ts';
import { neutral, sourceLink } from '../src/lib/registry.ts';
import { byQuality, effectiveWeights, letterReason, limitedLetter, note, type ExposureRow } from '../src/lib/vault.ts';
import { groupPairs, limitsText, searchText, searchWords, summarize, totalText } from '../src/lib/market.ts';
import { DataError, loadData } from '../src/lib/data.ts';
import { fmtUnit } from '../src/lib/methodology.ts';

describe('format', () => {
  it('formats in English', () => {
    expect(fmtUsd(12_345_678)).toBe('$12.3M');
    expect(fmtUsd(950)).toBe('$950');
    expect(fmtPct(0.1234)).toBe('12.3%');
    expect(fmtUnit(0.2, 'ratio')).toBe('20%');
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
    expect(explorerToken(1, '0x' + 'a'.repeat(40))).toBe('https://etherscan.io/token/0x' + 'a'.repeat(40));
    expect(explorerToken(1, '0x123"><script>')).toBeNull();
    expect(explorerToken(10, '0x' + 'a'.repeat(40))).toBeNull();
    expect(morphoVaultUrl(8453, '0x' + 'B'.repeat(40))).toBe('https://app.morpho.org/base/vault/0x' + 'b'.repeat(40));
    expect(slug('Steakhouse <Financial>')).toBe('steakhouse-financial');
  });
});

const zero: Shares = { high: 0, middle: 0, low: 0, ungraded: 0 };
const check = (quality: Quality, reason = quality as string) => ({ quality, reason, value: null });
const axis = (letter: Letter | null, score: number | null) => ({ letter, score, shares: { ...zero } });
const score = (x: Partial<VaultScore> = {}): VaultScore => ({
  key: '1:0x', letter: 'A', overall: 100, letterBeforeLimit: 'A', loweredByCurator: false,
  axes: { collateral: axis('A', 100), curator: { score: 100, checks: [] }, oracle: axis('A', 100) },
  shares: { ...zero, high: 1 }, currency: check('high'), idleShare: 0, unreadableShare: 0,
  markets: [{ market: '1:0xm', share: 1, quality: 'high', marketQuality: 'high' }],
  withdrawals: { status: 'open', withdrawableUsd: 1, shareOfTvl: 1 }, ...x,
});

describe('vault wording', () => {
  it('adds a note only when the headings do not say it', () => {
    const n = (x: Partial<VaultScore>) => note(config, score(x), 'USDC');
    expect(n({})).toBeNull();
    expect(n({ letter: 'E', shares: { ...zero, low: 0.27, high: 0.73 } })).toBeNull();
    expect(n({ letter: null })).toMatch(/more than 20%/);
    expect(n({ unreadableShare: 1, letter: null })).toMatch(/could not be read/);
    expect(n({ idleShare: 0.8 })).toMatch(/cash/);
    expect(n({ currency: check('low', 'USDC defaulted.') })).toMatch(/lends USDC\. USDC defaulted\./);
  });
  it('explains the letter, and the limit when it applies', () => {
    expect(letterReason(config, score())).toBe('The average of 100 corresponds to A.');
    const limited = score({ letter: 'C', overall: 76, axes: { collateral: axis('C', 60), curator: { score: 100, checks: [] }, oracle: axis('A', 100) } });
    expect(letterReason(config, limited)).toBe('The average of 76 corresponds to B. The rating cannot exceed that of the collateral quality, which is C.');
    const weak = { score: 60, checks: [] };
    const lowered = score({ letter: 'B', overall: 90, loweredByCurator: true, axes: { collateral: axis('A', 100), curator: weak, oracle: axis('A', 100) } });
    expect(limitedLetter(lowered)).toBe('A');
    expect(letterReason(config, lowered)).toBe('The average of 90 corresponds to A. A curator score of 60 or less lowers the rating by one letter, to B.');
    const both = score({ letter: 'D', overall: 74, letterBeforeLimit: 'B', loweredByCurator: true, axes: { collateral: axis('C', 60), curator: weak, oracle: axis('A', 100) } });
    expect(limitedLetter(both)).toBe('C');
    expect(letterReason(config, both)).toMatch(/collateral quality, which is C\. A curator score .* to D\.$/);
    expect(letterReason(config, score({ letter: null, overall: null }))).toBe('');
  });
  it('shares the weight of an ungraded curator axis between the other two', () => {
    const w = effectiveWeights(config, score({ axes: { collateral: axis('A', 100), curator: { score: null, checks: [] }, oracle: axis('A', 100) } }));
    expect(w.curator).toBe(0);
    expect(w.collateral + w.oracle).toBeCloseTo(1);
    expect(w.collateral).toBeCloseTo(0.8);
  });
  it('groups the lines Low, Middle, Ungraded, High and leaves empty groups out', () => {
    const row = (quality: Quality, share: number): ExposureRow => ({ kind: 'cash', market: null, share, quality, supplyUsd: null });
    const g = byQuality([row('ungraded', 0.1), row('high', 0.5), row('low', 0.4)]);
    expect(g.map((x) => x.quality)).toEqual(['low', 'ungraded', 'high']);
    expect(g[0]!.share).toBeCloseTo(0.4);
  });
  it('names letters and shares without ever showing missing data as 0', () => {
    expect(letterText(null)).toBe('Ungraded');
    expect(fmtShare(0.0004)).toBe('<0.1%');
    expect(fmtShare(0.9996)).toBe('>99.9%');
    expect(fmtShare(0.27)).toBe('27%');
    expect(fmtShare(0)).toBe('0%');
  });
});

describe('logos', () => {
  it('gives a token its logo by address, never by symbol', () => {
    expect(tokenLogo('1:0xA0b86991c6218b36c1d19d4a2e9eb0ce3606eb48')).toBe('usdc');
    expect(tokenLogo('1:0x' + '1'.repeat(40))).toBeNull();
    expect(chainLogo(10)).toBeNull();
  });
  it('serves plain SVG drawings, without script or link', () => {
    for (const s of Object.values(LOGO_FILES)) { expect(s).toMatch(/^<svg /); expect(s).not.toMatch(/<script|href|\son\w+=/i); }
  });
});

describe('registries', () => {
  it('neutralises the stability source outside the collateral pages', () => {
    const s = { title: 'Pharos report', url: 'https://pharos.watch/x', date: '2026-12-01' };
    expect(sourceLink(s)).toEqual({ title: 'External source', url: null, date: '2026-12-01' });
    expect(sourceLink(s, true).url).toBe('https://pharos.watch/x');
    expect(sourceLink({ title: 'x', url: 'javascript:alert(1)', date: '' }).url).toBeNull();
    expect(neutral('see https://pharos.watch/a and Pharos')).not.toMatch(/pharos/i);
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
  it('asks for a new score when the markets have no letter', () => {
    const real = path.resolve('../../data');
    if (!existsSync(path.join(real, 'scores.json'))) return;
    const dir = mkdtempSync(path.join(tmpdir(), 'mw-'));
    for (const f of ['snapshot.json', 'incidents.json', 'suspensions.json', 'exits.json']) copyFileSync(path.join(real, f), path.join(dir, f));
    const scores = JSON.parse(readFileSync(path.join(real, 'scores.json'), 'utf8'));
    for (const m of Object.values<Record<string, unknown>>(scores.markets)) delete m['letter'];
    writeFileSync(path.join(dir, 'scores.json'), JSON.stringify(scores));
    process.env['MW_DATA_DIR'] = dir;
    expect(() => loadData()).toThrow(/no letter for market .* run "pnpm score" again/);
  });
  it('requires the registry of redemptions and bridges, consistent with the scores', () => {
    const real = path.resolve('../../data');
    if (!existsSync(path.join(real, 'scores.json'))) return;
    const dir = mkdtempSync(path.join(tmpdir(), 'mw-'));
    for (const f of ['snapshot.json', 'incidents.json', 'suspensions.json']) copyFileSync(path.join(real, f), path.join(dir, f));
    const scores = JSON.parse(readFileSync(path.join(real, 'scores.json'), 'utf8')) as ScoreOutput;
    const b = Object.values(scores.markets).map((m) => m.components.badDebt).find((x) => x.letter === 'A' && x.exit!.cost > 0)!;
    b.exit = { ...b.exit!, kind: 'redemption', id: 'synthetic', chainId: null, cost: 0 };
    b.saleCost = 1;
    b.recovery = recoveryOf(config, b.lltv, b.exit.fall, 0);
    b.value = b.recovery;
    writeFileSync(path.join(dir, 'scores.json'), JSON.stringify(scores));
    process.env['MW_DATA_DIR'] = dir;
    expect(() => loadData()).toThrow(/exits\.json/);
    writeFileSync(path.join(dir, 'exits.json'), '[]');
    expect(() => loadData()).toThrow(/exit synthetic does not match exits\.json/);
    writeFileSync(path.join(dir, 'exits.json'), '[{"id":"synthetic","kind":"redemption","sources":[]}]');
    expect(() => loadData()).toThrow(/invalid entry/);
  });
});

import type { AssetData, MarketComponents, ScoreOutput } from '@morphowatcher/core/types.ts';
import { recoveryOf } from '@morphowatcher/core/scoring/market-letter.ts';
import { costLabel, exitText } from '../src/lib/exit.ts';
import { collateralType, depthParts, stabilityPageUrl } from '../src/lib/collateral.ts';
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
  it('splits the market depth into its two parts with the config parameters', () => {
    expect(depthParts(1e5, 0).volumePart).toBeCloseTo(0, 6);
    expect(depthParts(1e8, 0).volumePart).toBeCloseTo(100, 6);
    expect(depthParts(1e10, 0).volumePart).toBeCloseTo(100, 6);
    expect(depthParts(1e8, 30).ratioPart).toBeCloseTo(50, 6);
    expect(depthParts(1e8, 30).depth).toBeCloseTo(75, 6);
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
});

import { collateralPath, ptMaturity } from '../src/lib/collateral.ts';
import { stabilityRows } from '../src/lib/stability.ts';
import type { PharosBreakdown, PharosInfo } from '@morphowatcher/core/types.ts';
describe('collateral page', () => {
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

describe('market pairs', () => {
  const market = (key: string, collateral: string, loan = '1:usd') => ({ key, collateral, loan }) as MarketData;
  // [CoinGecko id, stability source id]; every asset has the same symbol.
  const ids: Record<string, [string | null, string | null]> = {
    '1:btc': ['btc', null], '2:btc': ['btc', null], '1:usd': ['usd', 'usd-s'], '2:usd': [null, 'usd-s'], '1:fake': ['fake', null], '1:none': [null, null], '2:none': [null, null],
    '1:0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': ['weth', null], '8453:0x4200000000000000000000000000000000000006': ['weth-base', null],
    '1:0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0': ['wsteth', null], '8453:0xc1cba3fcea344f92d9239c08c0568f6f2f0ee452': ['wsteth-base', null],
  };
  const asset = (k: string) => ({ symbol: 'SAME', volume: { id: ids[k]![0] }, pharos: ids[k]![1] === null ? null : { id: ids[k]![1] } }) as AssetData;
  const group = (...ms: MarketData[]) => groupPairs(ms, asset).map((g) => g.map((m) => m.key));

  it('groups a pair across chains, in the order given, apart from the other loan assets', () => {
    expect(group(market('a', '2:btc', '2:usd'), market('b', '1:fake'), market('c', '1:btc'), market('d', '1:btc', '1:none'))).toEqual([['a', 'c'], ['b'], ['d']]);
    expect(group(market('a', '1:btc', '1:usd'), market('b', '1:usd', '1:btc'))).toEqual([['a'], ['b']]);
  });
  it('merges WETH and wstETH across chains, on both sides of the pair, each with itself only', () => {
    const [weth, wethBase, wsteth, wstethBase] = Object.keys(ids).slice(-4) as [string, string, string, string];
    expect(group(market('a', wethBase), market('b', wstethBase), market('c', weth), market('d', wsteth))).toEqual([['a', 'c'], ['b', 'd']]);
    expect(group(market('a', wstethBase, wethBase), market('b', wsteth, weth), market('c', '1:btc', weth), market('d', '2:btc', wethBase))).toEqual([['a', 'b'], ['c', 'd']]);
  });
  it('never merges two assets that only share a symbol, on either side', () => {
    expect(group(market('a', '1:btc'), market('b', '1:fake'))).toEqual([['a'], ['b']]);
    expect(group(market('a', '1:none'), market('b', '2:none'))).toEqual([['a'], ['b']]);
    expect(group(market('a', '1:btc', '1:none'), market('b', '2:btc', '2:none'))).toEqual([['a'], ['b']]);
  });
  it('summarizes the markets, without hiding a missing amount', () => {
    const s = summarize([{ letter: null, limit: 0.86, borrowed: null, deposits: 2e6 }, { letter: 'B', limit: 0.625, borrowed: null, deposits: null }, { letter: 'A', limit: 0.86, borrowed: null, deposits: 1e6 }]);
    expect(s.letters).toEqual(['A', 'B', null]);
    expect(limitsText(s.limits)).toBe('62.5% to 86.0%');
    expect(totalText(s.borrowed)).toBeNull();
    expect(totalText(s.deposits)).toBe('At least $3M');
    expect(limitsText([0.86, 0.86])).toBe('86.0%');
  });
  it('reads "cbBTC / USDC", "cbbtc/usdc" and "cbbtc usdc"', () => {
    const text = searchText('cbBTC / USDC Coinbase');
    for (const q of ['cbBTC / USDC', 'cbbtc/usdc', 'cbbtc usdc', '']) expect(searchWords(q).every((w) => text.includes(w))).toBe(true);
    expect(searchWords('usdc/cbbtc').every((w) => text.includes(w))).toBe(false);
  });
});

describe('exit of a market', () => {
  const b = (exit: object, over: object = {}) => ({ recovery: 1.02, saleCost: 0.5, saleSizeUsd: 2e6, exit: { kind: 'redemption', id: 'x', chainId: null, access: 'open', delayDays: 0, fallDays: 1, fall: 0, cost: 0, conversion: null, ...exit }, ...over }) as MarketComponents['badDebt'];
  it('says where and how fast the collateral is sold', () => {
    expect(exitText(b({ kind: 'local', id: null, chainId: 1 }))).toBeNull();
    expect(exitText(b({ kind: 'bridge', chainId: 1 }))).toBe('The collateral is assumed to be sold on Ethereum, where it is more liquid.');
    expect(exitText(b({ kind: 'bridge', chainId: 1, delayDays: 0.5 }, { saleCost: null }))).toBe('The collateral is assumed to be moved to Ethereum within 1 day and sold there.');
    expect(exitText(b({}))).toBe('The collateral is assumed to be redeemed with its issuer.');
    expect(exitText(b({ access: 'restricted', delayDays: 3 }))).toBe('The collateral is assumed to be redeemed with its issuer within 3 days. Redemption is restricted to approved holders, which limits the letter to C.');
    expect(exitText(b({ access: 'restricted' }, { recovery: 0.8 }))).toMatch(/approved holders\.$/);
  });
  it('describes a conversion', () => {
    const via = (...sales: [string, number][]) => b({ delayDays: 0.25, conversion: { fee: 0.001, sales: sales.map(([symbol, cost]) => ({ symbol, cost })) } });
    expect(exitText(via(['XRP', 0.01]))).toBe('The collateral is assumed to be converted into XRP and sold.');
    expect(exitText(via(['USDC', 0]))).toBe('The collateral is assumed to be converted into USDC.');
    expect(exitText(via(['frxUSD', 0], ['sDOLA', 0.01]))).toBe('The collateral is assumed to be converted into frxUSD and sDOLA and sold.');
    expect([costLabel(via(['XRP', 0.01])), costLabel(via(['USDC', 0]))]).toEqual(['Cost of converting and selling $2M', 'Conversion fee']);
  });
  it('labels the cost', () => {
    expect([costLabel(b({ kind: 'local' })), costLabel(b({ kind: 'bridge' })), costLabel(b({}))]).toEqual(['Cost of selling $2M', 'Cost of moving and selling $2M', 'Redemption fee']);
  });
});
