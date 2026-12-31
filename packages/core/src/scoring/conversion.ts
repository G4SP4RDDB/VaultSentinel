// Conversion : un collatéral que chacun peut échanger en moins d'un jour contre un autre actif est jugé comme cet actif.
// N'agit que sur les composantes de la lettre du marché, jamais sur les vérifications lues par les vaults. Pur, sans import Node.
import type { AssetData, Check, ExitEntry, ExitInto, HandQuote, Letter, MarketData, MarketExit, Measure } from '../types.js';
import { depthCheck, depthMissing, depthOf, registryCheck, stableCheck } from './asset.js';
import { asset, samePeg, type Ctx } from './context.js';
import { cheapestSale } from './exits.js';
import { cleanHistory, ratioSeries, worstFall } from './history.js';
import { collateralLetter, exitDays, saleCost, saleSize } from './market-letter.js';

export interface Conversion {
  entry: ExitEntry;
  /** Pire baisse sur `days` jours : historique du collatéral, ou celui des actifs obtenus s'il est trop court. */
  fall: (days: number) => number | null;
  fall1d: number | null;
  saleSizeUsd: number;
  otherHistory: boolean;
  /** Actifs de la conversion présents dans le snapshot. */
  assets: AssetData[];
}

/** Entrées du registre qui convertissent ce collatéral, pour le montant à sortir de ce marché. */
export function conversions(ctx: Ctx, m: MarketData): Conversion[] {
  const { cfg } = ctx;
  const X = cfg.market;
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  if (!c || !l || ctx.suspended.has(c.key.toLowerCase())) return [];
  const series = ratioSeries(ctx, c, l);
  const own = (days: number) => worstFall(ctx, series, days);
  // Trop court ou absent, mais pas douteux : un historique long et incohérent n'est jamais remplacé.
  const short = own(X.fallDays.value) === null && cleanHistory(ctx, c).insufficient === null && cleanHistory(ctx, c).points.length < cfg.crashLoss.minPoints.value;
  const out: Conversion[] = [];
  for (const entry of ctx.exits.get(c.key.toLowerCase()) ?? []) {
    if (entry.kind !== 'redemption' || !entry.into || entry.access !== 'open' || entry.feeShare === null) continue;
    if (entry.delayDays === null || entry.delayDays >= X.exits.convertBelowDays.value) continue;
    const found = entry.into.map((x) => ('asset' in x ? asset(ctx, x.asset) : null));
    const assets = found.filter((a) => a !== null);
    const others = short && assets.length === found.length ? assets.map((a) => ratioSeries(ctx, a, l)) : null;
    const fall = (days: number): number | null => {
      if (!others) return own(days);
      const falls = others.map((s) => worstFall(ctx, s, days));
      return falls.some((f) => f === null) ? null : Math.max(...(falls as number[]));
    };
    const fall1d = fall(X.fallDays.value);
    const size = m.borrowUsd === 0 ? 0 : fall1d === null ? null : saleSize(cfg, m, fall1d);
    if (size === null) continue; // montant inconnu : la capacité n'est pas prouvée
    if (entry.dailyLimitUsd !== null && size * X.saleParts.value > entry.dailyLimitUsd) continue;
    out.push({ entry, fall, fall1d, saleSizeUsd: size, otherHistory: others !== null, assets });
  }
  return out;
}

const fromHand = (qs: HandQuote[]) => qs.map((q) => ({ sizeUsd: q.sizeUsd, slippage: q.cost, status: 'ok' as const }));

/** Coût de vente d'un actif obtenu contre la monnaie du prêt ; null : aucune cotation de cette taille. */
function saleOf(ctx: Ctx, m: MarketData, x: ExitInto, size: number): number | null {
  const loan = asset(ctx, m.loan);
  const quotes = 'asset' in x ? x.quotes : x.external.quotes;
  if ('asset' in x) {
    if (x.asset === m.loan.toLowerCase()) return 0;
    if (!quotes && samePeg(ctx, asset(ctx, x.asset), loan)) return 0; // stablecoin final de la route
    const sale = cheapestSale(ctx, m, new Set([x.asset]), size);
    if (sale) return sale.cost;
  }
  // Cotations relevées à la main : en dollars, donc pour un prêt en dollars seulement.
  if (!quotes || !ctx.cfg.market.exits.handQuotePegs.values.includes(loan?.pharos?.pegCurrency?.toUpperCase() ?? '')) return null;
  return quotes.some((q) => q.sizeUsd >= size) ? saleCost(fromHand(quotes), size) : null;
}

/** Sortie par conversion : frais, puis vente de l'actif obtenu le plus coûteux à vendre ; null si elle n'est pas mesurable. */
export function conversionExit(ctx: Ctx, m: MarketData, v: Conversion): MarketExit | null {
  const e = v.entry;
  const fallDays = exitDays(ctx.cfg, e.delayDays!);
  const fall = v.fall(fallDays);
  if (fall === null) return null;
  const sales: { symbol: string; cost: number }[] = [];
  for (const x of e.into!) {
    if (x.held) continue;
    const cost = saleOf(ctx, m, x, v.saleSizeUsd);
    if (cost === null) return null;
    sales.push({ symbol: 'asset' in x ? asset(ctx, x.asset)?.symbol ?? x.asset : x.external.symbol, cost });
  }
  const cost = e.feeShare! + Math.max(...sales.map((s) => s.cost));
  if (cost >= 1) return null;
  return { kind: 'redemption', id: e.id, chainId: null, access: e.access, delayDays: e.delayDays!, fallDays, fall, cost, conversion: { fee: e.feeShare!, sales } };
}

interface Rated { symbol: string; key: string | null; held: boolean; quality: Check['quality']; value: number | null; reason: string; measure: Measure; letter: Letter | null }

/** Lettre d'un actif obtenu ou détenu en route. Profondeur : ses dépôts et ceux du collatéral converti se vendent sur le même marché. */
export function rateInto(ctx: Ctx, m: MarketData, x: ExitInto): Rated {
  const done = (symbol: string, key: string | null, ck: Check, measure: Measure): Rated =>
    ({ symbol, key, held: x.held === true, quality: ck.quality, value: ck.value, reason: ck.reason, measure, letter: collateralLetter(ctx.cfg, ck.quality, measure) });
  const none = (reason: string): Check => ({ quality: 'ungraded', reason, value: null });
  const extra = asset(ctx, m.collateral)?.collateralTotalUsd ?? null;
  const NO_DEPOSITS = 'The total amount deposited as collateral is unavailable.';
  if ('external' in x) {
    const { symbol, volume24hUsd } = x.external;
    return done(symbol, null, extra === null ? none(NO_DEPOSITS) : depthOf(ctx, volume24hUsd, extra / volume24hUsd), 'depth');
  }
  const a = asset(ctx, x.asset);
  if (!a) return done(x.asset, x.asset, none('This asset is missing from the data.'), 'depth');
  const reg = registryCheck(ctx, a);
  if (reg) return done(a.symbol, a.key, reg, 'registry');
  if (a.isStablecoin) return done(a.symbol, a.key, stableCheck(ctx, a), 'stability');
  return done(a.symbol, a.key, extra === null && depthMissing(a) === null ? none(NO_DEPOSITS) : depthCheck(ctx, a, extra ?? 0), 'depth');
}
