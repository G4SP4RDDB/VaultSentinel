// Axes, score global, lettre et retraits d'un vault, sur des snapshots SYNTHÉTIQUES.
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { scoreSnapshot } from '../../src/scoring/index.js';
import { finalLetter, overallScore, scoreLetter, shareLetter } from '../../src/scoring/quality.js';
import type { AssetData, CuratorData, Incident, Letter, Shares, VaultData } from '../../src/types.js';
import { NOW_S, asset, curator, mkt, pharos, snapshot, vault } from './synthetic.js';

const DAY = 86_400;
const s = (low: number, middle: number, ungraded = 0): Shares => ({ low, middle, ungraded, high: 1 - low - middle - ungraded });

describe('table de lettres d’un axe', () => {
  it.each([
    [1, 0, 'E'], [0.2501, 0, 'E'], [0.25, 0, 'D'], [0.0501, 0, 'D'], [0.05, 0, 'C'], [0.0101, 0, 'C'], [0.01, 0, 'A'],
    [0, 0.5001, 'C'], [0, 0.5, 'B'], [0, 0.1001, 'B'], [0, 0.1, 'A'], [0, 0, 'A'], [0.01, 0.99, 'C'], [0.01, 0.3, 'B'], [0.05, 0.95, 'C'], [0.3, 0.7, 'E'],
  ] as const)('low %d, middle %d → %s', (low, middle, l) => { expect(shareLetter(config, s(low, middle))).toBe(l); });
  it('ungraded : 20 % accepté, au-delà plus de lettre ; parts ramenées à la partie notée', () => {
    expect(shareLetter(config, s(0, 0, 0.2))).toBe('A');
    expect(shareLetter(config, s(0, 0, 0.2001))).toBeNull();
    expect(shareLetter(config, s(0.045, 0, 0.2))).toBe('D'); // 4,5 % / 80 % = 5,6 %
    expect(shareLetter(config, s(0.04, 0, 0.2))).toBe('C');  // exactement 5 %
  });
});

describe('score global et lettre finale', () => {
  it('moyenne pondérée 60/25/15 ; curateur absent : 60 et 15 ramenés à 100', () => {
    expect(overallScore(config, { collateral: 60, curator: 100, oracle: 80 })).toBe(73);
    expect(overallScore(config, { collateral: 60, curator: null, oracle: 100 })).toBe(68);
    expect(overallScore(config, { collateral: null, curator: 100, oracle: 100 })).toBeNull();
    expect(overallScore(config, { collateral: 100, curator: 100, oracle: null })).toBeNull();
    expect(config.axes.collateral.weight.value + config.axes.curator.weight.value + config.axes.oracle.weight.value).toBeCloseTo(1);
  });
  it('seuils de lettre, bornes incluses', () => {
    for (const [x, l] of [[100, 'A'], [85, 'A'], [84.99, 'B'], [70, 'B'], [69.99, 'C'], [55, 'C'], [54.99, 'D'], [40, 'D'], [39.99, 'E'], [0, 'E']] as const) expect(scoreLetter(config, x)).toBe(l);
  });
  it('jamais meilleure que le collatéral ou l’oracle, mais peut être moins bonne', () => {
    const l = (overall: number | null, collateral: Letter | null, oracle: Letter | null, shares = s(0, 0)) => finalLetter(config, { overall, collateral, oracle, curator: 100, shares });
    expect(l(90, 'C', 'A')).toEqual({ letter: 'C', loweredByCurator: false });
    expect(l(90, 'A', 'D').letter).toBe('D');
    expect(l(75, 'A', 'A').letter).toBe('B');
    expect(l(null, null, 'A').letter).toBeNull();
    expect(l(90, 'A', 'A', s(0, 0, 0.21)).letter).toBeNull(); // 21 % ungraded au total, réparti entre les deux axes
  });
  it('curateur faible : une lettre de moins, après la borne ; E, Ungraded et curateur ungraded inchangés', () => {
    const l = (curator: number | null, overall: number | null = 90, collateral: Letter | null = 'A', shares = s(0, 0)) => finalLetter(config, { overall, collateral, oracle: 'A', curator, shares });
    const same = (letter: Letter | null) => ({ letter, loweredByCurator: false }), down = (letter: Letter) => ({ letter, loweredByCurator: true });
    expect(config.curator.weakMax.value).toBe(60);
    expect(l(60)).toEqual(down('B')); expect(l(60.01)).toEqual(same('A')); expect(l(0)).toEqual(down('B'));
    expect(l(60, 90, 'B')).toEqual(down('C')); // borné à B par le collatéral, puis C
    expect(l(60, 75, 'A')).toEqual(down('C')); expect(l(60, 60, 'C')).toEqual(down('D')); expect(l(60, 45, 'D')).toEqual(down('E'));
    expect(l(60, 90, 'E')).toEqual(same('E')); expect(l(60, 30)).toEqual(same('E'));
    expect(l(null)).toEqual(same('A'));
    expect(l(60, null, null)).toEqual(same(null)); expect(l(60, 90, 'A', s(0, 0, 0.21))).toEqual(same(null));
  });
});

describe('vault', () => {
  const usdc = asset('1:0xusdc', { symbol: 'USDC', isStablecoin: true, pharos: pharos({ grade: 'A+' }) });
  const st = (key: string, grade: string | null) => asset(key, { isStablecoin: true, pharos: pharos({ grade }) });
  const good = asset('1:0xgood'), mid = st('1:0xmid', 'C'), bad = st('1:0xbad', 'D'), nd = st('1:0xnd', null);
  const midCur = st('1:0xmidcur', 'C'), lowCur = st('1:0xlowcur', 'F'), ndCur = st('1:0xndcur', null);
  const curs = [usdc, midCur, lowCur, ndCur];
  const markets = curs.flatMap((l) => [
    ...[good, mid, bad, nd].map((c) => mkt(`1:${c.address}-${l.address}`, c.key, l.key)),
    mkt(`1:idle-${l.address}`, null, l.key),
    mkt(`1:oraclemid-${l.address}`, good.key, l.key, { oracle: { address: '0x', type: 'Unknown', price: 1 } }),
    mkt(`1:oraclelow-${l.address}`, good.key, l.key, { warnings: [{ type: 'unrecognized_oracle', level: 'RED' }] }),
    mkt(`1:oraclend-${l.address}`, good.key, l.key, { oracle: { address: '0x', type: null, price: 1 } }),
  ]);
  const run = (cur: AssetData, parts: [string, number][], over: Partial<VaultData> = {}, o: { curator?: CuratorData[]; incidents?: Incident[] } = {}) => {
    const v = vault('1:0xv', cur.key, parts.map(([c, share]) => ({ market: c.startsWith('1:') ? c : `1:${c}-${cur.address}`, label: '', supplyUsd: 1, share, via: [] })), over);
    return scoreSnapshot(snapshot({ assets: [good, mid, bad, nd, ...curs], markets, vaults: [v], ...(o.curator ? { curators: o.curator } : {}) }), o.incidents ?? [], [], [], config).vaults[0]!;
  };

  it('parts par qualité, marché atteint par deux chemins fusionné', () => {
    const v = run(usdc, [['0xgood', 0.5], ['0xmid', 0.2], ['0xbad', 0.03], ['0xbad', 0.07], ['0xnd', 0.2]]);
    expect(v.shares).toEqual({ high: 0.5, middle: 0.2, low: 0.1, ungraded: 0.2 });
    expect(v.markets).toHaveLength(4);
    expect(v.axes.collateral).toMatchObject({ letter: 'D', score: 40 }); // 10 % / 80 %
    expect(v.axes.oracle).toMatchObject({ letter: 'A', score: 100 });
    expect(v).toMatchObject({ overall: 64, letterBeforeLimit: 'C', letter: 'D' });
  });
  it('plus de 20 % ungraded : pas de lettre, pas de score', () => {
    const v = run(usdc, [['0xgood', 0.79], ['0xnd', 0.21]]);
    expect(v).toMatchObject({ letter: null, overall: null, letterBeforeLimit: null });
    expect(v.axes.collateral).toMatchObject({ letter: null, score: null });
    expect(v.axes.oracle.score).toBe(100);
  });
  it('ungraded réparti entre collatéral (15 %) et oracle (15 %) : vault sans lettre, axes notés', () => {
    const v = run(usdc, [['0xgood', 0.7], ['0xnd', 0.15], ['oraclend', 0.15]]);
    expect(v.axes.collateral.letter).toBe('A'); expect(v.axes.oracle.letter).toBe('A');
    expect(v.shares.ungraded).toBeCloseTo(0.3); expect(v.letter).toBeNull();
  });
  it('axe oracle : seulement l’oracle et l’argent prêté ; il borne la lettre', () => {
    const v = run(usdc, [['0xbad', 0.2], ['oraclelow', 0.1], ['oraclemid', 0.1]], { idleShare: 0.6 });
    expect(v.axes.oracle.shares).toEqual({ high: 0.5, middle: 0.25, low: 0.25, ungraded: 0 });
    expect(v.axes.oracle.letter).toBe('D');
    expect(v.axes.collateral.shares).toEqual({ high: 0.8, middle: 0, low: 0.2, ungraded: 0 });
    const w = run(usdc, [['oraclelow', 0.3], ['0xgood', 0.7]]);
    expect(w.axes.collateral.letter).toBe('A'); expect(w).toMatchObject({ overall: 88, letterBeforeLimit: 'A', letter: 'E' });
  });
  it('parts normalisées quand elles ne somment pas à 1', () => {
    const v = run(usdc, [['0xgood', 0.5]], { idleShare: 0.25, unknownShare: 0.05 });
    expect(v.shares.high).toBeCloseTo(0.75 / 0.8); expect(v.shares.ungraded).toBeCloseTo(0.0625);
    expect(v.axes.oracle.shares.ungraded).toBeCloseTo(0.05 / 0.55);
  });
  it('erreur d’arrondi au seuil : 3 % + 2 % en flottants ne dépasse pas 5 %', () => {
    const v = run(usdc, [['0xgood', 0.95 * 0.7], ['0xbad', 0.03 * 0.7], ['0xbad', 0.02 * 0.7]]);
    expect(v.shares.low).toBe(0.05); expect(v.letter).toBe('C');
  });
  it('monnaie middle : abaisse les marchés high et les fonds inactifs, pas l’axe oracle', () => {
    const v = run(midCur, [['0xgood', 0.6], ['0xbad', 0.004], ['idle', 0.196]], { idleShare: 0.2 });
    expect(v.shares).toMatchObject({ high: 0, middle: 0.996 }); expect(v.letter).toBe('C');
    expect(v.idleShare).toBeCloseTo(0.396);
    expect(v.markets[0]).toMatchObject({ quality: 'middle', marketQuality: 'high' });
    expect(v.axes.oracle.letter).toBe('A');
  });
  it('monnaie low : tout le prêté est low, même non noté ; monnaie ungraded : seul un low mesuré reste low', () => {
    expect(run(lowCur, [['0xgood', 0.5], ['0xnd', 0.3]], { idleShare: 0.2 })).toMatchObject({ letter: 'E', shares: { low: 1, ungraded: 0 } });
    expect(run(ndCur, [['0xgood', 0.5], ['0xbad', 0.3]], { idleShare: 0.2 })).toMatchObject({ letter: null, shares: { low: 0.3, ungraded: 0.7 } });
  });
  it('rien n’est prêté : oracle 100, collatéral = monnaie', () => {
    const v = run(usdc, [], { idleShare: 1 });
    expect(v).toMatchObject({ letter: 'A', shares: { high: 1 } });
    expect(v.axes.oracle).toEqual({ score: 100, letter: 'A', shares: { high: 0, middle: 0, low: 0, ungraded: 0 } });
    expect(run(midCur, [['idle', 1]])).toMatchObject({ letter: 'C', axes: { oracle: { score: 100 } } });
  });
  it('illisible, marché absent, aucune allocation : ungraded', () => {
    expect(run(usdc, [['0xgood', 0.7]], { unknownShare: 0.3 })).toMatchObject({ letter: null, unreadableShare: 0.3, shares: { ungraded: 0.3 } });
    const miss = run(usdc, [['0xgood', 0.9], ['1:missing', 0.1]]);
    expect(miss).toMatchObject({ letter: 'A', shares: { ungraded: 0.1 } });
    expect(miss.markets[1]).toMatchObject({ quality: 'ungraded', marketQuality: null });
    expect(run(usdc, [])).toMatchObject({ letter: null, unreadableShare: 1, shares: { ungraded: 1 } });
  });

  describe('axe curateur', () => {
    const parts: [string, number][] = [['0xgood', 1]];
    const cur = (c: Partial<CuratorData>, over: Partial<VaultData> = {}, impact?: 'loss' | 'exposed' | 'no_loss') => run(usdc, parts, over, {
      curator: [curator('cur-a', c)],
      incidents: impact ? [{ id: 'i', date: '2026-01-01', title: '', summary: '', assets: [], sources: [], curators: [{ id: 'cur-a', name: 'A', impact, role: '', sources: [] }] }] : [],
    }).axes.curator;
    const pts = (a: ReturnType<typeof cur>, id: string) => a.checks.find((x) => x.id === id)!.points;
    it('cinq oui = 100 ; chaque non retire 20', () => {
      expect(cur({}).score).toBe(100);
      expect(cur({ verified: false }).score).toBe(80);
      expect(cur({ verified: false, aumUsd: 0 }).score).toBe(60);
    });
    it('bornes : 365 jours, 10 M$, 3 jours', () => {
      expect(pts(cur({ oldestVaultAt: NOW_S - 365 * DAY }), 'age')).toBe(20); expect(pts(cur({ oldestVaultAt: NOW_S - 365 * DAY + 1 }), 'age')).toBe(0);
      expect(pts(cur({ aumUsd: 10e6 }), 'managed')).toBe(20); expect(pts(cur({ aumUsd: 10e6 - 1 }), 'managed')).toBe(0);
      const tl = (seconds: number) => pts(cur({}, { timelocks: [{ name: 'timelock', seconds, abdicated: false }] }), 'timelock');
      expect(tl(3 * DAY)).toBe(20); expect(tl(3 * DAY - 1)).toBe(0); expect(tl(0)).toBe(0);
    });
    it('incidents : loss 0, exposed 10, no_loss 20', () => {
      expect(pts(cur({}, {}, 'loss'), 'incidents')).toBe(0); expect(pts(cur({}, {}, 'exposed'), 'incidents')).toBe(10); expect(pts(cur({}, {}, 'no_loss'), 'incidents')).toBe(20);
      expect(cur({}, {}, 'exposed').score).toBe(90);
    });
    it('timelock V2 : le plus court des fonctions pertinentes, hors pouvoirs abandonnés ; tous abandonnés = oui', () => {
      const v2 = (t: [string, number, boolean][]) => pts(cur({}, { version: 'v2', timelocks: t.map(([name, d, abdicated]) => ({ name, seconds: d * DAY, abdicated })) }), 'timelock');
      expect(v2([['addAdapter', 7, false], ['increaseAbsoluteCap', 1, false], ['setPerformanceFee', 0, false]])).toBe(0);
      expect(v2([['addAdapter', 7, false], ['increaseAbsoluteCap', 0, true]])).toBe(20);
      expect(v2([['addAdapter', 0, true], ['increaseRelativeCap', 0, true]])).toBe(20);
      expect(v2([['setPerformanceFee', 0, false]])).toBeNull();
    });
    it('donnée absente : retirée du dénominateur ; trois absentes : axe ungraded, poids répartis', () => {
      const two = cur({ oldestVaultAt: null, verified: false }, { timelocks: [] });
      expect(two.checks.filter((c) => c.points === null)).toHaveLength(2);
      expect(two.score).toBeCloseTo((100 * 2) / 3);
      const v = run(usdc, [['0xmid', 1]], { curatorId: 'ghost' });
      expect(v.axes.curator.score).toBeNull();
      expect(v).toMatchObject({ overall: 68, letter: 'C', loweredByCurator: false });
    });
    it('un mauvais curateur peut baisser la lettre, un bon ne peut pas la relever', () => {
      const weak = { curator: [curator('cur-a', { verified: false, aumUsd: 0 })] }; // score 60
      expect(run(usdc, parts, {}, weak)).toMatchObject({ overall: 90, letterBeforeLimit: 'A', letter: 'B', loweredByCurator: true });
      expect(run(usdc, [['0xbad', 1]], {}, weak)).toMatchObject({ letter: 'E', loweredByCurator: false });
      expect(run(usdc, [['0xnd', 1]], {}, weak)).toMatchObject({ letter: null, loweredByCurator: false });
      const worst = run(usdc, parts, { timelocks: [{ name: 'timelock', seconds: 0, abdicated: false }] }, { curator: [curator('cur-a', { verified: false, aumUsd: 0, oldestVaultAt: NOW_S })] });
      expect(worst.axes.curator.score).toBe(20);
      expect(worst).toMatchObject({ overall: 80, letterBeforeLimit: 'B', letter: 'C', loweredByCurator: true });
      expect(run(usdc, [['0xbad', 0.3], ['0xgood', 0.7]])).toMatchObject({ letter: 'E', letterBeforeLimit: 'D' });
    });
  });

  it('rendement et liquidité : aucun effet', () => {
    const parts: [string, number][] = [['0xgood', 0.8], ['0xmid', 0.2]];
    const strip = ({ withdrawals: _w, ...v }: ReturnType<typeof run>) => v;
    const odd = run(usdc, parts, { apy: { current: 9, avg30d: null, avg90d: null, daily: [], rewards: 1 }, tvlUsd: 1, withdrawableUsd: 0, warnings: [{ type: 'x', level: 'RED' }] });
    expect(strip(odd)).toEqual(strip(run(usdc, parts)));
  });
  it('retraits : bloqués sous 1 %, inconnus sans donnée', () => {
    const w = (withdrawableUsd: number | null, tvlUsd: number | null) => run(usdc, [['0xgood', 1]], { withdrawableUsd, tvlUsd }).withdrawals.status;
    expect(w(0, 100)).toBe('blocked'); expect(w(0.99, 100)).toBe('blocked'); expect(w(1, 100)).toBe('open'); expect(w(200, 100)).toBe('open');
    expect(w(null, 100)).toBe('unknown'); expect(w(1, null)).toBe('unknown'); expect(w(0, 0)).toBe('unknown');
  });
});
