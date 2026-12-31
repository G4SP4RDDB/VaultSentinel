import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { exitWarnings, EXITS_PATH, loadExits, parseExits } from '../../src/sources/exits.js';

const A = '0x' + 'a'.repeat(40);
const entry = (): Record<string, unknown> => ({
  id: 'token-bridge', kind: 'bridge',
  assets: [{ chainId: 1, address: A, symbol: 'TOK' }, { chainId: 8453, address: '0x' + 'b'.repeat(40), symbol: 'TOK' }],
  access: 'open', delayDays: 0, feeShare: 0.001, dailyLimitUsd: null, checkedAt: '2026-12-17', summary: 'Synthetic entry.',
  sources: [{ title: 'Docs', url: 'https://example.org/docs', date: '2026-12-17' }],
});
const TODAY = '2026-12-17';
const asset = (over: object) => ({ chainId: 1, address: A, symbol: 'TOK', ...over });
const bad = (over: object, re: RegExp, extra: unknown[] = []) => expect(() => parseExits([{ ...entry(), ...over }, ...extra], TODAY)).toThrow(re);

describe('exits registry', () => {
  it('accepts a valid entry, unknown values as null, and an empty registry', () => {
    expect(parseExits([entry(), { ...entry(), id: 'r', kind: 'redemption', delayDays: null, feeShare: null }], TODAY)).toHaveLength(2);
    expect(parseExits([], TODAY)).toEqual([]);
  });
  it('rejects unknown or missing keys and invalid values', () => {
    bad({ extra: 1 }, /extra|Unrecognized/i);
    for (const k of Object.keys(entry())) bad({ [k]: undefined }, new RegExp(k));
    bad({ kind: 'swap' }, /kind/); bad({ access: 'public' }, /access/); bad({ id: 'Bad Id' }, /slug/);
    bad({ delayDays: -1 }, /delayDays/); bad({ delayDays: '3' }, /delayDays/);
    bad({ feeShare: 1.1 }, /feeShare/); bad({ feeShare: -0.1 }, /feeShare/); bad({ dailyLimitUsd: -1 }, /dailyLimitUsd/);
    bad({ checkedAt: '2026-02-30' }, /calendar/); bad({ checkedAt: '2026-12-18' }, /future/); bad({ summary: ' ' }, /summary/);
    bad({ sources: [] }, /sources/); bad({ sources: [{ title: 'x', url: 'http://example.org', date: TODAY }] }, /url/i);
    bad({ kind: 'redemption', assets: [asset({ address: '0x' + 'A'.repeat(40) })] }, /lowercase/);
    bad({ kind: 'redemption', assets: [asset({ chainId: 10 })] }, /chainId/);
    bad({ kind: 'redemption', assets: [] }, /assets/);
  });
  it('rejects duplicates, and a bridge without one contract on each of two chains', () => {
    bad({}, /duplicate id/, [entry()]);
    bad({ kind: 'redemption', assets: [asset({}), asset({})] }, /listed twice/);
    bad({ assets: [asset({})] }, /at least two chains/);
    bad({ assets: [asset({}), asset({ address: '0x' + 'c'.repeat(40) })] }, /one contract per chain/);
  });
  it('into: redemptions only, strict, consistent', () => {
    const src = { title: 'x', url: 'https://example.org', date: TODAY };
    const K = `1:0x${'d'.repeat(40)}`;
    const quotes = [{ sizeUsd: 1000, cost: 0 }, { sizeUsd: 2000, cost: 0.1 }];
    const ext = { symbol: 'XRP', volume24hUsd: 1e9, quotes, date: TODAY, source: src };
    const red = (into: unknown) => ({ kind: 'redemption', assets: [asset({})], into });
    for (const into of [[{ asset: K }], [{ asset: K, quotes, source: src }], [{ external: ext }], [{ asset: K, held: true }, { external: ext }]]) expect(parseExits([{ ...entry(), ...red(into) }], TODAY)).toHaveLength(1);
    bad({ into: [{ asset: K }] }, /redemptions only/);
    for (const into of [[], {}, [{}], [{ asset: '1:0xabc' }], [{ asset: K.replace('1:', '10:') }], [{ asset: K, extra: 1 }], [{ asset: K, held: false }], [{ asset: K, external: ext }], [{ asset: K, quotes }], [{ asset: K, source: src }],
      [{ asset: K, quotes: [], source: src }], [{ asset: K, quotes: [...quotes].reverse(), source: src }], [{ external: { ...ext, volume24hUsd: 0 } }], [{ external: { ...ext, quotes: [{ sizeUsd: 1, cost: 1.1 }] } }],
      [{ external: { ...ext, source: undefined } }], [{ external: { ...ext, date: '2026-02-30' } }]]) bad(red(into), /into/);
    bad(red([{ asset: K, held: true }]), /must be received/);
    bad(red([{ asset: K }, { asset: K }]), /same asset twice/);
    bad(red([{ asset: `1:${A}` }]), /converted asset/);
    bad(red([{ external: { ...ext, date: '2026-12-18' } }]), /future/);
    const w = exitWarnings(parseExits([{ ...entry(), ...red([{ asset: K }]) }], TODAY), { assets: { [`1:${A}`]: { symbol: 'TOK' } }, generatedAt: '2026-12-20T00:00:00Z' } as never, 90);
    expect(w).toEqual([expect.stringContaining('(into) not in the snapshot')]);
  });
  it('loads a file, returns null when absent, and reports invalid JSON', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-exits-'));
    expect(loadExits(path.join(dir, 'none.json'))).toBeNull();
    fs.writeFileSync(path.join(dir, 'bad.json'), '[{');
    expect(() => loadExits(path.join(dir, 'bad.json'))).toThrow(/not valid JSON/);
    fs.writeFileSync(path.join(dir, 'ok.json'), JSON.stringify([entry()]));
    expect(loadExits(path.join(dir, 'ok.json'), TODAY)).toHaveLength(1);
  });
  it('warns about an entry without any known asset, another symbol, and an old entry', () => {
    const w = (assets: object, generatedAt = '2026-12-20T00:00:00Z') => exitWarnings(parseExits([entry()], TODAY), { assets, generatedAt } as never, 90);
    const key = `1:${A}`;
    expect(w({ [key]: { symbol: 'TOK' } })).toEqual([]);
    expect(w({})).toEqual([expect.stringContaining('no asset of this entry')]);
    expect(w({ [key]: { symbol: 'TOK2' } })).toEqual([expect.stringContaining('symbol TOK2')]);
    expect(w({ [key]: { symbol: 'TOK' } }, '2027-03-17T23:00:00Z')).toEqual([]); // 90 days
    expect(w({ [key]: { symbol: 'TOK' } }, '2027-03-18T00:00:00Z')).toEqual([expect.stringContaining('91 days')]);
  });
  it('the committed data/exits.json is valid', () => {
    expect(loadExits(EXITS_PATH, '2099-12-31')).not.toBeNull();
  });
});
