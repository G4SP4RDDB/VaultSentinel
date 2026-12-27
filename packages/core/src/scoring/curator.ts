import type { CuratorData, CuratorScore, VaultData } from '../types.js';
import { prorate, toAlert, unavailable, type Pen } from './alerts.js';
import { market, type Ctx } from './context.js';
import { DAY_SECONDS, days, duration, interpolate, pct, round, sum, toSeconds, usd } from './math.js';

const AX = 'curator' as const;

const IMPACT_TEXT: Record<string, string> = {
  loss: 'is among the curators whose depositors suffered reported losses or bad debt',
  exposed: 'was exposed, with no quantified loss',
  no_loss: 'was involved, with no reported loss',
};

function enDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(t));
}

export interface CuratorEval { id: string; pens: Pen[]; incidents: string[]; unrealizedBadDebtUsd: number; realizedBadDebtUsd: number }

/** Bad debt attribuable au curateur, au prorata de ses dépôts, sans double compte V2 -> V1 du même curateur. */
function curatorBadDebt(ctx: Ctx, c: CuratorData) {
  const own = new Set(c.vaults);
  let unrealized = 0, realized = 0, missingU = false, missingR = false;
  for (const v of ctx.snap.vaults) {
    if (!own.has(v.key)) continue;
    for (const a of v.allocations) {
      if (a.market === null || !(a.share > 0)) continue;
      if (typeof a.supplyUsd !== 'number') { missingU = missingR = true; continue; }
      if (a.via.some((k) => k !== v.key && own.has(k))) continue; // déjà compté par le vault V1 du même curateur
      const m = market(ctx, a.market);
      if (!m || m.collateral === null) continue;
      if (m.supplyUsd === null || m.supplyUsd <= 0) { missingU = missingR = true; continue; }
      const f = Math.min(1, a.supplyUsd / m.supplyUsd);
      if (m.unrealizedBadDebtUsd === null) missingU = true; else unrealized += m.unrealizedBadDebtUsd * f;
      if (m.realizedBadDebtUsd === null) missingR = true; else realized += m.realizedBadDebtUsd * f;
    }
  }
  return { unrealized, realized, missingU, missingR };
}

export function evalCurator(ctx: Ctx, id: string): CuratorEval {
  const hit = ctx.cache.get(`c:${id}`) as CuratorEval | undefined;
  if (hit) return hit;
  const K = ctx.cfg.curator;
  const c = ctx.snap.curators.find((x) => x.id === id) ?? null;
  const pens: Pen[] = [];
  let ub = 0, rb = 0;
  const incidentIds: string[] = [];
  if (!c) {
    pens.push(unavailable(`${AX}.registry`, AX, `curator "${id}" missing from curator data`));
  } else {
    const who = c.name;
    const ap = interpolate(K.aum, c.aumUsd);
    if (ap > 0) pens.push({ id: `${AX}.aum`, axis: AX, market: null, value: c.aumUsd, points: ap, message: `${who} manages ${usd(c.aumUsd)} across tracked vaults` });
    if (c.oldestVaultAt === null) pens.push(unavailable(`${AX}.age`, AX, `track record of ${who}`));
    else {
      const age = Math.max(0, (ctx.now - toSeconds(c.oldestVaultAt)) / DAY_SECONDS);
      const p = interpolate(K.age, age);
      if (p > 0) pens.push({ id: `${AX}.age`, axis: AX, market: null, value: age, points: p, message: `${who}: oldest vault created ${days(age)} ago` });
    }
    if (!c.verified) pens.push({ id: `${AX}.unverified`, axis: AX, market: null, value: null, points: K.unverified.value, message: `${who} is not a Morpho-verified curator` });
    if (!c.known) pens.push({ id: `${AX}.unknown`, axis: AX, market: null, value: null, points: K.unknown.value, message: `${who}: address not in Morpho's curator registry` });

    const bd = curatorBadDebt(ctx, c);
    ub = bd.unrealized; rb = bd.realized;
    for (const [kind, v, cv, label, missing] of [
      ['unrealized', bd.unrealized, K.badDebtUnrealized, 'unrealized', bd.missingU],
      ['realized', bd.realized, K.badDebtRealized, 'realized', bd.missingR],
    ] as const) {
      if (missing) pens.push(unavailable(`${AX}.bad-debt-${kind}-missing`, AX, `${label} bad debt for some of ${who}'s markets`));
      if (v < ctx.cfg.collateral.badDebt.minAlertUsd.value) continue;
      const r = c.aumUsd > 0 ? v / c.aumUsd : Infinity;
      const p = interpolate(cv, r);
      if (p > 0) pens.push({ id: `${AX}.bad-debt-${kind}`, axis: AX, market: null, value: Number.isFinite(r) ? r : null, points: p, message: `${who}: ${usd(v)} of ${label} bad debt pro rata to its deposits, ${Number.isFinite(r) ? `${pct(r)} of` : 'more than'} its assets under management` });
    }

    // Incidents : pénalité selon l'impact (config), demi-vie depuis generatedAt, total plafonné (réduction au prorata).
    const inc = ctx.incidents.filter((i) => i.curators.some((x) => x.id === c.id));
    const raw = inc.map((i) => {
      const entry = i.curators.find((x) => x.id === c.id)!;
      const t = Date.parse(i.date) / 1000;
      const age = Number.isFinite(t) ? Math.max(0, (ctx.now - t) / DAY_SECONDS) : 0;
      const base = K.incidents.impact.values[entry.impact];
      return { i, entry, age, base, p: (base ?? 0) * 0.5 ** (age / K.incidents.halfLifeDays.value) };
    });
    const tot = sum(raw.map((r) => r.p));
    const k = tot > K.incidents.max.value ? K.incidents.max.value / tot : 1;
    for (const r of raw) {
      incidentIds.push(r.i.id);
      const what = IMPACT_TEXT[r.entry.impact] ?? `has unrecognized impact "${r.entry.impact}", counted as 0 points`;
      const decay = r.p > 0 && r.age > 0 ? `, penalty halved every ${K.incidents.halfLifeDays.value} days` : '';
      pens.push({
        id: `${AX}.incident:${r.i.id}`, axis: AX, market: null, value: r.age, points: r.p * k,
        severity: r.p > 0 ? undefined : 'info',
        message: `incident of ${enDate(r.i.date)}, "${r.i.title}": ${who} ${what}, according to the incident registry${decay}${k < 1 ? ' [reduced: incident cap]' : ''}`,
      });
    }
  }
  const res: CuratorEval = { id, pens, incidents: incidentIds, unrealizedBadDebtUsd: ub, realizedBadDebtUsd: rb };
  ctx.cache.set(`c:${id}`, res);
  return res;
}

export function curatorScore(ctx: Ctx, id: string): CuratorScore {
  const e = evalCurator(ctx, id);
  const pens = prorate(e.pens);
  const d = ctx.cfg.rounding.decimals.value;
  return {
    id, score: round(100 - sum(pens.map((p) => p.points)), d),
    alerts: pens.map((p) => toAlert(ctx.cfg, p, round(p.points, d), 0)),
    incidents: e.incidents, unrealizedBadDebtUsd: e.unrealizedBadDebtUsd, realizedBadDebtUsd: e.realizedBadDebtUsd,
  };
}

export function timelockPen(ctx: Ctx, v: VaultData): Pen | null {
  const T = ctx.cfg.curator.timelock;
  const names = v.version === 'v1' ? T.v1Names.values : T.v2Names.values;
  const relevant = v.timelocks.filter((t) => names.includes(t.name));
  if (relevant.length === 0) return unavailable(`${AX}.timelock`, AX, 'vault timelock');
  const live = relevant.filter((t) => !(v.version === 'v2' && t.abdicated));
  if (live.length === 0) return null; // toutes les fonctions sensibles sont abdiquées : plus de changement possible
  const shortest = live.reduce((a, b) => (b.seconds < a.seconds ? b : a));
  const d = shortest.seconds / DAY_SECONDS;
  const p = interpolate(T.curve, d);
  if (p <= 0) return null;
  const what = v.version === 'v1' ? 'timelock' : `shortest timelock (${shortest.name})`;
  return { id: `${AX}.timelock`, axis: AX, market: null, value: shortest.seconds, points: p, message: `${what} of ${shortest.seconds === 0 ? 'zero' : duration(shortest.seconds)}: depositors have little time to exit before a risk change` };
}
