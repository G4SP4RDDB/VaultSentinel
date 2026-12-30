// Sorties du collatéral hors du marché local : pont et rachat. Snapshots et entrées SYNTHÉTIQUES.
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { makeCtx } from '../../src/scoring/context.js';
import { marketLetterErrors } from '../../src/scoring/market-letter.js';
import { rateMarket } from '../../src/scoring/market.js';
import { LETTERS } from '../../src/scoring/quality.js';
import type { AssetData, ExitEntry, ExitQuote, MarketData, MarketRating, Suspension } from '../../src/types.js';
import { asset, mkt, pharos, prices, rng, snapshot } from './synthetic.js';

const ok = (sizeUsd: number, slippage: number): ExitQuote => ({ sizeUsd, slippage, status: 'ok' });
const usdAsset = (key: string) => asset(key, { isStablecoin: true, pharos: pharos({ grade: 'A+' }) });
/** Baisse de 1 % par jour pendant dix jours : la pire baisse grandit avec la fenêtre. */
const SLIDE = { priceUsd: 0.9, priceHistory: prices(200, (i) => 1 - 0.01 * Math.min(10, Math.max(0, i - 100))) };

const entry = (over: Partial<ExitEntry> = {}): ExitEntry => ({
  id: 'x', kind: 'redemption', assets: [{ chainId: 8453, address: '0xcol', symbol: 'COL' }], access: 'open',
  delayDays: 0, feeShare: 0, dailyLimitUsd: null, checkedAt: '2026-12-10', summary: 'Synthetic.', sources: [], ...over,
});
const bridge = (over: Partial<ExitEntry> = {}) => entry({ kind: 'bridge', assets: [{ chainId: 8453, address: '0xcol', symbol: 'COL' }, { chainId: 1, address: '0xcolb', symbol: 'COL' }], ...over });

interface Opts { col?: Partial<AssetData>; m?: Partial<MarketData>; elsewhere?: Partial<MarketData>[]; more?: AssetData[]; loan?: AssetData; suspensions?: Suspension[] }
/** Marché sur Base (vente locale ruineuse par défaut : 60 %), et marchés du même actif sur Ethereum. Vente : 80 000 $. */
function rate(exits: ExitEntry[], o: Opts = {}): MarketRating {
  const loan = o.loan ?? usdAsset('8453:0xloan');
  const m = mkt('8453:m', '8453:0xcol', loan.key, { chainId: 8453, ltvHistogram: [{ ltv: 0.1, debtShare: 1 }], exitQuotes: [ok(1e6, 0.6), ok(1, 0.6)], ...o.m });
  const others = (o.elsewhere ?? [{ exitQuotes: [ok(1e6, 0)] }]).map((x, i) => mkt(`1:o${i}`, '1:0xcolb', '1:0xloanb', x));
  const assets = [asset('8453:0xcol', { ...SLIDE, ...o.col }), asset('1:0xcolb', SLIDE), loan, usdAsset('1:0xloanb'), ...(o.more ?? [])];
  const r = rateMarket(makeCtx(snapshot({ assets, markets: [m, ...others], vaults: [] }), [], o.suspensions ?? [], exits, config), m);
  expect(marketLetterErrors(config, r)).toEqual([]);
  return r;
}
const bd = (exits: ExitEntry[], o: Opts = {}) => rate(exits, o).components.badDebt;
const kind = (exits: ExitEntry[], o: Opts = {}) => bd(exits, o).exit?.kind ?? null;

describe('choix de la sortie', () => {
  it('sans entrée : vente locale, comme avant', () => {
    const b = bd([]);
    expect(b).toMatchObject({ letter: 'E', saleSizeUsd: 80_000, exit: { kind: 'local', id: null, chainId: 8453, delayDays: 0, fallDays: 1, access: 'open' } });
    expect([b.exit!.fall, b.exit!.cost]).toEqual([b.fall1d, b.saleCost]);
    expect(kind([entry({ assets: [{ chainId: 1, address: '0xcol', symbol: 'COL' }] })])).toBe('local'); // autre chaîne : autre actif
  });
  it('rachat : frais, sans coût de vente', () => {
    const b = bd([entry({ feeShare: 0.01, delayDays: 2 })]);
    expect(b).toMatchObject({ letter: 'A', exit: { kind: 'redemption', id: 'x', chainId: null, delayDays: 2, fallDays: 3, cost: 0.01 } });
    expect(b.exit!.fall).toBeCloseTo(0.03 / 0.93);
    expect(b.reason).toContain('worst 3-day decline');
    expect(b.saleCost).toBeCloseTo(0.6, 1); // la mesure locale reste publiée
  });
  it('pont : frais et vente de même taille sur l’autre chaîne, la moins chère', () => {
    const b = bd([bridge({ feeShare: 0.002 })], { elsewhere: [{ exitQuotes: [ok(80_000, 0.05)] }, { exitQuotes: [ok(160_000, 0.02)] }, { exitQuotes: [] }] });
    expect(b.exit).toMatchObject({ kind: 'bridge', id: 'x', chainId: 1, fallDays: 1 });
    expect(b.exit!.cost).toBeCloseTo(0.012);
  });
  it('la meilleure lettre, puis la meilleure part ; la vente locale à égalité', () => {
    expect(kind([entry()], { m: { exitQuotes: [ok(1e6, 0)] } })).toBe('local');
    expect(kind([bridge(), entry({ id: 'y' })])).toBe('bridge'); // même résultat : ordre du registre
    expect(kind([bridge({ feeShare: 0.1 }), entry({ id: 'y' })])).toBe('redemption');
    // Restreint, sans coût (plafonné à C) contre ouvert mais plus cher (B) : la lettre l'emporte sur la part.
    const b = bd([entry({ access: 'restricted' }), entry({ id: 'y', feeShare: 0.2 })], { m: { lltv: 0.86 } });
    expect([b.exit!.id, b.letter]).toEqual(['y', 'B']);
  });
  it('accès restreint : C au mieux', () => {
    expect(bd([entry({ access: 'restricted' })])).toMatchObject({ letter: 'C', exit: { access: 'restricted' } });
    expect(bd([entry({ access: 'restricted' })]).recovery).toBeGreaterThan(1);
    expect(bd([entry({ access: 'restricted', feeShare: 0.3 })]).letter).toBe('D');
    expect(bd([entry({ access: 'restricted' })]).reason).not.toContain('current loans');
  });
  it('vente locale non mesurée : la composante devient mesurée', () => {
    expect(bd([], { m: { exitQuotes: [] } })).toMatchObject({ letter: null, exit: null });
    expect(bd([entry()], { m: { exitQuotes: [] } })).toMatchObject({ letter: 'A', saleCost: null, exit: { kind: 'redemption' } });
    expect(bd([bridge()], { m: { exitQuotes: [] } }).letter).toBe('A');
  });
  it('la perte sur les positions actuelles limite toujours la lettre', () => {
    expect(bd([entry()], { m: { unrealizedBadDebtUsd: 5e5 } }).letter).toBe('C');
    expect(bd([entry()], { m: { unrealizedBadDebtUsd: 5e6 } }).letter).toBe('E');
  });
  it('les autres composantes et la qualité des vaults ne changent pas', () => {
    const [a, b] = [rate([]), rate([entry()])];
    expect({ ...b, letter: null, components: { ...b.components, badDebt: null } }).toEqual({ ...a, letter: null, components: { ...a.components, badDebt: null } });
  });
});

describe('sortie indisponible', () => {
  it('délai ou frais inconnus, délai trop long, aucun reste après les frais', () => {
    for (const mk of [entry, bridge]) {
      expect(kind([mk({ delayDays: null })])).toBe('local');
      expect(kind([mk({ feeShare: null })])).toBe('local');
      expect(kind([mk({ delayDays: 7 })])).not.toBe('local');
      expect(kind([mk({ delayDays: 7.1 })])).toBe('local');
      expect(kind([mk({ feeShare: 1 })], { m: { exitQuotes: [] } })).toBeNull();
    }
  });
  it('limite par jour : 800 000 $ à sortir, sur 1 jour plus le délai', () => {
    expect(kind([entry({ dailyLimitUsd: 800_000 })])).toBe('redemption');
    expect(kind([entry({ dailyLimitUsd: 799_999 })])).toBe('local');
    expect(kind([entry({ dailyLimitUsd: 400_000, delayDays: 1 })])).toBe('redemption');
    expect(kind([bridge({ dailyLimitUsd: 100_000 })])).toBe('local');
    expect(kind([entry({ dailyLimitUsd: 1e9 })], { m: { borrowUsd: null, ltvHistogram: [] } })).toBeNull(); // montant inconnu
  });
  it('rachat suspendu : jamais utilisé ; le pont le reste', () => {
    const s = (status: Suspension['status']): Suspension[] => [{ id: 's', status, since: '2026-12-01', checkedAt: '2026-12-10', summary: 'x', assets: [{ chainId: 8453, address: '0xcol', symbol: 'COL', relation: 'direct' }], sources: [] }];
    expect(kind([entry()], { suspensions: s('suspended') })).toBe('local');
    expect(kind([entry()], { suspensions: s('lifted') })).toBe('redemption');
    expect(kind([bridge()], { suspensions: s('suspended') })).toBe('bridge');
  });
  it('pont : aucune cotation, trop petite, sans route ou contre une autre devise', () => {
    const e = (exitQuotes: ExitQuote[]) => kind([bridge()], { elsewhere: [{ exitQuotes }] });
    expect(e([])).toBe('local');
    expect(e([ok(79_999, 0)])).toBe('local');
    expect(e([ok(100, 0), { sizeUsd: 1e6, slippage: null, status: 'no_route' }])).toBe('local');
    expect(kind([bridge()], { elsewhere: [] })).toBe('local');
    const eur = asset('8453:0xeur', { isStablecoin: true, pharos: pharos({ pegCurrency: 'EUR' }) });
    expect(kind([bridge()], { loan: eur })).toBe('local');
  });
  it('pont : prêt sans devise, reconnu seulement par une entrée du registre', () => {
    const weth = asset('8453:0xweth');
    const elsewhere = [{ loan: '1:0xwethb', exitQuotes: [ok(1e6, 0)] }];
    const same = bridge({ id: 'weth', delayDays: null, assets: [{ chainId: 8453, address: '0xweth', symbol: 'WETH' }, { chainId: 1, address: '0xwethb', symbol: 'WETH' }] });
    const o = { loan: weth, elsewhere, more: [asset('1:0xwethb')] };
    expect(kind([bridge()], o)).toBe('local');
    expect(kind([bridge(), same], o)).toBe('bridge');
  });
  it('historique trop court : rien n’est mesuré', () => {
    expect(kind([entry()], { col: { priceHistory: prices(59, () => 1) } })).toBeNull();
  });
});

describe('propriétés', () => {
  const rank = (l: string | null) => LETTERS.indexOf(l as never);
  it('une sortie ne dégrade jamais le résultat (500 cas générés)', () => {
    const R = rng(7);
    for (let i = 0; i < 500; i++) {
      const o: Opts = { m: { lltv: 0.4 + R() * 0.58, exitQuotes: [ok(80_000, R())] }, elsewhere: [{ exitQuotes: [ok(80_000, R() * 0.3)] }] };
      const e = (R() < 0.5 ? entry : bridge)({ access: R() < 0.5 ? 'open' : 'restricted', delayDays: R() * 9, feeShare: R() * 0.3, dailyLimitUsd: R() < 0.5 ? null : R() * 2e6 });
      const [before, after] = [rate([], o), rate([e], o)];
      expect(rank(after.components.badDebt.letter)).toBeLessThanOrEqual(rank(before.components.badDebt.letter));
      expect(rank(after.letter)).toBeLessThanOrEqual(rank(before.letter));
    }
  });
  it('monotone : délai et frais plus grands, limite plus basse ne font jamais mieux', () => {
    const never = (xs: ReturnType<typeof bd>[]) => xs.forEach((x, i) => {
      if (i === 0) return;
      expect(rank(x.letter)).toBeGreaterThanOrEqual(rank(xs[i - 1]!.letter));
      expect(x.recovery!).toBeLessThanOrEqual(xs[i - 1]!.recovery!);
    });
    for (const mk of [entry, bridge]) for (const lltv of [0.8, 0.915, 0.98]) {
      const o = { m: { lltv } };
      never([0, 0.5, 1, 2, 4, 7, 8].map((delayDays) => bd([mk({ delayDays })], o)));
      never([0, 0.01, 0.05, 0.1, 0.2, 0.5, 0.9, 1].map((feeShare) => bd([mk({ feeShare })], o)));
      never([null, 1e7, 8e5, 7e5, 0].map((dailyLimitUsd) => bd([mk({ dailyLimitUsd })], o)));
    }
  });
});
