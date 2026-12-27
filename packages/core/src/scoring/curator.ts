// Axe curateur : cinq questions oui / non. Et faits affichés (bad debt), sans effet sur les notes.
import type { CuratorAxis, CuratorCheck, CuratorData, CuratorFacts, VaultData } from '../types.js';
import { market, type Ctx } from './context.js';
import { DAY_SECONDS, num, sum, toSeconds, usd } from './math.js';

const days = (d: number) => `${num(d, d < 10 ? 1 : 0)} day${d === 1 ? '' : 's'}`;

/** Délai pertinent le plus court ; `none` : pouvoirs tous abandonnés ; null : aucune donnée. */
export function shortestTimelock(ctx: Ctx, v: VaultData): number | 'none' | null {
  const K = ctx.cfg.curator;
  const names = (v.version === 'v1' ? K.timelockV1 : K.timelockV2).values;
  const relevant = v.timelocks.filter((t) => names.includes(t.name));
  if (relevant.length === 0) return null;
  const live = relevant.filter((t) => !(v.version === 'v2' && t.abdicated));
  return live.length === 0 ? 'none' : Math.min(...live.map((t) => t.seconds));
}

export function curatorAxis(ctx: Ctx, v: VaultData): CuratorAxis {
  const K = ctx.cfg.curator;
  const full = K.pointsPerCheck.value;
  const c = ctx.snap.curators.find((x) => x.id === v.curatorId) ?? null;
  const yes = (ok: boolean) => (ok ? full : 0);
  const checks: CuratorCheck[] = [];
  const add = (id: CuratorCheck['id'], points: number | null, reason: string) => checks.push({ id, points, reason });

  if (!c) add('verified', null, 'The curator is missing from the data. Its verification status cannot be assessed.');
  else add('verified', yes(c.verified), c.verified ? 'The curator is verified by Morpho.' : c.known ? 'The curator is not verified by Morpho.' : 'The curator is not verified by Morpho. Its address is not listed in the Morpho registry.');

  if (!c || c.oldestVaultAt === null) add('age', null, 'The age of the oldest tracked vault is unavailable. The track record cannot be assessed.');
  else {
    const age = Math.floor(Math.max(0, ctx.now - toSeconds(c.oldestVaultAt)) / DAY_SECONDS);
    add('age', yes(age >= K.minAgeDays.value), `The oldest tracked vault is ${days(age)} old (minimum: ${K.minAgeDays.value} days).`);
  }

  if (!c || typeof c.aumUsd !== 'number' || !Number.isFinite(c.aumUsd)) add('managed', null, 'The amount under management is unavailable. The scale of the curator cannot be assessed.');
  else add('managed', yes(c.aumUsd >= K.minManagedUsd.value), `The curator manages ${usd(c.aumUsd)} in tracked vaults (minimum: ${usd(K.minManagedUsd.value)}).`);

  const impacts = ctx.incidents.flatMap((i) => i.curators.filter((x) => x.id === v.curatorId).map((x) => x.impact));
  if (impacts.includes('loss')) add('incidents', 0, 'The incident registry records a loss involving this curator.');
  else if (impacts.includes('exposed')) add('incidents', K.exposedPoints.value, 'The incident registry records the exposure of this curator to an incident, with no quantified loss.');
  else add('incidents', full, 'The incident registry records no loss involving this curator.');

  const tl = shortestTimelock(ctx, v);
  if (tl === null) add('timelock', null, 'The timelock of this vault is missing from the data. The delay before a risk increase cannot be assessed.');
  else if (tl === 'none') add('timelock', full, 'The curator has permanently renounced the powers that increase risk.');
  else add('timelock', yes(tl >= K.minTimelockDays.value * DAY_SECONDS), tl === 0 ? `The curator can increase risk without delay (minimum: ${days(K.minTimelockDays.value)}).`
    : `The curator must observe a delay of ${days(tl / DAY_SECONDS)} before increasing risk (minimum: ${days(K.minTimelockDays.value)}).`);

  const got = checks.filter((x) => x.points !== null);
  const score = checks.length - got.length > K.maxMissing.value ? null : (100 * sum(got.map((x) => x.points!))) / (full * got.length);
  return { score, checks };
}

/** Bad debt attribuable au curateur, au prorata de ses dépôts, sans double compte V2 -> V1 du même curateur. */
function badDebtOf(ctx: Ctx, c: CuratorData): { unrealized: number; realized: number; partial: boolean } {
  const own = new Set(c.vaults);
  let unrealized = 0, realized = 0, partial = false;
  for (const v of ctx.snap.vaults) {
    if (!own.has(v.key)) continue;
    for (const a of v.allocations) {
      if (a.market === null || !(a.share > 0)) continue;
      if (typeof a.supplyUsd !== 'number') { partial = true; continue; }
      if (a.via.some((k) => k !== v.key && own.has(k))) continue; // déjà compté par le vault V1 du même curateur
      const m = market(ctx, a.market);
      if (!m || m.collateral === null) continue;
      if (m.supplyUsd === null || m.supplyUsd <= 0) { partial = true; continue; }
      const f = Math.min(1, a.supplyUsd / m.supplyUsd);
      if (m.unrealizedBadDebtUsd === null) partial = true; else unrealized += m.unrealizedBadDebtUsd * f;
      if (m.realizedBadDebtUsd === null) partial = true; else realized += m.realizedBadDebtUsd * f;
    }
  }
  return { unrealized, realized, partial };
}

export function curatorFacts(ctx: Ctx, id: string): CuratorFacts {
  const c = ctx.snap.curators.find((x) => x.id === id);
  const incidents = ctx.incidents.filter((i) => i.curators.some((x) => x.id === id)).map((i) => i.id);
  // Curateur cité par un vault mais absent des données : ses vaults sont inconnus, rien n'est inventé.
  const bd = c ? badDebtOf(ctx, c) : { unrealized: 0, realized: 0, partial: true };
  return { id, incidents, unrealizedBadDebtUsd: bd.unrealized, realizedBadDebtUsd: bd.realized, partial: bd.partial };
}
