// No French in any user-facing text produced by packages/core or data/:
// config labels and descriptions, reasons of the checks (synthetic and real scores),
// and the prose of data/incidents.json. Proper names go through an allowlist.

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { scoreSnapshot } from '../../src/scoring/index.js';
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
    if (typeof x === 'string') { if (key !== 'version') out.push(x); return; }
    if (Array.isArray(x)) { x.forEach((y) => walk(y, key)); return; }
    if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k);
  };
  walk(config);
  return out;
}

function reasonTexts(out: ScoreOutput): string[] {
  return [
    ...[...Object.values(out.markets).flatMap((m) => [...Object.values(m.checks), m.currency, ...Object.values(m.components)]), ...out.vaults.map((v) => v.currency)].map((c) => c.reason),
    ...out.vaults.flatMap((v) => v.axes.curator.checks.map((c) => c.reason)),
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

  it('reasons on a synthetic snapshot covering every rule, without the name of the grade source', () => {
    const USDC = '1:0xloan';
    const loan = asset(USDC, { isStablecoin: true, symbol: 'USDC', pharos: pharos({ grade: 'C' }) });
    const vol = (status: 'ok' | 'stale' | 'none' | 'unavailable', usd24h: number | null) => ({ usd24h, source: 'coingecko' as const, id: 'x', status, asOf: '2026-12-10T00:00:00Z' });
    const depeg = { id: 'x', direction: 'below', peakBps: 500, startedAt: '2026-12-10', endedAt: null };
    const cols = [
      asset('1:0xa', { priceHistory: prices(365, (i) => (i > 200 ? 50 : 100)) }), asset('1:0xb', { volume: vol('ok', 1e6), collateralTotalUsd: 1e6 }), asset('1:0xc', { volume: vol('ok', 1e3), collateralTotalUsd: 1e9 }),
      asset('1:0xd', { volume: vol('stale', 1) }), asset('1:0xe', { volume: vol('none', null) }), asset('1:0xf', { volume: null }), asset('1:0xg', { volume: vol('ok', 0) }), asset('1:0xh', { collateralTotalUsd: null }),
      asset('1:0xi', { symbol: 'PT-X-7JAN2027', name: 'PT X 7JAN2027', priceHistory: [] }), asset('1:0xj', { priceUsd: 2, priceHistory: prices(100, (i) => (i === 40 ? 100 : 2)) }),
      asset('1:0xk', { priceUsd: null, priceHistory: prices(100, (i) => (i < 40 ? 1e5 : 1)) }), asset('1:0xl'), asset('1:0xm'),
      ...['A', 'C', 'D', null].map((grade, i) => asset(`1:0xs${i}`, { isStablecoin: true, pharos: pharos({ grade }) })), asset('1:0xt', { isStablecoin: true }), asset('1:0xu', { isStablecoin: true, pharos: pharos({ activeDepeg: depeg }) }),
    ];
    const over = [{}, { oracle: { address: '0x', type: 'CustomOracle', price: 1 } }, { oracle: { address: '0x', type: null, price: 1 }, warnings: null }, { warnings: [{ type: 'unrecognized_oracle', level: 'RED' as const }] },
      { warnings: [{ type: 'incorrect_oracle_configuration', level: 'RED' as const }] }, { warnings: [{ type: 'unrecognized_collateral_asset', level: 'RED' as const }] }, { borrowUsd: 0 }, { borrowUsd: null }, { supplyUsd: null },
      { ltvHistogram: [] }, { unrealizedBadDebtUsd: 1e6 }, { unrealizedBadDebtUsd: null }, { oracle: { address: '0x', type: 'Unknown', price: 1 } }];
    const markets = cols.flatMap((c, i) => over.map((o, j) => mkt(`1:m${i}-${j}`, c.key, USDC, o)));
    markets.push(mkt('1:ghost', '1:0xghost', USDC));
    const inc: Incident[] = [{ id: 'i', date: '2025-12-01', title: 'x', summary: '', sources: [],
      curators: [{ id: 'cur-loss', name: 'x', impact: 'loss', role: '', sources: [] }, { id: 'cur-exp', name: 'x', impact: 'exposed', role: '', sources: [] }],
      assets: [{ key: '1:0xl', symbol: 'L', defaulted: true, sources: [] }] }];
    const sus = [{ id: 's', status: 'suspended' as const, since: '2026-12-01', checkedAt: '2026-12-10', summary: 'x', assets: [{ chainId: 1, address: '0xm', symbol: 'M', relation: 'direct' as const }], sources: [] }];
    const tl = (seconds: number, abdicated = false) => [{ name: 'addAdapter', seconds, abdicated }];
    const vaults = [
      vault('1:0xv0', USDC, []), vault('1:0xv1', '1:0xa', [], { curatorId: 'cur-loss', timelocks: [{ name: 'timelock', seconds: 0, abdicated: false }] }),
      vault('1:0xv2', '1:0xnowhere', [], { curatorId: 'cur-exp', version: 'v2', timelocks: tl(86_400) }), vault('1:0xv3', USDC, [], { curatorId: 'ghost', timelocks: [] }), vault('1:0xv4', USDC, [], { version: 'v2', timelocks: tl(0, true) }),
    ];
    const curators = [curator('cur-a'), curator('cur-loss', { verified: false }), curator('cur-exp', { verified: false, known: false, oldestVaultAt: null })];
    const texts = reasonTexts(scoreSnapshot(snapshot({ assets: [loan, ...cols], markets, vaults, curators }), inc, sus, [], config));
    expect(new Set(texts).size).toBeGreaterThan(50);
    expect(frenchIn(texts)).toEqual([]);
    expect(texts.join(' ')).not.toMatch(/pharos|dews/i);
  });

  const root = new URL('../../../../data/', import.meta.url);
  it.skipIf(!existsSync(new URL('scores.json', root)))('real data/scores.json reasons', () => {
    const out = JSON.parse(readFileSync(new URL('scores.json', root), 'utf8')) as ScoreOutput;
    expect(frenchIn(reasonTexts(out)).slice(0, 10)).toEqual([]);
  });

  it.skipIf(!existsSync(new URL('incidents.json', root)))('data/incidents.json prose', () => {
    const incs = JSON.parse(readFileSync(new URL('incidents.json', root), 'utf8')) as Incident[];
    const texts = incs.flatMap((i) => [i.title, i.summary, ...i.curators.map((c) => c.role)]);
    expect(frenchIn(texts)).toEqual([]);
    expect(texts.join(' ')).not.toMatch(/pharos|dews/i);
  });
});
