import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadSuspensions, parseSuspensions, suspensionWarnings, SUSPENSIONS_PATH } from '../../src/sources/suspensions.js';

const entry = () => ({
  id: 'issuer-token-2026-12',
  status: 'suspended',
  since: '2026-12-14',
  checkedAt: '2026-12-17',
  summary: 'Instant withdrawals are not available; not a loss.',
  assets: [
    { chainId: 1, address: '0x' + 'a'.repeat(40), symbol: 'TOK', relation: 'direct' },
    { chainId: 1, address: '0x' + 'b'.repeat(40), symbol: 'PT-TOK', relation: 'pt' },
  ],
  sources: [{ title: 'Issuer docs', url: 'https://example.org/docs', date: '2026-12-17' }],
});
const TODAY = '2026-12-17';
const bad = (mut: (e: ReturnType<typeof entry> & Record<string, unknown>) => void, re: RegExp, extra: unknown[] = []) => {
  const e = entry() as ReturnType<typeof entry> & Record<string, unknown>;
  mut(e);
  expect(() => parseSuspensions([e, ...extra], TODAY)).toThrow(re);
};

describe('suspensions registry', () => {
  it('accepts a valid entry and an empty registry', () => {
    expect(parseSuspensions([entry()], TODAY)).toHaveLength(1);
    expect(parseSuspensions([], TODAY)).toEqual([]);
  });
  it('rejects unknown keys, bad enums, bad dates and bad addresses', () => {
    bad((e) => (e.extra = 1), /extra|Unrecognized/i);
    bad((e) => (e.status = 'paused'), /status/);
    bad((e) => (e.since = '2026-02-30'), /calendar/);
    bad((e) => (e.checkedAt = '17/12/2026'), /YYYY-MM-DD/);
    bad((e) => (e.assets[0]!.address = '0x' + 'A'.repeat(40)), /lowercase/);
    bad((e) => (e.assets[0]!.chainId = 42161), /chainId/);
    bad((e) => (e.assets[1]!.relation = 'lp'), /relation/);
    bad((e) => (e.sources[0]!.url = 'http://example.org'), /url/i);
    bad((e) => (e.sources = []), /sources/);
    bad((e) => (e.summary = '  '), /summary/);
  });
  it('rejects since after checkedAt, a future checkedAt, no direct asset, duplicates', () => {
    bad((e) => (e.since = '2026-12-18'), /since is after checkedAt/);
    bad((e) => ((e.since = '2026-12-01'), (e.checkedAt = '2026-12-18')), /future/);
    bad((e) => (e.assets = [e.assets[1]!]), /direct/);
    bad(() => undefined, /duplicate id/, [entry()]);
    bad(() => undefined, /already listed/, [{ ...entry(), id: 'other' }]);
  });
  it('loads a file, returns null when absent, and reports invalid JSON', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-susp-'));
    expect(loadSuspensions(path.join(dir, 'none.json'))).toBeNull();
    fs.writeFileSync(path.join(dir, 'bad.json'), '[{');
    expect(() => loadSuspensions(path.join(dir, 'bad.json'))).toThrow(/not valid JSON/);
    fs.writeFileSync(path.join(dir, 'ok.json'), JSON.stringify([entry()]));
    expect(loadSuspensions(path.join(dir, 'ok.json'), TODAY)).toHaveLength(1);
  });
  it('warns about assets missing from a snapshot or with another symbol', () => {
    const snap = { assets: { [`1:0x${'a'.repeat(40)}`]: { symbol: 'TOK2' } } } as never;
    const w = suspensionWarnings(parseSuspensions([entry()], TODAY), snap);
    expect(w).toHaveLength(2);
    expect(w[0]).toMatch(/symbol TOK2/);
    expect(w[1]).toMatch(/not in the snapshot/);
  });
  it('the committed data/suspensions.json is valid', () => {
    const entries = loadSuspensions(SUSPENSIONS_PATH, '2099-12-31');
    expect(entries).not.toBeNull();
    for (const e of entries!) expect(e.summary).toMatch(/not a loss/);
  });
});
