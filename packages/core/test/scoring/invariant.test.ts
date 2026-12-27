// Invariant d'explicabilité : 100 − Σ finalPoints = score, à 0,01 près, plafonds compris.
// Partie 1 : entrées générées (SYNTHÉTIQUES, PRNG déterministe) qui couvrent les cas non linéaires.
// Partie 2 : données réelles, si data/snapshot.json existe.

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { scoreSnapshot, type Suspension } from '../../src/scoring/index.js';
import { invariantErrors as fullErrors } from '../../src/scoring/invariant.js';
import type { AssetData, ExitQuote, Incident, MarketData, ScoreOutput, Snapshot, VaultData } from '../../src/types.js';
import { NOW, asset, curator, mkt, pharos, prices, rng, snapshot, vault } from './synthetic.js';

function invariantErrors(out: ScoreOutput): string[] {
  const errs: string[] = [];
  for (const v of out.vaults) {
    const total = v.alerts.reduce((a, b) => a + b.finalPoints, 0);
    if (!(Math.abs(100 - total - v.score) <= 0.01)) errs.push(`${v.key}: 100 − ${total} ≠ ${v.score}`);
    if (!(v.score >= -0.01 && v.score <= 100)) errs.push(`${v.key}: note hors bornes ${v.score}`);
    for (const a of v.alerts) {
      if (!(Number.isFinite(a.finalPoints) && a.finalPoints >= 0)) errs.push(`${v.key}/${a.id}: points ${a.finalPoints}`);
      if (a.message.length === 0 || /NaN|undefined|Infinity/.test(a.message)) errs.push(`${v.key}/${a.id}: message « ${a.message} »`);
    }
    // Chaque axe : 100 − Σ axisPoints = note d'axe
    for (const ax of ['collateral', 'liquidity', 'yield', 'curator'] as const) {
      const s = v.alerts.filter((a) => a.axis === ax).reduce((x, a) => x + a.axisPoints, 0);
      const axis = v.axes[ax];
      if (axis === null) { if (s !== 0) errs.push(`${v.key} axe ${ax} coupé mais ${s} points`); continue; }
      if (!(Math.abs(100 - s - axis.score) <= 0.01)) errs.push(`${v.key} axe ${ax}: 100 − ${s} ≠ ${axis.score}`);
    }
    // Plafonds : au plus un plafond porte des points.
    if (v.alerts.filter((a) => a.axis === 'cap' && a.finalPoints > 0).length > 1) errs.push(`${v.key}: plusieurs plafonds actifs`);
  }
  return errs;
}

/** Les deux états du drapeau R6 : scores de liquidité coupés (config publiée) et rétablis. */
const liqOn: typeof config = { ...structuredClone(config), useLiquidityScores: true };
const preR8: typeof config = { ...structuredClone(config), useCollateralLiquidity: false };
const STATES = [['liquidité coupée (publié)', config], ['liquidité active', liqOn], ['R8 coupé', preR8]] as const;

function checkInvariant(out: ScoreOutput, snap: Snapshot, cfg: typeof config) {
  // Note de référence, axes, puis (liquidité active) chaque montant publié, recalculé comme sur le site.
  expect([...invariantErrors(out), ...fullErrors(cfg, out, snap)].slice(0, 10)).toEqual([]);
}

function generate(seed: number): { snap: Snapshot; incidents: Incident[]; suspensions: Suspension[] | null } {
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
  const suspensions: Suspension[] | null = R() < 0.1 ? null : Array.from({ length: 3 }, (_, i) => ({
    id: `susp${i}`, status: pick(['suspended', 'suspended', 'lifted'] as const), since: '2026-11-20', checkedAt: pick(['2026-12-15', '2026-11-01', 'garbage']),
    summary: `Synthetic suspension ${i}.`,
    assets: [{ chainId: 1, address: `0xcol${Math.floor(R() * 12)}`, symbol: 'X', relation: pick(['direct', 'wrapper', 'pt'] as const) }],
    sources: R() < 0.5 ? [] : [{ title: 'Synthetic source', url: 'https://example.org/s', date: '2026-11-20' }],
  }));
  return { snap: snapshot({ assets, markets, vaults, curators }), incidents, suspensions };
}

describe.each(STATES)('invariant d’explicabilité, %s', (_name, cfg) => {
  it('tient sur 200 snapshots générés (synthétiques)', () => {
    let capsSeen = 0, multiCap = 0, clamped = 0, noAlloc = 0, aboveTvl = 0, notRatedCap = 0, suspendedCap = 0, bothR9 = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { snap, incidents, suspensions } = generate(seed);
      const out = scoreSnapshot(snap, incidents, cfg, suspensions);
      checkInvariant(out, snap, cfg);
      for (const v of out.vaults) {
        if (v.caps.length > 0) capsSeen++;
        if (v.caps.length > 1) multiCap++;
        const nr = v.caps.some((c) => c.id === 'cap.collateral-not-rated'), su = v.caps.some((c) => c.id === 'cap.withdrawals-suspended');
        if (nr) notRatedCap++;
        if (su) suspendedCap++;
        if (nr && su) bothR9++;
        if (v.alerts.some((a) => a.message.includes('reduced pro rata'))) clamped++;
        if (v.alerts.some((a) => a.id === 'collateral.no-allocation')) noAlloc++;
        if (v.positions.some((p) => p.liquidityScore < 30)) aboveTvl++;
      }
    }
    // Le générateur atteint bien les cas non linéaires.
    expect(capsSeen).toBeGreaterThan(50);
    expect(multiCap).toBeGreaterThan(10);
    expect(clamped).toBeGreaterThan(10);
    expect(noAlloc).toBeGreaterThan(10);
    if (cfg.useCollateralLiquidity) { expect(notRatedCap).toBeGreaterThan(10); expect(bothR9).toBeGreaterThan(5); }
    expect(suspendedCap).toBeGreaterThan(10);
    if (cfg.useLiquidityScores) expect(aboveTvl).toBeGreaterThan(10); // positions très pénalisées (dont prorata de l’axe liquidité)
    else expect(aboveTvl).toBe(0); // aucune position publiée
  }, 60_000);

  const root = new URL('../../../../data/', import.meta.url);
  const snapPath = new URL('snapshot.json', root);
  it.skipIf(!existsSync(snapPath))('tient sur les données réelles (data/snapshot.json)', () => {
    const snap = JSON.parse(readFileSync(snapPath, 'utf8')) as Snapshot;
    const incPath = new URL('incidents.json', root);
    const incidents = existsSync(incPath) ? (JSON.parse(readFileSync(incPath, 'utf8')) as Incident[]) : [];
    const suspPath = new URL('suspensions.json', root);
    const suspensions = existsSync(suspPath) ? (JSON.parse(readFileSync(suspPath, 'utf8')) as Suspension[]) : null;
    const out = scoreSnapshot(snap, incidents, cfg, suspensions);
    expect(out.vaults.length).toBe(snap.vaults.length);
    checkInvariant(out, snap, cfg);
  }, 120_000);
});
