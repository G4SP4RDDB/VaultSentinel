// Cohérence des notes : parts, axes, score global et lettre se recalculent depuis ce qui est publié.
// Partie 1 : entrées générées (SYNTHÉTIQUES, PRNG déterministe). Partie 2 : données réelles, si data/snapshot.json existe.

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { scoreSnapshot } from '../../src/scoring/index.js';
import { invariantErrors } from '../../src/scoring/invariant.js';
import type { AssetData, ExitEntry, ExitQuote, Incident, MarketData, ScoreOutput, Snapshot, Suspension, VaultData } from '../../src/types.js';
import { NOW, asset, curator, mkt, pharos, prices, rng, snapshot, vault } from './synthetic.js';

const reasons = (out: ScoreOutput) => [
  ...[...Object.values(out.markets).flatMap((m) => [...Object.values(m.checks), m.currency, ...Object.values(m.components)]), ...out.vaults.map((v) => v.currency)].map((c) => c.reason),
  ...out.vaults.flatMap((v) => v.axes.curator.checks.map((c) => c.reason)),
];

function generate(seed: number): { snap: Snapshot; incidents: Incident[]; suspensions: Suspension[]; exits: ExitEntry[] } {
  const R = rng(seed);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(R() * xs.length)]!;
  const maybe = <T,>(p: number, x: T): T | null => (R() < p ? null : x);
  const assets: AssetData[] = [];
  const loanKeys = ['1:0xloana', '1:0xloanb'];
  for (const k of loanKeys) assets.push(asset(k, { isStablecoin: true, pharos: R() < 0.8 ? pharos({ grade: pick(['A', 'B+', 'D', 'F', null]) }) : null }));
  for (let i = 0; i < 12; i++) {
    const stable = R() < 0.5;
    const vol = R() * 0.08;
    let p = 1;
    const hist = prices(Math.floor(R() * 400), () => (p *= 1 + (R() - 0.5) * vol));
    const pt = !stable && R() < 0.25;
    assets.push(asset(`1:0xcol${i}`, {
      ...(pt ? { symbol: `PT-sX${i}-26NOV2026`, name: `PT Synthetic X${i} 26NOV2026` } : {}),
      isStablecoin: stable, priceHistory: R() < 0.1 ? [] : hist,
      volume: { usd24h: maybe(0.2, R() * 1e8), source: pick(['coingecko', 'dexscreener'] as const), id: 'x', status: pick(['ok', 'ok', 'stale', 'none', 'unavailable'] as const), asOf: NOW },
      collateralTotalUsd: maybe(0.1, R() < 0.2 ? 0 : R() * 1e9),
      pharos: stable && R() < 0.8 ? pharos({
        grade: pick(['A+', 'A', 'A−', 'B', 'C-', 'D', 'F', 'NR', null, 'ZZ']), pegCurrency: pick(['USD', 'EUR', null, 'VAR']),
        dewsBand: pick(['CALM', 'WATCH', 'DANGER', null, 'WEIRD']),
        activeDepeg: R() < 0.2 ? { id: 'd', direction: pick(['below', 'above']), peakBps: 400, startedAt: NOW, endedAt: null } : null,
        depegs90d: R() < 0.3 ? [{ id: 'e', direction: pick(['below', 'above']), peakBps: R() * 2000, startedAt: NOW, endedAt: NOW }] : [],
      }) : null,
    }));
  }
  const markets: MarketData[] = [];
  for (let i = 0; i < 25; i++) {
    const col = i === 0 ? null : `1:0xcol${Math.floor(R() * 12)}`;
    const quotes: ExitQuote[] = R() < 0.2 ? [] : R() < 0.2 ? [{ sizeUsd: 100_000, slippage: null, status: 'no_route' }]
      : [{ sizeUsd: 100_000, slippage: R() * 0.05, status: 'ok' }, { sizeUsd: 1_000_000, slippage: R() * 0.2, status: pick(['ok', 'stale', 'no_route']) }];
    const supply = maybe(0.1, R() * 1e8);
    markets.push(mkt(`1:m${i}`, col, pick(loanKeys), {
      lltv: pick([0.385, 0.625, 0.77, 0.86, 0.915, 0.945, 0.965, 0.98]),
      supplyUsd: supply, borrowUsd: maybe(0.1, (supply ?? 1e6) * R() * 1.05), reallocatableUsd: maybe(0.3, R() * 1e6),
      collateralUsd: maybe(0.1, R() * 1e8), borrowHhi: maybe(0.2, R()),
      ltvHistogram: R() < 0.15 ? [] : Array.from({ length: 5 }, () => ({ ltv: R() * 1.2, debtShare: R() })),
      unrealizedBadDebtUsd: maybe(0.1, R() < 0.3 ? R() * 5e6 : 0), realizedBadDebtUsd: maybe(0.1, R() < 0.3 ? R() * 5e6 : 0),
      warnings: R() < 0.15 ? null : R() < 0.3 ? [{ type: pick(['unrecognized_oracle', 'incorrect_oracle_configuration', 'unrecognized_collateral_asset']), level: pick(['YELLOW', 'RED']) }] : [],
      oracle: { address: '0x', type: pick(['ChainlinkOracleV2', 'CustomOracle', null]), price: 1 },
      exitQuotes: quotes,
    }));
  }
  const vaults: VaultData[] = [];
  for (let i = 0; i < 40; i++) {
    const n = Math.floor(R() * 6);
    const allocs: VaultData['allocations'] = Array.from({ length: n }, () => {
      const mk = R() < 0.05 ? '1:missing-market' : pick(markets).key;
      return { market: mk, label: 'x', supplyUsd: R() * 1e7, share: R() * 0.6, via: R() < 0.3 ? ['1:0xadapter'] : [] };
    });
    if (n > 0 && R() < 0.3) allocs.push({ ...allocs[0]!, via: ['1:0xother'] }); // même marché par plusieurs chemins
    if (R() < 0.1) allocs.push({ market: null, label: 'idle', supplyUsd: 0, share: 0.1, via: [] });
    vaults.push(vault(`1:0xv${i}`, pick(loanKeys), allocs, {
      version: pick(['v1', 'v2']), curatorId: pick(['cur-a', 'cur-b', 'cur-ghost']),
      idleShare: R() < 0.5 ? R() * 0.3 : 0, unknownShare: R() < 0.2 ? R() * 0.3 : 0,
      tvlUsd: maybe(0.1, R() < 0.2 ? R() * 2e6 : R() * 1e8), withdrawableUsd: maybe(0.1, R() < 0.15 ? 0 : R() * 1e7),
      warnings: R() < 0.1 ? null : R() < 0.2 ? [{ type: pick(['some_warning', 'deposit_disabled']), level: 'RED' }] : [],
      apy: { current: maybe(0.1, R() * 0.2), avg30d: maybe(0.1, R() * 0.1), avg90d: maybe(0.1, R() * 0.1), rewards: maybe(0.2, R() * 0.1),
        daily: Array.from({ length: Math.floor(R() * 90) }, (_, j) => ({ t: Date.parse(NOW) / 1000 - j * 86400, apy: R() * 0.2 })) },
      timelocks: R() < 0.1 ? [] : [{ name: pick(['timelock', 'increaseAbsoluteCap', 'addAdapter']), seconds: Math.floor(R() * 10 * 86400), abdicated: R() < 0.2 }],
    }));
  }
  const curators = [
    curator('cur-a', { verified: R() < 0.5, known: R() < 0.5, aumUsd: R() * 1e8, vaults: vaults.filter((v) => v.curatorId === 'cur-a').map((v) => v.key), oldestVaultAt: maybe(0.3, Date.parse(NOW) / 1000 - R() * 400 * 86400) }),
    curator('cur-b', { verified: false, known: false, aumUsd: 0, vaults: vaults.filter((v) => v.curatorId === 'cur-b').map((v) => v.key) }),
  ];
  const incidents: Incident[] = Array.from({ length: 4 }, (_, i) => ({
    id: `inc${i}`, date: pick(['2026-11-01', '2025-01-01', '2026-12-10']), title: `Incident synthétique ${i}`, summary: '',
    curators: [{ id: pick(['cur-a', 'cur-b']), name: 'x', impact: pick(['loss', 'exposed', 'no_loss'] as const), role: 'curateur', sources: [] }],
    assets: [{ key: `1:0xcol${Math.floor(R() * 12)}`, symbol: 'X', defaulted: R() < 0.5, sources: [] }],
    sources: [],
  }));
  const suspensions: Suspension[] = Array.from({ length: 3 }, (_, i) => ({
    id: `susp${i}`, status: pick(['suspended', 'suspended', 'lifted'] as const), since: '2026-11-20', checkedAt: pick(['2026-12-15', '2026-11-01', '2026-12-01']),
    summary: `Synthetic suspension ${i}.`,
    assets: [{ chainId: 1, address: `0xcol${Math.floor(R() * 12)}`, symbol: 'X', relation: pick(['direct', 'wrapper', 'pt'] as const) }],
    sources: R() < 0.5 ? [] : [{ title: 'Synthetic source', url: 'https://example.org/s', date: '2026-11-20' }],
  }));
  // Sorties du registre : les mêmes collatéraux sur une seconde chaîne, avec leurs propres cotations.
  assets.push(asset('8453:0xloana', { isStablecoin: true, pharos: pharos() }));
  const exits: ExitEntry[] = [];
  for (let i = 0; i < 12; i++) {
    if (R() < 0.3) continue;
    assets.push(asset(`8453:0xcol${i}`));
    markets.push(mkt(`8453:x${i}`, `8453:0xcol${i}`, '8453:0xloana', { chainId: 8453, exitQuotes: R() < 0.2 ? [] : [{ sizeUsd: 1e7, slippage: R() * 0.1, status: 'ok' }] }));
    const kind = pick(['bridge', 'redemption'] as const);
    exits.push({
      id: `exit${i}`, kind, assets: (kind === 'bridge' ? [1, 8453] : [1]).map((chainId) => ({ chainId, address: `0xcol${i}`, symbol: 'X' })),
      access: pick(['open', 'restricted'] as const), delayDays: maybe(0.1, pick([0, 0.5, 1, 3, 7, 10])), feeShare: maybe(0.1, R() * 0.05), dailyLimitUsd: maybe(0.7, R() * 1e7),
      checkedAt: '2026-12-01', summary: 'Synthetic.', sources: [],
    });
  }
  return { snap: snapshot({ assets, markets, vaults, curators }), incidents, suspensions, exits };
}

describe('cohérence des notes', () => {
  it('tient sur 200 snapshots générés (synthétiques), qui couvrent toutes les lettres', () => {
    const letters = new Set<string>();
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const { snap, incidents, suspensions, exits } = generate(seed);
      const out = scoreSnapshot(snap, incidents, suspensions, exits, config);
      expect(invariantErrors(config, out)).toEqual([]);
      expect(reasons(out).filter((r) => /NaN|undefined|Infinity|null/.test(r))).toEqual([]);
      for (const m of Object.values(out.markets)) kinds.add(m.components.badDebt.exit?.kind ?? 'none');
      for (const v of out.vaults) letters.add(String(v.letter));
    }
    expect([...letters].sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'null']);
    expect([...kinds].sort()).toEqual(['bridge', 'local', 'none', 'redemption']);
  }, 60_000);

  it('détecte une lettre, une part, un axe, un score ou une qualité faux', () => {
    const { snap, incidents, suspensions, exits } = generate(3);
    const good = scoreSnapshot(snap, incidents, suspensions, exits, config);
    const broken = (f: (o: ScoreOutput) => void) => { const o = structuredClone(good); f(o); return invariantErrors(config, o).length; };
    const graded = good.vaults.findIndex((v) => v.letter !== null);
    expect(graded).toBeGreaterThanOrEqual(0);
    expect(broken(() => {})).toBe(0);
    expect(broken((o) => { const v = o.vaults[graded]!; v.letter = v.letter === 'A' ? 'B' : 'A'; })).toBeGreaterThan(0);
    expect(broken((o) => { o.vaults[graded]!.letter = null; })).toBeGreaterThan(0);
    expect(broken((o) => { const v = o.vaults[graded]!; v.loweredByCurator = !v.loweredByCurator; })).toBeGreaterThan(0);
    expect(broken((o) => { o.vaults[graded]!.overall! += 1; })).toBeGreaterThan(0);
    expect(broken((o) => { o.vaults[graded]!.axes.oracle.score! -= 20; })).toBeGreaterThan(0);
    expect(broken((o) => { const c = o.vaults[graded]!.axes.curator.checks.find((x) => x.points !== null)!; c.points = c.points === 0 ? 20 : 0; })).toBeGreaterThan(0);
    expect(broken((o) => { o.vaults[0]!.shares.high += 0.01; })).toBeGreaterThan(0);
    expect(broken((o) => { const m = Object.values(o.markets)[0]!; m.quality = m.quality === 'low' ? 'high' : 'low'; })).toBeGreaterThan(0);
    expect(broken((o) => { const m = Object.values(o.markets)[0]!; m.letter = m.letter === 'A' ? 'E' : 'A'; })).toBeGreaterThan(0);
    for (const c of ['badDebt', 'collateral', 'oracle', 'loan'] as const) expect(broken((o) => { const x = Object.values(o.markets)[0]!.components[c]; x.letter = x.letter === 'B' ? 'D' : 'B'; })).toBeGreaterThan(0);
    expect(broken((o) => { Object.values(o.markets).find((m) => m.components.badDebt.exit?.kind === 'local')!.components.badDebt.fall1d! += 0.01; })).toBeGreaterThan(0);
    const viaRegistry = (o: ScoreOutput) => Object.values(o.markets).find((m) => m.components.badDebt.exit?.kind === 'bridge' || m.components.badDebt.exit?.kind === 'redemption')!.components.badDebt.exit!;
    for (const f of [(e) => { e.fall += 0.01; }, (e) => { e.cost += 0.05; }, (e) => { e.id = null; }, (e) => { e.delayDays = 8; }, (e) => { e.fallDays += 1; }, (e) => { e.kind = 'local'; }] as ((e: ReturnType<typeof viaRegistry>) => void)[]) {
      expect(broken((o) => f(viaRegistry(o)))).toBeGreaterThan(0);
    }
  });

  const root = new URL('../../../../data/', import.meta.url);
  const read = <T,>(f: string) => JSON.parse(readFileSync(new URL(f, root), 'utf8')) as T;
  it.skipIf(!existsSync(new URL('snapshot.json', root)))('tient sur les données réelles, de façon déterministe', () => {
    const snap = read<Snapshot>('snapshot.json');
    const inputs = [read<Incident[]>('incidents.json'), read<Suspension[]>('suspensions.json'), read<ExitEntry[]>('exits.json')] as const;
    const out = scoreSnapshot(snap, ...inputs, config);
    expect(invariantErrors(config, out)).toEqual([]);
    expect(scoreSnapshot(snap, ...inputs, config)).toEqual(out);
  }, 60_000);
});
