// No French in any user-facing text produced by packages/core or data/:
// config labels and descriptions, alert messages (synthetic and real scores), position alerts,
// and the prose of data/incidents.json. Proper names go through an allowlist.

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { scoreSnapshot } from '../../src/scoring/index.js';
import { scorePosition } from '../../src/scoring/position.js';
import type { Incident, ScoreOutput } from '../../src/types.js';
import { asset, curator, mkt, pharos, prices, snapshot, vault } from './synthetic.js';

/** Proper names that may legitimately contain accents or French-looking words. */
const ALLOWLIST: string[] = ['Telos Consilium'];
const ACCENTS = /[àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ«»]/;
const WORDS = /\b(le|la|les|des|du|une|est|sont|avec|pour|dans|sur|pas|sans|selon|aucun|aucune|jours?|mois|seulement|donnée|marché|curateur|collatéral|rendement|plafond|note|alerte|retirable|indisponible|baisse|choc|perte|offre|dette|et|ou|où|qui|que)\b/i;

function frenchIn(texts: string[]): string[] {
  return texts.filter((t0) => {
    let t = t0;
    for (const n of ALLOWLIST) t = t.split(n).join('');
    return ACCENTS.test(t) || WORDS.test(t);
  });
}

function configTexts(): string[] {
  const out: string[] = [];
  const walk = (x: unknown, key = ''): void => {
    if (typeof x === 'string') { if (key !== 'version' && key !== 'grade' && key !== 'lowest') out.push(x); return; }
    if (Array.isArray(x)) { x.forEach((y) => walk(y, key)); return; }
    if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k);
  };
  walk(config);
  return out;
}

function alertTexts(out: ScoreOutput): string[] {
  return [
    ...out.vaults.flatMap((v) => [...v.alerts.map((a) => a.message), ...v.caps.map((c) => c.message), ...v.markets.flatMap((m) => m.alerts.map((a) => a.message))]),
    ...out.curators.flatMap((c) => c.alerts.map((a) => a.message)),
  ];
}

describe('user-facing text is in English', () => {
  it('detector catches French (self-check)', () => {
    expect(frenchIn(['seulement 3 % du vault', 'note de stabilité F', 'only 3% of the vault'])).toEqual(['seulement 3 % du vault', 'note de stabilité F']);
  });

  it('config: labels, descriptions, lists', () => {
    const texts = configTexts();
    expect(texts.length).toBeGreaterThan(100);
    expect(frenchIn(texts)).toEqual([]);
  });

  it('alerts on synthetic snapshots covering every rule family', () => {
    const USDC = '1:0xloan';
    const loan = asset(USDC, { isStablecoin: true, symbol: 'USDC', pharos: pharos({ grade: 'C', dewsBand: 'WEIRD' }) });
    let p = 100;
    const btc = asset('1:0xbtc', { symbol: 'cbBTC', priceHistory: prices(365, (i) => (p *= i % 20 === 19 ? 0.9 : 1.005)),
      volume: { usd24h: 1e6, source: 'dexscreener', id: 'x', status: 'stale', asOf: '2026-12-10T00:00:00Z' }, collateralTotalUsd: 1e8 });
    const rwa = asset('1:0xrwa', { symbol: 'RWA', priceHistory: [], volume: { usd24h: null, source: null, id: null, status: 'none', asOf: null } });
    const glitch = asset('1:0xg', { symbol: 'GLT', priceUsd: 2, priceHistory: prices(100, (i) => (i === 40 ? 100 : 2)), volume: null, collateralTotalUsd: null });
    const stables = [
      asset('1:0xa', { isStablecoin: true, pharos: null }),
      asset('1:0xb', { isStablecoin: true, pharos: pharos({ grade: 'NR' }) }),
      asset('1:0xc', { isStablecoin: true, pharos: pharos({ grade: 'F', dewsBand: 'DANGER', activeDepeg: { id: 'x', direction: 'below', peakBps: 500, startedAt: '2026-12-10', endedAt: null },
        depegs90d: [{ id: 'y', direction: 'below', peakBps: 400, startedAt: '2026-11-01', endedAt: '2026-11-02' }] }) }),
      asset('1:0xd', { isStablecoin: true, pharos: pharos({ grade: 'D', dewsBand: null }) }),
    ];
    const markets = [btc, rwa, glitch, ...stables].map((c, i) => mkt(`1:m${i}`, c.key, USDC, {
      lltv: 0.86, supplyUsd: 1e7, borrowUsd: 9.9e6, reallocatableUsd: i === 0 ? null : 0, borrowHhi: 0.9,
      ltvHistogram: [{ ltv: 0.85, debtShare: 1 }], unrealizedBadDebtUsd: i === 1 ? 5e5 : 0, realizedBadDebtUsd: i === 2 ? 3e5 : null,
      warnings: i === 3 ? [{ type: 'incorrect_oracle_configuration', level: 'RED' }, { type: 'unrecognized_collateral_asset', level: 'RED' }] : i === 4 ? null : [],
      oracle: { address: '0x', type: i === 5 ? null : 'CustomOracle', price: 1 },
    }));
    const allocs = markets.map((m) => ({ market: m.key, label: '', supplyUsd: 1e6, share: 0.1, via: [] }));
    const v1 = vault('1:0xv1', USDC, allocs, { idleShare: 0.2, unknownShare: 0.1, tvlUsd: 5e5, withdrawableUsd: 0, curatorId: 'cur-a',
      warnings: [{ type: 'deposit_disabled', level: 'RED' }, { type: 'other', level: 'RED' }], version: 'v2',
      timelocks: [{ name: 'addAdapter', seconds: 3600, abdicated: false }],
      apy: { current: 0.3, avg30d: 0.05, avg90d: 0.04, rewards: 0.2, daily: Array.from({ length: 60 }, (_, j) => ({ t: Date.parse('2026-12-16') / 1000 - j * 86400, apy: j % 2 ? 0.01 : 0.2 })) } });
    const v2 = vault('1:0xv2', USDC, [], { withdrawableUsd: null, tvlUsd: null, curatorId: 'cur-ghost', timelocks: [] });
    const peers = [3, 4, 5, 6, 7, 8].map((i) => vault(`1:0xp${i}`, USDC, [], { idleShare: 1, apy: { current: 0.03, avg30d: 0.03, avg90d: 0.03, rewards: 0, daily: [] } }));
    const inc: Incident[] = (['loss', 'exposed', 'no_loss'] as const).map((impact, i) => ({ id: `i${i}`, date: '2025-12-01', title: 'Synthetic incident', summary: '', sources: [],
      curators: [{ id: 'cur-a', name: 'A', impact, role: 'curator', sources: [] }], assets: [{ key: rwa.key, symbol: 'RWA', defaulted: true, sources: [] }] }));
    const snap = snapshot({ assets: [loan, btc, rwa, glitch, ...stables], markets, vaults: [v1, v2, ...peers],
      curators: [curator('cur-a', { verified: false, known: false, aumUsd: 2e6, vaults: [v1.key], oldestVaultAt: Date.parse('2026-11-01') / 1000 })] });
    const out = scoreSnapshot(snap, inc, config);
    const texts = alertTexts(out);
    expect(texts.length).toBeGreaterThan(40);
    expect(frenchIn(texts)).toEqual([]);
    // Position alerts at every preset, including above TVL.
    const pos = config.liquidity.presetsUsd.values.flatMap((amt) => scorePosition(config, {
      withdrawableUsd: 1e5, tvlUsd: 5e5, utilization: { value: 0.97, points: 10, message: 'u' }, liquidityInfo: [],
      axes: { collateral: 50, yield: 50, curator: 50 }, caps: [{ id: 'cap.x', max: 40, message: 'test' }] }, amt).alerts.map((a) => a.message));
    expect(frenchIn(pos)).toEqual([]);
  });

  const root = new URL('../../../../data/', import.meta.url);
  it.skipIf(!existsSync(new URL('scores.json', root)))('real data/scores.json alerts', () => {
    const out = JSON.parse(readFileSync(new URL('scores.json', root), 'utf8')) as ScoreOutput;
    expect(frenchIn(alertTexts(out)).slice(0, 10)).toEqual([]);
  });

  it.skipIf(!existsSync(new URL('incidents.json', root)))('data/incidents.json prose', () => {
    const incs = JSON.parse(readFileSync(new URL('incidents.json', root), 'utf8')) as Incident[];
    const texts = incs.flatMap((i) => [i.title, i.summary, ...i.curators.map((c) => c.role)]);
    expect(frenchIn(texts)).toEqual([]);
    expect(texts.join(' ')).not.toMatch(/pharos|dews/i);
  });
});
