// Lettre d'un marché : quatre composantes, la pire l'emporte. Snapshots SYNTHÉTIQUES.
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { makeCtx } from '../../src/scoring/context.js';
import { liquidationBonus, marketLetter, marketLetterErrors, recoveryLetter, recoveryOf, saleCost, saleSize } from '../../src/scoring/market-letter.js';
import { rateMarket } from '../../src/scoring/market.js';
import { LETTERS } from '../../src/scoring/quality.js';
import type { AssetData, ExitQuote, Incident, Letter, MarketComponents, MarketData } from '../../src/types.js';
import { asset, mkt, pharos, prices, snapshot } from './synthetic.js';

const stable = (grade: string | null, over = {}) => ({ isStablecoin: true, pharos: pharos({ grade, ...over }) });
const ok = (sizeUsd: number, slippage: number): ExitQuote => ({ sizeUsd, slippage, status: 'ok' });
const none = (sizeUsd: number): ExitQuote => ({ sizeUsd, slippage: null, status: 'no_route' });
const FREE = [ok(1e12, 0)];
/** Une baisse de `f` en un jour, puis un niveau stable. */
const drop = (f: number) => ({ priceUsd: 1 - f, priceHistory: prices(200, (i) => (i >= 100 ? 1 - f : 1)) });
/** Emprunteurs loin de la LLTV : la vérification sur les positions actuelles reste high. */
const SAFE = { ltvHistogram: [{ ltv: 0.1, debtShare: 1 }], exitQuotes: FREE };

function rate(col: Partial<AssetData>, m: Partial<MarketData> = {}, loan: Partial<AssetData> = {}, incidents: Incident[] = []) {
  const l = asset('1:0xloan', { ...stable('A+'), ...loan });
  const c = asset('1:0xcol', col);
  const market = mkt('1:m', c.key, l.key, { ...SAFE, ...m });
  const r = rateMarket(makeCtx(snapshot({ assets: [c, l], markets: [market], vaults: [] }), incidents, [], [], config), market);
  expect(marketLetterErrors(config, r)).toEqual([]); // toujours recalculable depuis ce qui est publié
  return r;
}
const rank = (l: Letter | null) => LETTERS.indexOf(l!);

describe('part récupérée', () => {
  it('type BTC (baisse de 16,2 %, vente sans coût) : A à 77 %, B à 86 %, C à 94,5 %', () => {
    for (const [lltv, l] of [[0.77, 'A'], [0.86, 'B'], [0.945, 'C']] as const) {
      const r = rate(drop(0.162), { lltv });
      expect(r.components.badDebt.fall1d).toBeCloseTo(0.162);
      expect(r.components.badDebt.recovery).toBeCloseTo((0.838 / lltv) / liquidationBonus(config, lltv));
      expect([r.components.badDebt.letter, r.letter]).toEqual([l, l]);
      expect(r.quality).toBe('high'); // la qualité utilisée par les vaults ne voit pas la LLTV
    }
  });
  it('paire corrélée (baisse de 2,8 %) à 94,5 % : A, y compris de même devise, sans exemption', () => {
    expect(rate(drop(0.028), { lltv: 0.945 }).letter).toBe('A');
    const r = rate({ ...stable('A'), ...drop(0.3) }, { lltv: 0.945 });
    expect(r.checks.crashLoss.quality).toBe('high');
    expect(r.components.badDebt.fall1d).toBeCloseTo(0.3);
    expect(r.letter).toBe('E');
  });
  it('monotone : baisse, LLTV et coût de vente ne donnent jamais une meilleure lettre', () => {
    const falls = [0, 0.02, 0.05, 0.1, 0.16, 0.25, 0.4, 0.8], lltvs = [0.385, 0.625, 0.77, 0.86, 0.915, 0.945, 0.965, 0.98], costs = [0, 0.01, 0.05, 0.12, 0.3, 1];
    const never = (xs: number[]) => xs.forEach((x, i) => { if (i > 0) expect(x).toBeLessThanOrEqual(xs[i - 1]!); });
    for (const f of falls) for (const c of costs) never(lltvs.map((l) => recoveryOf(config, l, f, c)));
    for (const l of lltvs) for (const c of costs) never(falls.map((f) => recoveryOf(config, l, f, c)));
    for (const l of lltvs) for (const f of falls) never(costs.map((c) => recoveryOf(config, l, f, c)));
    const letters = lltvs.map((lltv) => rank(rate(drop(0.16), { lltv }).letter));
    expect(letters).toEqual([...letters].sort());
    expect(new Set(letters).size).toBeGreaterThan(2);
  });
  it('seuils inclus', () => {
    expect([1, 0.9999, 0.9, 0.8999, 0.85, 0.8499, 0.75, 0.7499, 0].map((x) => recoveryLetter(config, x))).toEqual(['A', 'B', 'B', 'C', 'C', 'D', 'D', 'E', 'E']);
  });
  it('le coût de vente l’emporte quand il dépasse le bonus', () => {
    const bonus = 1 - 1 / liquidationBonus(config, 0.86); // 4,2 %
    expect(recoveryOf(config, 0.86, 0, bonus / 2)).toBe(recoveryOf(config, 0.86, 0, 0));
    expect(recoveryOf(config, 0.86, 0, 0.2)).toBeCloseTo(0.8 / 0.86);
  });
});

describe('taille et coût de la vente', () => {
  const m = (over: object = {}) => ({ lltv: 0.8, borrowUsd: 1000, ltvHistogram: [{ ltv: 0.5, debtShare: 3 }, { ltv: 0.72, debtShare: 1 }], ...over });
  it('dette liquidable ou 10 % de la dette, en dix parts', () => {
    expect(saleSize(config, m(), 0.05)).toBeCloseTo(10);
    expect(saleSize(config, m(), 0.11)).toBeCloseTo(25);
    expect(saleSize(config, m(), 0.5)).toBeCloseTo(100);
    expect(saleSize(config, m({ borrowUsd: 0, ltvHistogram: [] }), 0.5)).toBe(0);
    expect(saleSize(config, m({ borrowUsd: null }), 0.5)).toBeNull();
    expect(saleSize(config, m({ ltvHistogram: [] }), 0.5)).toBeNull();
  });
  it('interpolation depuis zéro, glissement négatif ramené à 0', () => {
    const q = [ok(100, 0.02), ok(300, 0.06)];
    expect(saleCost(q, 50)).toBeCloseTo(0.01); expect(saleCost(q, 200)).toBeCloseTo(0.04);
    expect(saleCost([ok(100, -0.03)], 100)).toBe(0);
    expect(saleCost([], 0)).toBe(0);
  });
  it('au-delà des cotations : impossible si une taille supérieure est sans route, sinon dernier coût', () => {
    expect(saleCost([ok(100, 0.02), none(300)], 100)).toBeCloseTo(0.02);
    expect(saleCost([ok(100, 0.02), none(300)], 101)).toBe(1);
    expect(saleCost([ok(100, 0.02), { sizeUsd: 300, slippage: null, status: 'unavailable' }], 500)).toBeCloseTo(0.02);
    expect(saleCost([none(50), ok(100, 0.02)], 500)).toBeCloseTo(0.02);
  });
  it('aucune cotation : composante manquante, jamais E ; sans dette, aucun coût', () => {
    for (const exitQuotes of [[], [none(100), none(300)], [{ sizeUsd: 1, slippage: null, status: 'unavailable' as const }]]) {
      const r = rate(drop(0.05), { exitQuotes });
      expect([r.components.badDebt.letter, r.components.badDebt.recovery, r.letter]).toEqual([null, null, null]);
      expect(r.components.badDebt.reason).toContain('No price quote');
      expect(rate(drop(0.05), { exitQuotes, borrowUsd: 0 }).letter).toBe('A');
    }
    const r = rate(drop(0.05), { exitQuotes: [ok(1, 0), none(2)] });
    expect(r.components.badDebt).toMatchObject({ letter: 'E', saleCost: 1, recovery: 0 });
    expect(r.components.badDebt.reason).toContain('No trading route');
  });
});

describe('plafonds', () => {
  const inc: Incident[] = [{ id: 'i', date: '2026-01-01', title: 'x', summary: '', curators: [], assets: [{ key: '1:0xcol', symbol: 'X', defaulted: true, sources: [] }], sources: [] }];
  it('positions actuelles et bad debt : middle limite à C, low donne E', () => {
    const c = rate({}, { unrealizedBadDebtUsd: 5e5 });
    expect(c.components.badDebt).toMatchObject({ letter: 'C', recovery: expect.closeTo(1 / 0.86 * 0.958, 6) });
    expect(c.components.badDebt.reason).toContain('limited to C by current loans');
    expect(rate({}, { unrealizedBadDebtUsd: 5e6 }).letter).toBe('E');
    expect(rate({}, { unrealizedBadDebtUsd: 5e6, exitQuotes: [] }).components.badDebt.letter).toBe('E');
    expect(rate({}, { unrealizedBadDebtUsd: null }).components.badDebt.letter).toBeNull();
  });
  it('collatéral : note d’un stablecoin A, C, E ; profondeur A, B, C ; défaut ou avertissement E', () => {
    const col = (c: Partial<AssetData>, m = {}, i: Incident[] = []) => rate(c, m, {}, i).components.collateral.letter;
    expect([col(stable('A')), col(stable('C')), col(stable('D')), col(stable(null))]).toEqual(['A', 'C', 'E', null]);
    const depth = (usd24h: number, collateralTotalUsd: number) => col({ volume: { usd24h, source: 'coingecko', id: 'x', status: 'ok', asOf: null }, collateralTotalUsd });
    expect([depth(1e9, 0), depth(1e5, 1e5), depth(1e3, 1e9)]).toEqual(['A', 'B', 'C']);
    expect(col({ volume: null })).toBeNull();
    expect(col({ symbol: 'PT-X-7JAN2027', name: 'PT X 7JAN2027' })).toBeNull();
    expect(col({}, {}, inc)).toBe('E');
    expect(col({}, { warnings: [{ type: 'unrecognized_collateral_asset', level: 'RED' }] })).toBe('E');
  });
  it('oracle et actif prêté : A, C, E ou manquant', () => {
    const ora = (type: string | null, warnings: MarketData['warnings'] = []) => rate({}, { oracle: { address: '0x', type, price: 1 }, warnings }).letter;
    expect([ora('ChainlinkOracleV2'), ora('Unknown'), ora(null), ora(null, [{ type: 'unrecognized_oracle', level: 'RED' }])]).toEqual(['A', 'C', null, 'E']);
    expect(['A', 'C', 'F', null].map((g) => rate({}, {}, stable(g)).letter)).toEqual(['A', 'C', 'E', null]);
  });
  it('la pire des quatre ; un E mesuré l’emporte sur une composante manquante', () => {
    const l = (...ls: (Letter | null)[]) => {
      const [badDebt, collateral, oracle, loan] = ls.map((letter) => ({ letter }));
      return marketLetter({ badDebt, collateral, oracle, loan } as unknown as MarketComponents);
    };
    expect(l('A', 'B', 'A', 'A')).toBe('B'); expect(l('D', 'C', 'A', 'A')).toBe('D');
    expect(l(null, 'E', 'A', 'A')).toBe('E'); expect(l('D', null, 'A', 'A')).toBeNull(); expect(l('A', 'A', 'A', null)).toBeNull();
  });
  it('historique trop court : composante manquante', () => {
    const r = rate({ priceHistory: prices(59, () => 1) });
    expect(r.letter).toBeNull();
    expect(r.components.badDebt.reason).toContain('59 days, minimum: 60');
  });
});
