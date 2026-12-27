import type { VaultData } from '../types.js';
import { unavailable, type Pen } from './alerts.js';
import type { Element } from './collateral.js';
import { market, marketName, type Ctx } from './context.js';
import { interpolate, pct } from './math.js';
import type { PositionInputs } from './position.js';

const AX = 'liquidity' as const;

/**
 * Parties de l'axe liquidité indépendantes du montant déposé : utilisation pondérée (pénalité brute)
 * et alertes de données indisponibles. Sortie normale et sortie en panique : voir position.ts.
 */
export function liquidityBase(ctx: Ctx, v: VaultData, elements: Element[]): Pick<PositionInputs, 'utilization' | 'liquidityInfo'> {
  const L = ctx.cfg.liquidity;
  const pens: Pen[] = [];
  let utilization: PositionInputs['utilization'] = null;

  // Utilisation pondérée, public allocator compris
  const mkts = elements.filter((e) => e.market !== null && e.eval !== null);
  if (mkts.length > 0) {
    let wsum = 0;
    let usum = 0;
    let missingShare = 0;
    let noRealloc = 0;
    for (const e of mkts) {
      const m = market(ctx, e.market)!;
      if (m.borrowUsd === null || m.supplyUsd === null) { missingShare += e.w; continue; }
      if (m.reallocatableUsd === null) noRealloc += e.w;
      const denom = m.supplyUsd + (m.reallocatableUsd ?? 0);
      const u = denom > 0 ? m.borrowUsd / denom : 0;
      wsum += e.w; usum += e.w * u;
    }
    if (wsum > 0) {
      const u = usum / wsum;
      const p = interpolate(L.utilization, u);
      const note = noRealloc > 0 ? ` (public allocator capacity unavailable for ${pct(noRealloc / wsum)} of markets, counted as zero)` : '';
      if (p > 0) {
        const worst = mkts.map((e) => ({ e, m: market(ctx, e.market)! })).filter((x) => x.m.utilization !== null).sort((a, b) => b.m.utilization! - a.m.utilization!)[0];
        utilization = { value: u, points: p, message: `average market utilization of ${pct(u)} including the public allocator${worst ? `, ${pct(worst.m.utilization!)} on ${marketName(ctx, worst.m)}` : ''}${note}` };
      } else if (noRealloc > 0) {
        pens.push(unavailable(`${AX}.reallocatable`, AX, `public allocator capacity for ${pct(noRealloc / wsum)} of markets`));
      }
    }
    if (missingShare > 0) pens.push(unavailable(`${AX}.utilization-missing`, AX, `utilization of markets making up ${pct(missingShare)} of the vault`));
  }

  return { utilization, liquidityInfo: pens };
}
