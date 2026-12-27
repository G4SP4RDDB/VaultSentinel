import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { HostBlockedError, HttpClient, OfflineCacheMiss } from '../../src/sources/http.js';
import { IssueLog, parseRows } from '../../src/sources/validate.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mw-http-'));

describe('HttpClient', () => {
  it('stops on 429: marks the host blocked for Retry-After and never retries', async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response('slow down', { status: 429, headers: { 'retry-after': '600' } });
    }) as typeof fetch;
    const dir = tmp();
    const h = new HttpClient(dir, { fetchImpl, offline: false });
    await expect(h.json('https://api.morpho.org/x', { ttlMs: 1000 })).rejects.toBeInstanceOf(HostBlockedError);
    await expect(h.json('https://api.morpho.org/y', { ttlMs: 1000 })).rejects.toBeInstanceOf(HostBlockedError);
    expect(calls).toBe(1);
    // The block survives a new client (a rerun).
    const h2 = new HttpClient(dir, { fetchImpl, offline: false });
    expect(h2.blockedUntil('api.morpho.org')).toBeGreaterThan(Date.now() + 590_000);
    await expect(h2.json('https://api.morpho.org/z', { ttlMs: 1000 })).rejects.toBeInstanceOf(HostBlockedError);
    expect(calls).toBe(1);
  });
  it('serves from the disk cache within the TTL and offline', async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response(JSON.stringify({ data: 1 }), { status: 200 });
    }) as typeof fetch;
    const dir = tmp();
    const h = new HttpClient(dir, { fetchImpl, offline: false });
    expect((await h.json('https://example.org/a', { ttlMs: 60_000 })).data).toEqual({ data: 1 });
    const r2 = await h.json('https://example.org/a', { ttlMs: 60_000 });
    expect(r2.fromCache).toBe(true);
    expect(calls).toBe(1);
    const off = new HttpClient(dir, { fetchImpl, offline: true });
    expect((await off.json('https://example.org/a', { ttlMs: 0 })).fromCache).toBe(true);
    await expect(off.json('https://example.org/b', { ttlMs: 0 })).rejects.toBeInstanceOf(OfflineCacheMiss);
    expect(calls).toBe(1);
  });
  it('MW_FRESH: refetches state-type entries cached before the run, keeps static ones, keeps the rate-limit log', async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response(JSON.stringify({ n: calls }), { status: 200 });
    }) as typeof fetch;
    const dir = tmp();
    const first = new HttpClient(dir, { fetchImpl, offline: false });
    await first.json('https://example.org/state', { ttlMs: 3_600_000, kind: 'state' });
    await first.json('https://example.org/meta', { ttlMs: 3_600_000, kind: 'static' });
    first.close();
    expect(calls).toBe(2);
    const logFile = path.join(dir, 'ratelimit', 'example.org.log');
    const stampsBefore = fs.readFileSync(logFile, 'utf8').trim().split('\n').length;
    await new Promise((r) => setTimeout(r, 5));
    const fresh = new HttpClient(dir, { fetchImpl, offline: false, fresh: true });
    expect((await fresh.json('https://example.org/state', { ttlMs: 3_600_000, kind: 'state' })).fromCache).toBe(false);
    expect((await fresh.json('https://example.org/meta', { ttlMs: 3_600_000, kind: 'static' })).fromCache).toBe(true);
    // Fetched during this run: reused.
    expect((await fresh.json('https://example.org/state', { ttlMs: 3_600_000, kind: 'state' })).fromCache).toBe(true);
    expect(calls).toBe(3);
    expect(fresh.oldestFetchedAt.get('state')).toBeGreaterThanOrEqual(fresh.runStart);
    const stampsAfter = fs.readFileSync(logFile, 'utf8').trim().split('\n').length;
    expect(stampsAfter).toBe(stampsBefore + 1);
  }, 30_000); // the per-host limiter (20/min for unknown hosts) spaces the 3 network calls by 3 s
  it('sends a generic user agent only', async () => {
    let ua = '';
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      ua = (init.headers as Record<string, string>)['user-agent'] ?? '';
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    await new HttpClient(tmp(), { fetchImpl, offline: false }).json('https://example.org/ua', { ttlMs: 0 });
    expect(ua).toMatch(/^morphowatcher\//);
  });
});

describe('row validation', () => {
  it('keeps valid rows and logs each invalid one (never silent)', () => {
    const log = new IssueLog('test');
    const rows = parseRows(z.object({ a: z.number() }), [{ a: 1 }, { a: 'x' }, { a: 3 }], log, 'ctx');
    expect(rows).toEqual([{ a: 1 }, { a: 3 }]);
    expect(log.count).toBe(1);
    expect(log.summary()).toContain('ctx[1]');
  });
});
