// Qualité d'un marché : combinaison de trois vérifications (actif, perte en cas de krach, oracle).
// Le nom de la source des notes de stabilité n'apparaît dans aucune raison.
import type { AssetData, Check, MarketData, MarketRating, Quality } from '../types.js';
import { activeDownDepeg, asset, normGrade, samePeg, type Ctx } from './context.js';
import { cleanHistory, ratioSeries, worstFall } from './history.js';
import { dateEn, pct, sum } from './math.js';
import { isPendlePT } from './pt.js';
import { combine, marketDepth } from './quality.js';

const check = (quality: Quality, reason: string, value: number | null = null): Check => ({ quality, reason, value });
const missing = (reason: string): Check => ({ quality: 'ungraded', reason, value: null });

// ---------- 1. Actif ----------

/** Défaut ou suspension des rachats : bas pour tout actif, stable ou non ; null sinon. */
function registryCheck(ctx: Ctx, a: AssetData): Check | null {
  const k = a.key.toLowerCase();
  if (ctx.defaulted.has(k)) return check('low', `${a.symbol} is marked as defaulted in our incident registry.`);
  const s = ctx.suspended.get(k);
  if (s) return check('low', `Withdrawals or redemptions of ${a.symbol} are suspended.`);
  return null;
}

function stableCheck(ctx: Ctx, a: AssetData): Check {
  const S = ctx.cfg.asset.stable;
  const dep = activeDownDepeg(ctx, a);
  if (dep) return check('low', `${a.symbol} is trading below its peg (${pct(Math.abs(dep.peakBps) / 10_000)} below at the worst point).`, a.pharos?.score ?? null);
  if (!a.pharos) return missing(`${a.symbol} is a stablecoin without a stability grade.`);
  const g = normGrade(a.pharos.grade);
  const q: Quality | null = g === null ? null : S.highGrades.values.includes(g) ? 'high' : S.middleGrades.values.includes(g) ? 'middle' : S.lowGrades.values.includes(g) ? 'low' : null;
  if (q === null) return missing(`${a.symbol} is a stablecoin without a stability grade.`);
  return check(q, `${a.symbol} is a stablecoin with stability grade ${g}.`, a.pharos.score);
}

/** Raison pour laquelle la profondeur d'un actif non stable ne peut pas être mesurée ; null si elle peut l'être. */
export function depthMissing(a: AssetData): string | null {
  const v = a.volume;
  if (isPendlePT(a)) return `${a.symbol} is a Pendle principal token, which we have no method to rate yet.`;
  if (v?.status === 'none') return `No trading volume was found for ${a.symbol}.`;
  if (v?.status === 'stale') return `The trading volume of ${a.symbol} is out of date${v.asOf ? ` (${dateEn(Date.parse(v.asOf) / 1000)})` : ''}.`;
  if (!v || v.status === 'unavailable' || v.usd24h === null) return `The trading volume of ${a.symbol} is unavailable.`;
  if (a.collateralTotalUsd === null) return `The total amount of ${a.symbol} deposited as collateral is unavailable.`;
  if (v.usd24h <= 0) return `The reported trading volume of ${a.symbol} is zero.`;
  return null;
}

function depthCheck(ctx: Ctx, a: AssetData): Check {
  const why = depthMissing(a);
  if (why !== null) return missing(why);
  const D = ctx.cfg.asset.depth;
  const vol = a.volume!.usd24h!;
  const days = a.collateralTotalUsd! / vol;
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

/** Vérification 1 : l'actif en collatéral de ce marché. */
export function assetCheck(ctx: Ctx, m: MarketData): Check {
  const a = asset(ctx, m.collateral);
  if (!a) return missing('The collateral asset is missing from the data.');
  const reg = registryCheck(ctx, a);
  if (reg) return reg;
  if (m.warnings?.some((w) => ctx.cfg.asset.flaggedWarnings.values.includes(w.type.toLowerCase()))) return check('low', `Morpho does not recognize ${a.symbol} as a collateral asset.`);
  return a.isStablecoin ? stableCheck(ctx, a) : depthCheck(ctx, a);
}

/** Monnaie du vault : même règle pour un stablecoin ; une monnaie volatile n'abaisse rien, sauf défaut ou suspension. */
export function currencyCheck(ctx: Ctx, key: string): Check {
  const a = asset(ctx, key);
  if (!a) return missing('The currency of the vault is missing from the data.');
  return registryCheck(ctx, a) ?? (a.isStablecoin ? stableCheck(ctx, a)
    : check('high', `${a.symbol} is not a stablecoin. Depositors choose to hold it, so its price does not count here.`));
}

// ---------- 2. Perte en cas de krach ----------

/** Bonus de liquidation Morpho. */
export function lif(ctx: Ctx, lltv: number): number {
  const { lifMax, lifCursor } = ctx.cfg.crashLoss;
  return Math.min(lifMax.value, 1 / (lifCursor.value * lltv + (1 - lifCursor.value)));
}

/** Perte des prêteurs / offre après une baisse `fall`, position par position sur l'histogramme de LTV. */
export function expectedLoss(ctx: Ctx, m: MarketData, fall: number): number | null {
  const total = sum(m.ltvHistogram.map((b) => b.debtShare));
  if (!(total > 0) || m.borrowUsd === null || m.supplyUsd === null || !(m.supplyUsd > 0)) return null;
  const L = lif(ctx, m.lltv);
  const lossOfDebt = sum(m.ltvHistogram.map((b) => (b.ltv <= 0 ? 0 : (b.debtShare / total) * Math.max(0, 1 - (1 - fall) / (b.ltv * L)))));
  return (lossOfDebt * m.borrowUsd) / m.supplyUsd;
}

function crashText(ctx: Ctx, fall: number, loss: number): string {
  const lose = loss <= 0 ? 'nothing' : pct(loss) === '0%' ? 'almost nothing' : `${pct(loss)} of their money`;
  return `If the worst ${ctx.cfg.crashLoss.windowDays.value}-day fall of the past year (${pct(fall)}) happened again, lenders would lose ${lose}.`;
}

export function crashLossCheck(ctx: Ctx, m: MarketData): { check: Check; fall: number | null } {
  const C = ctx.cfg.crashLoss;
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  const same = samePeg(ctx, c, l);
  const series = c && l ? ratioSeries(ctx, c, l) : [];
  const fall = same || !c || !l ? null : worstFall(ctx, series);
  const out = (ck: Check) => ({ check: ck, fall });
  const graded = (v: number): Quality => (v < C.highBelow.value ? 'high' : v < C.middleBelow.value ? 'middle' : 'low');

  // Dette déjà impayée, rapportée à l'offre ; null si une donnée manque.
  const ub = m.unrealizedBadDebtUsd;
  const bad = m.borrowUsd === 0 && ub === null ? 0 : ub === null ? null : ub < C.minBadDebtUsd.value ? 0 : m.supplyUsd !== null && m.supplyUsd > 0 ? ub / m.supplyUsd : null;
  const badText = (b: number) => `${pct(b)} of the lenders’ money is already unpaid debt.`;

  if (m.borrowUsd === 0 && bad === 0) return out(check('high', 'Nobody is borrowing in this market right now.', 0));
  if (same) {
    if (bad === null) return out(missing('The unpaid debt of this market could not be measured.'));
    return out(check(graded(bad), `The collateral and the loan follow the same currency, so only unpaid debt counts. ${bad > 0 ? badText(bad) : 'There is none.'}`, bad));
  }
  const ignored = [c, l].reduce((n, a) => n + (a ? sum(cleanHistory(ctx, a).ignored.map((x) => x.count)) : 0), 0);
  const note = ignored > 0 ? ` ${ignored} abnormal price point${ignored === 1 ? ' was' : 's were'} ignored.` : '';
  const el = m.borrowUsd === 0 ? 0 : fall === null ? null : expectedLoss(ctx, m, fall);
  if (el !== null && bad !== null) {
    const v = Math.max(el, bad);
    if (bad > 0 && bad >= el) return out(check(graded(v), badText(bad), v));
    return out(check(graded(v), `${crashText(ctx, fall!, v)}${note}`, v));
  }
  // Une moitié manque : la partie mesurée suffit seulement si elle est déjà `low`.
  const known = Math.max(el ?? 0, bad ?? 0);
  if (graded(known) === 'low') return out(check('low', known === bad ? badText(known) : crashText(ctx, fall!, known), known));
  if (!c || !l) return out(missing('An asset of this market is missing from the data, so a crash cannot be simulated.'));
  if (m.borrowUsd !== 0 && fall === null) {
    const bh = [c, l].find((a) => cleanHistory(ctx, a).insufficient);
    return out(missing(bh ? `The price history of ${bh.symbol} is not reliable enough to simulate a crash.`
      : `The price history is too short to simulate a crash (${series.length} day${series.length === 1 ? '' : 's'}, ${C.minPoints.value} needed).${note}`));
  }
  if (m.borrowUsd === null) return out(missing('The debt of this market is unavailable.'));
  if (m.supplyUsd === null || !(m.supplyUsd > 0)) return out(missing('The amount lent in this market is unavailable.'));
  return out(missing('The borrowers’ positions in this market are unavailable.'));
}

// ---------- 3. Oracle ----------

export function oracleCheck(ctx: Ctx, m: MarketData): Check {
  const O = ctx.cfg.oracle;
  const flag = m.warnings?.find((w) => O.flaggedWarnings.values.includes(w.type.toLowerCase()));
  if (flag) return check('low', flag.type.toLowerCase() === 'incorrect_oracle_configuration' ? 'Morpho reports that the oracle is wrongly configured.' : 'Morpho does not recognize the oracle of this market.');
  const blind = m.warnings === null ? ' Morpho’s warnings were unavailable, so they could not be checked.' : '';
  const t = m.oracle.type;
  if (t === null) return missing(`The type of oracle is missing from the data.${blind}`);
  if (O.uncertainTypes.values.includes(t)) return check('middle', `${t === 'Unknown' ? 'Morpho does not know the type of this oracle' : 'This market uses a custom oracle'}.${blind}`);
  return check('high', `Standard oracle (${t}), with no ${m.warnings === null ? 'known ' : ''}warning.${blind}`);
}

// ---------- Marché ----------

export function rateMarket(ctx: Ctx, m: MarketData): MarketRating {
  const { check: crashLoss, fall } = crashLossCheck(ctx, m);
  const checks = { asset: assetCheck(ctx, m), crashLoss, oracle: oracleCheck(ctx, m) };
  return { quality: combine(...Object.values(checks).map((c) => c.quality)), checks, worstFall: fall };
}
