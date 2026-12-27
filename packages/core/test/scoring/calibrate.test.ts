// Rapport de calibration sur un snapshot SYNTHÉTIQUE : vérifie la structure, pas les chiffres.
import { describe, expect, it } from 'vitest';
import { calibrate } from '../../src/cli/calibrate.js';
import { config } from '../../src/config.js';
import { scoreSnapshot } from '../../src/scoring/index.js';
import { asset, mkt, pharos, snapshot, vault } from './synthetic.js';

describe('calibrate', () => {
  it('produit toutes les sections', () => {
    const usdc = '1:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
    const l = asset(usdc, { isStablecoin: true, pharos: pharos({ grade: 'A+' }) });
    const c = asset('1:0xcol');
    const m = mkt('1:m', c.key, usdc);
    const vaults = [1, 2, 3].map((i) => vault(`1:0xv${i}`, usdc, [{ market: m.key, label: '', supplyUsd: 1e6, share: 1, via: [] }], { tvlUsd: i * 1e7 }));
    const snap = snapshot({ assets: [l, c], markets: [m], vaults });
    snap.uncoveredStablecoins = [{ key: '1:0xu', symbol: 'USDU', exposureUsd: 1e6 }];
    const out = scoreSnapshot(snap, [], config);
    // « Avant » synthétique : même sortie avec un plafond fictif retiré et une lettre plus basse.
    const before = structuredClone(out);
    before.vaults[0]!.grade = 'C'; before.vaults[0]!.score = 55;
    const md = calibrate(snap, out, (cfg) => scoreSnapshot(snap, [], cfg), before);
    for (const h of ['## Distribution des notes', '## Les 15 plus gros vaults USDC', '## Sensibilité aux poids des axes', '## Plafonds', '## Fréquence des règles', '## Stablecoins non couverts par Pharos', '## Collatéraux non stables : volume et dépôt / volume (R8)', '## Collatéraux stables : note de stabilité', '## Avant / après', '## Plafonds R9 : collatéral non noté et retraits suspendus', 'Scores de liquidité coupés', 'Vaults qui montent de deux lettres ou plus']) expect(md).toContain(h);
    expect(md).toContain('USDU');
    expect(md).toContain('vérifié pour tous les vaults');
    expect(md.toLowerCase()).not.toContain('credora');
  });
});
