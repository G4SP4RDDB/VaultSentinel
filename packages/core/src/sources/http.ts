// HTTP layer: disk cache, per-host rate limiting (persisted across runs), retry, Retry-After.
//
// Rules:
// - Every host has a sliding-window budget (per minute and per 10 minutes) from RATE_LIMITS.
//   Request timestamps are appended to data/cache/ratelimit/{host}.log so that a rerun right
//   after a run does not burst over the 10-minute window.
// - A 429 never triggers a retry storm: the host is marked blocked until now + Retry-After
//   (persisted), and every later call to that host fails fast with HostBlockedError.
// - 5xx and network errors are retried twice with backoff. 4xx (other than 429) are not retried.
// - MW_OFFLINE=1 serves only from cache (any age) and never touches the network.
// - Secret headers (the optional Pharos API key) are bound to one exact https host. They are added
//   only to requests to that host, redirects are followed by hand so a hop to another host never
//   carries them, and the secret values are redacted from response bodies (hence from the cache and
//   recorded fixtures) and error messages. Cache keys hash method, URL and body only, never headers.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CACHE_DIR, PHAROS_API_HOST, RATE_LIMITS, TTL, USER_AGENT } from './config.js';

export type CacheKind = keyof typeof TTL;
/**
 * Kinds that MW_FRESH=1 refetches: a cached entry of these kinds is used only if it was fetched
 * during the current run. Static metadata (market params, token metadata, vault roots, curators,
 * Pharos repo) may stay cached. The rate-limit log is never reset or bypassed.
 */
export const FRESH_KINDS: ReadonlySet<CacheKind> = new Set<CacheKind>(['state', 'list', 'history', 'liquidations', 'gql', 'pharos', 'kyber', 'volume']);

export class HostBlockedError extends Error {
  constructor(public host: string, public until: number) {
    super(`${host} is rate-limit blocked until ${new Date(until).toISOString()}; not sending requests`);
    this.name = 'HostBlockedError';
  }
}
export class HttpStatusError extends Error {
  constructor(public url: string, public status: number, public bodySnippet: string) {
    super(`HTTP ${status} for ${url}: ${bodySnippet.slice(0, 200)}`);
    this.name = 'HttpStatusError';
  }
}
export class OfflineCacheMiss extends Error {
  constructor(public url: string) {
    super(`offline mode: no cache entry for ${url}`);
    this.name = 'OfflineCacheMiss';
  }
}

export interface FetchOptions {
  ttlMs: number;
  method?: 'GET' | 'POST';
  body?: string;
  headers?: Record<string, string>;
  /** Statuses returned to the caller (and cached) instead of thrown, e.g. [404]. */
  passStatuses?: number[];
  timeoutMs?: number;
  /** Cache category: drives MW_FRESH and the data-age tracking (oldestFetchedAt). */
  kind?: CacheKind;
}
export interface CachedResponse<T = unknown> {
  url: string;
  status: number;
  fetchedAt: number;
  fromCache: boolean;
  data: T;
}

interface CacheEntry {
  url: string;
  method: string;
  status: number;
  fetchedAt: number;
  data: unknown;
}

/** Secret headers per exact host, e.g. { 'api.pharos.watch': { 'x-api-key': '…' } }. */
export type SecretHeaders = Record<string, Record<string, string>>;

/** Secret headers from the environment: PHAROS_API_KEY → x-api-key on api.pharos.watch only. */
export function secretHeadersFromEnv(env: NodeJS.ProcessEnv = process.env): SecretHeaders {
  const key = env.PHAROS_API_KEY?.trim();
  return key ? { [PHAROS_API_HOST]: { 'x-api-key': key } } : {};
}

/** Retry-After as seconds (delta-seconds or HTTP date); null when absent or unreadable. */
export function retryAfterSeconds(v: string | null, now = Date.now()): number | null {
  if (!v) return null;
  const n = Number(v);
  if (Number.isFinite(n) && n > 0) return n;
  const t = Date.parse(v);
  return Number.isFinite(t) && t > now ? Math.ceil((t - now) / 1000) : null;
}

const MAX_REDIRECTS = 5;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function ensureDir(d: string) {
  fs.mkdirSync(d, { recursive: true });
}
function atomicWrite(file: string, content: string | Buffer) {
  ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

class Semaphore {
  private queue: (() => void)[] = [];
  private active = 0;
  constructor(private max: number) {}
  async acquire() {
    if (this.active < this.max) {
      this.active++;
      return;
    }
    await new Promise<void>((r) => this.queue.push(r));
    this.active++;
  }
  release() {
    this.active--;
    const next = this.queue.shift();
    if (next) next();
  }
}

class HostLimiter {
  private stamps: number[] = [];
  private sem: Semaphore;
  private logFile: string;
  private chain: Promise<void> = Promise.resolve();
  constructor(
    public host: string,
    private perMinute: number,
    private per10Min: number,
    concurrency: number,
    cacheDir: string,
  ) {
    this.sem = new Semaphore(concurrency);
    this.logFile = path.join(cacheDir, 'ratelimit', `${host}.log`);
    try {
      const cutoff = Date.now() - 600_000;
      this.stamps = fs
        .readFileSync(this.logFile, 'utf8')
        .split('\n')
        .map(Number)
        .filter((t) => Number.isFinite(t) && t > cutoff);
    } catch {
      this.stamps = [];
    }
  }
  /** Waits for a slot in both windows, then records the request. Serialized so slots are not double-booked. */
  private reserve(): Promise<void> {
    const p = this.chain.then(async () => {
      for (;;) {
        const now = Date.now();
        this.stamps = this.stamps.filter((t) => t > now - 600_000);
        const lastMin = this.stamps.filter((t) => t > now - 60_000);
        let wait = 0;
        if (lastMin.length >= this.perMinute) wait = Math.max(wait, lastMin[0]! + 60_000 - now + 50);
        if (this.stamps.length >= this.per10Min) wait = Math.max(wait, this.stamps[0]! + 600_000 - now + 50);
        // Spread requests evenly rather than bursting a whole minute's budget.
        const minGap = 60_000 / this.perMinute;
        const last = this.stamps[this.stamps.length - 1];
        if (last !== undefined && now - last < minGap) wait = Math.max(wait, minGap - (now - last));
        if (wait <= 0) break;
        await sleep(wait);
      }
      const t = Date.now();
      this.stamps.push(t);
      try {
        ensureDir(path.dirname(this.logFile));
        fs.appendFileSync(this.logFile, `${t}\n`);
      } catch {
        /* the log is a safety net, not a requirement */
      }
    });
    this.chain = p.catch(() => undefined);
    return p;
  }
  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.sem.acquire();
    try {
      await this.reserve();
      return await fn();
    } finally {
      this.sem.release();
    }
  }
  compactLog() {
    try {
      atomicWrite(this.logFile, this.stamps.join('\n') + '\n');
    } catch {
      /* ignore */
    }
  }
}

/** Observer called for every JSON response served (network or cache); used to record fixtures. */
export type ResponseHook = (r: { url: string; method: string; body: string | undefined; status: number; data: unknown }) => void;

export interface HttpStats {
  network: Record<string, number>;
  cacheHits: Record<string, number>;
  errors: Record<string, number>;
}

export class HttpClient {
  private limiters = new Map<string, HostLimiter>();
  readonly stats: HttpStats = { network: {}, cacheHits: {}, errors: {} };
  readonly offline: boolean;
  readonly fresh: boolean;
  /** Start of this client's run: with `fresh`, FRESH_KINDS entries older than this are refetched. */
  readonly runStart = Date.now();
  /** Oldest fetchedAt served per kind (network or cache): the age of the data actually used. */
  readonly oldestFetchedAt = new Map<CacheKind, number>();
  private note(kind: CacheKind | undefined, fetchedAt: number) {
    if (!kind) return;
    const cur = this.oldestFetchedAt.get(kind);
    if (cur === undefined || fetchedAt < cur) this.oldestFetchedAt.set(kind, fetchedAt);
  }
  constructor(
    public cacheDir: string = CACHE_DIR,
    opts: {
      offline?: boolean;
      fresh?: boolean;
      fetchImpl?: typeof fetch;
      onResponse?: ResponseHook;
      limits?: typeof RATE_LIMITS;
      /** Defaults to secretHeadersFromEnv(). */
      secretHeaders?: SecretHeaders;
    } = {},
  ) {
    this.secretHeaders = opts.secretHeaders ?? secretHeadersFromEnv();
    this.secrets = Object.values(this.secretHeaders)
      .flatMap((h) => Object.values(h))
      .filter((v) => v.length > 0);
    this.offline = opts.offline ?? process.env.MW_OFFLINE === '1';
    this.fresh = opts.fresh ?? process.env.MW_FRESH === '1';
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.onResponse = opts.onResponse;
    this.limits = opts.limits ?? RATE_LIMITS;
  }
  private fetchImpl: typeof fetch;
  private readonly secretHeaders: SecretHeaders;
  private readonly secrets: string[];
  /** Whether a secret header is configured for this host (never exposes the value). */
  hasSecretFor(host: string): boolean {
    return Object.keys(this.secretHeaders[host] ?? {}).length > 0;
  }
  private redact(s: string): string {
    let out = s;
    for (const v of this.secrets) out = out.split(v).join('[redacted]');
    return out;
  }
  private secretFor(url: URL): Record<string, string> {
    return url.protocol === 'https:' ? (this.secretHeaders[url.host] ?? {}) : {};
  }
  /**
   * fetch with secret headers only for their own host. Redirects are followed by hand: each hop
   * gets the secret headers of its own host, so a hop to another host never carries them.
   */
  private async send(url: string, init: RequestInit, headers: Record<string, string>): Promise<Response> {
    let cur = new URL(url);
    let method = init.method ?? 'GET';
    let body = init.body;
    for (let hop = 0; ; hop++) {
      const res = await this.fetchImpl(cur.toString(), {
        ...init,
        method,
        body,
        headers: { ...headers, ...this.secretFor(cur) },
        redirect: 'manual',
      });
      const loc = res.headers.get('location');
      if (res.status < 300 || res.status >= 400 || !loc) return res;
      if (hop >= MAX_REDIRECTS) throw new HttpStatusError(url, res.status, 'too many redirects');
      await res.body?.cancel().catch(() => undefined);
      cur = new URL(loc, cur);
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
        method = 'GET';
        body = undefined;
      }
    }
  }
  private onResponse: ResponseHook | undefined;
  /** Per-host limits (tests may pass faster ones for mocked hosts; production uses RATE_LIMITS). */
  private limits: typeof RATE_LIMITS;

  private limiter(host: string): HostLimiter {
    let l = this.limiters.get(host);
    if (!l) {
      const cfg = this.limits[host] ?? { perMinute: 20, per10Min: 150, concurrency: 1 };
      l = new HostLimiter(host, cfg.perMinute, cfg.per10Min, cfg.concurrency, this.cacheDir);
      this.limiters.set(host, l);
    }
    return l;
  }

  private blockFile(host: string) {
    return path.join(this.cacheDir, 'ratelimit', `${host}.blocked.json`);
  }
  blockedUntil(host: string): number | null {
    try {
      const j = JSON.parse(fs.readFileSync(this.blockFile(host), 'utf8')) as { until: number };
      return j.until > Date.now() ? j.until : null;
    } catch {
      return null;
    }
  }
  private markBlocked(host: string, until: number, url: string) {
    atomicWrite(this.blockFile(host), JSON.stringify({ until, url, at: Date.now() }));
  }

  cacheFile(url: string, method = 'GET', body?: string): string {
    const host = new URL(url).host;
    const h = createHash('sha256').update(`${method} ${url}\n${body ?? ''}`).digest('hex').slice(0, 32);
    return path.join(this.cacheDir, 'http', host, `${h}.json`);
  }

  readCache<T = unknown>(url: string, method = 'GET', body?: string): CacheEntry & { data: T } | null {
    try {
      return JSON.parse(fs.readFileSync(this.cacheFile(url, method, body), 'utf8')) as CacheEntry & { data: T };
    } catch {
      return null;
    }
  }

  async json<T = unknown>(url: string, opts: FetchOptions): Promise<CachedResponse<T>> {
    const method = opts.method ?? 'GET';
    const host = new URL(url).host;
    const cached = this.readCache<T>(url, method, opts.body);
    const forceFresh = this.fresh && opts.kind !== undefined && FRESH_KINDS.has(opts.kind) && (cached?.fetchedAt ?? 0) < this.runStart;
    if (cached && (this.offline || (Date.now() - cached.fetchedAt < opts.ttlMs && !forceFresh))) {
      this.stats.cacheHits[host] = (this.stats.cacheHits[host] ?? 0) + 1;
      this.onResponse?.({ url, method, body: opts.body, status: cached.status, data: cached.data });
      if (cached.status >= 400 && !(opts.passStatuses ?? []).includes(cached.status)) {
        throw new HttpStatusError(url, cached.status, '(cached)');
      }
      this.note(opts.kind, cached.fetchedAt);
      return { url, status: cached.status, fetchedAt: cached.fetchedAt, fromCache: true, data: cached.data };
    }
    if (this.offline) throw new OfflineCacheMiss(url);
    const blocked = this.blockedUntil(host);
    if (blocked) throw new HostBlockedError(host, blocked);

    const limiter = this.limiter(host);
    let attempt = 0;
    for (;;) {
      attempt++;
      try {
        const res = await limiter.run(async () => {
          const b = this.blockedUntil(host);
          if (b) throw new HostBlockedError(host, b);
          this.stats.network[host] = (this.stats.network[host] ?? 0) + 1;
          const headers: Record<string, string> = {
            accept: 'application/json',
            'user-agent': USER_AGENT,
            ...(opts.body ? { 'content-type': 'application/json' } : {}),
            ...opts.headers,
          };
          const init: RequestInit = { method, headers, signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000) };
          if (opts.body !== undefined) init.body = opts.body;
          return this.send(url, init, headers);
        });
        if (res.status === 429) {
          const waitS = retryAfterSeconds(res.headers.get('retry-after')) ?? 600;
          const until = Date.now() + waitS * 1000;
          this.markBlocked(host, until, url);
          this.stats.errors[host] = (this.stats.errors[host] ?? 0) + 1;
          console.error(`[http] 429 from ${host} (Retry-After ${waitS}s): stopping all requests to this host`);
          throw new HostBlockedError(host, until);
        }
        // A server echoing the key back must not put it in the cache, fixtures or errors.
        const text = this.redact(await res.text());
        if (res.status >= 500 && attempt < 3) {
          await sleep(2000 * attempt);
          continue;
        }
        const pass = (opts.passStatuses ?? []).includes(res.status);
        if (!res.ok && !pass) {
          this.stats.errors[host] = (this.stats.errors[host] ?? 0) + 1;
          // Cache definitive 4xx (not 5xx) so reruns do not repeat known-bad calls.
          if (res.status >= 400 && res.status < 500) {
            atomicWrite(
              this.cacheFile(url, method, opts.body),
              JSON.stringify({ url, method, status: res.status, fetchedAt: Date.now(), data: null }),
            );
          }
          throw new HttpStatusError(url, res.status, text);
        }
        let data: unknown = null;
        try {
          data = JSON.parse(text);
        } catch {
          if (res.ok) throw new HttpStatusError(url, res.status, `invalid JSON: ${text.slice(0, 100)}`);
        }
        const entry: CacheEntry = { url, method, status: res.status, fetchedAt: Date.now(), data };
        this.onResponse?.({ url, method, body: opts.body, status: res.status, data });
        this.note(opts.kind, entry.fetchedAt);
        atomicWrite(this.cacheFile(url, method, opts.body), JSON.stringify(entry));
        return { url, status: res.status, fetchedAt: entry.fetchedAt, fromCache: false, data: data as T };
      } catch (e) {
        if (e instanceof HostBlockedError || e instanceof HttpStatusError) throw e;
        this.stats.errors[host] = (this.stats.errors[host] ?? 0) + 1;
        if (attempt < 5) {
          // Network errors (e.g. connect timeouts): back off 5, 10, 20, 40 s. Not used for 429.
          await sleep(5000 * 2 ** (attempt - 1));
          continue;
        }
        if (this.secrets.length && e instanceof Error) throw new Error(this.redact(`${e.name}: ${e.message}`));
        throw e;
      }
    }
  }

  /** Binary download with the same cache/limit rules (used for the Pharos repo tarball). */
  async buffer(url: string, ttlMs: number, opts: { store?: boolean } = {}): Promise<{ data: Buffer; fetchedAt: number; fromCache: boolean }> {
    const host = new URL(url).host;
    const file = this.cacheFile(url).replace(/\.json$/, '.bin');
    try {
      const st = fs.statSync(file);
      if (this.offline || Date.now() - st.mtimeMs < ttlMs) {
        this.stats.cacheHits[host] = (this.stats.cacheHits[host] ?? 0) + 1;
        return { data: fs.readFileSync(file), fetchedAt: st.mtimeMs, fromCache: true };
      }
    } catch {
      /* miss */
    }
    if (this.offline) throw new OfflineCacheMiss(url);
    const blocked = this.blockedUntil(host);
    if (blocked) throw new HostBlockedError(host, blocked);
    const res = await this.limiter(host).run(async () => {
      this.stats.network[host] = (this.stats.network[host] ?? 0) + 1;
      return this.send(url, { signal: AbortSignal.timeout(300_000) }, { 'user-agent': USER_AGENT });
    });
    if (!res.ok) throw new HttpStatusError(url, res.status, this.redact(await res.text().catch(() => '')));
    const buf = Buffer.from(await res.arrayBuffer());
    if (opts.store !== false) atomicWrite(file, buf);
    return { data: buf, fetchedAt: Date.now(), fromCache: false };
  }

  close() {
    for (const l of this.limiters.values()) l.compactLog();
  }
}
