// 24 h trading volume of collaterals (all of them, stablecoins included: Révision 2).
// CoinGecko (no key): /coins/list?include_platform=true maps (platform, address) -> id; then
// /coins/markets?ids=... gives total_volume (global, CEX + DEX). Two calls per run (one per 250 ids).
// DexScreener fallback, only for assets absent from CoinGecko or with a null/zero volume:
// /tokens/v1/{chain}/{<=30 addresses}, sum of volume.h24 over pairs where the asset is baseToken,
// each pair counted once, pairs with liquidity < 10 k$ ignored (fake pairs can show huge volumes).
// Statuses: ok | stale (outage, last value < 7 days from data/history/volumes) | none (APIs answered,
// no volume found: a result) | unavailable (outage, no recent value). An outage never fails the fetch.

import { z } from 'zod';
import type { AssetData } from '../types.js';
import { HttpClient } from './http.js';
import {
  COINGECKO_BASE,
  COINGECKO_PLATFORM,
  DEXSCREENER_BASE,
  DEXSCREENER_BATCH,
  DEXSCREENER_MIN_LIQUIDITY_USD,
  TTL,
  VOLUME_STALE_MAX_MS,
} from './config.js';
import { IssueLog, parseOne, parseRows } from './validate.js';

export type Volume = NonNullable<AssetData['volume']>;

const CoinRow = z.object({ id: z.string(), platforms: z.record(z.string(), z.string().nullable()).nullable().optional() });
const MarketRow = z.object({ id: z.string(), total_volume: z.number().nullable(), last_updated: z.string().nullable().optional() });
const DexPair = z.object({
  pairAddress: z.string(),
  baseToken: z.object({ address: z.string() }),
  volume: z.object({ h24: z.number().nullable().optional() }).nullable().optional(),
  liquidity: z.object({ usd: z.number().nullable().optional() }).nullable().optional(),
});

export interface VolumeRequest {
  key: string; // chainId:address
  chainId: number;
  address: string; // lowercase
}
export interface StaleLookup {
  (key: string): { v: number; t: number; src: 'coingecko' | 'dexscreener'; id: string | null } | null;
}
export interface VolumeResult {
  byKey: Map<string, Volume>;
  status: 'ok' | 'partial' | 'unavailable';
  note: string;
}

/** Sum of h24 volume over distinct pairs where `address` is the base token and liquidity >= min. */
export function dexVolume(pairs: z.infer<typeof DexPair>[], address: string, minLiquidity: number): number | null {
  const seen = new Set<string>();
  let sum = 0;
  let n = 0;
  for (const p of pairs) {
    if (p.baseToken.address.toLowerCase() !== address) continue;
    const id = p.pairAddress.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    if ((p.liquidity?.usd ?? 0) < minLiquidity) continue;
    const v = p.volume?.h24;
    if (typeof v === 'number' && Number.isFinite(v)) {
      sum += v;
      n++;
    }
  }
  return n > 0 ? sum : null;
}

export class CoinGecko {
  readonly log = new IssueLog('coingecko');
  /** Addresses listed under several CoinGecko ids (first kept); reported in the note when they touch a request. */
  readonly duplicates: string[] = [];
  constructor(private http: HttpClient) {}

  private idsPromise: Promise<Map<string, string> | null> | null = null;
  /** (chainId:address) -> CoinGecko id for the tracked platforms; null on outage. Memoized. */
  listIds(): Promise<Map<string, string> | null> {
    this.idsPromise ??= this.loadIds();
    return this.idsPromise;
  }
  private async loadIds(): Promise<Map<string, string> | null> {
    try {
      const r = await this.http.json(`${COINGECKO_BASE}/coins/list?include_platform=true`, { ttlMs: TTL.cgList, kind: 'cgList', timeoutMs: 120_000 });
      if (!Array.isArray(r.data)) {
        this.log.add('coins/list: not an array');
        return null;
      }
      const map = new Map<string, string>();
      for (const c of parseRows(CoinRow, r.data, this.log, 'coins/list')) {
        for (const [platform, addr] of Object.entries(c.platforms ?? {})) {
          const chainId = COINGECKO_PLATFORM[platform];
          if (chainId === undefined || !addr) continue;
          const k = `${chainId}:${addr.toLowerCase()}`;
          if (!map.has(k)) map.set(k, c.id);
          else if (map.get(k) !== c.id) this.duplicates.push(`${k}: ${map.get(k)} kept, ${c.id} ignored`);
        }
      }
      return map;
    } catch (e) {
      this.log.add(`coins/list: ${(e as Error).message.slice(0, 160)}`);
      return null;
    }
  }

  private async marketVolumes(ids: string[]): Promise<Map<string, number | null> | null> {
    const out = new Map<string, number | null>();
    for (let i = 0; i < ids.length; i += 250) {
      const chunk = ids.slice(i, i + 250).sort();
      try {
        const r = await this.http.json(`${COINGECKO_BASE}/coins/markets?vs_currency=usd&per_page=250&ids=${chunk.join(',')}`, { ttlMs: TTL.volume, kind: 'volume' });
        const rows = parseOne(z.array(z.unknown()), r.data, this.log, 'coins/markets');
        if (!rows) return null;
        for (const m of parseRows(MarketRow, rows, this.log, 'coins/markets')) out.set(m.id, m.total_volume);
      } catch (e) {
        this.log.add(`coins/markets: ${(e as Error).message.slice(0, 160)}`);
        return null;
      }
    }
    return out;
  }

  private async dexscreener(reqs: VolumeRequest[]): Promise<Map<string, number | null | 'failed'>> {
    const out = new Map<string, number | null | 'failed'>();
    const byChain = new Map<number, VolumeRequest[]>();
    for (const r of reqs) byChain.set(r.chainId, [...(byChain.get(r.chainId) ?? []), r]);
    for (const [chainId, list] of byChain) {
      const slug = chainId === 1 ? 'ethereum' : chainId === 8453 ? 'base' : null;
      for (let i = 0; i < list.length; i += DEXSCREENER_BATCH) {
        const chunk = list.slice(i, i + DEXSCREENER_BATCH).sort((a, b) => a.address.localeCompare(b.address));
        let pairs: z.infer<typeof DexPair>[] | null = null;
        if (slug) {
          try {
            const r = await this.http.json(`${DEXSCREENER_BASE}/tokens/v1/${slug}/${chunk.map((c) => c.address).join(',')}`, { ttlMs: TTL.volume, kind: 'volume' });
            const rows = parseOne(z.array(z.unknown()), r.data, this.log, 'dexscreener tokens');
            if (rows) pairs = parseRows(DexPair, rows, this.log, 'dexscreener pairs');
          } catch (e) {
            this.log.add(`dexscreener: ${(e as Error).message.slice(0, 160)}`);
          }
        }
        for (const c of chunk) out.set(c.key, pairs ? dexVolume(pairs, c.address, DEXSCREENER_MIN_LIQUIDITY_USD) : 'failed');
      }
    }
    return out;
  }

  async volumes(reqs: VolumeRequest[], stale: StaleLookup, now: Date): Promise<VolumeResult> {
    const byKey = new Map<string, Volume>();
    const asOf = now.toISOString();
    const fromStale = (r: VolumeRequest, id: string | null): Volume => {
      const s = stale(r.key);
      if (s && now.getTime() - s.t * 1000 < VOLUME_STALE_MAX_MS)
        return { usd24h: s.v, source: s.src, id: s.id ?? id, status: 'stale', asOf: new Date(s.t * 1000).toISOString() };
      return { usd24h: null, source: null, id, status: 'unavailable', asOf: null };
    };
    const ids = await this.listIds();
    if (!ids) {
      for (const r of reqs) byKey.set(r.key, fromStale(r, null));
      return this.finish(byKey, 'CoinGecko coins/list unavailable');
    }
    const mapped = reqs.filter((r) => ids.has(r.key));
    const vols = mapped.length ? await this.marketVolumes([...new Set(mapped.map((r) => ids.get(r.key)!))]) : new Map<string, number | null>();
    const needDex: VolumeRequest[] = [];
    for (const r of reqs) {
      const id = ids.get(r.key) ?? null;
      if (id === null) {
        needDex.push(r);
        continue;
      }
      if (vols === null) {
        byKey.set(r.key, fromStale(r, id));
        continue;
      }
      const v = vols.get(id);
      if (typeof v === 'number' && v > 0) byKey.set(r.key, { usd24h: v, source: 'coingecko', id, status: 'ok', asOf });
      else needDex.push(r);
    }
    const dex = needDex.length ? await this.dexscreener(needDex) : new Map<string, number | null | 'failed'>();
    for (const r of needDex) {
      const id = ids.get(r.key) ?? null;
      const d = dex.get(r.key);
      if (d === 'failed' || d === undefined) byKey.set(r.key, fromStale(r, id));
      else if (d !== null && d > 0) byKey.set(r.key, { usd24h: d, source: 'dexscreener', id, status: 'ok', asOf });
      else byKey.set(r.key, { usd24h: null, source: null, id, status: 'none', asOf });
    }
    return this.finish(byKey, null);
  }

  private finish(byKey: Map<string, Volume>, head: string | null): VolumeResult {
    const c = { ok: 0, stale: 0, none: 0, unavailable: 0 };
    let cg = 0;
    let dx = 0;
    for (const v of byKey.values()) {
      c[v.status]++;
      if (v.status === 'ok' && v.source === 'coingecko') cg++;
      if (v.status === 'ok' && v.source === 'dexscreener') dx++;
    }
    const status = c.unavailable === byKey.size && byKey.size > 0 ? 'unavailable' : c.unavailable + c.stale > 0 || this.log.count > 0 ? 'partial' : 'ok';
    const note = [
      head,
      `${byKey.size} collaterals: ${c.ok} ok (${cg} CoinGecko, ${dx} DexScreener), ${c.stale} stale, ${c.none} none, ${c.unavailable} unavailable`,
      this.log.summary(4),
    ]
      .filter(Boolean)
      .join(' | ');
    return { byKey, status, note };
  }
}
