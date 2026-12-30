// Rapport de calibration sur un snapshot SYNTHÉTIQUE : vérifie la structure, pas les chiffres.
import { expect, it } from 'vitest';
import { calibrate } from '../../src/cli/calibrate.js';
import { config } from '../../src/config.js';
import { scoreSnapshot } from '../../src/scoring/index.js';
import { asset, mkt, pharos, snapshot, vault } from './synthetic.js';

it('calibrate : toutes les sections, raisons, effet des poids', () => {
  const l = asset('1:0xusdc', { symbol: 'USDC', isStablecoin: true, pharos: pharos({ grade: 'A+' }) });
  const c = asset('1:0xcol', { symbol: 'C|OL', volume: null });
  const d = asset('1:0xbad', { symbol: 'BAD', isStablecoin: true, pharos: pharos({ grade: 'D' }) });
  const ms = [mkt('1:m', c.key, l.key), mkt('1:n', d.key, l.key)];
  const vaults = ms.map((m, i) => vault(`1:0xv${i}`, l.key, [{ market: m.key, label: '', supplyUsd: 1e6, share: 1, via: [] }], { tvlUsd: 1e7, withdrawableUsd: 0 }));
  const snap = snapshot({ assets: [l, c, d], markets: ms, vaults });
  const md = calibrate(snap, scoreSnapshot(snap, [], [], [], config), (cfg) => scoreSnapshot(snap, [], [], [], cfg));
  for (const h of ['## Distribution des lettres', '## Qualité des marchés', '## Les 15 plus gros vaults', '## Ce qui met de l’argent en low', '## Ce qui met de l’argent en ungraded', '## Retraits bloqués']) expect(md).toContain(h);
  expect(md).toContain('| E | 1 | 50% | $10M | 50% |');
  expect(md).toContain('| Ungraded | 1 | 50% | $10M | 50% |');
  expect(md).toContain('oracle » : 1 vault(s)');
  expect(md).toContain('curateur faible (score de 60 ou moins) : 0 vault(s)');
  expect(md).toContain('60/25/15');
  expect(md).toContain('| C\\|OL/USDC | $10M | 1 | Trading volume data is unavailable. Market liquidity cannot be assessed. |');
  expect(md).toContain('2 vault(s) dont moins');
});
