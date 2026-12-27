import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RATE_LIMITS } from '../../src/sources/config.js';
import { HttpClient, HttpStatusError, retryAfterSeconds, secretHeadersFromEnv } from '../../src/sources/http.js';

const FAKE = 'ph_test_FAKEKEY_0123456789abcdef';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mw-secret-'));
const fast = { 'api.pharos.watch': { perMinute: 6000, per10Min: 60000, concurrency: 1 }, 'pharos.watch': { perMinute: 6000, per10Min: 60000, concurrency: 1 }, 'evil.example': { perMinute: 6000, per10Min: 60000, concurrency: 1 } };

interface Seen { url: string; key: string | null; redirect: RequestInit['redirect'] }
function recorder(route: (url: URL) => Response) {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const h = new Headers(init?.headers);
    seen.push({ url: url.toString(), key: h.get('x-api-key'), redirect: init?.redirect });
    return route(url);
  }) as typeof fetch;
  return { seen, fetchImpl };
}
/** Every file under dir, names and contents, as one string. */
function dump(dir: string): string {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      out.push(p);
      if (e.isDirectory()) walk(p);
      else out.push(fs.readFileSync(p).toString('latin1'));
    }
  };
  walk(dir);
  return out.join('\n');
}

describe('Pharos API key', () => {
  it('reads PHAROS_API_KEY for api.pharos.watch only; absent key means no header', () => {
    expect(secretHeadersFromEnv({ PHAROS_API_KEY: FAKE })).toEqual({ 'api.pharos.watch': { 'x-api-key': FAKE } });
    expect(secretHeadersFromEnv({})).toEqual({});
    expect(secretHeadersFromEnv({ PHAROS_API_KEY: '  ' })).toEqual({});
  });

  it('sends x-api-key to https://api.pharos.watch and to no other host', async () => {
    const { seen, fetchImpl } = recorder(() => Response.json({ ok: true }));
    const h = new HttpClient(tmp(), { fetchImpl, limits: fast, secretHeaders: secretHeadersFromEnv({ PHAROS_API_KEY: FAKE }) });
    expect(h.hasSecretFor('api.pharos.watch')).toBe(true);
    await h.json('https://api.pharos.watch/api/safety-grades', { ttlMs: 1000 });
    await h.json('https://pharos.watch/data/x.json', { ttlMs: 1000 });
    await h.json('https://evil.example/a', { ttlMs: 1000 });
    await h.json('http://api.pharos.watch/plain', { ttlMs: 1000 });
    expect(seen.map((s) => s.key)).toEqual([FAKE, null, null, null]);
    expect(seen.every((s) => s.redirect === 'manual')).toBe(true);
  });

  it('without a key, no header is sent and requests still work', async () => {
    const { seen, fetchImpl } = recorder(() => Response.json({ ok: true }));
    const h = new HttpClient(tmp(), { fetchImpl, limits: fast, secretHeaders: {} });
    expect((await h.json('https://api.pharos.watch/api/safety-grades', { ttlMs: 1000 })).data).toEqual({ ok: true });
    expect(seen[0]!.key).toBeNull();
  });

  it('drops the key on a redirect to another host and keeps it on a same-host redirect', async () => {
    const { seen, fetchImpl } = recorder((u) => {
      if (u.pathname === '/away') return new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } });
      if (u.pathname === '/moved') return new Response(null, { status: 301, headers: { location: '/api/new' } });
      return Response.json({ at: u.toString() });
    });
    const h = new HttpClient(tmp(), { fetchImpl, limits: fast, secretHeaders: { 'api.pharos.watch': { 'x-api-key': FAKE } } });
    const r = await h.json<{ at: string }>('https://api.pharos.watch/away', { ttlMs: 1000 });
    expect(r.data.at).toBe('https://evil.example/steal');
    await h.json('https://api.pharos.watch/moved', { ttlMs: 1000 });
    expect(seen.map((s) => [new URL(s.url).host + new URL(s.url).pathname, s.key])).toEqual([
      ['api.pharos.watch/away', FAKE],
      ['evil.example/steal', null],
      ['api.pharos.watch/moved', FAKE],
      ['api.pharos.watch/api/new', FAKE],
    ]);
  });

  it('keeps the key out of cache files, cache keys, rate-limit logs, recorded responses and errors', async () => {
    const dir = tmp();
    const { fetchImpl } = recorder((u) =>
      u.pathname === '/bad'
        ? new Response(`invalid key ${FAKE}`, { status: 401 })
        : Response.json({ echo: `your key is ${FAKE}`, nested: [FAKE] }),
    );
    const recorded: unknown[] = [];
    const h = new HttpClient(dir, {
      fetchImpl,
      limits: fast,
      secretHeaders: { 'api.pharos.watch': { 'x-api-key': FAKE } },
      onResponse: (r) => recorded.push(r),
    });
    const ok = await h.json('https://api.pharos.watch/echo', { ttlMs: 60_000 });
    expect(JSON.stringify(ok.data)).not.toContain(FAKE);
    expect(JSON.stringify(ok.data)).toContain('[redacted]');
    const err = await h.json('https://api.pharos.watch/bad', { ttlMs: 60_000 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpStatusError);
    expect(String((err as Error).message)).not.toContain(FAKE);
    // Cache hit path too.
    await h.json('https://api.pharos.watch/echo', { ttlMs: 60_000 });
    h.close();
    expect(JSON.stringify(recorded)).not.toContain(FAKE);
    const all = dump(dir);
    expect(all).toContain(path.join('ratelimit', 'api.pharos.watch.log'));
    expect(all).not.toContain(FAKE);
    // The cache key ignores headers: the same URL without a key maps to the same file.
    const keyless = new HttpClient(dir, { fetchImpl, secretHeaders: {} });
    expect(keyless.cacheFile('https://api.pharos.watch/echo')).toBe(h.cacheFile('https://api.pharos.watch/echo'));
  });

  it('caps api.pharos.watch well under the key limit of 60/min', () => {
    const l = RATE_LIMITS['api.pharos.watch']!;
    expect(l.perMinute).toBeLessThanOrEqual(40);
    expect(l.per10Min).toBeLessThanOrEqual(l.perMinute * 10);
    expect(l.concurrency).toBe(1);
  });

  it('reads Retry-After as seconds or as an HTTP date', () => {
    const now = Date.parse('2026-12-17T12:00:00Z');
    expect(retryAfterSeconds('120', now)).toBe(120);
    expect(retryAfterSeconds('Thu, 17 Dec 2026 12:05:00 GMT', now)).toBe(300);
    expect(retryAfterSeconds(null, now)).toBeNull();
    expect(retryAfterSeconds('soon', now)).toBeNull();
  });
});
