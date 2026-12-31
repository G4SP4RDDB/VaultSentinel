// Tests des règles sur les marchés, avec des snapshots SYNTHÉTIQUES construits à la main.
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { makeCtx } from '../../src/scoring/context.js';
import { cleanHistory, worstFall } from '../../src/scoring/history.js';
import { currencyCheck } from '../../src/scoring/asset.js';
import { rateMarket } from '../../src/scoring/market.js';
import { liquidationBonus } from '../../src/scoring/market-letter.js';
import { median, pct, usd } from '../../src/scoring/math.js';
import { isPendlePT } from '../../src/scoring/pt.js';
import { combine, marketDepth } from '../../src/scoring/quality.js';
import type { AssetData, Incident, MarketData, PharosInfo, Suspension } from '../../src/types.js';
import { asset, mkt, pharos, prices, snapshot } from './synthetic.js';

const USDC = '1:0xloan';
const loan = () => asset(USDC, { symbol: 'USDC', isStablecoin: true, pharos: pharos({ grade: 'A+' }) });
const incident = (key: string, defaulted = true): Incident => ({ id: 'i', date: '2026-01-01', title: 'Synthetic', summary: '', curators: [], assets: [{ key, symbol: 'X', defaulted, sources: [] }], sources: [] });
const suspension = (address: string, status: Suspension['status'] = 'suspended'): Suspension => ({ id: 's', status, since: '2026-12-01', checkedAt: '2026-12-15', summary: 'Synthetic.', assets: [{ chainId: 1, address, symbol: 'OTHER', relation: 'direct' }], sources: [] });
const vol = (status: 'ok' | 'stale' | 'none' | 'unavailable', usd24h: number | null) => ({ usd24h, source: 'coingecko' as const, id: 'x', status, asOf: '2026-12-10T00:00:00Z' });
const empty = (inc: Incident[] = [], sus: Suspension[] = [], assets: AssetData[] = []) => makeCtx(snapshot({ assets, markets: [], vaults: [] }), inc, sus, [], config);

/** Note un marché dont le collatéral et les champs sont donnés. */
function rate(col: Partial<AssetData>, m: Partial<MarketData> = {}, o: { incidents?: Incident[]; suspensions?: Suspension[]; loan?: AssetData } = {}) {
  const l = o.loan ?? loan();
  const c = asset('1:0xcol', { symbol: 'COL', ...col });
  const market = mkt('1:m', c.key, l.key, m);
  return rateMarket(makeCtx(snapshot({ assets: [c, l], markets: [market], vaults: [] }), o.incidents ?? [], o.suspensions ?? [], [], config), market);
}
const stable = (over: Partial<PharosInfo> | null) => ({ isStablecoin: true, pharos: over === null ? null : pharos(over) });
const UNGRADED = { quality: 'ungraded', value: null };

describe('outils', () => {
  it('médiane, formats', () => {
    expect(median([3, 1, 2])).toBe(2); expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(pct(0.34)).toBe('34%'); expect(pct(0.0345)).toBe('3.5%'); expect(usd(1_234_567)).toBe('$1.2M');
  });
  it('combinaison : low, puis ungraded, puis middle, puis high', () => {
    expect(combine('high', 'middle', 'high')).toBe('middle'); expect(combine('high')).toBe('high');
    expect(combine('middle', 'ungraded')).toBe('ungraded'); expect(combine('ungraded', 'low', 'high')).toBe('low');
  });
  it('PT : symbole ET nom du même enregistrement, jamais le symbole seul', () => {
    expect(isPendlePT({ symbol: 'PT-siUSD-7JAN2027', name: 'PT Staked infiniFi USD 7JAN2027' })).toBe(true);
    expect(isPendlePT({ symbol: 'PT-USDe-27MAR2025-(2)', name: 'PT USDe 27MAR2025 (2)' })).toBe(true);
    expect(isPendlePT({ symbol: 'PT-siUSD-7JAN2027', name: 'Staked infiniFi USD' })).toBe(false);
    expect(isPendlePT({ symbol: 'PTX', name: 'PT Something 7JAN2027' })).toBe(false);
  });
});

describe('vérification 1 : actif stable', () => {
  it.each([
    ['A+', 'high'], ['A', 'high'], ['A−', 'high'], ['B+', 'high'], ['B', 'high'], ['B-', 'high'],
    ['C+', 'middle'], ['C', 'middle'], ['C–', 'middle'], ['D', 'low'], ['F', 'low'],
  ] as const)('note %s → %s', (grade, q) => {
    expect(rate(stable({ grade, score: 42 })).checks.asset).toMatchObject({ quality: q, value: 42 });
  });
  it.each([['NR', pharos({ grade: 'NR' })], ['null', pharos({ grade: null })], ['inconnue', pharos({ grade: 'ZZ' })], ['non couvert', null]] as const)('note %s → ungraded', (_n, ph) => {
    const c = rate({ isStablecoin: true, pharos: ph }).checks.asset;
    expect(c).toMatchObject(UNGRADED);
    expect(c.reason).toContain('No stability grade');
  });
  const dep = (direction: string, endedAt: string | null = null) => ({ id: 'd', direction, peakBps: -612, startedAt: '2026-12-01', endedAt });
  it('depeg actif à la baisse → low, même sans note', () => {
    expect(rate(stable({ grade: 'A', activeDepeg: dep('below') })).checks.asset.quality).toBe('low');
    expect(rate(stable({ grade: null, activeDepeg: dep('below') })).checks.asset.quality).toBe('low');
  });
  it('prime, depeg terminé ou alerte précoce : sans effet', () => {
    expect(rate(stable({ grade: 'A', activeDepeg: dep('above') })).checks.asset.quality).toBe('high');
    expect(rate(stable({ grade: 'A', activeDepeg: dep('below', '2026-12-02') })).checks.asset.quality).toBe('high');
    expect(rate(stable({ grade: 'A', dewsBand: 'DANGER' })).checks.asset.quality).toBe('high');
  });
});

describe('vérification 1 : registres et avertissement', () => {
  it('actif défaillant → low, stable ou non ; « defaulted: false » sans effet', () => {
    expect(rate(stable({ grade: 'A+' }), {}, { incidents: [incident('1:0xCOL')] }).checks.asset.quality).toBe('low');
    expect(rate({}, {}, { incidents: [incident('1:0xcol')] }).checks.asset.reason).toContain('default');
    expect(rate({}, {}, { incidents: [incident('1:0xcol', false)] }).checks.asset.quality).toBe('high');
  });
  it('suspension : par adresse, jamais par symbole ; « lifted » n’agit pas', () => {
    const c = rate({}, {}, { suspensions: [suspension('0xcol')] }).checks.asset;
    expect(c.quality).toBe('low'); expect(c.reason).toContain('suspended');
    expect(rate({}, {}, { suspensions: [suspension('0xcol', 'lifted')] }).checks.asset.quality).toBe('high');
    expect(rate({ symbol: 'OTHER' }, {}, { suspensions: [suspension('0xelse')] }).checks.asset.quality).toBe('high');
  });
  it('unrecognized_collateral_asset → low, même pour un PT (sinon ungraded)', () => {
    const w = { warnings: [{ type: 'unrecognized_collateral_asset', level: 'YELLOW' as const }] };
    const pt = { symbol: 'PT-X-7JAN2027', name: 'PT X 7JAN2027' };
    expect(rate(stable({ grade: 'A+' }), w).checks.asset.quality).toBe('low');
    expect(rate(pt, w).checks.asset.quality).toBe('low');
    expect(rate(pt).checks.asset.quality).toBe('ungraded');
  });
});

describe('vérification 1 : profondeur de marché', () => {
  it('formule : repères réels du 16/12', () => {
    for (const [v, d, want] of [[409.98e6, 118e6, 97], [197.53e6, 266e6, 93], [375.61e6, 2082e6, 87], [57.65e6, 398e6, 82], [7.58e6, 264e6, 55], [1.34e6, 117e6, 34], [7200, 14e6, 0]] as const)
      expect(Math.round(marketDepth(config, v, d / v).depth)).toBe(want);
  });
  // Volume au plancher : la profondeur vaut la moitié de la part dépôt (100 si le dépôt est nul).
  it('bornes 50 et 20 : au seuil, la qualité du dessus', () => {
    const at = (total: number) => rate({ volume: vol('ok', 1e5), collateralTotalUsd: total }).checks.asset;
    expect(at(0)).toMatchObject({ quality: 'high', value: 50 });
    expect(at(1).quality).toBe('middle');
    const R = 30 * Math.log2(2.5) ** 2; // part dépôt 40 → profondeur 20
    expect(at(R * 0.999 * 1e5).quality).toBe('middle');
    expect(at(R * 1.001 * 1e5).quality).toBe('low');
  });
  it.each([
    ['aucun volume', { volume: vol('none', null) }, 'No trading volume'],
    ['périmé', { volume: vol('stale', 1e9) }, 'outdated (December 10, 2026)'],
    ['indisponible', { volume: vol('unavailable', null) }, 'volume data is unavailable'],
    ['volume null', { volume: null }, 'volume data is unavailable'],
    ['total null', { volume: vol('ok', 1e9), collateralTotalUsd: null }, 'total amount'],
    ['volume 0', { volume: vol('ok', 0) }, 'is zero'],
    ['PT', { symbol: 'PT-sUSDe-26NOV2026', name: 'PT Ethena sUSDE 26NOV2026', volume: vol('ok', 1e9) }, 'Pendle principal token'],
  ] as const)('%s → ungraded, avec la raison exacte', (_n, over, txt) => {
    const c = rate(over as Partial<AssetData>).checks.asset;
    expect(c).toMatchObject(UNGRADED);
    expect(c.reason).toContain(txt);
  });
});

describe('vérification 2 : perte en cas de krach', () => {
  /** Une chute de `f` en un jour, puis plus rien. */
  const crash = (f: number) => ({ priceHistory: prices(200, (i) => (i >= 150 ? 100 * (1 - f) : 100)) });
  const all = (ltv: number) => ({ lltv: 0.86, supplyUsd: 10e6, borrowUsd: 8e6, ltvHistogram: [{ ltv, debtShare: 2 }] }); // parts rapportées à leur somme

  it('formule par tranche de LTV, rapportée à l’offre', () => {
    const r = rate(crash(0.3), all(0.85));
    const L = 1 / (0.3 * 0.86 + 0.7);
    expect(r.worstFall).toBeCloseTo(0.3);
    expect(r.checks.crashLoss.value).toBeCloseTo((1 - 0.7 / (0.85 * L)) * 0.8);
    expect(r.checks.crashLoss.quality).toBe('low');
    expect(r.checks.crashLoss.reason).toContain('(30%)');
  });
  it('bonus de liquidation plafonné', () => { expect(liquidationBonus(config, 0.86)).toBeCloseTo(1 / 0.958); expect(liquidationBonus(config, 0.385)).toBe(1.15); });
  it('bornes 2 % et 10 % : au seuil, la qualité du dessous', () => {
    const bd = (x: number) => rate({}, { supplyUsd: 100e6, unrealizedBadDebtUsd: x }).checks.crashLoss.quality; // prix plats : bad debt seule
    expect(bd(1_999_999)).toBe('high'); expect(bd(2_000_000)).toBe('middle');
    expect(bd(9_999_999)).toBe('middle'); expect(bd(10_000_000)).toBe('low');
  });
  it('max de la perte et de la bad debt ; bad debt sous 1 $ ignorée', () => {
    const m = all(0.85);
    const el = rate(crash(0.2), m).checks.crashLoss.value!;
    expect(rate(crash(0.2), { ...m, unrealizedBadDebtUsd: 1e5 }).checks.crashLoss.value).toBeCloseTo(el);
    expect(rate(crash(0.2), { ...m, unrealizedBadDebtUsd: 5e6 }).checks.crashLoss.value).toBeCloseTo(0.5);
    expect(rate({}, { supplyUsd: 2, borrowUsd: 1, unrealizedBadDebtUsd: 0.99 }).checks.crashLoss.value).toBe(0);
    expect(rate({}, { supplyUsd: 2, borrowUsd: 1, unrealizedBadDebtUsd: 1 }).checks.crashLoss.value).toBe(0.5);
  });
  it('même devise : bad debt seule, sans historique de prix', () => {
    const c = { ...stable({ grade: 'A', pegCurrency: 'USD' }), priceHistory: [] };
    expect(rate(c).checks.crashLoss).toMatchObject({ quality: 'high', value: 0 });
    expect(rate(c, { unrealizedBadDebtUsd: 5e5 }).checks.crashLoss).toMatchObject({ quality: 'middle', value: 0.05 });
    expect(rate(c, { unrealizedBadDebtUsd: null }).checks.crashLoss).toMatchObject(UNGRADED);
    for (const pegCurrency of [null, 'EUR', 'VAR']) expect(rate({ ...stable({ grade: 'A', pegCurrency }), priceHistory: [] }).checks.crashLoss).toMatchObject(UNGRADED);
    const varLoan = asset(USDC, { isStablecoin: true, pharos: pharos({ pegCurrency: 'VAR' }) });
    expect(rate({ ...stable({ pegCurrency: 'VAR' }), priceHistory: [] }, {}, { loan: varLoan }).checks.crashLoss).toMatchObject(UNGRADED);
  });
  it('aucune dette : 0, même sans historique ni positions', () => {
    expect(rate({ priceHistory: [] }, { borrowUsd: 0, ltvHistogram: [], unrealizedBadDebtUsd: null }).checks.crashLoss).toMatchObject({ quality: 'high', value: 0 });
  });
  it('historique : 59 jours insuffisants, 60 suffisent', () => {
    const c = rate({ priceHistory: prices(59, () => 1) }).checks.crashLoss;
    expect(c).toMatchObject(UNGRADED);
    expect(c.reason).toContain('59 days, minimum: 60');
    expect(rate({ priceHistory: prices(60, () => 1) }).checks.crashLoss.quality).toBe('high');
  });
  it.each([['positions', { ltvHistogram: [] }], ['dette', { borrowUsd: null }], ['offre', { supplyUsd: null }], ['offre nulle', { supplyUsd: 0 }], ['bad debt', { unrealizedBadDebtUsd: null }]] as const)('%s manquante → ungraded', (_n, over) => {
    expect(rate({}, over as Partial<MarketData>).checks.crashLoss).toMatchObject(UNGRADED);
  });
  it('historique manquant mais bad debt déjà ≥ 10 % : low', () => {
    expect(rate({}, { unrealizedBadDebtUsd: null }).checks.crashLoss.reason).toContain('bad debt could not be measured');
    expect(rate({ priceHistory: [] }, { unrealizedBadDebtUsd: 2e6 }).checks.crashLoss).toMatchObject({ quality: 'low', value: 0.2 });
  });
  it('pire baisse : fenêtre de 7 jours, sur 365 jours', () => {
    const s = Array.from({ length: 100 }, (_, i) => ({ day: i, r: i < 50 ? 100 : i < 60 ? 100 - (i - 49) * 5 : 50 })); // −5 par jour pendant 10 jours
    expect(worstFall(empty(), s, 7)).toBeCloseTo(1 - 50 / 85);
    expect(worstFall(empty(), s, 1)).toBeCloseTo(1 - 50 / 55);
    expect(rate({ priceHistory: prices(500, (i) => (i < 100 ? 100 : 50)) }).worstFall).toBe(0); // chute il y a 400 jours
  });
});

describe('vérification 3 : oracle', () => {
  const o = (type: string | null, warnings: MarketData['warnings'] = []) => rate({}, { oracle: { address: '0x', type, price: 1 }, warnings }).checks.oracle;
  it('type', () => {
    expect(o('ChainlinkOracleV2').quality).toBe('high'); expect(o('ChainlinkOracle').quality).toBe('high');
    for (const t of ['Unknown', 'CustomOracle']) expect(o(t).quality).toBe('middle');
    expect(o(null)).toMatchObject(UNGRADED);
  });
  it('avertissements : low, même si le type manque', () => {
    for (const type of ['unrecognized_oracle', 'incorrect_oracle_configuration']) for (const t of ['ChainlinkOracleV2', null]) expect(o(t, [{ type, level: 'RED' }]).quality).toBe('low');
    expect(o('ChainlinkOracleV2', [{ type: 'bad_debt_realized', level: 'YELLOW' }]).quality).toBe('high');
  });
  it('avertissements indisponibles : dit dans la raison, rien d’inventé', () => {
    expect(o('ChainlinkOracleV2', null)).toMatchObject({ quality: 'high', reason: expect.stringContaining('could not be checked') });
    expect(o('ChainlinkOracleV2').reason).not.toContain('unavailable');
  });
});

describe('marché : combinaison des trois', () => {
  it('low l’emporte sur ungraded, ungraded sur middle', () => {
    expect(rate({}).quality).toBe('high');
    expect(rate({}, { oracle: { address: '0x', type: 'Unknown', price: 1 } }).quality).toBe('middle');
    expect(rate({ priceHistory: [] }, { oracle: { address: '0x', type: 'Unknown', price: 1 } }).quality).toBe('ungraded');
    expect(rate({ priceHistory: [] }, { warnings: [{ type: 'unrecognized_oracle', level: 'RED' }] }).quality).toBe('low');
  });
  it('actif absent du snapshot : ungraded', () => {
    const m = mkt('1:m', '1:0xghost', USDC);
    expect(rateMarket(makeCtx(snapshot({ assets: [loan()], markets: [m], vaults: [] }), [], [], [], config), m).quality).toBe('ungraded');
  });
});

describe('monnaie du vault', () => {
  const cur = (a: AssetData, inc: Incident[] = [], sus: Suspension[] = []) => currencyCheck(empty(inc, sus, [a]), a.key);
  it('stable : même règle ; autre : high, sauf défaut ou suspension ; absente : ungraded', () => {
    expect(cur(asset('1:0xs', stable({ grade: 'C' }))).quality).toBe('middle');
    expect(cur(asset('1:0xs', stable(null)))).toMatchObject(UNGRADED);
    const weth = asset('1:0xweth', { volume: null, priceHistory: [] });
    expect(cur(weth).quality).toBe('high');
    expect(cur(weth, [incident('1:0xweth')]).quality).toBe('low');
    expect(cur(weth, [], [suspension('0xweth')]).quality).toBe('low');
    expect(currencyCheck(empty(), '1:0xghost')).toMatchObject(UNGRADED);
  });
});

describe('points de prix aberrants (séries SYNTHÉTIQUES)', () => {
  const ctxOf = (a: ReturnType<typeof asset>) => makeCtx(snapshot({ assets: [a, loan()], markets: [], vaults: [] }), [], [], [], config);

  it('forme mGLOeuro : erreur d’unité (×100 000) qui dure, on garde le segment qui concorde avec le prix actuel', () => {
    const a = asset('1:0xmglo', { priceUsd: 1.074, priceHistory: prices(80, (i) => (i < 30 ? 112_000 + i : 1.11 - i * 0.0005)) });
    const h = cleanHistory(ctxOf(a), a);
    expect(h.insufficient).toBeNull();
    expect(h.points.length).toBe(50);
    expect(h.ignored).toEqual([expect.objectContaining({ count: 30 })]);
    // Marché : 50 jours gardés sur 60 nécessaires → ungraded, et la raison dit ce qui a été écarté.
    const r = rate({ priceUsd: a.priceUsd, priceHistory: a.priceHistory }).checks.crashLoss;
    expect(r).toMatchObject(UNGRADED);
    expect(r.reason).toMatch(/50 days, minimum: 60.*30 abnormal price points were excluded\./);
    // Avec assez de jours gardés : pas de chute de 99,999 %.
    const long = rate({ priceUsd: 1.074, priceHistory: prices(110, (i) => (i < 30 ? 112_000 : 1.1)) });
    expect(long.worstFall).toBe(0);
    expect(long.checks.crashLoss.reason).toContain('30 abnormal price points were excluded');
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
    expect(rate({ priceUsd: a.priceUsd, priceHistory: a.priceHistory }).worstFall).toBeCloseTo(0.95);
  });

  it('mouvement normal (×1,63) : rien n’est touché', () => {
    const a = asset('1:0xvvv', { priceUsd: 3, priceHistory: prices(100, (i) => (i < 59 ? 1.82 : 2.96)) });
    const h = cleanHistory(ctxOf(a), a);
    expect(h.points.length).toBe(100);
    expect(h.ignored).toEqual([]);
  });
});
