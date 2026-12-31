// Lettre d'un marché, pour ses prêteurs : la pire de quatre composantes. Fonctions pures, sans import Node, relues par l'invariant.
import type { Config } from '../config.js';
import type { ExitQuote, Letter, MarketComponents, MarketExit, MarketRating, Quality } from '../types.js';
import { round, sum } from './math.js';
import { worstLetter } from './quality.js';

/** Bonus de liquidation Morpho. */
export function liquidationBonus(cfg: Config, lltv: number): number {
  const { lifMax, lifCursor } = cfg.crashLoss;
  return Math.min(lifMax.value, 1 / (lifCursor.value * lltv + (1 - lifCursor.value)));
}

/** Fenêtre de baisse d'une sortie : la fenêtre normale plus le délai, arrondie au jour supérieur (prix quotidiens). */
export const exitDays = (cfg: Config, delayDays: number): number => Math.ceil(cfg.market.fallDays.value + delayDays);

/** Taille d'une vente après la baisse `fall` : dette liquidable (au moins une part minimale de la dette), étalée en plusieurs fois. */
export function saleSize(cfg: Config, m: { lltv: number; borrowUsd: number | null; ltvHistogram: { ltv: number; debtShare: number }[] }, fall: number): number | null {
  if (m.borrowUsd === null) return null;
  if (m.borrowUsd === 0) return 0;
  const total = sum(m.ltvHistogram.map((b) => b.debtShare));
  if (!(total > 0)) return null;
  const liquidatable = (m.borrowUsd * sum(m.ltvHistogram.filter((b) => b.ltv >= m.lltv * (1 - fall)).map((b) => b.debtShare))) / total;
  return Math.max(liquidatable, cfg.market.minSaleShare.value * m.borrowUsd) / cfg.market.saleParts.value;
}

/**
 * Coût d'une vente, en fraction : interpolation entre les cotations, depuis (0, 0). Au-delà de la plus grande taille cotée :
 * 1 (vente impossible) si une taille supérieure n'a aucune route, sinon le dernier coût connu. null : aucune cotation.
 */
export function saleCost(quotes: ExitQuote[], size: number): number | null {
  if (size === 0) return 0;
  const known = quotes.filter((q) => q.slippage !== null).map((q) => ({ size: q.sizeUsd, cost: Math.max(0, q.slippage!) })).sort((a, b) => a.size - b.size);
  const last = known[known.length - 1];
  if (!last) return null;
  if (size > last.size) return quotes.some((q) => q.status === 'no_route' && q.sizeUsd > last.size) ? 1 : last.cost;
  let a = { size: 0, cost: 0 };
  for (const b of known) {
    if (size <= b.size) return a.cost + ((b.cost - a.cost) * (size - a.size)) / (b.size - a.size);
    a = b;
  }
  return last.cost;
}

/** Part d'un prêt situé à la LLTV que le prêteur récupère après la baisse `fall`. Peut dépasser 1 : la marge restante. */
export function recoveryOf(cfg: Config, lltv: number, fall: number, cost: number): number {
  return round(((1 - fall) / lltv) * Math.min(1 / liquidationBonus(cfg, lltv), 1 - cost), cfg.shares.decimals.value);
}

export function recoveryLetter(cfg: Config, recovery: number): Letter {
  for (const l of ['A', 'B', 'C', 'D'] as const) if (recovery >= cfg.market.recovery[l].value) return l;
  return 'E';
}

/** Lettre de la part récupérée par une sortie ; une sortie réservée à des détenteurs agréés est plafonnée. */
export function exitLetter(cfg: Config, recovery: number, access: MarketExit['access']): Letter {
  const l = recoveryLetter(cfg, recovery);
  return access === 'restricted' ? worstLetter(l, cfg.market.exits.restrictedLetter.value) : l;
}

/** Lettre d'une vérification high, middle ou low ; null si elle manque. */
export function checkLetter(cfg: Config, q: Quality): Letter | null {
  return q === 'ungraded' ? null : cfg.market.checks[q].value;
}

/** Risque de bad debt : lettre de la part récupérée, abaissée par la perte sur les positions actuelles et la bad debt existante. */
export function badDebtLetter(cfg: Config, recovery: number | null, crashLoss: Quality, access: MarketExit['access'] = 'open'): Letter | null {
  const limit = checkLetter(cfg, crashLoss);
  if (crashLoss === 'low') return limit; // perte mesurée : suffit, même sans part récupérée
  return recovery === null || limit === null ? null : worstLetter(exitLetter(cfg, recovery, access), limit);
}

/** Collatéral : une liquidité faible pèse moins qu'un défaut ou qu'une mauvaise note, car le coût de vente compte déjà ailleurs. */
export function collateralLetter(cfg: Config, q: Quality, measure: MarketComponents['collateral']['measure']): Letter | null {
  return measure === 'depth' && q !== 'ungraded' ? cfg.market.depth[q].value : checkLetter(cfg, q);
}

/** La pire des quatre. Un E mesuré suffit ; sinon une composante manquante donne Ungraded. */
export function marketLetter(c: MarketComponents): Letter | null {
  const ls = [c.badDebt.letter, c.collateral.letter, c.oracle.letter, c.loan.letter];
  if (ls.includes('E')) return 'E';
  return ls.includes(null) ? null : worstLetter(...(ls as Letter[]));
}

/** Lettres recalculées depuis les mesures et vérifications publiées ; renvoie les écarts. */
export function marketLetterErrors(cfg: Config, m: MarketRating): string[] {
  const { badDebt: b, collateral, oracle, loan } = m.components;
  const errs: string[] = [];
  const same = (name: string, got: unknown, want: unknown) => { if (got !== want) errs.push(`${name} ${got} ≠ ${want}`); };
  const e = b.exit;
  const local = b.fall1d === null || b.saleCost === null ? null : recoveryOf(cfg, b.lltv, b.fall1d, b.saleCost);
  same('part récupérée', b.recovery, e === null ? local : recoveryOf(cfg, b.lltv, e.fall, e.cost));
  // Historique d'un autre actif : la vérification 2 est refaite seulement si elle manquait.
  const crash = b.history?.crash ?? m.checks.crashLoss.quality;
  if (m.checks.crashLoss.quality !== 'ungraded') same('perte en cas de krach', crash, m.checks.crashLoss.quality);
  if (b.history && (b.fall1d === null || b.history.symbols.length === 0)) errs.push('historique d’un autre actif sans mesure');
  same('risque de bad debt', b.letter, badDebtLetter(cfg, b.recovery, crash, e?.access));
  if (e?.conversion) {
    if (e.kind !== 'redemption' || e.access !== 'open' || e.delayDays >= cfg.market.exits.convertBelowDays.value) errs.push(`conversion ${e.id} hors des conditions`);
    same('coût de la conversion', e.cost, e.conversion.fee + Math.max(...e.conversion.sales.map((x) => x.cost)));
  }
  if (e?.kind === 'local') {
    same('vente locale, baisse', e.fall, b.fall1d);
    same('vente locale, coût', e.cost, b.saleCost);
  } else if (e) {
    if (e.id === null) errs.push('sortie sans entrée du registre');
    if (e.delayDays > cfg.market.exits.maxDelayDays.value) errs.push(`délai de sortie ${e.delayDays} au-delà du maximum`);
    if (b.fall1d === null || e.fall < b.fall1d) errs.push(`baisse ${e.fall} sur la fenêtre de sortie < ${b.fall1d} sur la fenêtre normale`);
    // Une sortie du registre n'est retenue que si elle fait mieux que la vente locale.
    const [mine, theirs] = [exitLetter(cfg, b.recovery ?? 0, e.access), local === null ? null : recoveryLetter(cfg, local)];
    if (theirs !== null && (theirs < mine || (theirs === mine && local! >= b.recovery!))) errs.push(`sortie ${e.id} moins bonne que la vente locale`);
  }
  if (e) same('fenêtre de baisse', e.fallDays, exitDays(cfg, e.delayDays));
  const v = collateral.conversion;
  const own = collateralLetter(cfg, m.checks.asset.quality, v?.ownMeasure ?? collateral.measure);
  if (!v) same('collatéral', collateral.letter, own);
  else {
    same('collatéral, lettre propre', v.ownLetter, own);
    if (v.ownMeasure === 'registry' || (v.ownMeasure === 'stability' && own !== null)) errs.push('collatéral : lettre propre remplacée à tort');
    for (const x of v.into) same(`collatéral, ${x.symbol}`, x.letter, collateralLetter(cfg, x.quality, x.measure));
    same('collatéral converti', collateral.letter, v.into.length > 0 ? worstLetter(...v.into.map((x) => x.letter)) : null);
    if (own !== null && collateral.letter !== null && collateral.letter >= own) errs.push('collatéral converti pas meilleur');
  }
  same('oracle', oracle.letter, checkLetter(cfg, m.checks.oracle.quality));
  same('actif prêté', loan.letter, checkLetter(cfg, m.currency.quality));
  same('lettre', m.letter, marketLetter(m.components));
  return errs;
}
