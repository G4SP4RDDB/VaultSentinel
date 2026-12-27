import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HttpClient } from '../../src/sources/http.js';
import { CoinGecko, dexVolume } from '../../src/sources/coingecko.js';

const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);
const fast = { 'api.coingecko.com': { perMinute: 6000, per10Min: 60000, concurrency: 1 }, 'api.dexscreener.com': { perMinute: 6000, per10Min: 60000, concurrency: 1 } };
const now = new Date('2026-12-16T12:00:00Z');
const noStale = () => null;

function client(routes: (url: string) => Response | 'network') {
  const fetchImpl = (async (u: string) => {
    const r = routes(String(u));
    if (r === 'network') throw new TypeError('fetch failed');
    return r;
  }) as unknown as typeof fetch;
  return new HttpClient(fs.mkdtempSync(path.join(os.tmpdir(), 'mw-cg-')), { fetchImpl, offline: false, limits: fast });
}
const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
const list = json([
  { id: 'coin-a', platforms: { ethereum: A, base: A } },
  { id: 'coin-b', platforms: { ethereum: B } },
]);

describe('dexVolume', () => {
  it('counts each pair once, only as baseToken, ignores pairs under 10 k$ liquidity', () => {
    const p = (pair: string, base: string, v: number, liq: number) => ({ pairAddress: pair, baseToken: { address: base }, volume: { h24: v }, liquidity: { usd: liq } });
    const pairs = [p('0x1', C, 100, 50_000), p('0x1', C, 100, 50_000), p('0x2', C, 1e12, 500), p('0x3', A, 7, 1e6)];
    expect(dexVolume(pairs, C, 10_000)).toBe(100);
    expect(dexVolume([p('0x2', C, 1e12, 500)], C, 10_000)).toBeNull();
  });
});

describe('CoinGecko volumes', () => {
  const reqs = [
    { key: `1:${A}`, chainId: 1, address: A },
    { key: `1:${B}`, chainId: 1, address: B },
    { key: `1:${C}`, chainId: 1, address: C },
  ];
  it('ok from CoinGecko; DexScreener only for absent/zero ones; none when nothing is found', async () => {
    const h = client((u) => {
      if (u.includes('/coins/list')) return list.clone();
      if (u.includes('/coins/markets')) return json([{ id: 'coin-a', total_volume: 5e6 }, { id: 'coin-b', total_volume: 0 }]);
      if (u.includes('dexscreener')) {
        expect(u).not.toContain(A); // A is covered by CoinGecko
        return json([{ pairAddress: '0x9', baseToken: { address: B }, volume: { h24: 1234 }, liquidity: { usd: 20_000 } }]);
      }
      return new Response('', { status: 404 });
    });
    const r = await new CoinGecko(h).volumes(reqs, noStale, now);
    expect(r.byKey.get(`1:${A}`)).toMatchObject({ usd24h: 5e6, source: 'coingecko', id: 'coin-a', status: 'ok' });
    expect(r.byKey.get(`1:${B}`)).toMatchObject({ usd24h: 1234, source: 'dexscreener', id: 'coin-b', status: 'ok' });
    expect(r.byKey.get(`1:${C}`)).toMatchObject({ usd24h: null, status: 'none', id: null });
    expect(r.status).toBe('ok');
  });
  it('an outage is unavailable (never zero, never none), or stale from a recent stored value', async () => {
    const h = client(() => 'network');
    const stale = (k: string) => (k === `1:${A}` ? { v: 42, t: Math.floor(now.getTime() / 1000) - 2 * 86400, src: 'coingecko' as const, id: 'coin-a' } : null);
    const r = await new CoinGecko(h).volumes(reqs, stale, now);
    expect(r.byKey.get(`1:${A}`)).toMatchObject({ usd24h: 42, status: 'stale', source: 'coingecko' });
    expect(r.byKey.get(`1:${B}`)).toMatchObject({ usd24h: null, status: 'unavailable' });
    expect(r.byKey.get(`1:${C}`)!.status).toBe('unavailable');
    expect(r.status).toBe('partial');
  }, 120_000);
  it('DexScreener outage for an asset absent from CoinGecko is unavailable, not none', async () => {
    const h = client((u) => {
      if (u.includes('/coins/list')) return list.clone();
      if (u.includes('/coins/markets')) return json([{ id: 'coin-a', total_volume: 5e6 }, { id: 'coin-b', total_volume: 9 }]);
      return new Response('down', { status: 503 });
    });
    const r = await new CoinGecko(h).volumes(reqs, noStale, now);
    expect(r.byKey.get(`1:${C}`)!.status).toBe('unavailable');
    expect(r.byKey.get(`1:${A}`)!.status).toBe('ok');
  }, 60_000);
});
