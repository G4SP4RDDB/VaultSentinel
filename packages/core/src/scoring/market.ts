// Qualité d'un marché pour les vaults : combinaison de trois vérifications (actif, perte en cas de krach, oracle).
// Lettre du marché : quatre composantes, calculées à la fin de ce fichier avec market-letter.ts.
// Le nom de la source des notes de stabilité n'apparaît dans aucune raison.
import type { AssetData, Check, MarketComponents, MarketData, MarketRating, Quality } from '../types.js';
import { activeDownDepeg, asset, normGrade, samePeg, type Ctx } from './context.js';
import { bestExit } from './exits.js';
import { cleanHistory, ratioSeries, worstFall } from './history.js';
import { badDebtLetter, checkLetter, collateralLetter, exitLetter, liquidationBonus, marketLetter, saleCost, saleSize } from './market-letter.js';
import { dateEn, num, pct, sum } from './math.js';
import { isPendlePT } from './pt.js';
import { combine, marketDepth } from './quality.js';

const check = (quality: Quality, reason: string, value: number | null = null): Check => ({ quality, reason, value });
const missing = (reason: string): Check => ({ quality: 'ungraded', reason, value: null });

// Une donnée manquante n'est jamais présentée comme un risque : l'évaluation est impossible, et la phrase dit pourquoi.
const NO_GRADE = 'No stability grade is available for this stablecoin. Its quality cannot be assessed.';
const NO_LIQUIDITY = 'Market liquidity cannot be assessed.';
const NO_LOSS = 'The potential loss cannot be assessed.';
const NO_BAD_DEBT = `Existing bad debt could not be measured. ${NO_LOSS}`;

// ---------- 1. Actif ----------

/** Défaut ou suspension des rachats : bas pour tout actif, stable ou non ; null sinon. */
function registryCheck(ctx: Ctx, a: AssetData): Check | null {
  const k = a.key.toLowerCase();
  if (ctx.defaulted.has(k)) return check('low', 'The incident registry records a default on this asset.');
  const s = ctx.suspended.get(k);
  if (s) return check('low', 'Redemption of this asset is reported as suspended. Conversion into cash may be delayed.');
  return null;
}

function stableCheck(ctx: Ctx, a: AssetData): Check {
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

// ---------- 2. Perte en cas de krach ----------

/** Perte des prêteurs / offre après une baisse `fall`, position par position sur l'histogramme de LTV. */
export function expectedLoss(ctx: Ctx, m: MarketData, fall: number): number | null {
  const total = sum(m.ltvHistogram.map((b) => b.debtShare));
  if (!(total > 0) || m.borrowUsd === null || m.supplyUsd === null || !(m.supplyUsd > 0)) return null;
  const L = liquidationBonus(ctx.cfg, m.lltv);
  const lossOfDebt = sum(m.ltvHistogram.map((b) => (b.ltv <= 0 ? 0 : (b.debtShare / total) * Math.max(0, 1 - (1 - fall) / (b.ltv * L)))));
  return (lossOfDebt * m.borrowUsd) / m.supplyUsd;
}

function crashText(ctx: Ctx, fall: number, loss: number): string {
  const lose = loss <= 0 ? 'zero' : pct(loss) === '0%' ? 'negligible' : pct(loss);
  return `If the worst ${ctx.cfg.crashLoss.windowDays.value}-day decline of the past year (${pct(fall)}) recurred, the estimated loss for lenders would be ${lose}.`;
}

function ignoredNote(ctx: Ctx, c: AssetData | null, l: AssetData | null): string {
  const n = [c, l].reduce((t, a) => t + (a ? sum(cleanHistory(ctx, a).ignored.map((x) => x.count)) : 0), 0);
  return n > 0 ? ` ${n} abnormal price point${n === 1 ? ' was' : 's were'} excluded.` : '';
}

/** Pourquoi la baisse n'est pas mesurable. */
function historyMissing(ctx: Ctx, c: AssetData, l: AssetData, days: number): string {
  const bad = [c, l].find((a) => cleanHistory(ctx, a).insufficient);
  return bad ? `The price history of ${bad.symbol} is not sufficiently reliable. ${NO_LOSS}`
    : `The price history is too short (${days} day${days === 1 ? '' : 's'}, minimum: ${ctx.cfg.crashLoss.minPoints.value}). ${NO_LOSS}${ignoredNote(ctx, c, l)}`;
}

export function crashLossCheck(ctx: Ctx, m: MarketData): { check: Check; fall: number | null } {
  const C = ctx.cfg.crashLoss;
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  const same = samePeg(ctx, c, l);
  const series = c && l ? ratioSeries(ctx, c, l) : [];
  const fall = same || !c || !l ? null : worstFall(ctx, series, C.windowDays.value);
  const out = (ck: Check) => ({ check: ck, fall });
  const graded = (v: number): Quality => (v < C.highBelow.value ? 'high' : v < C.middleBelow.value ? 'middle' : 'low');

  // Dette déjà impayée, rapportée à l'offre ; null si une donnée manque.
  const ub = m.unrealizedBadDebtUsd;
  const bad = m.borrowUsd === 0 && ub === null ? 0 : ub === null ? null : ub < C.minBadDebtUsd.value ? 0 : m.supplyUsd !== null && m.supplyUsd > 0 ? ub / m.supplyUsd : null;
  const badText = (b: number) => `Existing bad debt represents ${pct(b)} of lender deposits.`;

  if (m.borrowUsd === 0 && bad === 0) return out(check('high', 'This market has no outstanding loans.', 0));
  if (same) {
    if (bad === null) return out(missing(NO_BAD_DEBT));
    return out(check(graded(bad), `The collateral and the loan track the same currency, so only existing bad debt is assessed. ${bad > 0 ? badText(bad) : 'None is recorded.'}`, bad));
  }
  const note = ignoredNote(ctx, c, l);
  const el = m.borrowUsd === 0 ? 0 : fall === null ? null : expectedLoss(ctx, m, fall);
  if (el !== null && bad !== null) {
    const v = Math.max(el, bad);
    if (bad > 0 && bad >= el) return out(check(graded(v), badText(bad), v));
    return out(check(graded(v), `${crashText(ctx, fall!, v)}${note}`, v));
  }
  // Une moitié manque : la partie mesurée suffit seulement si elle est déjà `low`.
  const known = Math.max(el ?? 0, bad ?? 0);
  if (graded(known) === 'low') return out(check('low', known === bad ? badText(known) : crashText(ctx, fall!, known), known));
  if (!c || !l) return out(missing(`An asset of this market is missing from the data. ${NO_LOSS}`));
  if (m.borrowUsd !== 0 && fall === null) return out(missing(historyMissing(ctx, c, l, series.length)));
  if (m.borrowUsd === null) return out(missing(`The amount borrowed in this market is unavailable. ${NO_LOSS}`));
  if (m.supplyUsd === null || !(m.supplyUsd > 0)) return out(missing(`The amount lent in this market is unavailable. ${NO_LOSS}`));
  if (el !== null) return out(missing(NO_BAD_DEBT)); // seule la dette impayée manque
  return out(missing(`Borrower position data is unavailable. ${NO_LOSS}`));
}

// ---------- 3. Oracle ----------

export function oracleCheck(ctx: Ctx, m: MarketData): Check {
  const O = ctx.cfg.oracle;
  const flag = m.warnings?.find((w) => O.flaggedWarnings.values.includes(w.type.toLowerCase()));
  if (flag) return check('low', flag.type.toLowerCase() === 'incorrect_oracle_configuration' ? 'Morpho reports an incorrect oracle configuration. The collateral may be mispriced, exposing lenders to losses.' : 'Morpho flags the oracle of this market as unrecognized. The collateral may be mispriced, exposing lenders to losses.');
  const blind = m.warnings === null ? ' Morpho warnings were unavailable and could not be checked.' : '';
  const t = m.oracle.type;
  if (t === null) return missing(`The oracle type is missing from the data. Its reliability cannot be assessed.${blind}`);
  if (O.uncertainTypes.values.includes(t)) return check('middle', `${t === 'Unknown' ? 'The oracle type is not identified by Morpho.' : 'This market uses a custom oracle.'} Its reliability could not be verified.${blind}`);
  return check('high', `Standard oracle (${t}).${blind || ' No oracle warning is reported by Morpho.'}`);
}

// ---------- Marché ----------

/** Risque de bad debt : un emprunteur à la LLTV, la pire baisse d'un jour, puis la vente du collatéral. */
function badDebtRisk(ctx: Ctx, m: MarketData, crash: Check): MarketComponents['badDebt'] {
  const cfg = ctx.cfg;
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  const series = c && l ? ratioSeries(ctx, c, l) : [];
  const fall1d = worstFall(ctx, series, cfg.market.fallDays.value);
  const saleSizeUsd = fall1d === null ? null : saleSize(cfg, m, fall1d);
  const cost = saleSizeUsd === null ? null : saleCost(m.exitQuotes, saleSizeUsd);
  const best = bestExit(ctx, m, series, { fall1d, saleSizeUsd, cost });
  const recovery = best?.recovery ?? null;
  const exit = best?.exit ?? null;
  const letter = badDebtLetter(cfg, recovery, crash.quality, exit?.access);
  const out = (reason: string) => ({ letter, value: recovery, reason, lltv: m.lltv, fall1d, saleSizeUsd, saleCost: cost, recovery, exit });

  if (crash.quality === 'ungraded') return out(crash.reason);
  if (recovery === null || exit === null) {
    if (crash.quality === 'low') return out(crash.reason);
    if (!c || !l) return out(`An asset of this market is missing from the data. ${NO_LOSS}`);
    if (fall1d === null) return out(historyMissing(ctx, c, l, series.length));
    return out(saleSizeUsd === null ? `Borrower position data is unavailable. ${NO_LOSS}` : 'No price quote is available for the sale of this collateral. The cost of a liquidation cannot be assessed.');
  }
  const days = exit.fallDays;
  const costly = 1 - exit.cost < 1 / liquidationBonus(cfg, m.lltv); // le coût de vente dépasse le bonus : c'est lui qui compte
  const text = exit.cost === 1 ? 'No trading route was found to sell this collateral in the amounts a liquidation would require.'
    : `If the worst ${days === 1 ? 'one' : days}-day decline of the past year recurred, lenders would recover ${recovery >= 1 ? 'all' : 'only part'} of a loan at the liquidation threshold.${costly ? ` The ${exit.kind === 'redemption' ? 'redemption fee' : 'sale cost'} exceeds the liquidation bonus.` : ''}`;
  // Les chiffres sont dans les mesures publiées, que le site affiche. La perte sur les positions actuelles n'est citée que si c'est elle qui fixe la lettre.
  return out(letter === exitLetter(cfg, recovery, exit.access) ? text : `${text} The letter is limited to ${letter} by current loans. ${crash.reason}`);
}

export function rateMarket(ctx: Ctx, m: MarketData): MarketRating {
  const cfg = ctx.cfg;
  const { check: crashLoss, fall } = crashLossCheck(ctx, m);
  const { check: col, measure } = assetCheck(ctx, m);
  const checks = { asset: col, crashLoss, oracle: oracleCheck(ctx, m) };
  const currency = currencyCheck(ctx, m.loan);
  const from = (c: Check) => ({ letter: checkLetter(cfg, c.quality), value: c.value, reason: c.reason });
  const components: MarketComponents = {
    badDebt: badDebtRisk(ctx, m, crashLoss),
    collateral: { ...from(col), letter: collateralLetter(cfg, col.quality, measure), measure },
    oracle: from(checks.oracle),
    loan: from(currency),
  };
  return { letter: marketLetter(components), components, quality: combine(...Object.values(checks).map((c) => c.quality)), currency, checks, worstFall: fall };
}
