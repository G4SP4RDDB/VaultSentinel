// Morpho REST (Read API), the base source. Types: generated from the OpenAPI document
// (generated/morpho-rest.d.ts, via openapi-typescript). Every response we use is validated by Zod;
// the `Conforms<>` aliases make tsc fail if our schemas drift from the OpenAPI types.

import { z } from 'zod';
import type { components } from './generated/morpho-rest.js';
import { HttpClient, HttpStatusError, type CacheKind } from './http.js';
import {
  LIQUIDATIONS_MAX_PAGES,
  LIQUIDATIONS_PAGE_SIZE,
  MORPHO_REST_BASE,
  POSITIONS_COVERAGE_TARGET,
  POSITIONS_MAX_PAGES,
  POSITIONS_PAGE_SIZE,
  TTL,
} from './config.js';
import { Conforms, IssueLog, parseOne, parseRows } from './validate.js';

type S = components['schemas'];

const uint = z.string().regex(/^\d+$/, 'expected an unsigned integer string');
const addr = z.string().regex(/^0x[0-9a-fA-F]{40}$/, 'expected an address');
const marketId = z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'expected a market id');

// ---------- schemas (only the fields we use) ----------

export const VaultV1ListRow = z.object({
  chain_id: z.number().int(),
  vault_address: addr,
  name: z.string(),
  symbol: z.string(),
  asset_address: addr,
  creation_timestamp: z.number().int(),
  curator: addr.nullable(),
  owner: addr,
});
export const VaultV2ListRow = z.object({
  chain_id: z.number().int(),
  vault_address: addr,
  name: z.string().nullable(),
  symbol: z.string().nullable(),
  asset_address: addr,
  creation_timestamp: z.number().int(),
  curator: addr.nullable(),
  owner: addr.nullable(),
});
export const VaultV1Root = z.object({
  data: z.object({
    address: addr,
    chain_id: z.number().int(),
    timelock_seconds: z.number().int(),
    guardian: addr.nullable(),
    curator: addr.nullable(),
    owner: addr,
    asset: z.object({ address: addr, decimals: z.number().int().nullable() }),
  }),
});
export const VaultV1State = z.object({
  data: z.object({ total_assets: uint, withdrawable_assets: uint, share_price_ray: uint.nullable(), total_supply: uint }),
});
export const VaultV1Allocations = z.object({
  data: z.object({ allocations: z.array(z.unknown()) }),
});
export const VaultV1AllocationRow = z.object({ market_id: marketId, supply_assets: uint, supply_cap: uint });
export const StateHistoryRow = z.object({ timestamp: z.number().int(), share_price_ray: uint.nullable(), total_assets: uint });
export const StateHistory = z.object({ data: z.array(z.unknown()) });

export const VaultV2Root = z.object({
  data: z.object({
    address: addr,
    chain_id: z.number().int(),
    curator: addr.nullable(),
    owner: addr.nullable(),
    liquidity_adapter: addr.nullable(),
    asset: z.object({ address: addr, decimals: z.number().int().nullable() }),
    governance: z.object({
      timelocks: z.array(
        z.object({ function_name: z.string(), timelock_seconds: uint, is_abdicated: z.boolean() }),
      ),
    }),
  }),
});
export const VaultV2State = z.object({
  data: z.object({
    total_assets: uint,
    total_supply: uint,
    withdrawable_assets: uint,
    idle_assets: uint,
    allocated_assets: uint,
    share_price_ray: uint.nullable(),
  }),
});
const CapMarket = z.object({
  cap_type: z.literal('market_v1'),
  market_id: marketId,
  allocated_assets: uint,
  expected_supply_assets: uint.nullable(),
});
const CapAdapter = z.object({ cap_type: z.literal('adapter'), allocated_assets: uint, real_assets: uint.nullable() });
const CapOther = z.object({ cap_type: z.string(), allocated_assets: uint });
export const V2Cap = z.union([CapMarket, CapAdapter, CapOther]);
export const VaultV2AllocationRow = z.object({
  adapter_address: addr,
  adapter_kind: z.string(),
  caps: z.array(V2Cap),
  target: z.union([
    z.object({ type: z.literal('vault_v1'), vault_address: addr }),
    z.object({ type: z.literal('vault_v2'), vault_address: addr }),
    z.object({ type: z.literal('blue_market') }),
    z.object({ type: z.literal('midnight') }),
    z.object({ type: z.literal('unknown'), target_address: addr.nullable() }),
  ]),
});
export const VaultV2Allocations = z.object({ data: z.object({ allocations: z.array(z.unknown()) }) });

export const MarketListRow = z.object({
  chain_id: z.number().int(),
  market_id: marketId,
  loan_token: addr,
  collateral_token: addr,
  oracle_address: addr,
  irm_address: addr,
  lltv_wad: uint,
  creation_timestamp: z.number().int(),
});
export const MarketState = z.object({
  data: z.object({ total_supply_assets: uint, total_borrow_assets: uint, total_borrow_shares: uint, fee_wad: uint }),
});
export const MarketLiquidity = z.object({ data: z.object({ market_liquidity: uint, reallocatable_liquidity: uint }) });
export const MarketStateHistoryRow = z.object({ timestamp: z.number().int(), total_collateral_assets: uint });
export const BorrowPositionRow = z.object({ borrower_address: addr, borrow_assets: uint, collateral_assets: uint });
export const LiquidationRow = z.object({
  tx_hash: z.string(),
  created_at: z.number().int(),
  event_type: z.literal('liquidate'),
  data: z.object({ bad_debt_assets: uint, repaid_assets: uint, seized_assets: uint }),
});
export const Paged = z.object({ cursor: z.string().nullable(), data: z.array(z.unknown()) });
export const OracleState = z.object({ data: z.object({ price: uint.nullable().optional(), last_updated_at: z.string().nullable().optional() }) });
const TokenData = z.object({
  address: addr,
  chain_id: z.number().int(),
  decimals: z.number().int(),
  name: z.string().nullable(),
  symbol: z.string().nullable(),
  tags: z.array(z.string()),
});
/** As documented by the OpenAPI document (checked for conformance below). */
export const TokenRootSpec = z.object({ data: TokenData });
/**
 * As served: live responses (2026-12-16) include `tags: null` for some tokens although the OpenAPI
 * says string[]. Accepted here and reported by the caller; null tags are not turned into [] silently.
 */
export const TokenRoot = z.object({ data: TokenData.extend({ tags: z.array(z.string()).nullable() }) });
export const TokenPrice = z.object({
  data: z.object({ price: z.number().nullable(), provider: z.string().nullable(), timestamp: z.string().nullable().optional() }),
});
export const CuratorRow = z.object({
  curator_id: z.string(),
  name: z.string(),
  verified: z.boolean(),
  addresses: z.array(z.object({ chain_id: z.number().int(), curator_address: addr })),
});

// ---------- compile-time conformance with the OpenAPI types ----------
type _c1 = Conforms<z.infer<typeof VaultV1ListRow>, S['VaultV1ListResponse']['data'][number]>;
type _c2 = Conforms<z.infer<typeof VaultV2ListRow>, S['VaultV2ListResponse']['data'][number]>;
type _c3 = Conforms<z.infer<typeof VaultV1Root>, S['VaultV1RootResponse']>;
type _c4 = Conforms<z.infer<typeof VaultV1State>, S['VaultV1StateResponse']>;
type _c5 = Conforms<z.infer<typeof VaultV1AllocationRow>, S['VaultV1AllocationsResponse']['data']['allocations'][number]>;
type _c6 = Conforms<z.infer<typeof StateHistoryRow>, S['VaultV1StateHistoryResponse']['data'][number]>;
type _c6b = Conforms<z.infer<typeof StateHistoryRow>, S['VaultV2StateHistoryResponse']['data'][number]>;
type _c7 = Conforms<z.infer<typeof VaultV2Root>, S['VaultV2RootResponse']>;
type _c8 = Conforms<z.infer<typeof VaultV2State>, S['VaultV2StateResponse']>;
type _c9 = Conforms<z.infer<typeof VaultV2AllocationRow>, S['VaultV2AllocationsResponse']['data']['allocations'][number]>;
type _c10 = Conforms<z.infer<typeof MarketListRow>, S['MarketListResponse']['data'][number]>;
type _c11 = Conforms<z.infer<typeof MarketState>, S['MarketStateResponse']>;
type _c12 = Conforms<z.infer<typeof MarketLiquidity>, S['MarketLiquidityResponse']>;
type _c13 = Conforms<z.infer<typeof MarketStateHistoryRow>, S['MarketStateHistoryResponse']['data'][number]>;
type _c14 = Conforms<z.infer<typeof BorrowPositionRow>, S['MarketBorrowPositionsResponse']['data'][number]>;
type _c15 = Conforms<z.infer<typeof LiquidationRow>, S['MarketTransactionsResponse']['data'][number]>;
type _c16 = Conforms<z.infer<typeof OracleState>, S['OracleStateResponse']>;
type _c17 = Conforms<z.infer<typeof TokenRootSpec>, S['TokenRootResponse']>;
type _c18 = Conforms<z.infer<typeof TokenPrice>, S['TokenPriceResponse']>;
type _c19 = Conforms<z.infer<typeof CuratorRow>, S['CoreCuratorListResponse']['data'][number]>;
export type _Conformance = [_c1, _c2, _c3, _c4, _c5, _c6, _c6b, _c7, _c8, _c9, _c10, _c11, _c12, _c13, _c14, _c15, _c16, _c17, _c18, _c19];

export type VaultV1ListItem = z.infer<typeof VaultV1ListRow>;
export type VaultV2ListItem = z.infer<typeof VaultV2ListRow>;
export type MarketListItem = z.infer<typeof MarketListRow>;
export type V2AllocationItem = z.infer<typeof VaultV2AllocationRow>;
export type BorrowPosition = z.infer<typeof BorrowPositionRow>;
export type CuratorItem = z.infer<typeof CuratorRow>;

export interface PositionsResult {
  positions: BorrowPosition[];
  /** true when the cursor was exhausted (every borrower read). */
  complete: boolean;
  pages: number;
}
export interface LiquidationsResult {
  rows: z.infer<typeof LiquidationRow>[];
  complete: boolean;
  pages: number;
}

/** Selector "chainId:address" as expected by the API (checksum case preserved). */
export const sel = (chainId: number, a: string) => `${chainId}:${a}`;

export class MorphoRest {
  readonly log = new IssueLog('morpho-rest');
  constructor(private http: HttpClient, private base = MORPHO_REST_BASE) {}

  private async get(path: string, kind: CacheKind, passStatuses: number[] = []) {
    return this.http.json<unknown>(this.base + path, { ttlMs: TTL[kind], kind, passStatuses });
  }

  /** Fetches one object and validates it. 404 and validation failure return null (logged). */
  private async one<Z extends z.ZodTypeAny>(path: string, schema: Z, kind: CacheKind): Promise<z.infer<Z> | null> {
    try {
      const r = await this.get(path, kind, [404]);
      if (r.status === 404) {
        this.log.add(`404 ${path}`);
        return null;
      }
      return parseOne(schema, r.data, this.log, path);
    } catch (e) {
      if (e instanceof HttpStatusError) {
        this.log.add(`HTTP ${e.status} ${path}`);
        return null;
      }
      throw e; // HostBlockedError, network failure after retries: fatal for the base source
    }
  }

  /** Follows cursors; validates each row; `stop` can end paging early. */
  private async paged<R extends z.ZodTypeAny>(
    path: string,
    row: R,
    kind: CacheKind,
    maxPages: number,
    stop?: (rowsSoFar: z.infer<R>[]) => boolean,
  ): Promise<{ rows: z.infer<R>[]; complete: boolean; pages: number; failed: boolean }> {
    const rows: z.infer<R>[] = [];
    let cursor: string | null = null;
    let pages = 0;
    const sep = path.includes('?') ? '&' : '?';
    for (;;) {
      const p: string = cursor ? `${path}${sep}cursor=${encodeURIComponent(cursor)}` : path;
      const env = await this.one(p, Paged, kind);
      if (!env) return { rows, complete: false, pages, failed: true };
      pages++;
      rows.push(...parseRows(row, env.data, this.log, p));
      cursor = env.cursor;
      if (!cursor) return { rows, complete: true, pages, failed: false };
      if (stop?.(rows) || pages >= maxPages) return { rows, complete: false, pages, failed: false };
    }
  }

  async vaultsV1(chains: readonly number[]) {
    const r = await this.paged(`/v0/vaults-v1?chain_ids=${chains.join(',')}&limit=1000`, VaultV1ListRow, 'list', 20);
    if (r.failed) throw new Error('cannot list V1 vaults');
    return r.rows;
  }
  async vaultsV2(chains: readonly number[]) {
    const r = await this.paged(`/v0/vaults-v2?chain_ids=${chains.join(',')}&limit=1000`, VaultV2ListRow, 'list', 20);
    if (r.failed) throw new Error('cannot list V2 vaults');
    return r.rows;
  }
  async curators() {
    const r = await this.paged(`/v0/curators?limit=1000`, CuratorRow, 'static', 20);
    return r.failed ? null : r.rows;
  }

  vaultV1Root(c: number, a: string) {
    return this.one(`/v0/vaults-v1/${sel(c, a)}`, VaultV1Root, 'static');
  }
  vaultV1State(c: number, a: string) {
    return this.one(`/v0/vaults-v1/${sel(c, a)}/state`, VaultV1State, 'state');
  }
  async vaultV1Allocations(c: number, a: string) {
    const p = `/v0/vaults-v1/${sel(c, a)}/allocations`;
    const r = await this.one(p, VaultV1Allocations, 'state');
    return r ? parseRows(VaultV1AllocationRow, r.data.allocations, this.log, p) : null;
  }
  async vaultHistory(version: 'v1' | 'v2', c: number, a: string) {
    const p = `/v0/vaults-${version}/${sel(c, a)}/state/history?lookback=ninety_days`;
    const r = await this.one(p, StateHistory, 'history');
    return r ? parseRows(StateHistoryRow, r.data, this.log, p) : null;
  }
  vaultV2Root(c: number, a: string) {
    return this.one(`/v0/vaults-v2/${sel(c, a)}`, VaultV2Root, 'static');
  }
  vaultV2State(c: number, a: string) {
    return this.one(`/v1/vaults-v2/${sel(c, a)}/state`, VaultV2State, 'state');
  }
  async vaultV2Allocations(c: number, a: string) {
    const p = `/v0/vaults-v2/${sel(c, a)}/allocations`;
    const r = await this.one(p, VaultV2Allocations, 'state');
    return r ? parseRows(VaultV2AllocationRow, r.data.allocations, this.log, p) : null;
  }

  /** Market parameters through the list endpoint, filtered by id (100 per call) instead of one call per market. */
  async marketsByIds(chainId: number, ids: string[]): Promise<MarketListItem[]> {
    const out: MarketListItem[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const r = await this.paged(
        `/v0/blue/markets?chain_id=${chainId}&market_id=${chunk.join(',')}&limit=100`,
        MarketListRow,
        'static',
        5,
      );
      out.push(...r.rows);
    }
    return out;
  }
  marketState(c: number, id: string) {
    return this.one(`/v0/blue/markets/${sel(c, id)}/state`, MarketState, 'state');
  }
  marketLiquidity(c: number, id: string) {
    return this.one(`/v0/blue/markets/${sel(c, id)}/liquidity`, MarketLiquidity, 'state');
  }
  /** Latest total collateral (the state endpoint has none): last point of the one-day hourly history. */
  async marketCollateral(c: number, id: string): Promise<bigint | null> {
    const p = `/v0/blue/markets/${sel(c, id)}/state/history?lookback=one_day`;
    const r = await this.one(p, StateHistory, 'state');
    if (!r) return null;
    const rows = parseRows(MarketStateHistoryRow, r.data, this.log, p).sort((x, y) => x.timestamp - y.timestamp);
    const last = rows[rows.length - 1];
    return last ? BigInt(last.total_collateral_assets) : null;
  }
  /**
   * Borrow positions, sorted by descending debt by the API. Stops when `coverageTarget` of
   * `totalBorrow` is read (large markets), when the cursor ends, or at POSITIONS_MAX_PAGES.
   */
  async borrowPositions(c: number, id: string, totalBorrow: bigint): Promise<PositionsResult | null> {
    const target = (totalBorrow * BigInt(Math.round(POSITIONS_COVERAGE_TARGET * 1e6))) / 1_000_000n;
    const r = await this.paged(
      `/v0/blue/markets/${sel(c, id)}/borrow-positions?limit=${POSITIONS_PAGE_SIZE}`,
      BorrowPositionRow,
      'state',
      POSITIONS_MAX_PAGES,
      (rows) => rows.reduce((s, p) => s + BigInt(p.borrow_assets), 0n) >= target,
    );
    if (r.failed && r.rows.length === 0) return null;
    return { positions: r.rows, complete: r.complete, pages: r.pages };
  }
  /**
   * All liquidations of a market (realized bad debt = sum of bad_debt_assets). Pages through the full
   * history; bounded by LIQUIDATIONS_MAX_PAGES x 1000 rows, after which the result is flagged incomplete.
   */
  async liquidations(c: number, id: string): Promise<LiquidationsResult | null> {
    const r = await this.paged(
      `/v0/blue/markets/${sel(c, id)}/transactions?type=liquidate&limit=${LIQUIDATIONS_PAGE_SIZE}`,
      LiquidationRow,
      'liquidations',
      LIQUIDATIONS_MAX_PAGES,
    );
    if (r.failed && r.rows.length === 0) return null;
    return { rows: r.rows, complete: r.complete && !r.failed, pages: r.pages };
  }
  async oraclePrice(c: number, a: string): Promise<bigint | null> {
    const r = await this.one(`/v0/oracles/${sel(c, a)}/state`, OracleState, 'state');
    return r?.data.price != null ? BigInt(r.data.price) : null;
  }
  async token(c: number, a: string) {
    const r = await this.one(`/v0/tokens/${sel(c, a)}`, TokenRoot, 'static');
    if (r && r.data.tags === null) this.log.add(`token ${c}:${a}: tags null (OpenAPI says string[]); tags unknown`);
    return r?.data ?? null;
  }
  async tokenPrice(c: number, a: string) {
    const r = await this.one(`/v0/tokens/${sel(c, a)}/price`, TokenPrice, 'state');
    return r?.data ?? null;
  }
}
