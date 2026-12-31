// Sorties possibles du collatéral lors d'une liquidation : vente locale, pont vers une autre chaîne, rachat par l'émetteur.
// Les deux dernières exigent une entrée de data/exits.json. La meilleure est retenue. Pur, sans import Node.
import type { ExitEntry, Key, MarketData, MarketExit } from '../types.js';
import { asset, assetKey, samePeg, type Ctx } from './context.js';
import { worstFall } from './history.js';
import { exitDays, exitLetter, recoveryOf, saleCost } from './market-letter.js';

/** Même actif : même contrat, ou contrats réunis par une entrée de pont. Jamais le symbole. */
function sameAsset(ctx: Ctx, a: Key, b: Key): boolean {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x === y || (ctx.exits.get(x) ?? []).some((e) => e.kind === 'bridge' && e.assets.some((z) => assetKey(z) === y));
}

/** Vente la moins chère d'un de ces actifs, contre un actif de même devise que le prêt ; null : aucune cotation de cette taille. */
export function cheapestSale(ctx: Ctx, m: MarketData, sold: Set<Key>, size: number): { chainId: number; cost: number } | null {
  let best: { chainId: number; cost: number } | null = null;
  for (const o of Object.values(ctx.snap.markets)) {
    if (o.collateral === null || !sold.has(o.collateral.toLowerCase())) continue;
    if (!sameAsset(ctx, o.loan, m.loan) && !samePeg(ctx, asset(ctx, o.loan), asset(ctx, m.loan))) continue;
    // Il faut une cotation de cette taille ou plus : un petit marché coté pour quelques dollars ne dit rien d'une vente de plusieurs millions.
    const cost = o.exitQuotes.some((q) => q.slippage !== null && q.sizeUsd >= size) ? saleCost(o.exitQuotes, size) : null;
    if (cost !== null && (best === null || cost < best.cost)) best = { chainId: o.chainId, cost };
  }
  return best;
}

/** Une entrée du registre appliquée à ce marché ; null si elle n'est pas utilisable. */
function registryExit(ctx: Ctx, m: MarketData, series: { day: number; r: number }[], e: ExitEntry, size: number | null): MarketExit | null {
  const X = ctx.cfg.market;
  if (e.into) return null; // conversion.ts
  if (e.delayDays === null || e.feeShare === null || e.delayDays > X.exits.maxDelayDays.value) return null;
  if (e.kind === 'redemption' && ctx.suspended.has(m.collateral!.toLowerCase())) return null;
  if (e.dailyLimitUsd !== null && (size === null || size * X.saleParts.value > e.dailyLimitUsd * (X.fallDays.value + e.delayDays))) return null;
  const fallDays = exitDays(ctx.cfg, e.delayDays);
  const fall = worstFall(ctx, series, fallDays);
  if (fall === null) return null;
  const sale = e.kind === 'redemption' ? { chainId: null, cost: 0 } : size === null ? null : cheapestSale(ctx, m, new Set(e.assets.filter((a) => a.chainId !== m.chainId).map(assetKey)), size);
  if (sale === null) return null;
  const cost = e.feeShare + sale.cost;
  if (cost >= 1) return null; // rien à récupérer par cette voie
  return { kind: e.kind, id: e.id, chainId: sale.chainId, access: e.access, delayDays: e.delayDays, fallDays, fall, cost, conversion: null };
}

export function localExit(ctx: Ctx, m: MarketData, fall: number, cost: number | null): MarketExit | null {
  return cost === null ? null : { kind: 'local', id: null, chainId: m.chainId, access: 'open', delayDays: 0, fallDays: exitDays(ctx.cfg, 0), fall, cost, conversion: null };
}

export function registryExits(ctx: Ctx, m: MarketData, series: { day: number; r: number }[], size: number | null): (MarketExit | null)[] {
  return (ctx.exits.get(m.collateral?.toLowerCase() ?? '') ?? []).map((e) => registryExit(ctx, m, series, e, size));
}

/** Meilleure sortie : la lettre d'abord, puis la part récupérée ; à égalité, la première de la liste. */
export function bestExit(ctx: Ctx, m: MarketData, exits: MarketExit[]): { exit: MarketExit; recovery: number } | null {
  let best: { exit: MarketExit; recovery: number; letter: string } | null = null;
  for (const exit of exits) {
    const recovery = recoveryOf(ctx.cfg, m.lltv, exit.fall, exit.cost);
    const letter = exitLetter(ctx.cfg, recovery, exit.access);
    if (best === null || letter < best.letter || (letter === best.letter && recovery > best.recovery)) best = { exit, recovery, letter };
  }
  return best && { exit: best.exit, recovery: best.recovery };
}
