// Every rating parameter. No numeric threshold lives anywhere else.
// Each parameter carries an English `label` and `description`: the site's
// Methodology page reads its numbers from this file.
//
// Unit conventions (`unit` field):
//   ratio     : fraction (0.25 = 25%)
//   usd       : dollars
//   days      : days
//   multiple  : unitless ratio (x)
//   depth     : market depth, from 0 to 100
//   score     : score or points, out of 100
//   count     : unitless count (decimals)

export type Unit = 'ratio' | 'usd' | 'days' | 'multiple' | 'depth' | 'score' | 'count';

/** Documented scalar value. */
export interface Param { value: number; unit: Unit; label: string; description: string }
/** Documented list (warning types, grades, etc.). */
export interface ListParam { values: string[]; label: string; description: string }

/** Documented letter. */
export interface LetterParam { value: 'A' | 'B' | 'C' | 'D' | 'E'; label: string; description: string }

const param = (value: number, unit: Unit, label: string, description: string): Param => ({ value, unit, label, description });
const list = (values: string[], label: string, description: string): ListParam => ({ values, label, description });

const letter = (value: LetterParam['value'], label: string, description: string): LetterParam => ({ value, label, description });

export const config = {
  version: '2026-12-31.1',

  // The three weights are a proposal: everything on the site is derived from them.
  axes: {
    label: 'The three axes and their weights',
    description: 'Each vault has three axes, from 0 to 100. The overall score is their weighted average. If the curator axis is ungraded, its weight is distributed between the other two.',
    collateral: { label: 'Collateral quality', weight: param(0.6, 'ratio', 'Weight of collateral quality', 'Share of the overall score that comes from the quality of the collateral behind the loans.') },
    curator: { label: 'Curator', weight: param(0.25, 'ratio', 'Weight of the curator', 'Share of the overall score that comes from the assessment of the vault manager.') },
    oracle: { label: 'Oracle', weight: param(0.15, 'ratio', 'Weight of the oracle', 'Share of the overall score that comes from the price sources of the markets.') },
  },

  letters: {
    label: 'Letter of the vault',
    description: 'The first threshold reached by the overall score gives the letter; below all of them it is an E. The letter cannot be better than the letter of the collateral axis or of the oracle axis. A weak curator then lowers it by one letter.',
    A: param(85, 'score', 'A', 'Overall score of at least this value.'),
    B: param(70, 'score', 'B', 'Overall score of at least this value.'),
    C: param(55, 'score', 'C', 'Overall score of at least this value.'),
    D: param(40, 'score', 'D', 'Overall score of at least this value.'),
    decimals: param(6, 'count', 'Score precision', 'Decimals kept on the overall score before it is compared with the thresholds.'),
  },

  shares: {
    label: 'From market qualities to an axis',
    description: 'For the collateral and oracle axes, the funds of the vault are split by quality. Ungraded funds are set aside, the remainder is scaled to 100%, and the first line that matches, from E to A, gives the letter of the axis. "More than" is strict.',
    maxUngraded: param(0.2, 'ratio', 'Ungraded limit', 'With more than this share of ungraded funds, the axis (and the vault) receives no letter.'),
    lowForE: param(0.25, 'ratio', 'E: low quality share', 'More than this share in low quality markets gives an E.'),
    lowForD: param(0.05, 'ratio', 'D: low quality share', 'More than this share in low quality markets gives a D.'),
    lowForC: param(0.01, 'ratio', 'C: low quality share', 'More than this share in low quality markets gives a C.'),
    middleForC: param(0.5, 'ratio', 'C: middle quality share', 'More than this share in middle quality markets also gives a C.'),
    middleForB: param(0.1, 'ratio', 'B: middle quality share', 'More than this share in middle quality markets gives a B. Everything else is an A.'),
    points: {
      label: 'Value of each axis letter',
      description: 'The letter of an axis becomes a score out of 100.',
      A: param(100, 'score', 'A', 'Score of an axis with this letter.'),
      B: param(80, 'score', 'B', 'Score of an axis with this letter.'),
      C: param(60, 'score', 'C', 'Score of an axis with this letter.'),
      D: param(40, 'score', 'D', 'Score of an axis with this letter.'),
      E: param(20, 'score', 'E', 'Score of an axis with this letter.'),
    },
    decimals: param(10, 'count', 'Share precision', 'Decimals kept on the shares before they are compared with the thresholds, so that a computer rounding error or a dust amount never changes a letter.'),
  },

  curator: {
    label: 'Curator axis: five yes / no checks',
    description: 'Each check gives all its points or none. A check without data is removed from the total. Yield and fees are not assessed.',
    pointsPerCheck: param(20, 'score', 'Points per check', 'Points of each check answered yes.'),
    minAgeDays: param(365, 'days', 'Track record', 'The curator’s oldest tracked vault is at least this old.'),
    minManagedUsd: param(10_000_000, 'usd', 'Assets under management', 'The curator’s tracked vaults hold at least this amount.'),
    exposedPoints: param(10, 'score', 'Exposed to an incident', 'Points kept when the incident registry records that the curator was exposed to an incident, with no quantified loss. A reported loss gives 0; an incident with no loss changes nothing.'),
    minTimelockDays: param(3, 'days', 'Timelock', 'The shortest relevant delay before the curator can increase risk is at least this long. If those powers have all been permanently renounced, the check is met.'),
    timelockV1: list(['timelock'], 'Relevant delays, V1 vaults', 'Delay assessed for a V1 vault.'),
    timelockV2: list(['increaseAbsoluteCap', 'increaseRelativeCap', 'addAdapter'], 'Relevant delays, V2 vaults', 'Functions assessed for a V2 vault: the shortest delay counts, excluding permanently renounced functions.'),
    maxMissing: param(2, 'count', 'Missing checks allowed', 'With more missing checks than this, the axis is ungraded.'),
    weakMax: param(60, 'score', 'Weak curator', 'A curator score of this value or less lowers the final letter by one, after the limit set by the collateral and oracle axes. An E stays an E, and an ungraded curator axis has no effect.'),
  },

  asset: {
    label: 'Market check 1: the collateral asset',
    description: 'Reliability and liquidity of the asset that secures the loans.',
    flaggedWarnings: list(['unrecognized_collateral_asset'], 'Morpho warnings on the asset', 'A market that carries one of these Morpho warnings has a low quality asset. So does an asset recorded as defaulted in the incident registry, or listed as suspended in the registry of suspended redemptions.'),
    stable: {
      label: 'Stablecoins',
      description: 'A stablecoin is assessed on its stability grade, assigned by a specialized external source that is not audited by this project. A stablecoin currently trading below its peg is low quality whatever its grade. Without a grade it is ungraded.',
      highGrades: list(['A+', 'A', 'A-', 'B+', 'B', 'B-'], 'High quality grades', 'Stability grades that make a stablecoin high quality.'),
      middleGrades: list(['C+', 'C', 'C-'], 'Middle quality grades', 'Stability grades that make a stablecoin middle quality.'),
      lowGrades: list(['D', 'F'], 'Low quality grades', 'Stability grades that make a stablecoin low quality.'),
      depegDirections: list(['below'], 'Depeg direction', 'Only a price below the peg counts. A price above it is not a depeg: tokens that earn interest rise in price.'),
    },
    depth: {
      label: 'Other assets: market depth',
      description: 'Any other asset is assessed on its market liquidity: half on its 24 h trading volume, half on how many days of trading the deposits on Morpho represent. Market depth goes from 0 to 100. Without a reliable volume, and for Pendle principal tokens (no method adopted yet), the asset is ungraded.',
      highMin: param(50, 'depth', 'High quality depth', 'A market depth of at least this value makes the asset high quality.'),
      middleMin: param(20, 'depth', 'Middle quality depth', 'A market depth of at least this value makes the asset middle quality; below it, low quality.'),
      volumeWeight: param(0.5, 'ratio', 'Weight of the volume', 'Share of the volume part in the market depth.'),
      ratioWeight: param(0.5, 'ratio', 'Weight of deposits / volume', 'Share of the deposits / volume part in the market depth.'),
      volumeFloorUsd: param(100_000, 'usd', 'Volume floor', '24 h volume at or below which the volume part is 0. Between the floor and the ceiling it follows the logarithm of the volume.'),
      volumeCeilingUsd: param(100_000_000, 'usd', 'Volume ceiling', '24 h volume at or above which the volume part is 100.'),
      ratioHalfDays: param(30, 'days', 'Half point of deposits / volume', 'The deposits / volume part is 50 when the deposits are worth this many days of trading, and 100 when they are negligible.'),
      ratioExponent: param(0.5, 'ratio', 'Exponent of deposits / volume', 'Softens the slope for large deposits: part = 100 × 0.5^((days / half point)^exponent).'),
    },
  },

  crashLoss: {
    label: 'Market check 2: stress resilience',
    description: 'The share of lender deposits that would be lost if the worst price decline of the past year recurred without any liquidation in the meantime. Existing bad debt counts as a minimum. When the collateral and the loan track the same currency, only existing bad debt counts. If it cannot be measured, the check is ungraded.',
    highBelow: param(0.02, 'ratio', 'High quality loss', 'A loss below this share of the money lent is high quality.'),
    middleBelow: param(0.1, 'ratio', 'Middle quality loss', 'A loss below this share is middle quality; at or above it, low quality.'),
    minBadDebtUsd: param(1, 'usd', 'Minimum bad debt', 'Bad debt (borrowed money no longer covered by collateral) below this amount is ignored.'),
    windowDays: param(7, 'days', 'Length of the fall', 'The worst fall of the collateral price, measured against the loan asset, over at most this many days.'),
    lookbackDays: param(365, 'days', 'Price history', 'How far back the worst fall is searched.'),
    minPoints: param(60, 'days', 'Minimum history', 'Below this number of days with a price for both assets, the fall is not measured.'),
    maxDailyPriceFactor: param(10, 'multiple', 'Suspicious price jump', 'A price that changes by more than this factor between two points is examined. A collapse that lasts until today and matches the current price is kept; a spike that goes back to the previous level is ignored; anything else makes the history unusable.'),
    unitErrorFactor: param(1000, 'multiple', 'Unit error', 'A jump of at least this factor is a data error: only the prices that match the current price are kept.'),
    lifMax: param(1.15, 'multiple', 'Maximum liquidation bonus', 'Morpho formula: bonus = min(1.15, 1 / (0.3 × LLTV + 0.7)), LLTV being the market’s borrowing limit. The liquidator takes it out of the collateral.'),
    lifCursor: param(0.3, 'ratio', 'Liquidation bonus cursor', 'The 0.3 coefficient of the same formula.'),
    nonComparablePegs: list(['VAR', 'OTHER'], 'Pegs that never match', 'Reference currencies that are not a real currency: two assets with these pegs never count as following the same currency.'),
  },

  oracle: {
    label: 'Market check 3: the price oracle',
    description: 'The oracle supplies the price of the collateral to the market. An incorrect price may leave loans insufficiently covered.',
    flaggedWarnings: list(['unrecognized_oracle', 'incorrect_oracle_configuration'], 'Low quality warnings', 'A market whose oracle carries one of these Morpho warnings is low quality.'),
    uncertainTypes: list(['Unknown', 'CustomOracle'], 'Middle quality types', 'An oracle whose type is one of these is middle quality. A type missing from the data is ungraded. Any other type is high quality.'),
  },

  market: {
    label: 'Rating of a market',
    description: 'A market has four components: bad debt risk, collateral quality, oracle and loan currency. Its letter is the worst of the four. A measured E gives an E even if another component is missing; otherwise a missing component leaves the market ungraded. Vault ratings do not use this letter.',
    fallDays: param(1, 'days', 'Length of the decline', 'The worst decline of the collateral price, measured against the loan asset, over at most this many days. Price history and data cleaning are those of market check 2.'),
    minSaleShare: param(0.1, 'ratio', 'Minimum debt to liquidate', 'The debt that becomes liquidatable after the decline is taken as at least this share of all the debt of the market.'),
    saleParts: param(10, 'count', 'Number of sales', 'The collateral is sold in this many equal parts, spread over the day. The cost of a sale is measured on one part.'),
    recovery: {
      label: 'Bad debt risk: share of the loan recovered',
      description: 'For a loan at the liquidation threshold (LLTV) when the decline occurs: recovery = (1 - decline) / LLTV × min(1 / liquidation bonus, 1 - sale cost). For an exit listed in the registry, its total cost replaces the sale cost.',
      A: param(1, 'ratio', 'A', 'Recovery of at least this share.'),
      B: param(0.9, 'ratio', 'B', 'Recovery of at least this share.'),
      C: param(0.85, 'ratio', 'C', 'Recovery of at least this share.'),
      D: param(0.75, 'ratio', 'D', 'Recovery of at least this share. Below it, E.'),
    },
    exits: {
      label: 'Other ways to sell the collateral',
      description: 'A manually maintained registry lists assets that can be moved to another chain or redeemed with their issuer. The bad debt risk uses the exit that gives the best letter, then the highest recovery. The decline is measured over the usual length plus the delay of the exit. The cost is the fee, plus the sale cost on the other chain or of the asset received.',
      maxDelayDays: param(7, 'days', 'Longest delay', 'An exit that takes longer is not used.'),
      restrictedLetter: letter('C', 'Restricted exit', 'Best bad debt letter that an exit open only to approved holders can give.'),
      convertBelowDays: param(1, 'days', 'Conversion', 'A collateral that anyone can convert into another asset in less than this time, within the daily limit, is rated as the asset it becomes.'),
      handQuotePegs: list(['USD'], 'Currency of recorded quotes', 'Sale quotes recorded by hand are in this currency. They are used only for a loan in the same currency.'),
      recheckDays: param(90, 'days', 'Age of an entry', 'An entry checked longer ago than this is reported when ratings are computed. It is still used.'),
    },
    checks: {
      label: 'Letter of a check',
      description: 'Best letter allowed by a high, middle or low check. Applies to the oracle, to the loan currency, to a stablecoin used as collateral, to an asset in default, suspended or flagged by Morpho, and to market check 2 as a limit on bad debt risk.',
      high: letter('A', 'High', 'Letter of a high check.'),
      middle: letter('C', 'Middle', 'Letter of a middle check.'),
      low: letter('E', 'Low', 'Letter of a low check.'),
    },
    depth: {
      label: 'Letter of the market depth',
      description: 'Best letter allowed by the market depth of a collateral that is not a stablecoin. Less severe than a check, because the cost of a sale already counts in bad debt risk.',
      high: letter('A', 'High', 'Letter of a high market depth.'),
      middle: letter('B', 'Middle', 'Letter of a middle market depth.'),
      low: letter('C', 'Low', 'Letter of a low market depth.'),
    },
  },

  withdrawals: {
    label: 'Withdrawal notice (no effect on the letter)',
    description: 'A separate notice: the letter never depends on it.',
    blockedBelow: param(0.01, 'ratio', 'Blocked withdrawals', 'Withdrawals are shown as blocked when less than this share of the vault can currently be withdrawn.'),
  },
};

export type Config = typeof config;
