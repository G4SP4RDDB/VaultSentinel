// Vérification 1 : qualité d'un actif, en collatéral ou prêté.
// Le nom de la source des notes de stabilité n'apparaît dans aucune raison.
import type { AssetData, Check, MarketComponents, MarketData, Quality } from '../types.js';
import { activeDownDepeg, asset, normGrade, type Ctx } from './context.js';
import { dateEn, pct } from './math.js';
import { isPendlePT } from './pt.js';
import { marketDepth } from './quality.js';

export const check = (quality: Quality, reason: string, value: number | null = null): Check => ({ quality, reason, value });
export const missing = (reason: string): Check => ({ quality: 'ungraded', reason, value: null });

// Une donnée manquante n'est jamais présentée comme un risque : l'évaluation est impossible, et la phrase dit pourquoi.
const NO_GRADE = 'No stability grade is available for this stablecoin. Its quality cannot be assessed.';
const NO_LIQUIDITY = 'Market liquidity cannot be assessed.';
export const NO_LOSS = 'The potential loss cannot be assessed.';
export const NO_BAD_DEBT = `Existing bad debt could not be measured. ${NO_LOSS}`;

// ---------- 1. Actif ----------

/** Défaut ou suspension des rachats : bas pour tout actif, stable ou non ; null sinon. */
export function registryCheck(ctx: Ctx, a: AssetData): Check | null {
  const k = a.key.toLowerCase();
  if (ctx.defaulted.has(k)) return check('low', 'The incident registry records a default on this asset.');
  const s = ctx.suspended.get(k);
  if (s) return check('low', 'Redemption of this asset is reported as suspended. Conversion into cash may be delayed.');
  return null;
}

export function stableCheck(ctx: Ctx, a: AssetData): Check {
  const S = ctx.cfg.asset.stable;
  const dep = activeDownDepeg(ctx, a);
  if (dep) return check('low', `This stablecoin is trading below its peg, with a maximum deviation of ${pct(Math.abs(dep.peakBps) / 10_000)}.`, a.pharos?.score ?? null);
  if (!a.pharos) return missing(NO_GRADE);
  const g = normGrade(a.pharos.grade);
  const q: Quality | null = g === null ? null : S.highGrades.values.includes(g) ? 'high' : S.middleGrades.values.includes(g) ? 'middle' : S.lowGrades.values.includes(g) ? 'low' : null;
  if (q === null) return missing(NO_GRADE);
  return check(q, `The external stability grade of this stablecoin is ${g}.`, a.pharos.score);
}

/** Raison pour laquelle la profondeur d'un actif non stable ne peut pas être mesurée ; null si elle peut l'être. */
export function depthMissing(a: AssetData): string | null {
  const v = a.volume;
  if (isPendlePT(a)) return 'This asset is a Pendle principal token. No assessment method is available yet for this type of asset.';
  if (v?.status === 'none') return `No trading volume was found for this asset. ${NO_LIQUIDITY}`;
  if (v?.status === 'stale') return `Trading volume data is outdated${v.asOf ? ` (${dateEn(Date.parse(v.asOf) / 1000)})` : ''}. ${NO_LIQUIDITY}`;
  if (!v || v.status === 'unavailable' || v.usd24h === null) return `Trading volume data is unavailable. ${NO_LIQUIDITY}`;
  if (a.collateralTotalUsd === null) return `The total amount deposited as collateral is unavailable. ${NO_LIQUIDITY}`;
  if (v.usd24h <= 0) return `The reported trading volume is zero. ${NO_LIQUIDITY}`;
  return null;
}

/** `extraUsd` : dépôts d'un autre actif convertible en celui-ci, vendus sur le même marché. */
export function depthCheck(ctx: Ctx, a: AssetData, extraUsd = 0): Check {
  const why = depthMissing(a);
  if (why !== null) return missing(why);
  const vol = a.volume!.usd24h!;
  const days = (a.collateralTotalUsd! + extraUsd) / vol;
  return depthOf(ctx, vol, days);
}

export function depthOf(ctx: Ctx, vol: number, days: number): Check {
  const D = ctx.cfg.asset.depth;
  const { depth } = marketDepth(ctx.cfg, vol, days);
  const q: Quality = depth >= D.highMin.value ? 'high' : depth >= D.middleMin.value ? 'middle' : 'low';
  // Texte prudent : le volume est un indice de la liquidité, pas une mesure de ce qui serait vendable en crise.
  const reason = {
    high: 'Market liquidity appears sufficient to support liquidations under normal conditions.',
    middle: 'Market liquidity is limited. Large liquidations may be delayed or executed at a discount.',
    low: 'Market liquidity is very low. Liquidations may not cover the debt, exposing lenders to losses.',
  }[q];
  return check(q, reason, depth);
}

/** Vérification 1 : l'actif en collatéral de ce marché, et ce qui l'a décidée. */
export function assetCheck(ctx: Ctx, m: MarketData): { check: Check; measure: MarketComponents['collateral']['measure'] } {
  const a = asset(ctx, m.collateral);
  if (!a) return { check: missing('The collateral asset is missing from the data. Its quality cannot be assessed.'), measure: 'depth' };
  const reg = registryCheck(ctx, a);
  if (reg) return { check: reg, measure: 'registry' };
  if (m.warnings?.some((w) => ctx.cfg.asset.flaggedWarnings.values.includes(w.type.toLowerCase()))) return { check: check('low', 'Morpho flags this asset as unrecognized collateral.'), measure: 'registry' };
  return a.isStablecoin ? { check: stableCheck(ctx, a), measure: 'stability' } : { check: depthCheck(ctx, a), measure: 'depth' };
}

/** Monnaie d'un vault ou actif prêté d'un marché : même règle pour un stablecoin ; une monnaie volatile n'abaisse rien, sauf défaut ou suspension. */
export function currencyCheck(ctx: Ctx, key: string): Check {
  const a = asset(ctx, key);
  if (!a) return missing('The lent asset is missing from the data. Its quality cannot be assessed.');
  return registryCheck(ctx, a) ?? (a.isStablecoin ? stableCheck(ctx, a)
    : check('high', 'This asset is not a stablecoin. Depositors are assumed to accept its price risk, which is not rated.'));
}
