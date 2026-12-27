// Morpho GraphQL: supplement only (retired 2027-01-31). Used for what REST lacks:
// asset price history (365 d backfill), vault/market warnings, oracle type, rewards share of APY.
// Every public method catches everything: a failure makes the source `unavailable` / `partial`,
// never fails the fetch. Types come from introspection (generated/morpho-gql.ts, graphql-codegen).

import { z } from 'zod';
import type * as G from './generated/morpho-gql.js';
import { HttpClient } from './http.js';
import { GQL_BATCH_ASSETS, MORPHO_GQL_URL, TTL } from './config.js';
import { Conforms, IssueLog, parseRows } from './validate.js';

const WarningZ = z.object({ type: z.string(), level: z.string() });
const VaultV1Z = z.object({
  address: z.string(),
  chain: z.object({ id: z.number().int() }),
  warnings: z.array(WarningZ),
  state: z.object({ netApy: z.number(), netApyExcludingRewards: z.number() }).nullable(),
});
const VaultV2Z = z.object({
  address: z.string(),
  chain: z.object({ id: z.number().int() }),
  warnings: z.array(WarningZ),
  netApy: z.number().nullable(),
  netApyExcludingRewards: z.number().nullable(),
});
const MarketZ = z.object({
  marketId: z.string(),
  chain: z.object({ id: z.number().int() }),
  warnings: z.array(WarningZ),
  oracle: z.object({ address: z.string(), type: z.string() }).nullable(),
});
const PointZ = z.object({ x: z.number(), y: z.number().nullable() });
const AssetHistZ = z.object({ address: z.string(), historicalPriceUsd: z.array(z.unknown()) }).nullable();

type _g1 = Conforms<z.infer<typeof VaultV1Z>, Pick<G.Vault, 'address' | 'warnings'> & { chain: Pick<G.Chain, 'id'>; state: G.Maybe<Pick<G.VaultState, 'netApy' | 'netApyExcludingRewards'>> }>;
type _g2 = Conforms<z.infer<typeof VaultV2Z>, Pick<G.VaultV2, 'address' | 'warnings' | 'netApy' | 'netApyExcludingRewards'> & { chain: Pick<G.Chain, 'id'> }>;
type _g3 = Conforms<z.infer<typeof MarketZ>, Pick<G.Market, 'marketId' | 'warnings'> & { chain: Pick<G.Chain, 'id'>; oracle: G.Maybe<Pick<G.Oracle, 'address' | 'type'>> }>;
type _g4 = Conforms<z.infer<typeof PointZ>, G.FloatDataPoint>;
export type _GqlConformance = [_g1, _g2, _g3, _g4];

export interface GqlWarning {
  type: string;
  level: 'YELLOW' | 'RED';
}
export interface VaultSupplement {
  warnings: GqlWarning[];
  /** netApy - netApyExcludingRewards (>= 0), null if either is missing. */
  rewardsApy: number | null;
  netApy: number | null;
}
export interface MarketSupplement {
  warnings: GqlWarning[];
  oracleType: string | null;
}
export type GqlStatus = 'ok' | 'partial' | 'unavailable';

const key = (c: number, a: string) => `${c}:${a.toLowerCase()}`;

/** GREEN (V2 only) is "no warning": dropped. Unknown levels are logged and dropped. */
function normWarnings(ws: { type: string; level: string }[], log: IssueLog, ctx: string): GqlWarning[] {
  const out: GqlWarning[] = [];
  for (const w of ws) {
    if (w.level === 'RED' || w.level === 'YELLOW') out.push({ type: w.type, level: w.level });
    else if (w.level !== 'GREEN') log.add(`unknown warning level ${w.level} on ${ctx}`);
  }
  return out;
}

export class MorphoGql {
  readonly log = new IssueLog('morpho-gql');
  private calls = 0;
  private failures = 0;
  private incomplete = false;
  constructor(private http: HttpClient, private url = MORPHO_GQL_URL) {}

  /** unavailable: every call failed; partial: some failed or returned errors/missing items. */
  get status(): GqlStatus {
    if (this.calls === 0) return 'unavailable';
    if (this.failures === this.calls) return 'unavailable';
    return this.failures > 0 || this.incomplete ? 'partial' : 'ok';
  }
  private degrade(s: GqlStatus) {
    if (s === 'partial') this.incomplete = true;
    else if (s === 'unavailable') this.incomplete = true;
  }

  /** One GraphQL POST. Returns `data` (possibly partial) or null; never throws. */
  private async query(q: string, ctx: string): Promise<Record<string, unknown> | null> {
    this.calls++;
    try {
      const r = await this.http.json<{ data?: Record<string, unknown> | null; errors?: { message: string }[] }>(this.url, {
        ttlMs: TTL.gql,
        kind: 'gql',
        method: 'POST',
        body: JSON.stringify({ query: q }),
        timeoutMs: 90_000,
      });
      const body = r.data;
      if (body?.errors?.length) {
        this.log.add(`${ctx}: ${body.errors.map((e) => e.message).join('; ').slice(0, 200)}`);
        this.degrade('partial');
      }
      if (!body?.data) {
        this.failures++;
        this.degrade('unavailable');
        return null;
      }
      return body.data;
    } catch (e) {
      this.failures++;
      this.log.add(`${ctx}: ${(e as Error).message.slice(0, 200)}`);
      this.degrade('unavailable');
      return null;
    }
  }

  async vaults(v1: { chainId: number; address: string }[], v2: { chainId: number; address: string }[]): Promise<Map<string, VaultSupplement>> {
    const out = new Map<string, VaultSupplement>();
    try {
      for (const [list, kind] of [[v1, 'v1'], [v2, 'v2']] as const) {
        for (let i = 0; i < list.length; i += 100) {
          const chunk = list.slice(i, i + 100);
          const chains = [...new Set(chunk.map((v) => v.chainId))];
          const addrs = JSON.stringify(chunk.map((v) => v.address));
          const q =
            kind === 'v1'
              ? `{ items: vaults(first: 100, where: {chainId_in: ${JSON.stringify(chains)}, address_in: ${addrs}}) { items { address chain { id } warnings { type level } state { netApy netApyExcludingRewards } } } }`
              : `{ items: vaultV2s(first: 100, where: {chainId_in: ${JSON.stringify(chains)}, address_in: ${addrs}}) { items { address chain { id } warnings { type level } netApy netApyExcludingRewards } } }`;
          const data = await this.query(q, `vaults ${kind}`);
          const items = (data?.items as { items?: unknown[] } | undefined)?.items;
          if (!Array.isArray(items)) continue;
          if (kind === 'v1') {
            for (const it of parseRows(VaultV1Z, items, this.log, 'gql vaults')) {
              const net = it.state?.netApy ?? null;
              const ex = it.state?.netApyExcludingRewards ?? null;
              out.set(key(it.chain.id, it.address), {
                warnings: normWarnings(it.warnings, this.log, it.address),
                netApy: net,
                rewardsApy: net != null && ex != null ? Math.max(0, net - ex) : null,
              });
            }
          } else {
            for (const it of parseRows(VaultV2Z, items, this.log, 'gql vaultV2s')) {
              out.set(key(it.chain.id, it.address), {
                warnings: normWarnings(it.warnings, this.log, it.address),
                netApy: it.netApy,
                rewardsApy: it.netApy != null && it.netApyExcludingRewards != null ? Math.max(0, it.netApy - it.netApyExcludingRewards) : null,
              });
            }
          }
        }
      }
      const expected = v1.length + v2.length;
      if (out.size < expected) {
        this.log.add(`vault supplement: ${expected - out.size} of ${expected} vaults absent from GraphQL`);
        this.incomplete = true;
      }
    } catch (e) {
      this.log.add(`vaults: ${(e as Error).message}`);
      this.degrade('unavailable');
    }
    return out;
  }

  async markets(ms: { chainId: number; marketId: string }[]): Promise<Map<string, MarketSupplement>> {
    const out = new Map<string, MarketSupplement>();
    try {
      for (let i = 0; i < ms.length; i += 100) {
        const chunk = ms.slice(i, i + 100);
        const chains = [...new Set(chunk.map((m) => m.chainId))];
        const q = `{ items: markets(first: 100, where: {chainId_in: ${JSON.stringify(chains)}, uniqueKey_in: ${JSON.stringify(chunk.map((m) => m.marketId))}}) { items { marketId chain { id } warnings { type level } oracle { address type } } } }`;
        const data = await this.query(q, 'markets');
        const items = (data?.items as { items?: unknown[] } | undefined)?.items;
        if (!Array.isArray(items)) continue;
        for (const it of parseRows(MarketZ, items, this.log, 'gql markets')) {
          out.set(key(it.chain.id, it.marketId), {
            warnings: normWarnings(it.warnings, this.log, it.marketId),
            oracleType: it.oracle?.type ?? null,
          });
        }
      }
    } catch (e) {
      this.log.add(`markets: ${(e as Error).message}`);
      this.degrade('unavailable');
    }
    return out;
  }

  /** Daily USD price history, [start, end] in seconds, batched with aliases. */
  async priceHistory(assets: { chainId: number; address: string }[], start: number, end: number): Promise<Map<string, { t: number; p: number }[]>> {
    const out = new Map<string, { t: number; p: number }[]>();
    try {
      for (let i = 0; i < assets.length; i += GQL_BATCH_ASSETS) {
        const chunk = assets.slice(i, i + GQL_BATCH_ASSETS);
        const fields = chunk
          .map(
            (a, j) =>
              `a${j}: assetByAddress(address: "${a.address}", chainId: ${a.chainId}) { address historicalPriceUsd(options: {startTimestamp: ${start}, endTimestamp: ${end}, interval: DAY}) { x y } }`,
          )
          .join(' ');
        let data = await this.query(`{ ${fields} }`, 'priceHistory');
        if (!data && chunk.length > 1) {
          // One unknown asset can null the whole batch (non-null root field): retry one by one.
          for (const a of chunk) {
            const one = await this.priceHistory([a], start, end);
            for (const [k, v] of one) out.set(k, v);
          }
          continue;
        }
        if (!data) continue;
        chunk.forEach((a, j) => {
          const r = AssetHistZ.safeParse(data[`a${j}`] ?? null);
          if (!r.success) {
            this.log.add(`priceHistory ${a.chainId}:${a.address}: invalid response`);
            return;
          }
          if (!r.data) return; // asset unknown to GraphQL (also reported as a GraphQL error)
          const pts = parseRows(PointZ, r.data.historicalPriceUsd, this.log, `priceHistory ${a.address}`)
            .filter((p): p is { x: number; y: number } => p.y !== null)
            .map((p) => ({ t: p.x, p: p.y }))
            .sort((x, y) => x.t - y.t);
          out.set(key(a.chainId, a.address), pts);
        });
      }
    } catch (e) {
      this.log.add(`priceHistory: ${(e as Error).message}`);
      this.degrade('unavailable');
    }
    return out;
  }
}
