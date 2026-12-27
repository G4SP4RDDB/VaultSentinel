// Every scoring parameter. No numeric threshold lives anywhere else.
// Each parameter carries an English `label` and `description`: the site's
// Methodology page is generated from this file.
//
// Unit conventions (`unit` field):
//   ratio     : fraction (0.25 = 25%)
//   usd       : dollars
//   days      : days
//   apyPoints : APY points expressed as a fraction (0.01 = 1 point)
//   bps       : basis points
//   multiple  : unitless ratio (x)
//   score     : score out of 100
//   points    : penalty points
//   seconds   : seconds
//   count     : unitless count (tranches, peers, decimals)
//   flag      : switch, 1 = on, 0 = off

import type { Axis } from './types.js';

export type Unit = 'ratio' | 'usd' | 'days' | 'apyPoints' | 'bps' | 'multiple' | 'score' | 'points' | 'seconds' | 'count' | 'flag';

/** Penalty by linear interpolation over [x, penalty] points, clamped at both ends. */
export interface Curve { points: [number, number][]; unit: Unit; label: string; description: string }
/** Documented scalar value. */
export interface Param { value: number; unit: Unit; label: string; description: string }
/** Documented list (warning types, etc.). */
export interface ListParam { values: string[]; label: string; description: string }
/** Documented numeric list. */
export interface NumListParam { values: number[]; unit: Unit; label: string; description: string }
/** Fixed penalty per key (stability grade, early-warning band, warning type). */
export interface TableParam { values: Record<string, number>; unit: Unit; label: string; description: string }
/**
 * Marker on entries of a rule that can be switched off: `active: false` means the rule does not count
 * in the score right now and the Methodology page must skip the entry. Entries without `active` always count.
 */
export interface Switchable { active?: boolean }

const curve = (points: [number, number][], unit: Unit, label: string, description: string): Curve => ({ points, unit, label, description });
const param = (value: number, unit: Unit, label: string, description: string): Param => ({ value, unit, label, description });
const list = (values: string[], label: string, description: string): ListParam => ({ values, label, description });
const table = (values: Record<string, number>, unit: Unit, label: string, description: string): TableParam => ({ values, unit, label, description });

/**
 * Révision 3 (R6): no liquidity score for now. Reversible: set to true to bring back the vault liquidity
 * axis, position-based scores and the liquidity half of the non-stable collateral score.
 */
const LIQUIDITY_SCORES = false;
/** Marks an entry that only counts when liquidity scores are on. */
const liq = <T extends object>(x: T): T & { active: boolean } => ({ ...x, active: LIQUIDITY_SCORES });
/**
 * Révision 4 (R8): non-stable collateral (Pendle PTs excluded) is scored on deposit / 24h volume alone.
 * Separate from LIQUIDITY_SCORES (the vault liquidity axis stays off). Reversible: false brings back the
 * previous rule (volatility alone, or liquidity + volatility when LIQUIDITY_SCORES is on).
 */
const COLLATERAL_LIQUIDITY = true;
/** Marks an entry that only counts when the collateral liquidity rule (R8) is on. */
const colLiq = <T extends object>(x: T): T & { active: boolean } => ({ ...x, active: COLLATERAL_LIQUIDITY });
/** Marks an entry of the previous non-stable rule, unused while R8 is on. */
const preR8 = <T extends object>(x: T, liqOnly = false): T & { active: boolean } => ({ ...x, active: !COLLATERAL_LIQUIDITY && (!liqOnly || LIQUIDITY_SCORES) });

export const config = {
  version: '2026-12-17.3',

  /**
   * Stablecoin stability grade (external source: Pharos) in the calculation. Internal switch,
   * not shown on the Methodology page; the source's name appears in no displayed text.
   */
  usePharos: true as boolean,

  /** Liquidity scores (vault liquidity axis, positions, collateral liquidity). Internal switch, see LIQUIDITY_SCORES. */
  useLiquidityScores: LIQUIDITY_SCORES as boolean,
  /** Non-stable collateral scored on deposit / 24h volume alone (R8). Internal switch, see COLLATERAL_LIQUIDITY. */
  useCollateralLiquidity: COLLATERAL_LIQUIDITY as boolean,

  axes: {
    collateral: { weight: param(0.35, 'ratio', 'Collateral axis weight', 'Share of the final score that comes from the quality of the collateral in the markets the vault lends to.'), label: 'Collateral', description: `What happens if the collateral falls: real margin before losses, expected loss, oracle, bad debt; stability grade (external source) for stablecoins, ${COLLATERAL_LIQUIDITY ? 'deposits compared with 24h trading volume' : LIQUIDITY_SCORES ? 'liquidity and volatility' : 'volatility'} for other collateral (Pendle principal tokens are not rated for now).` },
    liquidity: { active: LIQUIDITY_SCORES, weight: liq(param(0.25, 'ratio', 'Liquidity axis weight', 'Share of the final score that comes from the ability to withdraw funds. When this axis is off, the other weights are scaled up to sum to 100% (collateral 35/75, yield 20/75, curator 20/75).')), label: 'Liquidity', description: 'Ability to withdraw funds, depending on the amount deposited: normal exit (deposit compared with the withdrawable amount), panic exit (share of the vault withdrawable right now), market utilization. Reference position: $10,000.' },
    yield: { weight: param(0.20, 'ratio', 'Yield axis weight', 'Share of the final score that comes from the quality of the yield.'), label: 'Yield', description: 'An abnormal yield often signals hidden risk: rewards, spikes, surplus over peers, borrower concentration, volatility.' },
    curator: { weight: param(0.20, 'ratio', 'Curator axis weight', 'Share of the final score that comes from the curator and the vault’s governance.'), label: 'Curator', description: 'Who runs the vault and with which safeguards: size, track record, verification, past bad debt, incidents, timelock.' },
  } satisfies Record<Axis, { weight: Param; label: string; description: string; active?: boolean }>,

  grades: {
    label: 'Grades',
    description: 'The final score (0 to 100) is converted into a letter grade: the first threshold reached, from top to bottom, gives the grade.',
    boundaries: [
      { grade: 'A+', min: 90 }, { grade: 'A', min: 85 }, { grade: 'A-', min: 80 },
      { grade: 'B+', min: 75 }, { grade: 'B', min: 70 }, { grade: 'B-', min: 65 },
      { grade: 'C+', min: 60 }, { grade: 'C', min: 55 }, { grade: 'C-', min: 50 },
      { grade: 'D', min: 40 },
    ] as { grade: string; min: number }[],
    lowest: 'F',
  },

  severity: {
    critical: param(10, 'points', '“Critical” threshold', 'An alert that removes at least this many points from its axis (or its market) is critical. A cap that applies is always critical.'),
    warning: param(2, 'points', '“Warning” threshold', 'An alert that removes at least this many points is a warning; below that, it is info.'),
  },

  rounding: {
    decimals: param(4, 'count', 'Point precision', 'Number of decimals kept on scores and alert points, so that 100 − sum of points = score to within 0.01.'),
  },

  collateral: {
    aggregation: {
      meanWeight: param(0.7, 'ratio', 'Share of the average', 'The axis score is this share of the allocation-weighted average of the markets…'),
      worstWeight: param(0.3, 'ratio', 'Share of the worst market', '… plus this share of the worst market’s score. A market alert with penalty p therefore weighs p × (0.7 × share + 0.3 if worst market).'),
      worstMinShare: param(0.05, 'ratio', 'Minimum weight of the worst market', 'Only markets making up at least this share of the vault can be “the worst market”. If none reaches it, the axis score is the weighted average alone.'),
      idleScore: param(100, 'score', 'Idle score', 'Starting score of unlent (idle) funds, before half of the vault asset’s stability penalties (stability grade, depegs, early warning; external source): cash in a fragile stablecoin is not risk-free.'),
      unknownScore: param(40, 'score', 'Unknown allocation score', 'Funds placed in an adapter we cannot unfold, or in a market we have no data for, are scored like a market at 40.'),
    },
    history: {
      lookbackDays: param(365, 'days', 'Price history', 'Window over which price shocks of the collateral/loan asset ratio are measured.'),
      minPoints: param(60, 'days', 'Minimum history', 'Below this number of days of common prices, the plausible shock cannot be measured.'),
      maxDailyPriceFactor: param(10, 'multiple', 'Suspicious price jump', 'A price that changes by more than this factor between two consecutive points is examined. If the new level lasts until the latest price and matches the current price (within this factor), it is a real collapse and everything is kept; if the series returns to its previous level, the aberrant points are ignored (info alert, 0 points); otherwise the history is treated as insufficient. Below this factor, nothing is touched.'),
      unitErrorFactor: param(1000, 'multiple', 'Unit error', 'A jump of at least this factor between two consecutive points is a unit or feed error, whatever its duration: the segment that matches the asset’s current price is kept and the rest ignored; with no current price or no matching segment, the history is treated as insufficient.'),
      insufficientPenalty: param(15, 'points', 'Insufficient history', 'Penalty when the price history is too short to measure the plausible shock.'),
      plausibleQuantile: param(0.99, 'ratio', 'Plausible shock', 'The plausible shock is this quantile of the 1-day drop of the collateral/loan asset ratio.'),
      severeWindowDays: param(7, 'days', 'Severe shock', 'The severe shock is the worst drop of the ratio over this period.'),
      volatilityWindowDays: param(90, 'days', 'Volatility window', 'Window for the annualized volatility of the ratio.'),
      annualizationDays: param(365, 'days', 'Annualization', 'Days per year used to annualize volatility (crypto markets trade continuously).'),
    },
    lif: {
      max: param(1.15, 'multiple', 'Maximum liquidation incentive', 'Morpho formula: LIF = min(1.15, 1 / (0.3 × LLTV + 0.7)).'),
      cursor: param(0.3, 'ratio', 'Incentive cursor', 'The 0.3 coefficient in Morpho’s LIF formula.'),
    },
    margin: curve([[0.5, 0], [1, 15], [2, 40]], 'multiple', 'Real margin', 'Margin = 1 − LLTV × LIF: the drop the collateral can take before liquidation no longer covers the debt. The plausible shock / margin ratio is penalized.'),
    expectedLoss: curve([[0, 0], [0.01, 15], [0.05, 40], [0.2, 70]], 'ratio', 'Expected loss', 'Lenders’ loss under the severe shock (price shock only, no slippage), computed position by position over the LTV histogram, then divided by the market’s supply.'),
    collateralAtRisk: {
      drops: { values: [0.1, 0.2, 0.3], unit: 'ratio', label: 'Displayed shocks', description: 'Collateral drops for which the share of liquidatable debt is shown, for information only, with no points: price risk is carried by the real margin and the expected loss.' } as NumListParam,
    },
    exit: {
      floorUsd: param(100_000, 'usd', 'Minimum exit size (information)', 'Display only, no points: a sale tranche is worth at least this amount, even if little debt is liquidatable.'),
      tranchesPerDay: param(24, 'count', 'Sale tranches per day (information)', 'Display only, no points: the collateral score of a non-stable asset compares deposits with 24h trading volume; this sale in tranches only sets the size of the slippage quote shown. The collateral liquidatable under the severe shock is sold in equal tranches: 24 per day (one per hour) over the 7 days of the shock, i.e. 168 tranches. Evidence: real liquidations read on 2026-12-16; on 2026-12-05, cbBTC/USDC on Base repaid $120.5M in one day, including $33.2M in one hour, largest transaction $5.0M, with no bad debt; cbXRP/USDC $7.8M in one day and $2.4M in one hour. Liquidators split their sales and DEX liquidity comes back within an hour. Limit: shown for heavily traded assets, optimistic for thinly traded collateral, and nothing guarantees liquidity recovers this way in a deeper crisis.'),
    },
    nonStable: {
      liquidityWeight: preR8(param(0.6, 'ratio', 'Liquidity weight', 'Share of liquidity in the score of a non-stable collateral (the rest comes from volatility). Stablecoins are scored by their stability grade alone.'), true),
      volatilityWeight: preR8(param(0.4, 'ratio', 'Volatility weight', LIQUIDITY_SCORES ? 'Share of volatility in the score of a non-stable collateral.' : 'A non-stable collateral is scored on volatility alone; this weight sets the size of its market penalty: 50 × 0.4 × (1 − volatility / 100), at most 20 points.')),
      volumeWeight: colLiq(param(0.5, 'ratio', 'Volume weight', 'Score of a non-stable collateral = 50% volume part + 50% deposit / volume part. Volatility does not count; it is shown as data. Stablecoins are scored by their stability grade alone.')),
      volumeFloorUsd: colLiq(param(100_000, 'usd', 'Volume floor', 'Volume part = 100 × log10(24h volume / $100k) / log10($100M / $100k), clamped between 0 and 100: $100k→0, $1M→33, $10M→67, $100M and above→100. 24h trading volume from CoinGecko (global, CEX and DEX), otherwise DexScreener (DEX only).')),
      volumeCeilingUsd: colLiq(param(100_000_000, 'usd', 'Volume ceiling', '24h trading volume at which the volume part reaches 100.')),
      ratioWeight: colLiq(param(0.5, 'ratio', 'Deposit / volume weight', 'Share of the deposit / volume part in the score of a non-stable collateral.')),
      ratioHalfDays: colLiq(param(30, 'days', 'Half-score ratio', 'Deposit / volume part = 100 × 0.5^((R / 30)^0.5), R = collateral deposited across all tracked markets divided by 24h trading volume, i.e. the number of days of volume the deposits represent. R = 30 gives 50: R 1→88, 5→75, 30→50, 100→28, 300→11.')),
      ratioCurveExponent: colLiq(param(0.5, 'ratio', 'Ratio exponent', 'Exponent applied to R / 30 in the deposit / volume part: 0.5 softens the slope for large ratios.')),
      liquidityHalfRatio: preR8(param(1, 'multiple', 'Half-score ratio (previous rule)', 'Liquidity score = 100 × 0.5^((R / 1)^0.5), R = collateral deposited divided by 24h trading volume.'), true),
      ratioExponent: preR8(param(0.5, 'ratio', 'Ratio exponent (previous rule)', 'Exponent applied to R in the previous liquidity score.'), true),
      volatilityHalf: preR8(param(0.8, 'ratio', 'Volatility half-life', 'Volatility score = 100 × 0.5^(V / 0.8), V = the worse of the 90- and 365-day annualized volatilities of the collateral/loan asset ratio: 10%→92, 40%→71, 80%→50, 150%→27.')),
      maxPenalty: param(50, 'points', 'Maximum penalty', COLLATERAL_LIQUIDITY ? 'Market penalty = 50 × (1 − score / 100), in one alert giving the volume and the ratio. Applies to rated non-stable collateral only: a collateral that is not rated loses no points.' : LIQUIDITY_SCORES ? 'Market penalty = 50 × (1 − score / 100), in two alerts: liquidity (at most 30 points) and volatility (at most 20). Applies to non-stable collateral only.' : 'Market penalty for volatility = 50 × 0.4 × (1 − volatility / 100), at most 20 points. Applies to non-stable collateral only.'),
      unavailablePenalty: preR8(param(5, 'points', 'Volume unavailable', 'Fixed penalty when trading volume is unavailable (outage with no recent value): no liquidity score.'), true),
      notRated: colLiq(list([
        'Pendle principal token (symbol and name of the token record both of the form PT-…-maturity): no scoring method adopted yet.',
        'No trading volume found.',
        'Only a cached trading volume, too old to be reliable.',
        'Trading volume or total collateral deposited unavailable.',
        'Zero trading volume reported.',
      ], 'Not rated', 'Cases where a non-stable collateral gets no score: “Not rated”, no points removed, never 0. A vault with more than 20% on such collateral is capped (see vault caps).')),
      limits: list(COLLATERAL_LIQUIDITY ? [
        'Trading volume is global and does not say how much of it would be available during a crisis.',
        'Volume sees neither the reserves nor the issuer: an asset backed by fragile reserves can be heavily traded until the day it breaks.',
        'Price volatility is shown as data only: a volatile but heavily traded collateral loses few points here; its price risk is carried by the real margin and the expected loss.',
      ] : LIQUIDITY_SCORES ? [
        'Volatility and volume see neither the reserves nor the issuer: an asset backed by fragile reserves can look stable and liquid until the day it breaks.',
        'Trading volume is global and does not say how much of it would be available during a crisis.',
      ] : [
        'Volatility sees neither the reserves nor the issuer: an asset backed by fragile reserves can look stable until the day it breaks.',
        'An asset whose price is a net asset value updated slowly (tokenized funds, fixed-maturity tokens) shows almost no volatility, whatever its real risk.',
        'How easily the collateral can be sold is not scored for now; trading volume is shown as data only.',
      ], 'Limits', COLLATERAL_LIQUIDITY ? 'What the deposit / volume score does not measure.' : LIQUIDITY_SCORES ? 'What the liquidity and volatility score does not measure.' : 'What the volatility score does not measure.'),
    },
    oracle: {
      warnings: table({ unrecognized_oracle: 25, incorrect_oracle_configuration: 50 }, 'points', 'Oracle flagged by Morpho', 'Penalty per type of Morpho warning about the oracle.'),
      riskyTypes: list(['CustomOracle', 'Unknown'], 'Non-standard oracle types', 'Morpho oracle types treated as custom or unknown.'),
      riskyTypePenalty: param(6, 'points', 'Custom or unknown oracle', 'Penalty for an oracle whose type is custom, unknown, or unavailable.'),
    },
    badDebt: {
      minAlertUsd: param(1, 'usd', 'Minimum bad debt', 'Below this amount, bad debt (market or curator) produces neither an alert nor a penalty: it would display as “$0”.'),
      unrealized: curve([[0, 0], [0.005, 15], [0.02, 45]], 'ratio', 'Unrealized bad debt', 'Debt not covered by collateral (sum of max(0, debt − collateral)), divided by the market’s supply.'),
      realized: curve([[0, 0], [0.01, 6], [0.05, 12]], 'ratio', 'Realized bad debt', 'Losses already recorded during liquidations, over the whole history, divided by the market’s current supply.'),
    },
    pharos: {
      grades: table({ 'A+': 0, A: 2, 'A-': 5, 'B+': 8, B: 12, 'B-': 17, 'C+': 24, C: 32, 'C-': 40, D: 50, F: 70 }, 'points', 'Stability grade', 'Penalty by letter of the stablecoin’s stability grade, provided by a specialized external source (this is not our own assessment). The letter is what counts.'),
      notRated: param(35, 'points', 'Unrated stablecoin', 'Stablecoin tracked by the external source but without a stability grade.'),
      notCovered: param(35, 'points', 'Uncovered stablecoin', 'Asset identified as a stablecoin by Morpho but absent from the external source: no stability grade.'),
      loanFactor: param(0.5, 'ratio', 'Weight for the loan asset', 'The stability penalties of the loan asset (and of idle funds) apply at this coefficient.'),
      depeg: curve([[0, 0], [100, 3], [300, 10], [1000, 25]], 'bps', 'Depegs over 90 days', 'Size of the worst downward depeg over 90 days, according to the external source. Premiums (above the peg) do not count.'),
      depegLookbackDays: param(90, 'days', 'Depeg window', 'Window over which depegs are counted.'),
      dews: table({ CALM: 0, WATCH: 3, ALERT: 10, WARNING: 25, DANGER: 45 }, 'points', 'Depeg early warning', 'Penalty by depeg early-warning band published by the external source (score 0-100): CALM 0-15, WATCH 16-35, ALERT 36-55, WARNING 56-75, DANGER 76-100.'),
      belowDirections: list(['below'], 'Depeg direction', 'Only depegs in these directions count: a premium is not a depeg (yield-bearing variants, such as sUSDe, rise in price).'),
      nonComparablePegs: list(['VAR', 'OTHER'], 'Non-comparable pegs', 'Floating reference currencies: two assets of this kind never form a same-currency pair. A same-currency pair (e.g. USDT lent against another dollar) is not scored on margin, expected loss or volatility.'),
    },
    marketCaps: {
      gradeD: param(45, 'score', 'Cap: stable graded D', 'A market whose collateral is a stablecoin with stability grade D cannot score above this.'),
      gradeF: param(20, 'score', 'Cap: stable graded F', 'A market whose collateral is a stablecoin with stability grade F cannot score above this.'),
      activeDepeg: param(35, 'score', 'Cap: active depeg', 'A market whose collateral is a stablecoin in an active downward depeg (external source) cannot score above this.'),
    },
  },

  liquidity: {
    referenceUsd: liq(param(10_000, 'usd', 'Reference position', 'A vault’s displayed score is the score of a deposit of this amount. The site recomputes the score for other amounts.')),
    presetsUsd: liq({ values: [1_000, 10_000, 100_000, 1_000_000, 10_000_000], unit: 'usd', label: 'Computed amounts', description: 'Deposit amounts for which the score is published with the vault.' } as NumListParam),
    normalExit: liq(curve([[0.01, 0], [0.1, 5], [0.5, 20], [1, 40], [2, 50]], 'multiple', 'Normal exit', 'Amount deposited divided by the amount withdrawable right now: above 1, you cannot exit in one go.')),
    zeroWithdrawable: liq(param(50, 'points', 'Nothing withdrawable', 'Normal-exit penalty when nothing is withdrawable right now.')),
    panicExit: liq(curve([[0, 30], [0.02, 24], [0.1, 12], [0.2, 6], [0.5, 0]], 'ratio', 'Panic exit', 'Share of the vault withdrawable right now, the same for all depositors: if everyone leaves at once, this is what goes first.')),
    utilization: liq(curve([[0.9, 0], [0.95, 8], [1, 25]], 'ratio', 'Market utilization', 'Allocation-weighted average market utilization; liquidity the public allocator can reallocate counts as supply: debt / (supply + reallocatable).')),
  },

  yield: {
    rewardsShare: curve([[0.2, 0], [0.5, 15], [1, 35]], 'ratio', 'Rewards share', 'Share of rewards in the total yield: a subsidized yield can disappear.'),
    spike: {
      minGap: param(0.005, 'apyPoints', 'Minimum gap', 'A spike is ignored if the current APY exceeds the average by less than 0.5 points.'),
      curve: curve([[1.25, 0], [2, 15], [4, 35]], 'multiple', 'Yield spike', 'Current APY divided by the 30-day and 90-day averages (the worse of the two).'),
    },
    surplus: {
      minPeers: param(5, 'count', 'Minimum peers', 'At least this many other vaults on the same asset are needed to compare.'),
      curve: curve([[0.01, 0], [0.03, 12], [0.08, 35]], 'apyPoints', 'Yield surplus', '30-day APY above the median of vaults on the same asset (same address, same chain).'),
    },
    hhi: curve([[0.25, 0], [0.5, 12], [0.8, 30], [1, 40]], 'ratio', 'Borrower concentration', 'HHI of market borrowers, allocation-weighted: a dominant borrower can swing the yield and lock up liquidity.'),
    volatility: {
      windowDays: param(90, 'days', 'Window', 'Window for the APY volatility.'),
      minPoints: param(30, 'days', 'Minimum points', 'Below this number of days of APY, volatility is not measured.'),
      curve: curve([[0.01, 0], [0.03, 8], [0.1, 20]], 'apyPoints', 'Yield volatility', 'Standard deviation of daily APY over 90 days.'),
    },
  },

  curator: {
    aum: curve([[0, 25], [1_000_000, 18], [10_000_000, 8], [100_000_000, 0]], 'usd', 'Curator assets under management', 'Sum of the TVL of the curator’s tracked vaults, without double counting V2 vaults that invest in V1 vaults.'),
    age: curve([[0, 22], [30, 18], [180, 6], [365, 0]], 'days', 'Track record', 'Age of the curator’s oldest vault.'),
    unverified: param(12, 'points', 'Unverified curator', 'The curator is not verified by Morpho.'),
    unknown: param(10, 'points', 'Curator outside the registry', 'The curator’s address does not appear in Morpho’s curator registry (penalty added to the previous one).'),
    badDebtUnrealized: curve([[0, 0], [0.005, 15], [0.02, 45]], 'ratio', 'Curator unrealized bad debt', 'Unrealized bad debt of the markets the curator lends to, pro rata to its deposits, divided by its assets under management. Same points as for a market (the specification gives no curve of its own).'),
    badDebtRealized: curve([[0, 0], [0.01, 6], [0.05, 12]], 'ratio', 'Curator realized bad debt', 'Realized bad debt of the markets the curator lends to, pro rata to its current deposits, divided by its assets under management. Same points as for a market.'),
    incidents: {
      impact: table({ loss: 25, exposed: 10, no_loss: 0 }, 'points', 'Incident', 'Penalty per documented incident involving the curator, before decay, by the impact established in the registry: reported losses or bad debt (loss) 25, exposure with no quantified loss (exposed) 10, no reported loss (no_loss) 0 with an info alert.'),
      halfLifeDays: param(365, 'days', 'Half-life', 'An incident’s penalty is halved every 365 days, counted from the snapshot date.'),
      max: param(40, 'points', 'Incident cap', 'Maximum total removed for incidents.'),
    },
    timelock: {
      v1Names: list(['timelock'], 'V1 timelock', 'Delay taken into account for a V1 vault.'),
      v2Names: list(['increaseAbsoluteCap', 'increaseRelativeCap', 'addAdapter'], 'V2 timelocks', 'V2 functions whose shortest delay is used, excluding abdicated functions.'),
      curve: curve([[0, 22], [1, 14], [3, 5], [7, 0]], 'days', 'Timelock', 'Delay before a risk change by the curator takes effect: depositors have this long to exit.'),
    },
  },

  vaultCaps: {
    redWarning: param(64, 'score', 'Cap: Morpho red warning', 'A vault carrying a RED-level Morpho warning cannot score above this (except for the types below, which are only flagged).'),
    redInfoOnly: list(['deposit_disabled'], 'Red warnings without a cap', 'Morpho RED warnings flagged by an info alert, with no cap: closed deposits do not put funds already deposited at risk.'),
    unrecognizedCollateral: {
      types: list(['unrecognized_collateral_asset'], 'Unrecognized collateral', 'Morpho market warning types meaning the collateral is not recognized.'),
      minShare: param(0.10, 'ratio', 'Threshold', 'Exposure above which the cap applies.'),
      max: param(59, 'score', 'Cap: unrecognized collateral', 'Maximum score of a vault with more than 10% lent against collateral not recognized by Morpho.'),
    },
    unrealizedBadDebt: {
      minShare: param(0.01, 'ratio', 'Threshold', 'Unrealized bad debt attributable to the vault, as a share of its TVL.'),
      max: param(49, 'score', 'Cap: bad debt', 'Maximum score of a vault whose unrealized bad debt exceeds 1% of TVL.'),
    },
    defaultedAsset: {
      minShare: param(0.01, 'ratio', 'Threshold', 'Exposure above which the cap applies (loan asset included, at 100%).'),
      pharosGrades: list(['F'], 'Defaulted stability grades', 'A stablecoin with this stability grade counts as defaulted.'),
      max: param(39, 'score', 'Cap: defaulted asset', 'Maximum score of a vault with more than 1% exposure to a defaulted asset (incident registry or stability grade F).'),
    },
    activeDepeg: {
      minShare: param(0.05, 'ratio', 'Threshold', 'Exposure above which the cap applies (loan asset included, at 100%).'),
      max: param(49, 'score', 'Cap: active depeg', 'Maximum score of a vault with more than 5% exposure to a stablecoin in an active downward depeg (external source).'),
    },
    collateralNotRated: {
      minShare: param(0.20, 'ratio', 'Threshold', 'Share of the vault (sum of its allocations) lent against non-stable collateral that is not rated, Pendle principal tokens included. At or below the threshold, an info alert shows the share, with no points.'),
      max: param(79.99, 'score', 'Cap: collateral not rated', 'Maximum score of a vault with more than 20% lent against non-stable collateral that is not rated: grade B+ at best.'),
    },
    withdrawalsSuspended: {
      minShare: param(0.20, 'ratio', 'Threshold', 'Share of the vault (sum of its allocations) lent against collateral listed in the withdrawal suspension registry (maintained by hand, status “suspended” only). At or below the threshold, an info alert shows the share, with no points.'),
      max: param(64.99, 'score', 'Cap: withdrawals suspended', 'Maximum score of a vault with more than 20% lent against collateral whose withdrawals or redemptions are suspended: grade C+ at best.'),
      recheckDays: param(14, 'days', 'Recheck delay', 'A registry entry checked longer ago than this is flagged: the information must be rechecked. It still applies.'),
    },
  },
};

export type Config = typeof config;
