// Qualité d'un marché pour les vaults : combinaison de trois vérifications (actif, perte en cas de krach, oracle).
// Lettre du marché : quatre composantes, calculées à la fin de ce fichier avec market-letter.ts.
import type { AssetData, Check, IntoRating, Letter, MarketComponents, MarketData, MarketRating, Quality } from '../types.js';
import { assetCheck, check, currencyCheck, missing, NO_BAD_DEBT, NO_LOSS } from './asset.js';
import { asset, samePeg, type Ctx } from './context.js';
import { conversionExit, conversions, rateInto, type Conversion } from './conversion.js';
import { bestExit, localExit, registryExits } from './exits.js';
import { cleanHistory, ratioSeries, worstFall } from './history.js';
import { badDebtLetter, checkLetter, collateralLetter, exitLetter, liquidationBonus, marketLetter, saleCost, saleSize } from './market-letter.js';
import { num, pct, sum } from './math.js';
import { combine, LETTERS } from './quality.js';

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

/** `otherFall` : baisse mesurée sur l'actif obtenu par conversion, quand l'historique du collatéral est trop court. */
export function crashLossCheck(ctx: Ctx, m: MarketData, otherFall: number | null = null): { check: Check; fall: number | null } {
  const C = ctx.cfg.crashLoss;
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  const same = otherFall === null && samePeg(ctx, c, l);
  const series = c && l ? ratioSeries(ctx, c, l) : [];
  const fall = otherFall ?? (same || !c || !l ? null : worstFall(ctx, series, C.windowDays.value));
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

interface Exits { fall1d: number | null; saleSizeUsd: number | null; saleCost: number | null; best: ReturnType<typeof bestExit>; crash: Check; history: MarketComponents['badDebt']['history'] }

/** Mesures de la vente du collatéral. Historique trop court : celui des actifs d'une conversion, si elle donne une lettre. */
function measureExits(ctx: Ctx, m: MarketData, crash: Check, convs: Conversion[]): Exits {
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  const series = c && l ? ratioSeries(ctx, c, l) : [];
  const run = (fall1d: number | null, exits: (size: number | null, cost: number | null) => ReturnType<typeof localExit>[], ck: Check, history: Exits['history']): Exits => {
    const saleSizeUsd = fall1d === null ? null : saleSize(ctx.cfg, m, fall1d);
    const cost = saleSizeUsd === null ? null : saleCost(m.exitQuotes, saleSizeUsd);
    return { fall1d, saleSizeUsd, saleCost: cost, best: bestExit(ctx, m, exits(saleSizeUsd, cost).filter((x) => x !== null)), crash: ck, history };
  };
  const fall1d = worstFall(ctx, series, ctx.cfg.market.fallDays.value);
  const own = run(fall1d, (size, cost) => (fall1d === null ? [] : [
    localExit(ctx, m, fall1d, cost), ...registryExits(ctx, m, series, size), ...convs.filter((v) => !v.otherHistory).map((v) => conversionExit(ctx, m, v)),
  ]), crash, null);
  if (fall1d !== null) return own;
  let best: { x: Exits; letter: Letter } | null = null;
  for (const v of convs) {
    const via = v.otherHistory ? conversionExit(ctx, m, v) : null;
    if (!via || v.fall1d === null) continue;
    const ck = crash.quality === 'ungraded' ? crashLossCheck(ctx, m, v.fall(ctx.cfg.crashLoss.windowDays.value)).check : crash;
    const x = run(v.fall1d, (_, cost) => [localExit(ctx, m, v.fall1d!, cost), via], ck, { id: v.entry.id, symbols: v.assets.map((a) => a.symbol), crash: ck.quality });
    const letter = badDebtLetter(ctx.cfg, x.best!.recovery, ck.quality, x.best!.exit.access);
    if (letter !== null && (best === null || letter < best.letter)) best = { x, letter };
  }
  return best?.x ?? own;
}

/** Risque de bad debt : un emprunteur à la LLTV, la pire baisse d'un jour, puis la vente du collatéral. */
function badDebtRisk(ctx: Ctx, m: MarketData, ownCrash: Check, convs: Conversion[]): MarketComponents['badDebt'] {
  const cfg = ctx.cfg;
  const c = asset(ctx, m.collateral);
  const l = asset(ctx, m.loan);
  const { fall1d, saleSizeUsd, saleCost: cost, best, crash, history } = measureExits(ctx, m, ownCrash, convs);
  const recovery = best?.recovery ?? null;
  const exit = best?.exit ?? null;
  const letter = badDebtLetter(cfg, recovery, crash.quality, exit?.access);
  const out = (reason: string) => ({ letter, value: recovery, reason, lltv: m.lltv, fall1d, saleSizeUsd, saleCost: cost, recovery, exit, history });

  // Historique remplacé par celui de l'actif obtenu, mais vente de cet actif non cotée : c'est elle qui manque.
  const unsold = recovery === null && convs.find((v) => v.otherHistory && v.fall1d !== null);
  if (unsold && ownCrash.quality === 'ungraded' && crashLossCheck(ctx, m, unsold.fall(cfg.crashLoss.windowDays.value)).check.quality !== 'ungraded') {
    return out(`No price quote is available for the sale of ${list(unsold.assets.map((a) => a.symbol))} against ${l?.symbol ?? 'the loan asset'} in the amount required. The cost of a liquidation cannot be assessed.`);
  }
  if (crash.quality === 'ungraded') return out(crash.reason);
  if (recovery === null || exit === null) {
    if (crash.quality === 'low') return out(crash.reason);
    if (!c || !l) return out(`An asset of this market is missing from the data. ${NO_LOSS}`);
    if (fall1d === null) return out(historyMissing(ctx, c, l, ratioSeries(ctx, c, l).length));
    return out(saleSizeUsd === null ? `Borrower position data is unavailable. ${NO_LOSS}` : 'No price quote is available for the sale of this collateral. The cost of a liquidation cannot be assessed.');
  }
  const days = exit.fallDays;
  const costly = 1 - exit.cost < 1 / liquidationBonus(cfg, m.lltv); // le coût de vente dépasse le bonus : c'est lui qui compte
  const text = exit.cost === 1 ? 'No trading route was found to sell this collateral in the amounts a liquidation would require.'
    : `If the worst ${days === 1 ? 'one' : days}-day decline of the past year recurred, lenders would recover ${recovery >= 1 ? 'all' : 'only part'} of a loan at the liquidation threshold.${costly ? ` The ${exit.kind === 'redemption' && !exit.conversion?.sales.some((x) => x.cost > 0) ? 'redemption fee' : 'sale cost'} exceeds the liquidation bonus.` : ''}${history ? ` The price history of ${list(history.symbols)} is used, because that of ${c?.symbol ?? 'the collateral'} is too short.` : ''}`;
  // Les chiffres sont dans les mesures publiées, que le site affiche. La perte sur les positions actuelles n'est citée que si c'est elle qui fixe la lettre.
  return out(letter === exitLetter(cfg, recovery, exit.access) ? text : `${text} The letter is limited to ${letter} by current loans. ${crash.reason}`);
}

const list = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Qualité du collatéral : la sienne, ou celle des actifs que chacun peut obtenir en échange, si elle est meilleure ou si la sienne manque. */
function collateralQuality(ctx: Ctx, m: MarketData, col: Check, measure: MarketComponents['collateral']['measure'], convs: Conversion[]): MarketComponents['collateral'] {
  const ownLetter = collateralLetter(ctx.cfg, col.quality, measure);
  let out: MarketComponents['collateral'] = { letter: ownLetter, value: col.value, reason: col.reason, measure, conversion: null };
  if (measure === 'registry' || (measure === 'stability' && ownLetter !== null)) return out; // une note de stabilité n'est jamais remplacée
  const name = asset(ctx, m.collateral)?.symbol ?? 'This collateral';
  for (const v of convs) {
    const rated = v.entry.into!.map((x) => rateInto(ctx, m, x));
    if (rated.some((x) => x.letter === null)) continue;
    const worst = rated.reduce((a, b) => (LETTERS.indexOf(b.letter!) > LETTERS.indexOf(a.letter!) ? b : a));
    if (out.letter !== null && worst.letter! >= out.letter) continue;
    const got = rated.filter((x) => !x.held).map((x) => x.symbol), held = rated.filter((x) => x.held).map((x) => x.symbol);
    const into: IntoRating[] = rated.map(({ symbol, key, held: h, quality, measure: k, letter }) => ({ symbol, key, held: h, quality, measure: k, letter: letter! }));
    out = {
      letter: worst.letter, value: worst.value, measure: worst.measure, conversion: { id: v.entry.id, ownLetter, ownMeasure: measure, into },
      reason: `${name} can be converted into ${list(got)}${held.length > 0 ? ` through ${list(held)}` : ''} by anyone within a day, so it is rated as ${worst.symbol}. ${worst.reason}`,
    };
  }
  return out;
}

export function rateMarket(ctx: Ctx, m: MarketData): MarketRating {
  const cfg = ctx.cfg;
  const { check: crashLoss, fall } = crashLossCheck(ctx, m);
  const { check: col, measure } = assetCheck(ctx, m);
  const checks = { asset: col, crashLoss, oracle: oracleCheck(ctx, m) };
  const currency = currencyCheck(ctx, m.loan);
  const from = (c: Check) => ({ letter: checkLetter(cfg, c.quality), value: c.value, reason: c.reason });
  const convs = measure === 'registry' ? [] : conversions(ctx, m); // défaut, suspension ou avertissement Morpho : pas de conversion
  const components: MarketComponents = {
    badDebt: badDebtRisk(ctx, m, crashLoss, convs),
    collateral: collateralQuality(ctx, m, col, measure, convs),
    oracle: from(checks.oracle),
    loan: from(currency),
  };
  return { letter: marketLetter(components), components, quality: combine(...Object.values(checks).map((c) => c.quality)), currency, checks, worstFall: fall };
}
