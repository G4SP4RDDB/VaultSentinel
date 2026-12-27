// Contrôles de l'invariant d'explicabilité, pour le CLI et les tests (pur, sans import Node).
import type { Config } from '../config.js';
import type { ScoreOutput, Snapshot } from '../types.js';
import { positionInputsFrom, scorePosition } from './position.js';

const TOL = 0.01;

/**
 * Pour chaque vault : 100 − Σ finalPoints = score (position de référence), puis, pour chaque montant publié,
 * recalcul « comme le site » (positionInputsFrom + scorePosition) : même note que celle publiée, et
 * 100 − Σ (alertes hors liquidité et plafonds) − Σ alertes de la position = note de la position.
 */
export function invariantErrors(cfg: Config, out: ScoreOutput, snap: Snapshot): string[] {
  const errs: string[] = [];
  const byKey = new Map(snap.vaults.map((v) => [v.key, v]));
  for (const vs of out.vaults) {
    const total = vs.alerts.reduce((a, b) => a + b.finalPoints, 0);
    if (!(Math.abs(100 - total - vs.score) <= TOL)) errs.push(`${vs.key} : 100 − ${total.toFixed(4)} ≠ ${vs.score}`);
    if (!cfg.useLiquidityScores) {
      // R6 : pas d'axe liquidité, pas de positions, aucune alerte de liquidité.
      if (vs.positions.length !== 0) errs.push(`${vs.key} : positions publiées alors que les scores de liquidité sont coupés`);
      if (vs.axes.liquidity !== null) errs.push(`${vs.key} : axe liquidité présent alors qu'il est coupé`);
      if (vs.alerts.some((a) => a.axis === 'liquidity')) errs.push(`${vs.key} : alerte de liquidité alors qu'elle est coupée`);
      continue;
    }
    const v = byKey.get(vs.key);
    if (!v) { errs.push(`${vs.key} : vault absent du snapshot`); continue; }
    const inputs = positionInputsFrom(cfg, v, vs);
    const capIds = new Set(vs.caps.map((c) => c.id));
    const rest = vs.alerts.filter((a) => a.axis !== 'liquidity' && !(a.axis === 'cap' && capIds.has(a.id))).reduce((s, a) => s + a.finalPoints, 0);
    if (vs.positions.length !== cfg.liquidity.presetsUsd.values.length) errs.push(`${vs.key} : ${vs.positions.length} positions publiées`);
    for (const p of vs.positions) {
      const site = scorePosition(cfg, inputs, p.amountUsd);
      if (!(Math.abs(site.score - p.score) <= TOL) || site.grade !== p.grade) errs.push(`${vs.key} @ ${p.amountUsd} $ : site ${site.score} (${site.grade}) ≠ score ${p.score} (${p.grade})`);
      const pos = site.alerts.reduce((s, a) => s + a.finalPoints, 0);
      if (!(Math.abs(100 - rest - pos - p.score) <= TOL)) errs.push(`${vs.key} @ ${p.amountUsd} $ : 100 − ${(rest + pos).toFixed(4)} ≠ ${p.score}`);
    }
    const ref = vs.positions.find((p) => p.amountUsd === cfg.liquidity.referenceUsd.value);
    if (!ref || ref.score !== vs.score || ref.grade !== vs.grade) errs.push(`${vs.key} : note du vault ≠ position de référence`);
  }
  return errs;
}
