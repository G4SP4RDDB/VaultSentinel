import type { Key, VaultData } from '../types.js';
import { unavailable, type Pen } from './alerts.js';
import type { Element } from './collateral.js';
import { activeDownDepeg, asset, market, normGrade, type Ctx, type Suspension } from './context.js';
import { DAY_SECONDS, dateEn, num, pct, usd } from './math.js';

export interface VaultCap { id: string; max: number; message: string }

/** Plafonds du vault déclenchés (qu'ils s'appliquent ou non), plus les alertes de données manquantes. */
export function vaultCaps(ctx: Ctx, v: VaultData, elements: Element[]): { caps: VaultCap[]; info: Pen[] } {
  const V = ctx.cfg.vaultCaps;
  const caps: VaultCap[] = [];
  const info: Pen[] = [];
  const mkts = elements.filter((e) => e.eval !== null);

  // Avertissement RED de Morpho
  if (v.warnings === null) info.push(unavailable('cap.red-warning', 'cap', 'Morpho vault warnings'));
  else {
    const red = v.warnings.filter((w) => w.level === 'RED');
    const infoOnly = (t: string) => V.redInfoOnly.values.includes(t.toLowerCase());
    const capping = red.filter((w) => !infoOnly(w.type));
    const soft = red.filter((w) => infoOnly(w.type));
    if (capping.length > 0) caps.push({ id: 'cap.red-warning', max: V.redWarning.value, message: `Morpho red warning: ${capping.map((w) => w.type).join(', ')}` });
    if (soft.length > 0) info.push({ id: 'cap.red-warning-info', axis: 'cap', market: null, value: null, points: 0, severity: 'info', message: `Morpho red warning without a cap: ${soft.map((w) => w.type === 'deposit_disabled' ? 'deposits closed (deposit_disabled)' : w.type).join(', ')}; funds already deposited are not affected` });
  }

  // Collatéral non reconnu
  let unrec = 0, unrecMissing = 0;
  for (const e of mkts) {
    const m = market(ctx, e.market)!;
    if (m.warnings === null) { unrecMissing += e.w; continue; }
    if (m.warnings.some((w) => V.unrecognizedCollateral.types.values.includes(w.type.toLowerCase()))) unrec += e.w;
  }
  if (unrec > V.unrecognizedCollateral.minShare.value) caps.push({ id: 'cap.unrecognized-collateral', max: V.unrecognizedCollateral.max.value, message: `${pct(unrec)} of the vault lent against collateral not recognized by Morpho` });
  if (unrecMissing > 0) info.push(unavailable('cap.unrecognized-missing', 'cap', `Morpho warnings of markets making up ${pct(unrecMissing)} of the vault`));

  // Bad debt non réalisée attribuable au vault
  if (v.tvlUsd !== null && v.tvlUsd > 0) {
    let bd = 0, missing = 0;
    for (const e of mkts) {
      const m = market(ctx, e.market)!;
      if (m.unrealizedBadDebtUsd === null || m.supplyUsd === null || m.supplyUsd <= 0 || e.supplyUsd === null) { missing += e.w; continue; }
      bd += m.unrealizedBadDebtUsd * Math.min(1, e.supplyUsd / m.supplyUsd);
    }
    const r = bd / v.tvlUsd;
    if (r > V.unrealizedBadDebt.minShare.value) caps.push({ id: 'cap.bad-debt', max: V.unrealizedBadDebt.max.value, message: `unrealized bad debt of ${usd(bd)} attributable to the vault, ${pct(r)} of its TVL` });
    if (missing > 0) info.push(unavailable('cap.bad-debt-missing', 'cap', `bad debt of markets making up ${pct(missing)} of the vault`));
  }

  // Exposition par actif : collatéral des marchés + l'actif du vault lui-même (100 %).
  const exposure = new Map<Key, number>();
  exposure.set(v.asset, 1);
  for (const e of mkts) {
    const m = market(ctx, e.market)!;
    if (m.collateral) exposure.set(m.collateral, (exposure.get(m.collateral) ?? 0) + e.w);
  }
  const defaulted = new Map<Key, string>();
  for (const inc of ctx.incidents) for (const a of inc.assets) if (a.defaulted) defaulted.set(a.key.toLowerCase(), `incident "${inc.title}"`);
  for (const [k, share] of [...exposure.entries()].sort((a, b) => b[1] - a[1])) {
    const a = asset(ctx, k);
    const sym = a?.symbol ?? k;
    const role = k === v.asset ? 'vault asset' : `${pct(share)} of the vault as collateral`;
    const g = ctx.cfg.usePharos ? normGrade(a?.pharos?.grade ?? null) : null;
    const why = defaulted.get(k.toLowerCase()) ?? (a?.isStablecoin && g && V.defaultedAsset.pharosGrades.values.includes(g) ? `stability grade ${g}, external source` : null);
    if (why && share > V.defaultedAsset.minShare.value) caps.push({ id: `cap.defaulted:${k}`, max: V.defaultedAsset.max.value, message: `exposure to a defaulted asset: ${sym} (${why}), ${role}` });
    const dep = a?.isStablecoin && ctx.cfg.usePharos ? activeDownDepeg(ctx, a) : null;
    if (dep && share > V.activeDepeg.minShare.value) caps.push({ id: `cap.active-depeg:${k}`, max: V.activeDepeg.max.value, message: `exposure to a stablecoin in an active depeg: ${sym} at ${num(Math.abs(dep.peakBps), 0)} bps below the peg, ${role}` });
  }
  notRatedCap(ctx, mkts, caps, info);
  suspendedCap(ctx, mkts, caps, info);
  return { caps, info };
}

/** Part du vault par actif de collatéral, triée par part décroissante. */
function byAsset(ctx: Ctx, items: { key: Key; w: number }[]): string {
  const m = new Map<Key, number>();
  for (const x of items) m.set(x.key, (m.get(x.key) ?? 0) + x.w);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, w]) => `${asset(ctx, k)?.symbol ?? k} ${pct(w)}`).join(', ');
}

/** R9.1 : part du vault sur des collatéraux non stables « Not rated » (PT compris). */
function notRatedCap(ctx: Ctx, mkts: Element[], caps: VaultCap[], info: Pen[]): void {
  const P = ctx.cfg.vaultCaps.collateralNotRated;
  const hit: { key: Key; w: number }[] = [];
  for (const e of mkts) {
    const m = market(ctx, e.market)!;
    if (e.eval!.notRated !== null && m.collateral) hit.push({ key: m.collateral, w: e.w });
  }
  if (hit.length === 0) return;
  const share = hit.reduce((a, x) => a + x.w, 0);
  const what = `${pct(share)} of the vault lent against non-stable collateral that is not rated (${byAsset(ctx, hit)})`;
  if (share > P.minShare.value) caps.push({ id: 'cap.collateral-not-rated', max: P.max.value, message: what });
  else info.push({ id: 'cap.collateral-not-rated', axis: 'cap', market: null, value: share, points: 0, severity: 'info', message: `${what}; at or below the ${pct(P.minShare.value)} threshold, no cap` });
}

/** R9.2 : part du vault sur des collatéraux du registre des suspensions (statut « suspended » seulement). */
function suspendedCap(ctx: Ctx, mkts: Element[], caps: VaultCap[], info: Pen[]): void {
  const P = ctx.cfg.vaultCaps.withdrawalsSuspended;
  if (ctx.suspensions === null) {
    info.push(unavailable('cap.withdrawals-suspended', 'cap', 'withdrawal suspension registry'));
    return;
  }
  const entryOf = new Map<Key, Suspension>();
  for (const s of ctx.suspensions) {
    if (s.status !== 'suspended') continue;
    for (const a of s.assets) {
      const k = `${a.chainId}:${a.address.toLowerCase()}`;
      if (!entryOf.has(k)) entryOf.set(k, s);
    }
  }
  if (entryOf.size === 0) return;
  const hit: { key: Key; w: number }[] = [];
  const entries = new Map<string, Suspension>();
  for (const e of mkts) {
    const m = market(ctx, e.market)!;
    const s = m.collateral ? entryOf.get(m.collateral.toLowerCase()) : undefined;
    if (!s || !m.collateral) continue;
    hit.push({ key: m.collateral, w: e.w });
    entries.set(s.id, s);
  }
  if (hit.length === 0) return;
  const share = hit.reduce((a, x) => a + x.w, 0);
  const day = (iso: string) => { const t = Date.parse(iso) / 1000; return Number.isFinite(t) ? dateEn(t) : iso; };
  const details = [...entries.values()].map((s) => {
    const checked = Date.parse(s.checkedAt) / 1000;
    const old = !Number.isFinite(checked) || ctx.now - checked > P.recheckDays.value * DAY_SECONDS;
    const src = s.sources.map((x) => `${x.title} ${x.url}`).join('; ');
    return `${s.summary} Suspended since ${day(s.since)}; checked on ${day(s.checkedAt)}${old ? ` (more than ${num(P.recheckDays.value, 0)} days ago: this information must be rechecked)` : ''}${src ? `; source: ${src}` : ''}.`;
  }).join(' ');
  const what = `${pct(share)} of the vault lent against collateral whose withdrawals or redemptions are suspended (${byAsset(ctx, hit)}). ${details}`;
  if (share > P.minShare.value) caps.push({ id: 'cap.withdrawals-suspended', max: P.max.value, message: what });
  else info.push({ id: 'cap.withdrawals-suspended', axis: 'cap', market: null, value: share, points: 0, severity: 'info', message: `${what} At or below the ${pct(P.minShare.value)} threshold, no cap.` });
}
