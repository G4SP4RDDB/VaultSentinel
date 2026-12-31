// Collatéral convertible en moins d'un jour : noté comme l'actif obtenu. Snapshots et entrées SYNTHÉTIQUES.
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { scoreSnapshot } from '../../src/scoring/index.js';
import { invariantErrors } from '../../src/scoring/invariant.js';
import { LETTERS } from '../../src/scoring/quality.js';
import type { AssetData, ExitEntry, ExitInto, ExitQuote, Incident, MarketData, ScoreOutput, Suspension } from '../../src/types.js';
import { asset, mkt, pharos, prices, rng, snapshot, vault } from './synthetic.js';

const SRC = { title: 'x', url: 'https://example.org', date: '2026-12-10' };
const ok = (sizeUsd: number, slippage: number): ExitQuote => ({ sizeUsd, slippage, status: 'ok' });
const stable = (grade: string | null, peg = 'USD') => ({ isStablecoin: true, pharos: pharos({ grade, pegCurrency: peg }) });
const NO_VOLUME = { volume: { usd24h: null, source: null, id: null, status: 'none', asOf: null } } as unknown as Partial<AssetData>;
const external = (over: object = {}): ExitInto => ({ external: { symbol: 'XEXT', volume24hUsd: 1e9, quotes: [{ sizeUsd: 1e6, cost: 0.01 }], date: '2026-12-10', source: SRC, ...over } });
const GOOD: ExitInto = { asset: '1:0xgood', quotes: [{ sizeUsd: 1e6, cost: 0.01 }], source: SRC };
const LOAN: ExitInto = { asset: '1:0xloan' };
const entry = (over: Partial<ExitEntry> = {}): ExitEntry => ({
  id: 'conv', kind: 'redemption', assets: [{ chainId: 1, address: '0xcol', symbol: 'COL' }], access: 'open', delayDays: 0.25, feeShare: 0.001,
  dailyLimitUsd: null, checkedAt: '2026-12-10', summary: 'Synthetic.', sources: [], into: [GOOD], ...over,
});
interface Opts { col?: Partial<AssetData>; m?: Partial<MarketData>; loan?: Partial<AssetData>; good?: Partial<AssetData>; more?: AssetData[]; markets?: MarketData[]; suspensions?: Suspension[]; incidents?: Incident[] }
/** Collatéral sans volume ni cotation ; vente : 80 000 $, donc 800 000 $ à sortir. */
function score(exits: ExitEntry[], o: Opts = {}): ScoreOutput {
  const m = mkt('1:m', '1:0xcol', '1:0xloan', { ltvHistogram: [{ ltv: 0.1, debtShare: 1 }], exitQuotes: [], ...o.m });
  const assets = [
    asset('1:0xcol', { symbol: 'COL', ...NO_VOLUME, ...o.col }), asset('1:0xloan', { symbol: 'LOAN', ...stable('A'), ...o.loan }),
    asset('1:0xgood', { symbol: 'GOOD', ...o.good }), ...(o.more ?? []),
  ];
  const v = vault('1:0xv', '1:0xloan', [{ market: '1:m', label: 'x', supplyUsd: 1e6, share: 1, via: [] }]);
  const out = scoreSnapshot(snapshot({ assets, markets: [m, ...(o.markets ?? [])], vaults: [v] }), o.incidents ?? [], o.suspensions ?? [], exits, config);
  expect(invariantErrors(config, out)).toEqual([]);
  return out;
}
const rate = (exits: ExitEntry[], o: Opts = {}) => score(exits, o).markets['1:m']!;
const used = (exits: ExitEntry[], o: Opts = {}) => { const c = rate(exits, o).components; return [c.collateral.conversion !== null, c.badDebt.exit?.conversion != null]; };
const BOTH = [true, true], NONE = [false, false];

describe('conditions de la conversion', () => {
  it('toutes remplies : noté comme l’actif obtenu', () => {
    const r = rate([entry()]);
    expect(rate([]).letter).toBeNull();
    expect(r.letter).toBe('A');
    expect(r.components.collateral).toMatchObject({ letter: 'A', measure: 'depth', conversion: { id: 'conv', ownLetter: null, ownMeasure: 'depth' } });
    expect(r.components.collateral.reason).toMatch(/^COL can be converted into GOOD by anyone within a day, so it is rated as GOOD\. Market liquidity/);
    expect(r.components.badDebt.exit).toMatchObject({ kind: 'redemption', id: 'conv', fallDays: 2, delayDays: 0.25, conversion: { fee: 0.001 } });
    expect(r.components.badDebt.exit!.cost).toBeCloseTo(0.001 + 0.0008); // 80 000 $ sur une cotation de 1 M$
  });
  it('refus : accès, délai, frais, `into` absent', () => {
    expect(used([entry()])).toEqual(BOTH);
    for (const over of [{ access: 'restricted' }, { delayDays: null }, { delayDays: 1 }, { delayDays: 3 }, { feeShare: null }] as Partial<ExitEntry>[]) expect(used([entry(over)])).toEqual(NONE);
    expect(used([entry({ delayDays: 0.99 })])).toEqual(BOTH);
    const { into: _, ...plain } = entry();
    expect(used([plain])).toEqual(NONE);
    expect(rate([plain]).components.badDebt.exit).toMatchObject({ kind: 'redemption', cost: 0.001, conversion: null }); // comme avant
  });
  it('limite par jour : 800 000 $ à sortir, sans multiplier par le délai ; montant inconnu : pas prouvé', () => {
    expect(used([entry({ dailyLimitUsd: 800_000 })])).toEqual(BOTH);
    expect(used([entry({ dailyLimitUsd: 799_999 })])).toEqual(NONE);
    expect(used([entry()], { m: { borrowUsd: null } })).toEqual(NONE);
    expect(used([entry()], { m: { ltvHistogram: [] } })).toEqual(NONE);
    expect(used([entry({ dailyLimitUsd: 0 })], { m: { borrowUsd: 0, ltvHistogram: [] } })[0]).toBe(true); // aucune dette
  });
  it('collatéral suspendu, en défaut ou signalé par Morpho : jamais remplacé', () => {
    const s: Suspension[] = [{ id: 's', status: 'suspended', since: '2026-12-01', checkedAt: '2026-12-10', summary: 'x', assets: [{ chainId: 1, address: '0xcol', symbol: 'COL', relation: 'direct' }], sources: [] }];
    const inc: Incident[] = [{ id: 'i', date: '2026-01-01', title: 'x', summary: '', curators: [], assets: [{ key: '1:0xcol', symbol: 'COL', defaulted: true, sources: [] }], sources: [] }];
    for (const o of [{ suspensions: s }, { incidents: inc }, { m: { warnings: [{ type: 'unrecognized_collateral_asset', level: 'RED' as const }] } }]) {
      expect(used([entry()], o)).toEqual(NONE);
      expect(rate([entry()], o).components.collateral.letter).toBe('E');
    }
    expect(used([entry()], { suspensions: [{ ...s[0]!, status: 'lifted' }] })).toEqual(BOTH);
  });
});

describe('qualité du collatéral', () => {
  const col = (exits: ExitEntry[], o: Opts = {}) => rate(exits, o).components.collateral;
  it('une note de stabilité existante n’est jamais remplacée, son absence oui', () => {
    for (const g of ['C', 'D']) expect(col([entry()], { col: stable(g) })).toMatchObject({ letter: g === 'C' ? 'C' : 'E', measure: 'stability', conversion: null });
    expect(col([entry()], { col: stable(null) })).toMatchObject({ letter: 'A', conversion: { ownMeasure: 'stability', ownLetter: null } });
  });
  it('une lettre de profondeur est remplacée seulement par une meilleure', () => {
    const vol = (usd24h: number) => ({ volume: { usd24h, source: 'coingecko' as const, id: 'x', status: 'ok' as const, asOf: null } });
    expect(col([entry()], { col: vol(1e3) })).toMatchObject({ letter: 'A', conversion: { ownLetter: 'C' } });
    expect(col([entry()], { col: vol(1e9) }).conversion).toBeNull();
    expect(col([entry()], { col: vol(1e9), good: vol(1e3) }).conversion).toBeNull();
  });
  it('la pire lettre des actifs, y compris détenus en route ; un actif sans note : aucune lettre', () => {
    const more = [asset('1:0xmid', { symbol: 'MID', ...stable('C') }), asset('1:0xnone', { symbol: 'NOG', ...stable(null) })];
    const c = col([entry({ into: [{ asset: '1:0xmid', held: true }, GOOD] })], { more });
    expect(c).toMatchObject({ letter: 'C', measure: 'stability' });
    expect(c.reason).toContain('converted into GOOD through MID by anyone within a day, so it is rated as MID.');
    expect(col([entry({ into: [{ asset: '1:0xnone' }, GOOD] })], { more }).conversion).toBeNull();
    expect(col([entry({ into: [{ asset: '1:0xghost' }, GOOD] })], { more }).conversion).toBeNull();
  });
  it('actif hors des données : son volume, et les dépôts du collatéral', () => {
    expect(col([entry({ into: [external()] })])).toMatchObject({ letter: 'A', conversion: { into: [{ symbol: 'XEXT', key: null }] } });
    expect(col([entry({ into: [external({ volume24hUsd: 1e3 })] })]).letter).toBe('C');
    expect(col([entry({ into: [external()] })], { col: { collateralTotalUsd: null } }).conversion).toBeNull();
    const depth = (collateralTotalUsd: number) => col([entry()], { col: { collateralTotalUsd } }).value!;
    expect(depth(5e9)).toBeLessThan(depth(1e6)); // les dépôts convertis se vendent sur le même marché
  });
});

describe('risque de bad debt', () => {
  const bd = (exits: ExitEntry[], o: Opts = {}) => rate(exits, o).components.badDebt;
  it('coût de vente : 0 pour l’actif prêté ou un stablecoin de même devise ; sinon le plus élevé', () => {
    const more = [asset('1:0xusd', { symbol: 'USD2', ...stable('A') })];
    expect(bd([entry({ into: [LOAN] })]).exit!.cost).toBe(0.001);
    expect(bd([entry({ into: [{ asset: '1:0xusd' }] })], { more }).exit!.cost).toBe(0.001);
    expect(bd([entry({ into: [LOAN, external(), { ...GOOD, quotes: [{ sizeUsd: 80_000, cost: 0.03 }] }] })]).exit!.cost).toBeCloseTo(0.031);
    expect(bd([entry({ into: [{ asset: '1:0xusd', held: true }, external()] })], { more }).exit!.conversion!.sales.map((s) => s.symbol)).toEqual(['XEXT']);
    // Des cotations relevées à la main priment sur la règle de même devise.
    expect(bd([entry({ into: [{ asset: '1:0xusd', quotes: [{ sizeUsd: 80_000, cost: 0.02 }], source: SRC }] })], { more }).exit!.cost).toBeCloseTo(0.021);
  });
  it('cotation du snapshot d’abord ; aucune de cette taille : conversion inutilisable ici, le collatéral reste converti', () => {
    const q = (exitQuotes: ExitQuote[]) => [mkt('1:g', '1:0xgood', '1:0xloan', { exitQuotes })];
    expect(bd([entry()], { markets: q([ok(80_000, 0.05)]) }).exit!.cost).toBeCloseTo(0.051);
    expect(bd([entry()], { markets: q([ok(79_999, 0.05)]) }).exit!.cost).toBeCloseTo(0.0018);
    expect(used([entry({ into: [{ asset: '1:0xgood' }] })])).toEqual([true, false]);
    expect(used([entry({ into: [external({ quotes: [{ sizeUsd: 79_999, cost: 0 }] })] })])).toEqual([true, false]);
  });
  it('cotations à la main en dollars : inutilisables pour un prêt dans une autre devise', () => {
    expect(used([entry()], { loan: stable('A', 'EUR') })).toEqual([true, false]);
    expect(used([entry()], { loan: { isStablecoin: false, pharos: null } })).toEqual([true, false]);
    expect(used([entry({ into: [LOAN] })], { loan: stable('A', 'EUR') })).toEqual(BOTH);
  });
  it('historique absent ou trop court : celui des actifs obtenus, tous requis', () => {
    const fall = { priceUsd: 0.8, priceHistory: prices(200, (i) => (i >= 100 ? 0.8 : 1)) };
    const short = { priceHistory: prices(59, () => 1) };
    const b = bd([entry()], { col: short, good: fall });
    expect(b).toMatchObject({ history: { id: 'conv', symbols: ['GOOD'], crash: 'high' }, letter: 'C' }); // 0,8 / 0,86 / bonus = 0,89
    expect(b.fall1d).toBeCloseTo(0.2);
    expect(b.reason).toContain('The price history of GOOD is used, because that of COL is too short.');
    expect(rate([entry()], { col: short, good: fall }).checks.crashLoss.quality).toBe('ungraded'); // les vaults lisent celle-ci
    expect(bd([entry()], { col: { priceHistory: [] } }).history).not.toBeNull();
    expect(bd([entry({ into: [external(), GOOD] })], { col: short })).toMatchObject({ letter: null, history: null });
    expect(bd([entry()], { col: short, good: { priceHistory: prices(59, () => 1) } }).letter).toBeNull();
    expect(bd([entry()], { col: { priceHistory: prices(60, () => 1) }, good: fall })).toMatchObject({ history: null, fall1d: 0 }); // assez long : jamais remplacé
  });
  it('historique remplacé : la perte sur les positions actuelles est refaite et limite la lettre', () => {
    const o: Opts = { col: { priceHistory: [] }, good: { priceUsd: 0.5, priceHistory: prices(200, (i) => (i >= 100 ? 0.5 : 1)) }, m: { ltvHistogram: [{ ltv: 0.6, debtShare: 1 }] } };
    expect(bd([entry()], o)).toMatchObject({ letter: 'E', history: { crash: 'low' } });
    expect(bd([entry()], { col: { priceHistory: [] }, m: { unrealizedBadDebtUsd: null } }).letter).toBeNull();
  });
  it('historique remplaçable mais vente non cotée : la raison le dit', () => {
    const b = bd([entry({ into: [{ asset: '1:0xgood' }] })], { col: { priceHistory: [] } });
    expect(b.letter).toBeNull();
    expect(b.reason).toMatch(/^No price quote is available for the sale of GOOD against LOAN/);
  });
});

describe('propriétés', () => {
  const rank = (l: string | null) => LETTERS.indexOf(l as never);
  it('jamais pire que sans l’entrée, et les vaults ne voient rien (400 cas générés)', () => {
    const R = rng(11);
    const pick = <T,>(xs: T[]): T => xs[Math.floor(R() * xs.length)]!;
    let conversions = 0;
    for (let i = 0; i < 400; i++) {
      const vol = () => ({ volume: { usd24h: 10 ** (2 + R() * 8), source: 'coingecko' as const, id: 'x', status: pick(['ok', 'none'] as const), asOf: null } });
      const hist = () => { let p = 1; return { priceHistory: prices(pick([0, 40, 100, 300]), () => (p *= 1 + (R() - 0.5) * 0.1)), priceUsd: null }; };
      const o: Opts = { col: { ...vol(), ...hist(), ...(R() < 0.3 ? stable(pick(['A', 'C', 'D', null])) : {}) }, good: { ...vol(), ...hist() }, m: { lltv: 0.4 + R() * 0.58, exitQuotes: R() < 0.5 ? [] : [ok(80_000, R())], unrealizedBadDebtUsd: pick([0, 0, 5e5, 5e6]) } };
      const e = entry({ delayDays: pick([0, 0.25, 0.9, 1]), feeShare: R() * 0.1, dailyLimitUsd: pick([null, 1e6, 1e5]), into: pick([[GOOD], [external()], [LOAN], [GOOD, external()]]) });
      const [before, after] = [score([], o), score([e], o)];
      for (const c of ['badDebt', 'collateral'] as const) {
        const [x, y] = [before.markets['1:m']!.components[c].letter, after.markets['1:m']!.components[c].letter];
        if (x !== null) expect(rank(y)).toBeGreaterThanOrEqual(0), expect(rank(y)).toBeLessThanOrEqual(rank(x));
      }
      const { letter: _a, components: _b, ...x } = before.markets['1:m']!;
      const { letter: _c, components: _d, ...y } = after.markets['1:m']!;
      expect(y).toEqual(x);
      expect(JSON.stringify([after.vaults, after.curators])).toBe(JSON.stringify([before.vaults, before.curators]));
      if (after.markets['1:m']!.components.collateral.conversion) conversions++;
    }
    expect(conversions).toBeGreaterThan(40);
  });
  it('l’invariant voit une conversion modifiée', () => {
    const good = score([entry()], { col: { priceHistory: [] } });
    const broken = (f: (c: ScoreOutput['markets'][string]['components']) => void) => { const o = structuredClone(good); f(o.markets['1:m']!.components); return invariantErrors(config, o).length; };
    expect(broken(() => {})).toBe(0);
    for (const f of [
      (c) => { c.collateral.conversion!.into[0]!.letter = 'D'; }, (c) => { c.collateral.conversion!.into[0]!.quality = 'low'; }, (c) => { c.collateral.conversion!.ownLetter = 'C'; },
      (c) => { c.collateral.conversion!.ownMeasure = 'registry'; }, (c) => { c.collateral.conversion = null; }, (c) => { c.collateral.conversion!.into = []; },
      (c) => { c.badDebt.exit!.conversion!.sales[0]!.cost += 0.01; }, (c) => { c.badDebt.exit!.conversion!.fee += 0.01; }, (c) => { c.badDebt.exit!.access = 'restricted'; },
      (c) => { c.badDebt.history = null; }, (c) => { c.badDebt.history!.crash = 'low'; }, (c) => { c.badDebt.history!.symbols = []; },
    ] as ((c: ScoreOutput['markets'][string]['components']) => void)[]) expect(broken(f)).toBeGreaterThan(0);
  });
});
