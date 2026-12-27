// Vault guardrails (Revision 4, R9) as shown on the site: the share of the vault on suspended or
// not-rated collateral, and the cap that sets the grade. Nothing is scored here: the caps and their
// points come from scores.json; this module only gathers what to display.
import type { Key, VaultScore } from '@morphowatcher/core/types.ts';
import { config } from '@morphowatcher/core/config.ts';
import { gradeOf } from '@morphowatcher/core/scoring/position.ts';
import type { Suspension } from '@morphowatcher/core/scoring/context.ts';
import type { Data } from './data.ts';
import { notRatedReason } from './collateral.ts';

export interface GuardAsset { key: Key; symbol: string; share: number; reason: string | null }
export interface Guardrails {
  suspended: { share: number; assets: GuardAsset[]; entries: Suspension[]; capped: boolean } | null;
  notRated: { share: number; assets: GuardAsset[]; capped: boolean } | null;
  /** Cap that lowers the grade (takes points off), with the letter it allows at best. */
  binding: { id: string; letter: string; label: string } | null;
}

const CAP_LABEL: Record<string, string> = {
  'cap.withdrawals-suspended': 'withdrawals suspended',
  'cap.collateral-not-rated': 'collateral not rated',
  'cap.red-warning': 'Morpho red warning',
  'cap.unrecognized-collateral': 'unrecognized collateral',
  'cap.bad-debt': 'unrealized bad debt',
  'cap.defaulted': 'defaulted asset',
  'cap.active-depeg': 'stablecoin in active depeg',
};
export const capLabel = (id: string) => CAP_LABEL[id.split(':')[0] ?? ''] ?? 'cap';

export function guardrails(d: Data, s: VaultScore): Guardrails {
  const sus = new Map<Key, GuardAsset>();
  const nr = new Map<Key, GuardAsset>();
  const entries = new Map<string, Suspension>();
  for (const ms of s.markets) {
    if (!(ms.share > 0)) continue;
    const m = d.market(ms.market);
    if (!m || !m.collateral) continue;
    const a = d.asset(m.collateral);
    const add = (map: Map<Key, GuardAsset>, reason: string | null) => {
      const g = map.get(m.collateral!) ?? { key: m.collateral!, symbol: a?.symbol ?? '?', share: 0, reason };
      g.share += ms.share;
      map.set(m.collateral!, g);
    };
    const e = d.suspensionOf(m.collateral);
    if (e) { add(sus, null); entries.set(e.id, e); }
    // Not rated (R8): non-stable collateral without a score. Unrated stablecoins keep their own rule.
    if (a && !a.isStablecoin && ms.collateralScore && ms.collateralScore.score === null) add(nr, notRatedReason(a));
  }
  const sum = (m: Map<Key, GuardAsset>) => [...m.values()].reduce((t, x) => t + x.share, 0);
  const sorted = (m: Map<Key, GuardAsset>) => [...m.values()].sort((x, y) => y.share - x.share);
  const capped = (id: string) => s.caps.some((c) => c.id === id);
  const bind = s.alerts.filter((a) => a.axis === 'cap' && a.finalPoints > 0.005).sort((x, y) => y.finalPoints - x.finalPoints)[0];
  const max = bind ? s.caps.find((c) => c.id === bind.id)?.max ?? null : null;
  return {
    suspended: sus.size ? { share: sum(sus), assets: sorted(sus), entries: [...entries.values()], capped: capped('cap.withdrawals-suspended') } : null,
    notRated: nr.size ? { share: sum(nr), assets: sorted(nr), capped: capped('cap.collateral-not-rated') } : null,
    binding: bind && max !== null ? { id: bind.id, letter: gradeOf(config, max), label: capLabel(bind.id) } : null,
  };
}

/** Days since an ISO date at the data date; null if unreadable. */
export function ageDaysIso(iso: string, now: string): number | null {
  const a = Date.parse(iso), b = Date.parse(now);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.floor((b - a) / 86_400_000) : null;
}

/** Share of a vault for a badge: "<0.1%" for dust, 1 decimal below 10%, whole percent above. */
export function fmtShare(x: number): string {
  if (x > 0 && x < 0.001) return '<0.1%';
  return `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;
}
