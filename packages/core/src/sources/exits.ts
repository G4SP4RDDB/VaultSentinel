// data/exits.json: hand-kept registry of the ways to exit an asset other than selling it on its own chain:
// redemption with the issuer, or a bridge to another chain. Validated as strictly as data/suspensions.json.

import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { ExitEntry, Snapshot } from '../types.js';
import { CHAINS, DATA_DIR } from './config.js';
import { isoDay, SourceSchema, text } from './registry-schema.js';

export const EXITS_PATH = path.join(DATA_DIR, 'exits.json');

const AssetSchema = z.strictObject({
  chainId: z.number().int().refine((c) => (CHAINS as readonly number[]).includes(c), `chainId must be one of ${CHAINS.join(', ')}`),
  address: z.string().regex(/^0x[0-9a-f]{40}$/, 'lowercase 0x address expected'),
  symbol: text,
});
const EntrySchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'lowercase slug expected'),
    kind: z.enum(['redemption', 'bridge']),
    assets: z.array(AssetSchema).min(1),
    access: z.enum(['open', 'restricted']),
    delayDays: z.number().nonnegative().nullable(),
    feeShare: z.number().min(0).max(1).nullable(),
    dailyLimitUsd: z.number().nonnegative().nullable(),
    checkedAt: isoDay,
    summary: text,
    sources: z.array(SourceSchema).min(1),
  })
  .refine((e) => e.kind !== 'bridge' || (e.assets.length > 1 && new Set(e.assets.map((a) => a.chainId)).size === e.assets.length), {
    message: 'a bridge needs one contract per chain, on at least two chains', path: ['assets'],
  });

/** Validates the registry; throws with every problem listed. `today` (YYYY-MM-DD) bounds checkedAt. */
export function parseExits(raw: unknown, today = new Date().toISOString().slice(0, 10)): ExitEntry[] {
  const r = z.array(EntrySchema).safeParse(raw);
  if (!r.success) {
    throw new Error(`exits.json invalid:\n${r.error.issues.map((i) => `  [${i.path.join('.')}] ${i.message}`).join('\n')}`);
  }
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const e of r.data) {
    if (ids.has(e.id)) errors.push(`duplicate id ${e.id}`);
    ids.add(e.id);
    if (e.checkedAt > today) errors.push(`${e.id}: checkedAt ${e.checkedAt} is in the future`);
    // Two entries may list the same asset (a bridge and a redemption); one entry may not list it twice.
    const keys = e.assets.map((a) => `${a.chainId}:${a.address}`);
    for (const k of new Set(keys.filter((x, i) => keys.indexOf(x) !== i))) errors.push(`${e.id}: asset ${k} listed twice`);
  }
  if (errors.length) throw new Error(`exits.json invalid:\n${errors.map((x) => `  ${x}`).join('\n')}`);
  return r.data;
}

/** Reads and validates data/exits.json. Missing file: null (the caller decides what that means). */
export function loadExits(file = EXITS_PATH, today?: string): ExitEntry[] | null {
  if (!fs.existsSync(file)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${file}: not valid JSON (${e instanceof Error ? e.message : String(e)})`);
  }
  return parseExits(raw, today);
}

/** Informational: entries that match no asset of the snapshot, other symbols, entries not checked for `maxAgeDays` at the snapshot date. */
export function exitWarnings(entries: ExitEntry[], snap: Pick<Snapshot, 'assets' | 'generatedAt'>, maxAgeDays: number): string[] {
  const out: string[] = [];
  for (const e of entries) {
    const found = e.assets.map((a) => ({ a, got: snap.assets[`${a.chainId}:${a.address}`] }));
    if (found.every((x) => !x.got)) out.push(`${e.id}: no asset of this entry is in the snapshot`);
    for (const { a, got } of found) if (got && got.symbol !== a.symbol) out.push(`${e.id}: ${a.chainId}:${a.address} symbol ${got.symbol} in the snapshot, ${a.symbol} in the registry`);
    const age = Math.floor((Date.parse(snap.generatedAt) - Date.parse(`${e.checkedAt}T00:00:00Z`)) / 86_400_000);
    if (age > maxAgeDays) out.push(`${e.id}: last checked on ${e.checkedAt}, ${age} days before the snapshot (maximum ${maxAgeDays})`);
  }
  return out;
}
