// Tests de formules sur des snapshots SYNTHÉTIQUES construits à la main.

import { describe, expect, it } from 'vitest';
import { config, type Config } from '../../src/config.js';
import { cleanHistory, evalMarket, lif, slippageAt } from '../../src/scoring/collateral.js';
import { makeCtx } from '../../src/scoring/context.js';
import { gradeOf, isPendlePT, scoreSnapshot, type Suspension } from '../../src/scoring/index.js';
import { interpolate, pct, quantile, times, usd } from '../../src/scoring/math.js';
import type { Incident } from '../../src/types.js';
import { NOW, asset, curator, mkt, pharos, prices, snapshot, vault } from './synthetic.js';

const USDC = '1:0xloan';
const loan = () => asset(USDC, { isStablecoin: true, pharos: pharos({ grade: 'A+' }) });
const clone = (): Config => structuredClone(config);
/** Scores de liquidité rétablis (drapeau R6), pour les tests de ces règles. */
const liqOn: Config = { ...clone(), useLiquidityScores: true };
/** Règle précédente du collatéral non stable (R8 coupé) : volatilité seule (R6) ou liquidité + volatilité. */
const preR8: Config = { ...clone(), useCollateralLiquidity: false };
const preR8Liq: Config = { ...preR8, useLiquidityScores: true };

describe('math', () => {
  it('interpole linéairement et borne aux extrémités', () => {
    const c = config.collateral.margin; // 0,5→0, 1→15, 2→40
    expect(interpolate(c, 0)).toBe(0);
    expect(interpolate(c, 0.75)).toBeCloseTo(7.5);
    expect(interpolate(c, 1.5)).toBeCloseTo(27.5);
    expect(interpolate(c, 10)).toBe(40);
    expect(interpolate(config.liquidity.panicExit, 0.15)).toBeCloseTo(9); // courbe décroissante
  });
  it('quantile R-7', () => { expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3); expect(quantile([0, 10], 0.99)).toBeCloseTo(9.9); });
  it('formats in English', () => {
    expect(pct(0.34)).toBe('34%'); expect(pct(0.0345)).toBe('3.5%');
    expect(usd(2.1e9)).toBe('$2.1B'); expect(usd(375.6e6)).toBe('$375.6M'); expect(usd(12_300)).toBe('$12k'); expect(times(5.54)).toBe('5.5x');
  });
  it('lettres', () => {
    expect(gradeOf(config, 90)).toBe('A+'); expect(gradeOf(config, 89.99)).toBe('A');
    expect(gradeOf(config, 40)).toBe('D'); expect(gradeOf(config, 39.9)).toBe('F');
  });
});

describe('marché', () => {
  it('LIF Morpho', () => {
    const ctx = makeCtx(snapshot({ assets: [], markets: [], vaults: [] }), [], config);
    expect(lif(ctx, 0.86)).toBeCloseTo(1 / (0.3 * 0.86 + 0.7));
    expect(lif(ctx, 0.385)).toBe(1.15);
  });

  it('marge réelle : choc plausible / marge', () => {
    // Collatéral volatil : une baisse de 10 % tous les 20 jours, sinon +0,5 %/jour.
    const col = asset('1:0xbtc', { priceHistory: prices(365, (i) => 100 * (i % 20 === 19 ? 0.9 : 1.005) ** Math.floor(i / 1)) });
    // série jour par jour : on reconstruit un prix cumulatif
    let p = 100;
    col.priceHistory = prices(365, (i) => (p *= i % 20 === 19 ? 0.9 : 1.005));
    const m = mkt('1:m', col.key, USDC, { lltv: 0.86 });
    const ctx = makeCtx(snapshot({ assets: [col, loan()], markets: [m], vaults: [] }), [], config);
    const ev = evalMarket(ctx, m);
    const L = 1 / (0.3 * 0.86 + 0.7);
    const margin = 1 - 0.86 * L;
    expect(ev.plausibleShock).not.toBeNull();
    const ratio = ev.plausibleShock! / margin;
    const pen = ev.pens.find((x) => x.id.startsWith('collateral.margin'))!;
    expect(pen.points).toBeCloseTo(interpolate(config.collateral.margin, ratio));
    expect(ev.severeShock!).toBeGreaterThanOrEqual(ev.plausibleShock!);
  });

  it('collatéral à risque : affiché, sans pénalité', () => {
    const col = asset('1:0xbtc', { symbol: 'cbBTC' });
    const l = asset(USDC, { symbol: 'USDC' });
    // 34 % de la dette à LTV 0,70 (liquidable à −20 % car 0,70 ≥ 0,86 × 0,8 = 0,688)
    const m = mkt('1:m', col.key, USDC, { lltv: 0.86, ltvHistogram: [{ ltv: 0.7, debtShare: 0.34 }, { ltv: 0.3, debtShare: 0.66 }] });
    const ctx = makeCtx(snapshot({ assets: [col, l], markets: [m], vaults: [] }), [], config);
    const ev = evalMarket(ctx, m);
    expect(ev.pens.some((x) => x.id.startsWith('collateral.at-risk'))).toBe(false);
    expect(ev.collateralAtRisk.find((x) => x.drop === 0.2)!.share).toBeCloseTo(0.34);
    expect(ev.collateralAtRisk.find((x) => x.drop === 0.3)!.share).toBeCloseTo(0.34);
  });

  it('perte attendue : formule par tranche, choc de prix seul, rapportée à l’offre', () => {
    let p = 100;
    const col = asset('1:0xbtc', { priceHistory: prices(200, (i) => (p *= i === 150 ? 0.7 : 1)) }); // une chute de 30 %
    const m = mkt('1:m', col.key, USDC, {
      lltv: 0.86, supplyUsd: 10e6, borrowUsd: 8e6, ltvHistogram: [{ ltv: 0.85, debtShare: 1 }],
      exitQuotes: [{ sizeUsd: 100_000, slippage: 0.01, status: 'ok' }, { sizeUsd: 100e6, slippage: 0.01, status: 'ok' }],
    });
    const ctx = makeCtx(snapshot({ assets: [col, loan()], markets: [m], vaults: [] }), [], config);
    const ev = evalMarket(ctx, m);
    expect(ev.severeShock).toBeCloseTo(0.3);
    const L = lif(ctx, 0.86);
    const lossOfDebt = 1 - 0.7 / (0.85 * L); // choc de prix seul : le slippage (1 %) ne compte plus
    expect(ev.expectedLoss).toBeCloseTo((lossOfDebt * 8e6) / 10e6);
  });

  it('paire stable/stable de même devise : ni marge, ni perte attendue, ni volatilité', () => {
    const col = asset('1:0xusdt', { isStablecoin: true, priceHistory: [], pharos: pharos({ grade: 'B', pegCurrency: 'USD' }) });
    const m = mkt('1:m', col.key, USDC, { ltvHistogram: [{ ltv: 0.85, debtShare: 1 }] });
    const ctx = makeCtx(snapshot({ assets: [col, loan()], markets: [m], vaults: [] }), [], config);
    const ids = evalMarket(ctx, m).pens.map((x) => x.id.split(':')[0]);
    expect(ids).not.toContain('collateral.history');
    expect(ids).not.toContain('collateral.at-risk');
    expect(ids).toContain('collateral.stability-grade-collateral');
  });

  it('pegCurrency inconnu d’un côté : paire traitée comme volatile', () => {
    const col = asset('1:0xusdx', { isStablecoin: true, priceHistory: [], pharos: pharos({ pegCurrency: null }) });
    const m = mkt('1:m', col.key, USDC, { ltvHistogram: [{ ltv: 0.85, debtShare: 1 }] });
    const ctx = makeCtx(snapshot({ assets: [col, loan()], markets: [m], vaults: [] }), [], config);
    const ids = evalMarket(ctx, m).pens.map((x) => x.id.split(':')[0]);
    expect(ids).toContain('collateral.history');
  });

  it('prime de prix (variante à rendement) : pas un depeg, pas de plafond', () => {
    const col = asset('1:0xsusde', { isStablecoin: true, pharos: pharos({
      grade: 'A', activeDepeg: { id: 'x', direction: 'above', peakBps: 2000, startedAt: '2026-12-01', endedAt: null },
      depegs90d: [{ id: 'y', direction: 'above', peakBps: 900, startedAt: '2026-11-01', endedAt: '2026-11-02' }],
    }) });
    const m = mkt('1:m', col.key, USDC);
    const ctx = makeCtx(snapshot({ assets: [col, loan()], markets: [m], vaults: [] }), [], config);
    const ev = evalMarket(ctx, m);
    expect(ev.pens.some((x) => x.id.includes('depeg'))).toBe(false);
    expect(ev.cap).toBeNull();
  });

  it('depeg actif à la baisse : pénalité et plafond 35', () => {
    const col = asset('1:0xusdx', { isStablecoin: true, pharos: pharos({
      grade: 'A', activeDepeg: { id: 'x', direction: 'below', peakBps: 300, startedAt: '2026-12-10', endedAt: null },
    }) });
    const m = mkt('1:m', col.key, USDC);
    const ctx = makeCtx(snapshot({ assets: [col, loan()], markets: [m], vaults: [] }), [], config);
    const ev = evalMarket(ctx, m);
    expect(ev.pens.find((x) => x.id.includes('stability-depeg-collateral'))!.points).toBeCloseTo(10);
    expect(ev.score).toBeCloseTo(35);
    expect(ev.cap).toBe(35);
  });

  it('bandes d’alerte précoce et notes de stabilité lues de la config, actif prêté à moitié', () => {
    const col = asset('1:0xusdx', { isStablecoin: true, pharos: pharos({ grade: 'B−', dewsBand: 'WARNING' }) });
    const l = asset(USDC, { isStablecoin: true, pharos: pharos({ grade: 'C', dewsBand: 'calm' }) });
    const m = mkt('1:m', col.key, USDC);
    const ctx = makeCtx(snapshot({ assets: [col, l], markets: [m], vaults: [] }), [], config);
    const pts = Object.fromEntries(evalMarket(ctx, m).pens.map((x) => [x.id.split(':')[0], x.points]));
    expect(pts['collateral.stability-grade-collateral']).toBe(17);
    expect(pts['collateral.stability-early-warning-collateral']).toBe(25);
    expect(pts['collateral.stability-grade-loan']).toBe(16);
    expect(pts['collateral.stability-early-warning-loan']).toBeUndefined();
  });

  it('stablecoin non couvert / non noté : 35', () => {
    const a = asset('1:0xa', { isStablecoin: true, pharos: null });
    const b = asset('1:0xb', { isStablecoin: true, pharos: pharos({ grade: 'NR', ratingStatus: 'not-rated' }) });
    const ma = mkt('1:ma', a.key, USDC);
    const mb = mkt('1:mb', b.key, USDC);
    const ctx = makeCtx(snapshot({ assets: [a, b, loan()], markets: [ma, mb], vaults: [] }), [], config);
    expect(evalMarket(ctx, ma).pens.find((x) => x.id.includes('stability-grade-collateral'))!.points).toBe(35);
    expect(evalMarket(ctx, mb).pens.find((x) => x.id.includes('stability-grade-collateral'))!.points).toBe(35);
  });

  it('pénalités > 100 : réduction au prorata, puis plafond F à 20 sans effet', () => {
    const col = asset('1:0xbad', { isStablecoin: true, priceHistory: [], pharos: pharos({ grade: 'F', pegCurrency: null, dewsBand: 'DANGER' }) });
    const m = mkt('1:m', col.key, USDC, {
      warnings: [{ type: 'incorrect_oracle_configuration', level: 'RED' }], unrealizedBadDebtUsd: 5e6, exitQuotes: [{ sizeUsd: 1e5, slippage: null, status: 'no_route' }],
    });
    const ctx = makeCtx(snapshot({ assets: [col, loan()], markets: [m], vaults: [] }), [], config);
    const ev = evalMarket(ctx, m);
    expect(ev.score).toBeCloseTo(0);
    expect(ev.pens.reduce((a, b) => a + b.points, 0)).toBeCloseTo(100);
    const cap = ev.pens.find((x) => x.id.includes('cap-grade-f'))!;
    expect(cap.points).toBe(0);
    expect(cap.message).toContain('no effect');
  });

  it('slippage : interpolation, no_route au-delà, indisponible', () => {
    const q = [{ sizeUsd: 1e5, slippage: 0.01, status: 'ok' as const }, { sizeUsd: 1e6, slippage: 0.03, status: 'ok' as const }, { sizeUsd: 1e7, slippage: null, status: 'no_route' as const }];
    const s = slippageAt(q, 550_000);
    expect(typeof s === 'object' && s.slippage).toBeCloseTo(0.02);
    expect(slippageAt(q, 2e7)).toBe('no_route');
    expect(slippageAt([], 1e5)).toBe('unavailable');
    // Cinq tailles, quote négative ramenée à 0, no_route juste au-dessus d'une taille ok.
    const five = [
      { sizeUsd: 1e5, slippage: -0.002, status: 'ok' as const }, { sizeUsd: 1e6, slippage: 0.01, status: 'ok' as const },
      { sizeUsd: 3e6, slippage: 0.02, status: 'ok' as const }, { sizeUsd: 1e7, slippage: null, status: 'no_route' as const },
      { sizeUsd: 5e7, slippage: null, status: 'unavailable' as const },
    ];
    expect(slippageAt(five, 1e5)).toEqual({ slippage: 0, extrapolated: false });
    const s2 = slippageAt(five, 2e6);
    expect(typeof s2 === 'object' && s2.slippage).toBeCloseTo(0.015);
    expect(slippageAt(five, 4e6)).toBe('no_route');
    const s3 = slippageAt([{ sizeUsd: 1e5, slippage: 0.01, status: 'ok' as const }, { sizeUsd: 5e7, slippage: null, status: 'unavailable' as const }], 1e6);
    expect(s3).toEqual({ slippage: 0.01, extrapolated: true });
  });
});

// Slippage de sortie : affiché seulement (Révision 2), aucun point, absent de la perte attendue.
it('sortie : tranche = collatéral liquidable sous le choc sévère / (7 jours × 24 tranches), affichée sans points', () => {
  let p = 100;
  const col = asset('1:0xeurx', { isStablecoin: true, pharos: pharos({ grade: 'A+', pegCurrency: 'EUR' }), priceHistory: prices(200, (i) => (p *= i === 150 ? 0.7 : 1)) });
  const m = mkt('1:m', col.key, USDC, {
    lltv: 0.86, supplyUsd: 1e9, borrowUsd: 8e8, collateralUsd: 5e9, ltvHistogram: [{ ltv: 0.85, debtShare: 1 }],
    exitQuotes: [{ sizeUsd: 1e5, slippage: 0, status: 'ok' }, { sizeUsd: 1e6, slippage: 0.01, status: 'ok' }, { sizeUsd: 1e7, slippage: 0.05, status: 'ok' }, { sizeUsd: 5e7, slippage: 0.6, status: 'ok' }],
  });
  const ctx = makeCtx(snapshot({ assets: [col, loan()], markets: [m], vaults: [] }), [], config);
  const ev = evalMarket(ctx, m);
  const L = lif(ctx, 0.86);
  const tranche = (8e8 * L) / (7 * 24);
  expect(ev.exitSlippage).toBeCloseTo(0.01 + ((tranche - 1e6) / 9e6) * 0.04, 6);
  expect(ev.expectedLoss).toBeCloseTo(((1 - 0.7 / (0.85 * L)) * 8e8) / 1e9, 6);
  expect(ev.pens.some((x) => x.id.startsWith('collateral.exit'))).toBe(false);
  // no_route : toujours aucun point.
  const nr = mkt('1:nr', col.key, USDC, { exitQuotes: [{ sizeUsd: 1e5, slippage: null, status: 'no_route' }] });
  const evn = evalMarket(makeCtx(snapshot({ assets: [col, loan()], markets: [nr], vaults: [] }), [], config), nr);
  expect(evn.pens.some((x) => x.id.startsWith('collateral.exit'))).toBe(false);
  expect(evn.exitSlippage).toBeNull();
});

describe('note du collatéral non stable, règle précédente (R8 coupé, SYNTHÉTIQUE)', () => {
  const vol = (status: 'ok' | 'stale' | 'none' | 'unavailable', usd24h: number | null, source: 'coingecko' | 'dexscreener' = 'coingecko') =>
    ({ usd24h, source, id: 'x', status, asOf: '2026-12-10T00:00:00Z' });
  // Prix à volatilité connue : alternance ±2 % par jour.
  const swing = () => prices(365, (i) => 100 * (i % 2 === 0 ? 1 : 1.02));
  const run = (over: Partial<ReturnType<typeof asset>>, loanAsset = loan()) => {
    const c = asset('1:0xc', { symbol: 'cbBTC', priceHistory: swing(), ...over });
    const m = mkt('1:m', c.key, loanAsset.key);
    const ctx = makeCtx(snapshot({ assets: [c, loanAsset], markets: [m], vaults: [] }), [], preR8Liq);
    return evalMarket(ctx, m);
  };
  const pts = (ev: ReturnType<typeof evalMarket>, r: string) => ev.pens.filter((x) => x.id.startsWith(`collateral.${r}`)).reduce((a, x) => a + x.points, 0);

  it('R = 1 → liquidité 50, pénalité 15 ; message chiffré', () => {
    const ev = run({ volume: vol('ok', 1e8), collateralTotalUsd: 1e8 });
    expect(ev.collateralScore!.ratio).toBeCloseTo(1);
    expect(ev.collateralScore!.liquidity).toBeCloseTo(50);
    expect(pts(ev, 'collateral-liquidity')).toBeCloseTo(15);
    expect(ev.pens.find((x) => x.id.startsWith('collateral.collateral-liquidity'))!.message).toBe('cbBTC: $100M of collateral for $100M of 24h volume, a ratio of 1x → liquidity 50/100 (cbBTC/0XLOAN)');
  });
  it('R = 0 → liquidité 100, aucune alerte', () => {
    const ev = run({ volume: vol('ok', 1e8), collateralTotalUsd: 0 });
    expect(ev.collateralScore!.liquidity).toBe(100);
    expect(pts(ev, 'collateral-liquidity')).toBe(0);
  });
  it('exposant 0,5 : R 0,05→86, 0,3→68, 5,7→19, 17→6, 36→2', () => {
    for (const [R, want] of [[0.05, 86], [0.3, 68], [5.7, 19], [17, 6], [36, 2]] as const) {
      const ev = run({ volume: vol('ok', 1e8), collateralTotalUsd: R * 1e8 });
      expect(Math.round(ev.collateralScore!.liquidity!)).toBe(want);
    }
  });
  it('R très grand (350 fois) → liquidité ≈ 0, 30 points', () => {
    const ev = run({ volume: vol('ok', 1e6), collateralTotalUsd: 3.5e8 });
    expect(ev.collateralScore!.liquidity!).toBeLessThan(0.001);
    expect(pts(ev, 'collateral-liquidity')).toBeCloseTo(30);
  });
  it('statut none : liquidité 0, « aucun volume de marché trouvé »', () => {
    const ev = run({ volume: vol('none', null), collateralTotalUsd: 1e6 });
    expect(ev.collateralScore!.liquidity).toBe(0);
    expect(ev.pens.find((x) => x.id.startsWith('collateral.collateral-liquidity'))!.message).toContain('no trading volume found');
  });
  it('statut unavailable : pas de note, pénalité fixe 5', () => {
    const ev = run({ volume: vol('unavailable', null), collateralTotalUsd: 1e6 });
    expect(ev.collateralScore!.liquidity).toBeNull();
    expect(ev.collateralScore!.score).toBeNull();
    expect(pts(ev, 'collateral-liquidity')).toBe(5);
  });
  it('statut stale et source DEX : signalés dans l’alerte', () => {
    const ev = run({ volume: vol('stale', 1e7, 'dexscreener'), collateralTotalUsd: 1e7 });
    const msg = ev.pens.find((x) => x.id.startsWith('collateral.collateral-liquidity'))!.message;
    expect(msg).toContain('cached volume from December 10, 2026');
    expect(msg).toContain('DEX volume only');
  });
  it('volatilité : 100 × 0,5^(V / 0,8), remplace l’ancienne courbe et la pénalité de sortie', () => {
    const ev = run({ volume: vol('ok', 1e9), collateralTotalUsd: 0 });
    const V = ev.collateralScore!.annualVol!;
    expect(V).toBeGreaterThan(0.3);
    expect(ev.collateralScore!.volatility).toBeCloseTo(100 * 0.5 ** (V / 0.8));
    expect(pts(ev, 'collateral-volatility')).toBeCloseTo(20 * (1 - ev.collateralScore!.volatility! / 100));
    expect(ev.pens.some((x) => x.id.startsWith('collateral.volatility:') || x.id.startsWith('collateral.exit'))).toBe(false);
    expect(ev.collateralScore!.score).toBeCloseTo(0.6 * 100 + 0.4 * ev.collateralScore!.volatility!);
  });
  it('paire corrélée (wstETH/WETH) : la volatilité est celle du ratio contre l’actif prêté', () => {
    const weth = asset('1:0xweth', { symbol: 'WETH', priceHistory: prices(365, (i) => 3000 * (i % 2 === 0 ? 1 : 1.05)) });
    const ev = run({ symbol: 'wstETH', priceHistory: prices(365, (i) => 3600 * (i % 2 === 0 ? 1 : 1.05)), volume: vol('ok', 1e9), collateralTotalUsd: 0 }, weth);
    expect(ev.collateralScore!.annualVol!).toBeLessThan(1e-6);
    expect(ev.collateralScore!.volatility).toBeCloseTo(100);
  });
  it('historique insuffisant : pas de note de volatilité, la pénalité de 15 s’applique', () => {
    const ev = run({ priceHistory: [], volume: vol('ok', 1e9), collateralTotalUsd: 0 });
    expect(ev.collateralScore!.volatility).toBeNull();
    expect(pts(ev, 'history')).toBe(15);
  });
  it('collatéral stable : note de stabilité seule ; volume et volatilité pour information', () => {
    let p = 100;
    const c = asset('1:0xeur', { isStablecoin: true, symbol: 'EURC', pharos: pharos({ grade: 'B', pegCurrency: 'EUR' }), priceHistory: prices(365, () => (p *= 1.01)),
      volume: vol('ok', 1e6), collateralTotalUsd: 5e7 });
    const m = mkt('1:m', c.key, USDC, { exitQuotes: [{ sizeUsd: 1e5, slippage: null, status: 'no_route' }] });
    const ev = evalMarket(makeCtx(snapshot({ assets: [c, loan()], markets: [m], vaults: [] }), [], config), m);
    expect(ev.collateralScore!.score).toBeNull();
    expect(ev.collateralScore!.liquidity).toBeNull();
    expect(ev.collateralScore!.ratio).toBeCloseTo(50);
    expect(ev.pens.some((x) => /collateral\.(exit|volatility|collateral-liquidity|collateral-volatility)/.test(x.id))).toBe(false);
    expect(pts(ev, 'stability-grade-collateral')).toBe(12);
  });
});

describe('points de prix aberrants (séries SYNTHÉTIQUES)', () => {
  const ctxOf = (a: ReturnType<typeof asset>) => makeCtx(snapshot({ assets: [a, loan()], markets: [], vaults: [] }), [], config);

  it('forme mGLOeuro : erreur d’unité (×100 000) qui dure, on garde le segment qui concorde avec le prix actuel', () => {
    const a = asset('1:0xmglo', { priceUsd: 1.074, priceHistory: prices(80, (i) => (i < 30 ? 112_000 + i : 1.11 - i * 0.0005)) });
    const h = cleanHistory(ctxOf(a), a);
    expect(h.insufficient).toBeNull();
    expect(h.points.length).toBe(50);
    expect(h.ignored).toEqual([expect.objectContaining({ count: 30 })]);
    // Marché : pas de choc de 99,999 %, alerte info à 0 point.
    const m = mkt('1:m', a.key, USDC);
    const ev = evalMarket(makeCtx(snapshot({ assets: [a, loan()], markets: [m], vaults: [] }), [], config), m);
    expect(ev.severeShock ?? 0).toBeLessThan(0.5);
    const info = ev.pens.find((x) => x.id.includes('price-glitch'))!;
    expect(info.points).toBe(0);
    expect(info.severity).toBe('info');
    expect(info.message).toContain('30 aberrant price points ignored');
  });

  it('erreur d’unité sans prix actuel : historique insuffisant', () => {
    const a = asset('1:0xx', { priceUsd: null, priceHistory: prices(80, (i) => (i < 30 ? 112_000 : 1.1)) });
    expect(cleanHistory(ctxOf(a), a).insufficient).not.toBeNull();
  });

  it('pic isolé (×50 pendant 2 jours puis retour) : points ignorés', () => {
    const a = asset('1:0xg', { priceUsd: 2, priceHistory: prices(100, (i) => (i === 40 || i === 41 ? 100 : 2)) });
    const h = cleanHistory(ctxOf(a), a);
    expect(h.insufficient).toBeNull();
    expect(h.points.length).toBe(98);
    expect(h.ignored[0]!.count).toBe(2);
  });

  it('vrai effondrement de 95 % qui dure jusqu’à aujourd’hui : tout est gardé', () => {
    const a = asset('1:0xcrash', { priceUsd: 0.05, priceHistory: prices(100, (i) => (i < 60 ? 1 : 0.05)) });
    const h = cleanHistory(ctxOf(a), a);
    expect(h.insufficient).toBeNull();
    expect(h.points.length).toBe(100);
    expect(h.ignored).toEqual([]);
    const m = mkt('1:m', a.key, USDC);
    const ev = evalMarket(makeCtx(snapshot({ assets: [a, loan()], markets: [m], vaults: [] }), [], config), m);
    expect(ev.severeShock!).toBeCloseTo(0.95);
  });

  it('mouvement normal (×1,63) : rien n’est touché', () => {
    const a = asset('1:0xvvv', { priceUsd: 3, priceHistory: prices(100, (i) => (i < 59 ? 1.82 : 2.96)) });
    const h = cleanHistory(ctxOf(a), a);
    expect(h.points.length).toBe(100);
    expect(h.ignored).toEqual([]);
  });
});

describe('vault', () => {
  it('attribution : p × (0,7 × part + 0,3 si pire marché) × poids d’axe', () => {
    const good = asset('1:0xgood', { isStablecoin: true, pharos: pharos({ grade: 'A+', pegCurrency: 'USD' }) });
    const bad = asset('1:0xbad', { isStablecoin: true, pharos: pharos({ grade: 'B', pegCurrency: 'USD' }) });
    const m1 = mkt('1:m1', good.key, USDC);
    const m2 = mkt('1:m2', bad.key, USDC);
    const v = vault('1:0xv', USDC, [
      { market: m1.key, label: '', supplyUsd: 30e6, share: 0.6, via: [] },
      { market: m2.key, label: '', supplyUsd: 10e6, share: 0.2, via: [] },
      { market: m2.key, label: '', supplyUsd: 10e6, share: 0.2, via: ['1:0xadapter'] }, // même marché, autre chemin
    ]);
    const out = scoreSnapshot(snapshot({ assets: [good, bad, loan()], markets: [m1, m2], vaults: [v] }), [], config);
    const vs = out.vaults[0]!;
    const a = vs.alerts.find((x) => x.id === `collateral.stability-grade-collateral:${m2.key}`)!;
    expect(a.axisPoints).toBeCloseTo(12 * (0.7 * 0.4 + 0.3), 3);
    expect(a.finalPoints).toBeCloseTo(12 * (0.7 * 0.4 + 0.3) * (0.35 / 0.75), 3); // poids effectif, liquidité coupée
    expect(vs.markets.length).toBe(2);
  });

  it('parts qui ne somment pas à 1 : normalisées', () => {
    const col = asset('1:0xusdx', { isStablecoin: true, pharos: pharos({ grade: 'B', pegCurrency: 'USD' }) });
    const m = mkt('1:m', col.key, USDC);
    const v = vault('1:0xv', USDC, [{ market: m.key, label: '', supplyUsd: 1, share: 0.5, via: [] }], { idleShare: 0.25 });
    const out = scoreSnapshot(snapshot({ assets: [col, loan()], markets: [m], vaults: [v] }), [], config);
    const mk = out.vaults[0]!.markets[0]!;
    expect(mk.share).toBeCloseTo(2 / 3);
    expect(out.vaults[0]!.axes.collateral!.score).toBeCloseTo(100 - 12 * (0.7 * 2 / 3 + 0.3), 3);
  });

  it('vault sans allocation : noté comme inconnu (40), avec alerte', () => {
    const v = vault('1:0xv', USDC, []);
    const out = scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v] }), [], config);
    expect(out.vaults[0]!.axes.collateral!.score).toBeCloseTo(40);
    expect(out.vaults[0]!.alerts.some((a) => a.id === 'collateral.no-allocation')).toBe(true);
  });

  it('plusieurs plafonds : le plus bas s’applique, les autres à 0 point', () => {
    const col = asset('1:0xusdx', { isStablecoin: true, pharos: pharos({ grade: 'A', activeDepeg: { id: 'd', direction: 'below', peakBps: 500, startedAt: '2026-12-01', endedAt: null } }) });
    const m = mkt('1:m', col.key, USDC, { unrealizedBadDebtUsd: 2e6, supplyUsd: 10e6 });
    const v = vault('1:0xv', USDC, [{ market: m.key, label: '', supplyUsd: 10e6, share: 1, via: [] }], { tvlUsd: 10e6, warnings: [{ type: 'x', level: 'RED' }] });
    const out = scoreSnapshot(snapshot({ assets: [col, loan()], markets: [m], vaults: [v] }), [], config);
    const vs = out.vaults[0]!;
    expect(vs.caps.map((c) => c.max).sort()).toEqual([49, 49, 64]);
    expect(vs.score).toBeCloseTo(Math.min(vs.rawScore, 49), 3);
    const capAlerts = vs.alerts.filter((a) => a.axis === 'cap' && a.id !== 'cap.bad-debt-missing');
    expect(capAlerts.filter((a) => a.finalPoints > 0).length).toBeLessThanOrEqual(1);
    expect(capAlerts.length).toBe(3);
  });

  it('deposit_disabled (RED) : alerte info, pas de plafond ; autre RED : plafond 64', () => {
    const v = vault('1:0xv', USDC, [], { idleShare: 1, warnings: [{ type: 'deposit_disabled', level: 'RED' }] });
    const vs = scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v] }), [], config).vaults[0]!;
    expect(vs.caps).toEqual([]);
    const a = vs.alerts.find((x) => x.id === 'cap.red-warning-info')!;
    expect(a.severity).toBe('info');
    expect(a.finalPoints).toBe(0);
    const v2 = vault('1:0xv', USDC, [], { idleShare: 1, warnings: [{ type: 'deposit_disabled', level: 'RED' }, { type: 'other', level: 'RED' }] });
    expect(scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v2] }), [], config).vaults[0]!.caps.map((c) => c.max)).toEqual([64]);
  });

  it('actif défaillant (registre d’incidents) : plafond 39', () => {
    const col = asset('1:0xxusd', { isStablecoin: true, pharos: pharos({ grade: 'A' }) });
    const m = mkt('1:m', col.key, USDC);
    const v = vault('1:0xv', USDC, [{ market: m.key, label: '', supplyUsd: 1, share: 0.02, via: [] }], { idleShare: 0.98 });
    const inc: Incident = { id: 'i', date: '2025-11-04', title: 'Synthétique', summary: '', curators: [], assets: [{ key: col.key, symbol: 'X', defaulted: true, sources: [] }], sources: [] };
    const vs = scoreSnapshot(snapshot({ assets: [col, loan()], markets: [m], vaults: [v] }), [inc], config).vaults[0]!;
    expect(vs.caps.map((c) => c.max)).toContain(39);
    expect(vs.score).toBeLessThanOrEqual(39);
  });

  it('donnée manquante : alerte « indisponible », 0 point, info (liquidité active)', () => {
    const v = vault('1:0xv', USDC, [], { withdrawableUsd: null, apy: { current: null, avg30d: null, avg90d: null, daily: [], rewards: null } });
    const vs = scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v] }), [], liqOn).vaults[0]!;
    const w = vs.alerts.find((a) => a.id === 'liquidity.panic-exit')!;
    expect(w.message).toContain('data unavailable');
    expect(w.finalPoints).toBe(0);
    expect(w.severity).toBe('info');
    expect(vs.axes.yield!.score).toBe(100);
  });

  it('poids d’axe de la config respectés (liquidité active)', () => {
    const cfg: Config = { ...clone(), useLiquidityScores: true };
    cfg.axes.liquidity.weight.value = 0.5;
    const v = vault('1:0xv', USDC, [], { tvlUsd: 0 });
    const vs = scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v] }), [], cfg).vaults[0]!;
    const total = 0.35 + 0.5 + 0.2 + 0.2;
    expect(vs.axes.liquidity!.weight).toBeCloseTo(0.5 / total);
  });
});

describe('idle et actif du vault', () => {
  it('idle : 100 moins la moitié des pénalités de stabilité de l’actif du vault, une seule alerte', () => {
    const wars = asset('1:0xwars', { isStablecoin: true, symbol: 'wARS', pharos: pharos({ grade: 'C-', dewsBand: 'WATCH', pegCurrency: 'ARS',
      depegs90d: [{ id: 'd', direction: 'below', peakBps: -300, startedAt: '2026-12-01', endedAt: '2026-12-02' }] }) });
    const col = asset('1:0xcol');
    const m = mkt('1:m', col.key, wars.key);
    const v = vault('1:0xv', wars.key, [{ market: m.key, label: '', supplyUsd: 1, share: 0.01, via: [] }], { idleShare: 0.99 });
    const vs = scoreSnapshot(snapshot({ assets: [wars, col], markets: [m], vaults: [v] }), [], config).vaults[0]!;
    const idle = vs.alerts.filter((a) => a.id.startsWith('collateral.idle'));
    expect(idle.length).toBe(1);
    const p = 0.5 * (40 + 10 + 3); // C- 40, depeg 300 pb 10, WATCH 3
    // idle est le pire élément ≥ 5 % : p × (0,7 × 0,99 + 0,3)
    expect(idle[0]!.axisPoints).toBeCloseTo(p * (0.7 * 0.99 + 0.3), 3);
    expect(idle[0]!.message).toContain('wARS');
    expect(idle[0]!.message).toContain('stability grade C-');
  });

  it('idle en stablecoin non couvert : moitié de 35', () => {
    const u = asset('1:0xu', { isStablecoin: true, pharos: null });
    const v = vault('1:0xv', u.key, [], { idleShare: 1 });
    const vs = scoreSnapshot(snapshot({ assets: [u], markets: [], vaults: [v] }), [], config).vaults[0]!;
    expect(vs.axes.collateral!.score).toBeCloseTo(100 - 17.5, 3);
  });

  it('idle en actif volatil (WETH) : 100', () => {
    const w = asset('1:0xweth');
    const v = vault('1:0xv', w.key, [], { idleShare: 1 });
    expect(scoreSnapshot(snapshot({ assets: [w], markets: [], vaults: [v] }), [], config).vaults[0]!.axes.collateral!.score).toBe(100);
  });

  it('plafond de marché D (45) peut désormais s’appliquer', () => {
    const d = asset('1:0xd', { isStablecoin: true, pharos: pharos({ grade: 'D', pegCurrency: 'USD' }) });
    const m = mkt('1:m', d.key, USDC);
    const ctx = makeCtx(snapshot({ assets: [d, loan()], markets: [m], vaults: [] }), [], config);
    const ev = evalMarket(ctx, m);
    expect(ev.cap).toBe(45);
    expect(ev.score).toBeCloseTo(45);
  });

  it('bad debt inférieure au seuil : ni alerte ni point', () => {
    const c = asset('1:0xc');
    const m = mkt('1:m', c.key, USDC, { realizedBadDebtUsd: 0.3, unrealizedBadDebtUsd: 0.2 });
    const ctx = makeCtx(snapshot({ assets: [c, loan()], markets: [m], vaults: [] }), [], config);
    expect(evalMarket(ctx, m).pens.some((x) => x.id.includes('bad-debt'))).toBe(false);
  });
});

describe('curateur', () => {
  const base = (impact: 'loss' | 'exposed' | 'no_loss', date = '2026-12-16') => {
    const v = vault('1:0xv', USDC, [], { curatorId: 'cur-a' });
    const inc: Incident = { id: `inc-${impact}`, date, title: 'Incident synthétique', summary: '', assets: [], sources: [],
      curators: [{ id: 'cur-a', name: 'A', impact, role: 'curateur', sources: [] }] };
    return scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v], curators: [curator('cur-a', { vaults: [v.key] })] }), [inc], config);
  };
  it('impact loss : 25 points le jour même', () => {
    const a = base('loss').curators[0]!.alerts.find((x) => x.id === 'curator.incident:inc-loss')!;
    expect(a.axisPoints).toBeCloseTo(25);
    expect(a.message).toContain('losses');
    expect(a.message).toContain('December 16, 2026');
  });
  it('impact exposed : 10 points, demi-vie 365 jours', () => {
    const a = base('exposed', '2025-12-16').curators[0]!.alerts.find((x) => x.id === 'curator.incident:inc-exposed')!;
    expect(a.axisPoints).toBeCloseTo(5, 3);
    expect(a.message).toContain('was exposed, with no quantified loss');
  });
  it('impact no_loss : 0 point, alerte info', () => {
    const a = base('no_loss').curators[0]!.alerts.find((x) => x.id === 'curator.incident:inc-no_loss')!;
    expect(a.axisPoints).toBe(0);
    expect(a.severity).toBe('info');
    expect(a.message).toContain('with no reported loss');
  });
  it('incidents plafonnés à 40', () => {
    const v = vault('1:0xv', USDC, [], { curatorId: 'cur-a' });
    const incs: Incident[] = [1, 2, 3].map((i) => ({ id: `i${i}`, date: '2026-12-16', title: 't', summary: '', assets: [], sources: [],
      curators: [{ id: 'cur-a', name: 'A', impact: 'loss', role: 'r', sources: [] }] }));
    const out = scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v] }), incs, config);
    const tot = out.curators[0]!.alerts.filter((a) => a.id.startsWith('curator.incident')).reduce((s, a) => s + a.axisPoints, 0);
    expect(tot).toBeCloseTo(40);
  });
  it('timelock V2 : le plus court hors fonctions abdiquées, setIsAllocator ignoré', () => {
    const v = vault('1:0xv', USDC, [], { version: 'v2', timelocks: [
      { name: 'addAdapter', seconds: 0, abdicated: true }, { name: 'increaseAbsoluteCap', seconds: 86_400, abdicated: false }, { name: 'setIsAllocator', seconds: 0, abdicated: false }, // hors liste depuis la Révision 2
    ] });
    const vs = scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v] }), [], config).vaults[0]!;
    expect(vs.alerts.find((a) => a.id === 'curator.timelock')!.axisPoints).toBeCloseTo(14);
  });
});

describe('R6 : scores de liquidité coupés (config publiée, SYNTHÉTIQUE)', () => {
  const vol = (status: 'ok' | 'none', usd24h: number | null) => ({ usd24h, source: 'coingecko' as const, id: 'x', status, asOf: '2026-12-10T00:00:00Z' });
  const swing = () => prices(365, (i) => 100 * (i % 2 === 0 ? 1 : 1.02));

  it('le drapeau publié est coupé', () => { expect(config.useLiquidityScores).toBe(false); });

  it('poids effectifs 35/75, 20/75, 20/75 ; axe liquidité null ; positions vides ; aucune alerte de liquidité', () => {
    const v = vault('1:0xv', USDC, [], { idleShare: 1, tvlUsd: 1e6, withdrawableUsd: 0 });
    const vs = scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v] }), [], config).vaults[0]!;
    expect(vs.axes.liquidity).toBeNull();
    expect(vs.axes.collateral!.weight).toBeCloseTo(0.35 / 0.75);
    expect(vs.axes.yield!.weight).toBeCloseTo(0.2 / 0.75);
    expect(vs.axes.curator!.weight).toBeCloseTo(0.2 / 0.75);
    expect(vs.positions).toEqual([]);
    expect(vs.alerts.some((a) => a.axis === 'liquidity')).toBe(false);
    const raw = (0.35 * vs.axes.collateral!.score + 0.2 * vs.axes.yield!.score + 0.2 * vs.axes.curator!.score) / 0.75;
    expect(vs.rawScore).toBeCloseTo(raw, 3);
    expect(vs.score).toBeCloseTo(100 - vs.alerts.reduce((t, a) => t + a.finalPoints, 0), 2);
  });

  it('plafonds toujours appliqués sur la note à trois axes', () => {
    const v = vault('1:0xv', USDC, [], { idleShare: 1, warnings: [{ type: 'other', level: 'RED' }] });
    const vs = scoreSnapshot(snapshot({ assets: [loan()], markets: [], vaults: [v] }), [], config).vaults[0]!;
    expect(vs.caps.map((c) => c.max)).toEqual([64]);
    expect(vs.score).toBeCloseTo(Math.min(64, vs.rawScore), 3);
  });

  it('R8 coupé : collatéral non stable : volatilité seule, pénalité 50 × 0,4 × (1 − v/100) ; ni liquidité ni volume inconnu ; ratio gardé comme donnée', () => {
    const ctxOf = (c: ReturnType<typeof asset>) => { const m = mkt('1:m', c.key, USDC); return evalMarket(makeCtx(snapshot({ assets: [c, loan()], markets: [m], vaults: [] }), [], preR8), m); };
    const ev = ctxOf(asset('1:0xc', { symbol: 'cbBTC', priceHistory: swing(), volume: vol('ok', 1e7), collateralTotalUsd: 5.7e7 }));
    const cs = ev.collateralScore!;
    expect(cs.liquidity).toBeNull();
    expect(cs.ratio).toBeCloseTo(5.7);
    expect(cs.score).toBeCloseTo(cs.volatility!);
    expect(ev.pens.some((x) => x.id.startsWith('collateral.collateral-liquidity'))).toBe(false);
    const pv = ev.pens.filter((x) => x.id.startsWith('collateral.collateral-volatility')).reduce((t, x) => t + x.points, 0);
    expect(pv).toBeCloseTo(50 * 0.4 * (1 - cs.volatility! / 100));
    // Avec la liquidité active, la pénalité de volatilité est la même.
    const m2 = mkt('1:m', '1:0xc', USDC);
    const on = evalMarket(makeCtx(snapshot({ assets: [asset('1:0xc', { symbol: 'cbBTC', priceHistory: swing(), volume: vol('ok', 1e7), collateralTotalUsd: 5.7e7 }), loan()], markets: [m2], vaults: [] }), [], preR8Liq), m2);
    expect(on.pens.filter((x) => x.id.startsWith('collateral.collateral-volatility')).reduce((t, x) => t + x.points, 0)).toBeCloseTo(pv);
    // Volume introuvable : aucune alerte.
    const none = ctxOf(asset('1:0xr', { symbol: 'RWA', priceHistory: swing(), volume: vol('none', null), collateralTotalUsd: 1e7 }));
    expect(none.pens.some((x) => x.id.startsWith('collateral.collateral-liquidity'))).toBe(false);
    expect(none.collateralScore!.ratio).toBeNull();
  });

  it('entrées de config des règles coupées marquées active: false', () => {
    expect(config.axes.liquidity.active).toBe(false);
    for (const e of [config.liquidity.normalExit, config.liquidity.panicExit, config.liquidity.utilization, config.liquidity.zeroWithdrawable, config.liquidity.referenceUsd, config.liquidity.presetsUsd,
      config.collateral.nonStable.liquidityWeight, config.collateral.nonStable.liquidityHalfRatio, config.collateral.nonStable.ratioExponent, config.collateral.nonStable.unavailablePenalty]) expect(e.active).toBe(false);
    expect(config.axes.collateral.description).not.toMatch(/liquidity/i);
    expect(config.collateral.nonStable.maxPenalty.description).not.toMatch(/liquidity/i);
  });
});

describe('R8 : collatéral non stable noté sur volume et dépôt / volume (SYNTHÉTIQUE)', () => {
  const vol = (status: 'ok' | 'stale' | 'none' | 'unavailable', usd24h: number | null, source: 'coingecko' | 'dexscreener' = 'coingecko') =>
    ({ usd24h, source, id: 'x', status, asOf: '2026-12-10T00:00:00Z' });
  const swing = () => prices(365, (i) => 100 * (i % 2 === 0 ? 1 : 1.02));
  const run = (over: Partial<ReturnType<typeof asset>>) => {
    const c = asset('1:0xc', { symbol: 'XYZ', priceHistory: swing(), ...over });
    const m = mkt('1:m', c.key, USDC);
    return evalMarket(makeCtx(snapshot({ assets: [c, loan()], markets: [m], vaults: [] }), [], config), m);
  };
  const ptsOf = (ev: ReturnType<typeof evalMarket>, r: string) => ev.pens.filter((x) => x.id.startsWith(`collateral.${r}`)).reduce((a, x) => a + x.points, 0);

  it('config publiée : R8 actif, axe liquidité du vault toujours coupé', () => {
    expect(config.useCollateralLiquidity).toBe(true);
    expect(config.useLiquidityScores).toBe(false);
    for (const e of [config.collateral.nonStable.volumeWeight, config.collateral.nonStable.ratioHalfDays, config.collateral.nonStable.volumeFloorUsd]) expect(e.active).toBe(true);
    for (const e of [config.collateral.nonStable.volatilityWeight, config.collateral.nonStable.volatilityHalf, config.collateral.nonStable.liquidityHalfRatio]) expect(e.active).toBe(false);
  });
  it('repères du snapshot du 16/12 (volume, dépôt total) : WETH 97-98, WBTC 93, cbBTC 87, wstETH 82, weETH 73, kBTC 55, cbXRP 55, PRIME 34, FXRP 0', () => {
    // Valeurs réelles arrondies (16/12) reprises dans des actifs SYNTHÉTIQUES ; le symbole ne joue aucun rôle.
    const anchors: [string, number, number, number][] = [
      ['WETH Base', 409.98e6, 118e6, 97], ['WETH', 271.23e6, 16e6, 98], ['WBTC', 197.53e6, 266e6, 93], ['cbBTC', 375.61e6, 2082e6, 87],
      ['wstETH', 57.65e6, 398e6, 82], ['weETH', 15.34e6, 92e6, 73], ['kBTC', 7.58e6, 264e6, 55], ['cbXRP', 4.47e6, 97e6, 55], ['PRIME', 1.34e6, 117e6, 34], ['FXRP', 0.0072e6, 14e6, 0],
    ];
    for (const [, v, d, want] of anchors) expect(Math.round(run({ volume: vol('ok', v), collateralTotalUsd: d }).collateralScore!.score!)).toBe(want);
  });
  it('formule : 0,5 × volume + 0,5 × dépôt / volume ; pénalité 50 × (1 − note/100) en une alerte qui donne volume et ratio', () => {
    const ev = run({ volume: vol('ok', 1e7), collateralTotalUsd: 3e8 }); // volume part 67, R = 30 → 50
    const want = 0.5 * (100 * 2 / 3) + 0.5 * 50;
    expect(ev.collateralScore!.score).toBeCloseTo(want);
    expect(ev.collateralScore!.ratio).toBeCloseTo(30);
    expect(ev.collateralScore!.volatility).toBeNull();
    expect(ev.collateralScore!.annualVol!).toBeGreaterThan(0.3); // volatilité gardée comme donnée
    expect(ptsOf(ev, 'collateral-liquidity')).toBeCloseTo(50 * (1 - want / 100));
    expect(ev.pens.filter((x) => x.id.startsWith('collateral.collateral-')).length).toBe(1);
    expect(ev.pens.find((x) => x.id.startsWith('collateral.collateral-liquidity'))!.message)
      .toBe('XYZ: 24h volume $10M → volume part 67/100; $300M of collateral deposited, 30 days of volume → deposit / volume part 50/100; collateral score 58/100 (XYZ/0XLOAN)');
  });
  it('bornes du volume : 100 k$ → 0, 100 M$ et plus → 100', () => {
    expect(run({ volume: vol('ok', 1e5), collateralTotalUsd: 0 }).collateralScore!.score).toBeCloseTo(50);
    expect(run({ volume: vol('ok', 5e8), collateralTotalUsd: 0 }).collateralScore!.score).toBeCloseTo(100);
    expect(ptsOf(run({ volume: vol('ok', 5e8), collateralTotalUsd: 0 }), 'collateral-liquidity')).toBe(0);
  });
  for (const [what, over, txt] of [
    ['none', { volume: vol('none', null) }, 'no trading volume found'],
    ['stale', { volume: vol('stale', 1e9) }, 'only a cached 24h volume from December 10, 2026, not reliable'],
    ['unavailable', { volume: vol('unavailable', null) }, '24h trading volume: data unavailable'],
    ['total null', { volume: vol('ok', 1e9), collateralTotalUsd: null }, 'total collateral deposited: data unavailable'],
    ['volume 0', { volume: vol('ok', 0) }, 'zero 24h trading volume reported'],
    ['PT', { symbol: 'PT-sUSDe-26NOV2026', name: 'PT Ethena sUSDE 26NOV2026', volume: vol('ok', 1e9) }, 'Pendle principal token'],
  ] as const) {
    it(`${what} → « Not rated » : note null, 0 point, jamais 0`, () => {
      const ev = run(over as Partial<ReturnType<typeof asset>>);
      expect(ev.collateralScore!.score).toBeNull();
      expect(ev.notRated).toContain(txt);
      expect(ptsOf(ev, 'collateral-')).toBe(0);
      const a = ev.pens.find((x) => x.id.startsWith('collateral.collateral-not-rated'))!;
      expect(a.severity).toBe('info');
      expect(a.message).toContain('Not rated, no points');
    });
  }
  it('PT : symbole ET nom du même enregistrement, jamais le symbole seul', () => {
    expect(isPendlePT({ symbol: 'PT-siUSD-7JAN2027', name: 'PT Staked infiniFi USD 7JAN2027' })).toBe(true);
    expect(isPendlePT({ symbol: 'PT-USDe-27MAR2025-(2)', name: 'PT USDe 27MAR2025 (2)' })).toBe(true);
    expect(isPendlePT({ symbol: 'PT-siUSD-7JAN2027', name: 'Staked infiniFi USD' })).toBe(false);
    expect(isPendlePT({ symbol: 'PTX', name: 'PT Something 7JAN2027' })).toBe(false);
    expect(isPendlePT(null)).toBe(false);
    // Un faux PT (nom non conforme) est noté normalement.
    expect(run({ symbol: 'PT-fake-1JAN2027', name: 'Fake', volume: vol('ok', 1e8), collateralTotalUsd: 0 }).collateralScore!.score).toBeCloseTo(100);
  });
  it('stablecoin : règle inchangée (stabilité), jamais « Not rated » au sens R8', () => {
    const c = asset('1:0xs', { isStablecoin: true, pharos: null, volume: vol('none', null) });
    const m = mkt('1:m', c.key, USDC);
    const ev = evalMarket(makeCtx(snapshot({ assets: [c, loan()], markets: [m], vaults: [] }), [], config), m);
    expect(ev.notRated).toBeNull();
    expect(ev.pens.some((x) => x.id.startsWith('collateral.collateral-not-rated'))).toBe(false);
  });
});

describe('R9 : plafonds du vault (SYNTHÉTIQUE)', () => {
  const okVol = { usd24h: 1e9, source: 'coingecko' as const, id: 'x', status: 'ok' as const, asOf: NOW };
  const pt = asset('1:0xpt', { symbol: 'PT-sX-26NOV2026', name: 'PT Synthetic X 26NOV2026' });
  const susp = asset('1:0xsusp', { symbol: 'SUSP', volume: okVol, collateralTotalUsd: 0 });
  const good = asset('1:0xgood', { symbol: 'GOOD', volume: okVol, collateralTotalUsd: 0 });
  const entry = (over: Partial<Suspension> = {}): Suspension => ({
    id: 's1', status: 'suspended', since: '2026-11-20', checkedAt: '2026-12-10', summary: 'Redemptions of SUSP are paused by the issuer.',
    assets: [{ chainId: 1, address: '0xSUSP', symbol: 'SUSP', relation: 'direct' }],
    sources: [{ title: 'Issuer notice', url: 'https://example.org/notice', date: '2026-11-20' }], ...over,
  });
  const ms = { pt: mkt('1:mpt', pt.key, USDC), susp: mkt('1:msusp', susp.key, USDC), good: mkt('1:mgood', good.key, USDC) };
  const score = (shares: Partial<Record<keyof typeof ms, number>>, suspensions: Suspension[] | null = [entry()]) => {
    const allocs = Object.entries(shares).map(([k, s]) => ({ market: ms[k as keyof typeof ms].key, label: '', supplyUsd: s! * 1e7, share: s!, via: [] }));
    const v = vault('1:0xv', USDC, allocs);
    const out = scoreSnapshot(snapshot({ assets: [pt, susp, good, loan()], markets: Object.values(ms), vaults: [v] }), [], config, suspensions);
    const vs = out.vaults[0]!;
    expect(Math.abs(100 - vs.alerts.reduce((a, b) => a + b.finalPoints, 0) - vs.score)).toBeLessThanOrEqual(0.01);
    return vs;
  };

  it('plafonds dans la config, aux bornes des lettres B+ et C+', () => {
    expect(gradeOf(config, config.vaultCaps.collateralNotRated.max.value)).toBe('B+');
    expect(gradeOf(config, config.vaultCaps.collateralNotRated.max.value + 0.01)).toBe('A-');
    expect(gradeOf(config, config.vaultCaps.withdrawalsSuspended.max.value)).toBe('C+');
    expect(gradeOf(config, config.vaultCaps.withdrawalsSuspended.max.value + 0.01)).toBe('B-');
  });
  it('« Not rated » à exactement 20 % : alerte info avec la part, sans plafond ni point', () => {
    const vs = score({ pt: 0.2, good: 0.8 });
    expect(vs.caps).toEqual([]);
    const a = vs.alerts.find((x) => x.id === 'cap.collateral-not-rated')!;
    expect(a.finalPoints).toBe(0);
    expect(a.message).toContain('20% of the vault lent against non-stable collateral that is not rated (PT-sX-26NOV2026 20%)');
    expect(a.message).toContain('no cap');
  });
  it('« Not rated » au-dessus de 20 % : note plafonnée à B+', () => {
    const vs = score({ pt: 0.21, good: 0.79 });
    expect(vs.caps.map((c) => c.id)).toEqual(['cap.collateral-not-rated']);
    expect(vs.rawScore).toBeGreaterThan(80);
    expect(vs.score).toBeCloseTo(79.99, 2);
    expect(vs.grade).toBe('B+');
    expect(vs.alerts.find((x) => x.id === 'cap.collateral-not-rated')!.message).toMatch(/^cap 79\.99: 21% of the vault/);
  });
  it('suspension à exactement 20 % : alerte info, sans plafond ; au-dessus : plafond C+ avec date, vérification et source', () => {
    const at = score({ susp: 0.2, good: 0.8 });
    expect(at.caps).toEqual([]);
    expect(at.alerts.find((x) => x.id === 'cap.withdrawals-suspended')!.finalPoints).toBe(0);
    const above = score({ susp: 0.25, good: 0.75 });
    expect(above.grade).toBe('C+');
    expect(above.score).toBeCloseTo(64.99, 2);
    const msg = above.alerts.find((x) => x.id === 'cap.withdrawals-suspended')!.message;
    expect(msg).toContain('25% of the vault lent against collateral whose withdrawals or redemptions are suspended (SUSP 25%)');
    expect(msg).toContain('Suspended since November 20, 2026; checked on December 10, 2026; source: Issuer notice https://example.org/notice.');
    expect(msg).not.toContain('rechecked');
  });
  it('vérification de plus de 14 jours : l’alerte demande de revérifier ; « lifted » n’agit pas', () => {
    const old = score({ susp: 0.5, good: 0.5 }, [entry({ checkedAt: '2026-11-30' })]);
    expect(old.alerts.find((x) => x.id === 'cap.withdrawals-suspended')!.message).toContain('more than 14 days ago: this information must be rechecked');
    expect(old.grade).toBe('C+');
    const lifted = score({ susp: 0.5, good: 0.5 }, [entry({ status: 'lifted' })]);
    expect(lifted.caps).toEqual([]);
    expect(lifted.alerts.some((x) => x.id === 'cap.withdrawals-suspended')).toBe(false);
  });
  it('registre indisponible : alerte « data unavailable », sans point', () => {
    const vs = score({ susp: 0.5, good: 0.5 }, null);
    const a = vs.alerts.find((x) => x.id === 'cap.withdrawals-suspended')!;
    expect(a.message).toContain('data unavailable');
    expect(a.finalPoints).toBe(0);
  });
  it('les deux plafonds ensemble : le plus bas (C+) l’emporte, l’autre est sans effet', () => {
    const vs = score({ pt: 0.3, susp: 0.3, good: 0.4 });
    expect(vs.caps.map((c) => c.id).sort()).toEqual(['cap.collateral-not-rated', 'cap.withdrawals-suspended']);
    expect(vs.grade).toBe('C+');
    expect(vs.alerts.find((x) => x.id === 'cap.collateral-not-rated')!.finalPoints).toBe(0);
    expect(vs.alerts.find((x) => x.id === 'cap.collateral-not-rated')!.message).toContain('no effect, lower cap (64.99) applied');
    expect(vs.alerts.find((x) => x.id === 'cap.withdrawals-suspended')!.finalPoints).toBeGreaterThan(0);
  });
  it('appariement par chaîne et adresse, jamais par symbole', () => {
    const vs = score({ susp: 0.5, good: 0.5 }, [entry({ assets: [{ chainId: 8453, address: '0xsusp', symbol: 'SUSP', relation: 'direct' }] })]);
    expect(vs.caps).toEqual([]);
    const sym = score({ good: 1 }, [entry({ assets: [{ chainId: 1, address: '0xother', symbol: 'GOOD', relation: 'direct' }] })]);
    expect(sym.caps).toEqual([]);
  });
});
