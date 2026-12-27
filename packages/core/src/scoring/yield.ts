import type { VaultData } from '../types.js';
import { unavailable, type Pen } from './alerts.js';
import type { Element } from './collateral.js';
import { market, type Ctx } from './context.js';
import { DAY_SECONDS, apyPoints, interpolate, median, num, pct, stdev, toSeconds } from './math.js';

const AX = 'yield' as const;

export function yieldPens(ctx: Ctx, v: VaultData, elements: Element[]): Pen[] {
  const Y = ctx.cfg.yield;
  const pens: Pen[] = [];
  const { current, avg30d, avg90d, rewards } = v.apy;

  // Part des rewards. `rewards` est l'APY apporté par les rewards ; la base est l'APY net hors rewards
  // courant, ou à défaut la moyenne 30 jours (mentionné dans l'alerte).
  const base = current ?? avg30d;
  const baseLabel = current !== null ? '' : ', base: 30-day average APY, current APY unavailable';
  if (rewards === null || base === null) pens.push(unavailable(`${AX}.rewards`, AX, 'share of rewards in the yield'));
  else if (rewards > 0) {
    const total = Math.max(0, base) + rewards;
    const share = total > 0 ? rewards / total : 0;
    const p = interpolate(Y.rewardsShare, share);
    if (p > 0) pens.push({ id: `${AX}.rewards`, axis: AX, market: null, value: share, points: p, message: `${pct(share)} of the yield comes from rewards (${pct(rewards)} of ${pct(total)}${baseLabel})` });
  }

  // Pic
  if (current === null) pens.push(unavailable(`${AX}.spike`, AX, 'current APY'));
  else {
    let worst: { ratio: number; ref: string; avg: number } | null = null;
    for (const [avg, ref] of [[avg30d, '30 days'], [avg90d, '90 days']] as const) {
      if (avg === null) continue;
      if (current - avg < Y.spike.minGap.value) continue;
      const ratio = avg > 0 ? current / avg : Infinity;
      if (!worst || ratio > worst.ratio) worst = { ratio, ref, avg };
    }
    if (avg30d === null && avg90d === null) pens.push(unavailable(`${AX}.spike`, AX, '30- and 90-day average APY'));
    if (worst) {
      const p = interpolate(Y.spike.curve, worst.ratio);
      if (p > 0) pens.push({ id: `${AX}.spike`, axis: AX, market: null, value: worst.ratio, points: p, message: `yield spike: current APY ${pct(current)} versus a ${pct(worst.avg)} average over ${worst.ref}${Number.isFinite(worst.ratio) ? ` (${num(worst.ratio, 1)}x)` : ''}` });
    }
  }

  // Surplus par rapport aux pairs du même actif (adresse + chaîne)
  if (avg30d === null) pens.push(unavailable(`${AX}.surplus`, AX, '30-day average APY'));
  else {
    const peers = ctx.snap.vaults.filter((o) => o.key !== v.key && o.asset === v.asset && o.apy.avg30d !== null).map((o) => o.apy.avg30d!);
    if (peers.length >= Y.surplus.minPeers.value) {
      const med = median(peers);
      const surplus = avg30d - med;
      const p = interpolate(Y.surplus.curve, surplus);
      if (p > 0) pens.push({ id: `${AX}.surplus`, axis: AX, market: null, value: surplus, points: p, message: `30-day APY ${pct(avg30d)}, ${apyPoints(surplus)} above the median of ${peers.length} vaults on the same asset (${pct(med)})` });
    }
  }

  // Concentration des emprunteurs
  const mkts = elements.filter((e) => e.eval !== null);
  if (mkts.length > 0) {
    let ws = 0, hs = 0, missing = 0;
    let top: { name: string; hhi: number; w: number } | null = null;
    for (const e of mkts) {
      const m = market(ctx, e.market)!;
      if (m.borrowUsd === 0) continue;
      if (m.borrowHhi === null) { missing += e.w; continue; }
      ws += e.w; hs += e.w * m.borrowHhi;
      if (!top || m.borrowHhi * e.w > top.hhi * top.w) top = { name: e.eval!.name, hhi: m.borrowHhi, w: e.w };
    }
    if (ws > 0) {
      const h = hs / ws;
      const p = interpolate(Y.hhi, h);
      if (p > 0) pens.push({ id: `${AX}.hhi`, axis: AX, market: null, value: h, points: p, message: `concentrated borrowers: weighted HHI ${num(h, 2)}${top ? `, ${num(top.hhi, 2)} on ${top.name}` : ''}` });
    }
    if (missing > 0) pens.push(unavailable(`${AX}.hhi-missing`, AX, `borrower concentration of markets making up ${pct(missing)} of the vault`));
  }

  // Volatilité de l'APY quotidien
  const since = ctx.now - Y.volatility.windowDays.value * DAY_SECONDS;
  const daily = v.apy.daily.filter((d) => toSeconds(d.t) >= since && toSeconds(d.t) <= ctx.now).map((d) => d.apy);
  if (daily.length < Y.volatility.minPoints.value) pens.push(unavailable(`${AX}.volatility`, AX, `APY volatility (${daily.length} days, ${Y.volatility.minPoints.value} required)`));
  else {
    const sd = stdev(daily);
    const p = interpolate(Y.volatility.curve, sd);
    if (p > 0) pens.push({ id: `${AX}.volatility`, axis: AX, market: null, value: sd, points: p, message: `unstable APY: standard deviation of ${apyPoints(sd)} over ${Y.volatility.windowDays.value} days` });
  }
  return pens;
}
