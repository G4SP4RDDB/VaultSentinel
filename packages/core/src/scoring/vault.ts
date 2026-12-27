// Note d'un vault : trois axes (collatéral, curateur, oracle), moyenne pondérée, lettre bornée par le collatéral et l'oracle, puis abaissée d'un cran si le curateur est faible.
import type { Config } from '../config.js';
import type { Key, MarketRating, Quality, ShareAxis, Shares, VaultData, VaultMarket, VaultScore, Withdrawals } from '../types.js';
import { market, type Ctx } from './context.js';
import { curatorAxis } from './curator.js';
import { currencyCheck } from './market.js';
import { round, sum } from './math.js';
import { combine, finalLetter, overallScore, scoreLetter, shareLetter } from './quality.js';

export function withdrawalsOf(ctx: Ctx, v: Pick<VaultData, 'tvlUsd' | 'withdrawableUsd'>): Withdrawals {
  const w = v.withdrawableUsd;
  if (w === null || v.tvlUsd === null || !(v.tvlUsd > 0)) return { status: 'unknown', withdrawableUsd: w, shareOfTvl: null };
  const share = w / v.tvlUsd;
  return { status: share < ctx.cfg.withdrawals.blockedBelow.value ? 'blocked' : 'open', withdrawableUsd: w, shareOfTvl: share };
}

/** Parts par qualité, arrondies ; `base` : total auquel les parts sont rapportées. */
function sharesOf(cfg: Config, items: { quality: Quality; share: number }[], base = 1): Shares {
  const part = (q: Quality) => round(sum(items.filter((x) => x.quality === q).map((x) => x.share)) / base, cfg.shares.decimals.value);
  return { high: part('high'), middle: part('middle'), low: part('low'), ungraded: part('ungraded') };
}

function shareAxis(cfg: Config, shares: Shares): ShareAxis {
  const letter = shareLetter(cfg, shares);
  return { score: letter === null ? null : cfg.shares.points[letter].value, letter, shares };
}

export function rateVault(ctx: Ctx, v: VaultData, ratings: Record<Key, MarketRating>): VaultScore {
  const cfg = ctx.cfg;
  const currency = currencyCheck(ctx, v.asset);
  let idle = Math.max(0, v.idleShare);
  let unreadable = Math.max(0, v.unknownShare);
  const byMarket = new Map<Key, number>(); // un même marché peut être atteint par plusieurs chemins
  for (const a of v.allocations) {
    if (a.market === null || !(a.share > 0)) continue; // null : déjà compté dans idleShare / unknownShare
    const m = market(ctx, a.market);
    if (m && m.collateral === null) idle += a.share;
    else byMarket.set(a.market, (byMarket.get(a.market) ?? 0) + a.share);
  }
  let total = idle + unreadable + sum([...byMarket.values()]);
  if (!(total > 0)) { unreadable = 1; total = 1; }
  idle /= total;
  unreadable /= total;

  const lent = [...byMarket].map(([key, s]) => ({ key, share: s / total, r: ratings[key] ?? null }))
    .sort((a, b) => b.share - a.share || a.key.localeCompare(b.key));
  const markets: VaultMarket[] = lent.map(({ key, share, r }) => ({
    market: key, share, quality: combine(r?.quality ?? 'ungraded', currency.quality), marketQuality: r?.quality ?? null,
  }));
  const rest = [{ quality: currency.quality, share: idle }, { quality: 'ungraded' as const, share: unreadable }];

  // Collatéral : actif, krach et monnaie. Fonds inactifs : qualité de la monnaie.
  const collateral = shareAxis(cfg, sharesOf(cfg, [
    ...lent.map(({ share, r }) => ({ share, quality: combine(r?.checks.asset.quality ?? 'ungraded', r?.checks.crashLoss.quality ?? 'ungraded', currency.quality) })), ...rest,
  ]));
  // Oracle : seulement l'argent prêté ; sous la précision des parts, rien n'est prêté.
  const lentShare = sum(lent.map((x) => x.share)) + unreadable;
  const oracle: ShareAxis = round(lentShare, cfg.shares.decimals.value) > 0
    ? shareAxis(cfg, sharesOf(cfg, [...lent.map(({ share, r }) => ({ share, quality: r?.checks.oracle.quality ?? ('ungraded' as const) })), rest[1]!], lentShare))
    : { score: cfg.shares.points.A.value, letter: 'A', shares: { high: 0, middle: 0, low: 0, ungraded: 0 } };
  const curator = curatorAxis(ctx, v);

  const shares = sharesOf(cfg, [...markets, ...rest]);
  const overall = overallScore(cfg, { collateral: collateral.score, curator: curator.score, oracle: oracle.score });
  const { letter, loweredByCurator } = finalLetter(cfg, { overall, collateral: collateral.letter, oracle: oracle.letter, curator: curator.score, shares });
  return {
    key: v.key, letter, overall: letter === null ? null : overall, letterBeforeLimit: letter === null ? null : scoreLetter(cfg, overall!), loweredByCurator,
    axes: { collateral, curator, oracle }, shares, currency, idleShare: idle, unreadableShare: unreadable, markets, withdrawals: withdrawalsOf(ctx, v),
  };
}
