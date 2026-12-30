// Faits sur un curateur (snapshot SYNTHÉTIQUE) : prorata, sans double compte V2 -> V1, données manquantes signalées.
import { expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { scoreSnapshot } from '../../src/scoring/index.js';
import type { Incident } from '../../src/types.js';
import { asset, curator, mkt, snapshot, vault } from './synthetic.js';

const assets = [asset('1:0xl'), asset('1:0xc')];
const alloc = (supplyUsd: number, via: string[] = []) => ({ market: '1:m', label: '', supplyUsd, share: 1, via });
const inc: Incident = { id: 'i1', date: '2026-01-01', title: '', summary: '', assets: [], sources: [], curators: [{ id: 'cur-a', name: 'A', impact: 'loss', role: '', sources: [] }] };

it('bad debt au prorata des dépôts, un V2 qui passe par un V1 du même curateur compte une fois', () => {
  const m = mkt('1:m', '1:0xc', '1:0xl', { supplyUsd: 10e6, unrealizedBadDebtUsd: 1e6, realizedBadDebtUsd: 2e6 });
  const vaults = [vault('1:0xv1', '1:0xl', [alloc(5e6)]), vault('1:0xv2', '1:0xl', [alloc(5e6, ['1:0xv1'])])];
  const out = scoreSnapshot(snapshot({ assets, markets: [m], vaults, curators: [curator('cur-a', { vaults: vaults.map((v) => v.key) })] }), [inc], [], [], config);
  expect(out.curators).toEqual([{ id: 'cur-a', incidents: ['i1'], unrealizedBadDebtUsd: 5e5, realizedBadDebtUsd: 1e6, partial: false }]);
});
it('donnée manquante ou curateur hors données : partial', () => {
  const m = mkt('1:m', '1:0xc', '1:0xl', { unrealizedBadDebtUsd: null });
  const vaults = [vault('1:0xv1', '1:0xl', [alloc(5e6)]), vault('1:0xv2', '1:0xl', [], { curatorId: 'ghost' })];
  const out = scoreSnapshot(snapshot({ assets, markets: [m], vaults, curators: [curator('cur-a', { vaults: ['1:0xv1'] })] }), [], [], [], config);
  expect(out.curators.map((c) => [c.id, c.partial])).toEqual([['cur-a', true], ['ghost', true]]);
});
