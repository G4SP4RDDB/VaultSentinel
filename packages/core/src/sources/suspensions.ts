// data/suspensions.json: hand-kept registry of suspended instant withdrawals (ARCHITECTURE R9).
// Strict validation: unknown keys, bad dates, non-lowercase addresses, duplicate ids or assets,
// a `since` after `checkedAt`, or a `checkedAt` in the future are errors, never silently fixed.

import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { Snapshot, Suspension } from '../types.js';
import { CHAINS, DATA_DIR } from './config.js';

export const SUSPENSIONS_PATH = path.join(DATA_DIR, 'suspensions.json');

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD')
  .refine((d) => {
    const t = Date.parse(`${d}T00:00:00Z`);
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
  }, 'not a calendar date');
const text = z.string().trim().min(1);

const AssetSchema = z.strictObject({
  chainId: z.number().int().refine((c) => (CHAINS as readonly number[]).includes(c), `chainId must be one of ${CHAINS.join(', ')}`),
  address: z.string().regex(/^0x[0-9a-f]{40}$/, 'lowercase 0x address expected'),
  symbol: text,
  relation: z.enum(['direct', 'wrapper', 'pt']),
});
const SourceSchema = z.strictObject({
  title: text,
  url: z.url({ protocol: /^https$/ }),
  date: isoDay,
});
const EntrySchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'lowercase slug expected'),
    status: z.enum(['suspended', 'lifted']),
    since: isoDay,
    checkedAt: isoDay,
    summary: text,
    assets: z.array(AssetSchema).min(1),
    sources: z.array(SourceSchema).min(1),
  })
  .refine((e) => e.since <= e.checkedAt, { message: 'since is after checkedAt', path: ['since'] })
  .refine((e) => e.assets.some((a) => a.relation === 'direct'), { message: 'at least one direct asset expected', path: ['assets'] });

/** Validates the registry; throws with every problem listed. `today` (YYYY-MM-DD) bounds checkedAt. */
export function parseSuspensions(raw: unknown, today = new Date().toISOString().slice(0, 10)): Suspension[] {
  const r = z.array(EntrySchema).safeParse(raw);
  if (!r.success) {
    throw new Error(`suspensions.json invalid:\n${r.error.issues.map((i) => `  [${i.path.join('.')}] ${i.message}`).join('\n')}`);
  }
  const errors: string[] = [];
  const ids = new Set<string>();
  const assetOwner = new Map<string, string>();
  for (const e of r.data) {
    if (ids.has(e.id)) errors.push(`duplicate id ${e.id}`);
    ids.add(e.id);
    if (e.checkedAt > today) errors.push(`${e.id}: checkedAt ${e.checkedAt} is in the future`);
    for (const a of e.assets) {
      const k = `${a.chainId}:${a.address}`;
      const prev = assetOwner.get(k);
      if (prev !== undefined) errors.push(`${e.id}: asset ${k} already listed${prev === e.id ? '' : ` in ${prev}`}`);
      assetOwner.set(k, e.id);
    }
  }
  if (errors.length) throw new Error(`suspensions.json invalid:\n${errors.map((x) => `  ${x}`).join('\n')}`);
  return r.data;
}

/** Reads and validates data/suspensions.json. Missing file: null (the caller decides what that means). */
export function loadSuspensions(file = SUSPENSIONS_PATH, today?: string): Suspension[] | null {
  if (!fs.existsSync(file)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${file}: not valid JSON (${e instanceof Error ? e.message : String(e)})`);
  }
  return parseSuspensions(raw, today);
}

/**
 * Cross-check against a snapshot: listed assets absent from the snapshot, and symbol mismatches.
 * Informational (an asset may leave the tracked markets); never used to add or link assets.
 */
export function suspensionWarnings(entries: Suspension[], snap: Pick<Snapshot, 'assets'>): string[] {
  const out: string[] = [];
  for (const e of entries) {
    for (const a of e.assets) {
      const got = snap.assets[`${a.chainId}:${a.address}`];
      if (!got) out.push(`${e.id}: ${a.chainId}:${a.address} (${a.symbol}) not in the snapshot`);
      else if (got.symbol !== a.symbol) out.push(`${e.id}: ${a.chainId}:${a.address} symbol ${got.symbol} in the snapshot, ${a.symbol} in the registry`);
    }
  }
  return out;
}
