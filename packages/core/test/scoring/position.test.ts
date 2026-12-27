// Note selon le montant déposé : snapshots SYNTHÉTIQUES construits à la main.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { config as published } from '../../src/config.js';

// Ces tests portent sur les scores de liquidité : drapeau R6 rétabli (useLiquidityScores = true).
const config: typeof published = { ...structuredClone(published), useLiquidityScores: true };
import { scoreSnapshot } from '../../src/scoring/index.js';
import { invariantErrors } from '../../src/scoring/invariant.js';
import { positionInputsFrom, scorePosition, type PositionInputs } from '../../src/scoring/position.js';
import { asset, mkt, pharos, snapshot, vault } from './synthetic.js';

const USDC = '1:0xloan';
const PRESETS = [1_000, 10_000, 100_000, 1_000_000, 10_000_000];

const base = (over: Partial<PositionInputs> = {}): PositionInputs => ({
  withdrawableUsd: 1e6, tvlUsd: 1e7, utilization: null, liquidityInfo: [],
  axes: { collateral: 80, yield: 90, curator: 70 }, caps: [], ...over,
});
const liq = (inp: PositionInputs, amt: number) => scorePosition(config, inp, amt);
const pts = (r: ReturnType<typeof liq>, id: string) => r.pens.filter((x) => x.pen.id === id).reduce((s, x) => s + x.axisPoints, 0);

describe('axe liquidité selon la position', () => {
  it('sortie normale : P / retirable 0,01→0, 0,1→5, 0,5→20, 1→40, 2→50 ; retirable nul → 50', () => {
    for (const [ratio, want] of [[0.01, 0], [0.1, 5], [0.5, 20], [1, 40], [2, 50], [5, 50]] as const) {
      expect(pts(liq(base(), ratio * 1e6), 'liquidity.normal-exit')).toBeCloseTo(want);
    }
    const zero = liq(base({ withdrawableUsd: 0 }), 10_000);
    expect(pts(zero, 'liquidity.normal-exit')).toBe(50);
    expect(zero.alerts.find((a) => a.id === 'liquidity.normal-exit')!.message).toContain('nothing is withdrawable');
  });

  it('sortie en panique : part retirable 50 %→0, 20 %→6, 10 %→12, 2 %→24, 0→30, la même pour tout P', () => {
    for (const [share, want] of [[0.5, 0], [0.2, 6], [0.1, 12], [0.02, 24], [0, 30]] as const) {
      for (const amt of [1_000, 1e7]) expect(pts(liq(base({ withdrawableUsd: share * 1e7 }), amt), 'liquidity.panic-exit')).toBeCloseTo(want);
    }
  });

  it('utilisation inchangée, plus de pénalité de taille ; P > TVL : alerte info sans point', () => {
    const r = liq(base({ tvlUsd: 2e6, withdrawableUsd: 2e6, utilization: { value: 0.95, points: 8, message: 'u' } }), 1e7);
    expect(pts(r, 'liquidity.utilization')).toBe(8);
    expect(r.pens.some((x) => x.pen.id === 'liquidity.size')).toBe(false);
    const a = r.alerts.find((x) => x.id === 'liquidity.above-tvl')!;
    expect(a.severity).toBe('info');
    expect(a.finalPoints).toBe(0);
    expect(a.message).toBe("$10M deposit exceeds the vault's TVL ($2M): it would become most of the vault");
    expect(liq(base(), 1e6).alerts.some((x) => x.id === 'liquidity.above-tvl')).toBe(false);
  });

  it('plus de 100 points (rien de retirable + utilisation 25) : prorata, axe à 0', () => {
    const r = liq(base({ withdrawableUsd: 0, utilization: { value: 1, points: 25, message: 'u' } }), 10_000);
    expect(r.liquidityScore).toBeCloseTo(0);
    expect(r.alerts.reduce((s, a) => s + a.axisPoints, 0)).toBeCloseTo(100, 3);
  });

  it('note brute, plafond et lettre ; la note baisse avec le montant', () => {
    const r = liq(base({ caps: [{ id: 'cap.x', max: 64, message: 'test' }] }), 10_000);
    const W = { c: 0.35, l: 0.25, y: 0.2, k: 0.2 };
    expect(r.rawScore).toBeCloseTo(W.c * 80 + W.l * r.liquidityScore + W.y * 90 + W.k * 70, 3);
    expect(r.score).toBeCloseTo(Math.min(64, r.rawScore), 3);
    const scores = PRESETS.map((p) => liq(base(), p).score);
    for (let i = 1; i < scores.length; i++) expect(scores[i]!).toBeLessThanOrEqual(scores[i - 1]!);
  });

  it('module navigateur : aucun import Node', () => {
    const src = readFileSync(new URL('../../src/scoring/position.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/from ['"](node:|fs|path|url)/);
    for (const dep of ['alerts.ts', 'math.ts']) expect(readFileSync(new URL(`../../src/scoring/${dep}`, import.meta.url), 'utf8')).not.toMatch(/from ['"]node:/);
  });
});

describe('site et score d’accord aux 5 montants (SYNTHÉTIQUE)', () => {
  const col = asset('1:0xusdx', { isStablecoin: true, pharos: pharos({ grade: 'B', pegCurrency: 'USD' }) });
  const m = mkt('1:m', col.key, USDC, { supplyUsd: 10e6, borrowUsd: 9.8e6, reallocatableUsd: 0 });
  const loan = asset(USDC, { isStablecoin: true, pharos: pharos({ grade: 'A+' }) });
  const cases = [
    vault('1:0xa', USDC, [{ market: m.key, label: '', supplyUsd: 5e6, share: 1, via: [] }], { tvlUsd: 5e6, withdrawableUsd: 2e5 }),
    vault('1:0xb', USDC, [{ market: m.key, label: '', supplyUsd: 5e5, share: 1, via: [] }], { tvlUsd: 5e5, withdrawableUsd: 0, warnings: [{ type: 'other', level: 'RED' }] }),
    vault('1:0xc', USDC, [], { idleShare: 1, tvlUsd: 3e7, withdrawableUsd: 3e7 }),
    vault('1:0xd', USDC, [], { idleShare: 1, tvlUsd: null, withdrawableUsd: null }),
  ];
  const snap = snapshot({ assets: [col, loan], markets: [m], vaults: cases });
  const out = scoreSnapshot(snap, [], config);

  it('positions publiées : 1 k$, 10 k$, 100 k$, 1 M$, 10 M$ ; score et lettre du vault = 10 k$', () => {
    for (const vs of out.vaults) {
      expect(vs.positions.map((p) => p.amountUsd)).toEqual(PRESETS);
      const ref = vs.positions[1]!;
      expect([vs.score, vs.grade, vs.rawScore, vs.axes.liquidity!.score]).toEqual([ref.score, ref.grade, ref.rawScore, ref.liquidityScore]);
    }
  });

  it('recalcul « comme le site » identique et invariant pour chaque montant', () => {
    expect(invariantErrors(config, out, snap)).toEqual([]);
    for (const vs of out.vaults) {
      const inputs = positionInputsFrom(config, snap.vaults.find((v) => v.key === vs.key)!, vs);
      for (const p of vs.positions) {
        const site = scorePosition(config, inputs, p.amountUsd);
        expect(site.score).toBeCloseTo(p.score, 3);
        expect(site.grade).toBe(p.grade);
        expect(site.liquidityScore).toBeCloseTo(p.liquidityScore, 3);
      }
    }
  });

  it('un vault de 200 k$ retirables sur 5 M$ : 10 M$ bien plus bas que 1 k$', () => {
    const vs = out.vaults[0]!;
    expect(vs.positions[0]!.liquidityScore - vs.positions[4]!.liquidityScore).toBeGreaterThan(40);
  });
});

describe('note de stabilité : jamais le nom de la source dans un texte affiché', () => {
  const texts: string[] = [];
  const walk = (x: unknown, key = ''): void => {
    if (typeof x === 'string') { if (key !== 'version') texts.push(x); return; }
    if (Array.isArray(x)) { x.forEach((y) => walk(y, key)); return; }
    if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k);
  };
  it('config : libellés, descriptions, listes', () => {
    walk(config);
    expect(texts.length).toBeGreaterThan(100);
    expect(texts.filter((t) => /pharos|dews/i.test(t))).toEqual([]);
  });
  it('alertes (synthétiques, tous les cas de stabilité)', () => {
    const stables = [
      asset('1:0xa', { isStablecoin: true, pharos: null }),
      asset('1:0xb', { isStablecoin: true, pharos: pharos({ grade: 'NR' }) }),
      asset('1:0xc', { isStablecoin: true, pharos: pharos({ grade: 'F', dewsBand: 'DANGER', activeDepeg: { id: 'x', direction: 'below', peakBps: 500, startedAt: '2026-12-10', endedAt: null } }) }),
      asset('1:0xd', { isStablecoin: true, pharos: pharos({ grade: 'D', dewsBand: null }) }),
    ];
    const loan = asset(USDC, { isStablecoin: true, pharos: pharos({ grade: 'C', dewsBand: 'WEIRD' }) });
    const markets = stables.map((s, i) => mkt(`1:m${i}`, s.key, USDC));
    const v = vault('1:0xv', USDC, markets.map((m) => ({ market: m.key, label: '', supplyUsd: 1, share: 0.2, via: [] })), { idleShare: 0.2 });
    const out = scoreSnapshot(snapshot({ assets: [...stables, loan], markets, vaults: [v] }), [], config);
    const msgs = [...out.vaults[0]!.alerts.map((a) => a.message), ...out.vaults[0]!.caps.map((c) => c.message)];
    expect(msgs.some((m) => m.includes('stability grade F'))).toBe(true);
    expect(msgs.some((m) => m.includes('external source'))).toBe(true);
    expect(msgs.filter((m) => /pharos|dews/i.test(m))).toEqual([]);
  });
});
