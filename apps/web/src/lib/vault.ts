// Display helpers for a vault page. No rating here: it only groups and words what the scoring produces.
import type { Config } from '@morphowatcher/core/config.ts';
import type { Check, Letter, MarketRating, Quality, VaultData, VaultMarket, VaultScore } from '@morphowatcher/core/types.ts';
import { LETTERS, scoreLetter } from '@morphowatcher/core/scoring/quality.ts';
import { fmtNum } from './format.ts';
import { QUALITY_ORDER } from './grade.ts';
import { siteConfig } from './site-config.ts';

/** One line of the vault: a market, its cash, or what could not be read. */
export interface ExposureRow {
  kind: 'market' | 'cash' | 'unreadable';
  market: VaultMarket | null;
  share: number;
  quality: Quality;
  supplyUsd: number | null;
}

export function exposure(v: VaultData, s: VaultScore): ExposureRow[] {
  const rows: ExposureRow[] = s.markets.map((m) => {
    const allocs = v.allocations.filter((a) => a.market === m.market);
    return {
      kind: 'market', market: m, share: m.share, quality: m.quality,
      supplyUsd: allocs.length > 0 && allocs.every((a) => Number.isFinite(a.supplyUsd)) ? allocs.reduce((t, a) => t + a.supplyUsd, 0) : null,
    };
  });
  const amount = (share: number) => (v.tvlUsd !== null ? share * v.tvlUsd : null);
  if (s.idleShare > 0) rows.push({ kind: 'cash', market: null, share: s.idleShare, quality: s.currency.quality, supplyUsd: amount(s.idleShare) });
  if (s.unreadableShare > 0) rows.push({ kind: 'unreadable', market: null, share: s.unreadableShare, quality: 'ungraded', supplyUsd: amount(s.unreadableShare) });
  return rows.sort((a, b) => b.share - a.share);
}

/** Rows grouped Low / Middle / Ungraded / High; empty groups are left out. */
export function byQuality(rows: ExposureRow[]): { quality: Quality; share: number; rows: ExposureRow[] }[] {
  return QUALITY_ORDER.map((quality) => {
    const rs = rows.filter((r) => r.quality === quality);
    return { quality, share: rs.reduce((t, r) => t + r.share, 0), rows: rs };
  }).filter((g) => g.rows.length > 0);
}

/** Why a market has its quality in this vault: the checks that set it, then the currency if it does. */
export function reasonsOf(m: VaultMarket, r: MarketRating | null, currency: Check): string[] {
  if (!r) return ['This market is missing from the data. Its quality cannot be assessed.'];
  const out = Object.values(r.checks).filter((c) => c.quality === m.quality).map((c) => c.reason);
  if (currency.quality === m.quality && m.quality !== 'high' && !out.includes(currency.reason)) out.push(`Vault currency: ${currency.reason}`);
  return out;
}

/** What the letter and the headings do not say, or null. */
export function note(cfg: Config, s: VaultScore, currency: string): string | null {
  if (s.currency.quality === 'low') return `All markets are rated low quality because the vault lends ${currency}. ${s.currency.reason}`;
  if (s.unreadableShare >= 0.9995) return 'The allocation of this vault could not be read. No rating can be assigned.';
  if (s.letter === null) return `No rating can be assigned because more than ${fmtNum(cfg.shares.maxUngraded.value * 100, 1)}% of the vault is ungraded.`;
  if (s.idleShare >= siteConfig.cashMarkerMinShare) return 'Most of this vault is held in unallocated cash. The rating may change once the curator allocates these funds.';
  return null;
}

/** Letter after the limit set by collateral and oracle, before the weak curator rule. */
export function limitedLetter(s: VaultScore): Letter | null {
  return s.letter !== null && s.loweredByCurator ? LETTERS[LETTERS.indexOf(s.letter) - 1]! : s.letter;
}

/** How the overall score, the limit and the curator rule give the letter: one short sentence each, only when it applies. */
export function letterReason(cfg: Config, s: VaultScore): string {
  if (s.letter === null || s.overall === null) return '';
  const A = cfg.axes;
  const { collateral, oracle } = s.axes;
  const before = scoreLetter(cfg, s.overall);
  const limited = limitedLetter(s);
  const out = [`The average of ${fmtNum(s.overall, 1)} corresponds to ${before}.`];
  if (limited !== before) {
    const by = [collateral.letter === limited ? A.collateral.label.toLowerCase() : null, oracle.letter === limited ? A.oracle.label.toLowerCase() : null].filter((x) => x !== null);
    out.push(`The rating cannot exceed that of the ${by.join(' or the ')}, which is ${limited}.`);
  }
  if (s.loweredByCurator) out.push(`A curator score of ${fmtNum(cfg.curator.weakMax.value)} or less lowers the rating by one letter, to ${s.letter}.`);
  return out.join(' ');
}

/** Weights used for this vault: without a curator axis, the other two share its weight. */
export function effectiveWeights(cfg: Config, s: VaultScore): { collateral: number; curator: number; oracle: number } {
  const w = { collateral: cfg.axes.collateral.weight.value, curator: s.axes.curator.score === null ? 0 : cfg.axes.curator.weight.value, oracle: cfg.axes.oracle.weight.value };
  const t = w.collateral + w.curator + w.oracle;
  return { collateral: w.collateral / t, curator: w.curator / t, oracle: w.oracle / t };
}
