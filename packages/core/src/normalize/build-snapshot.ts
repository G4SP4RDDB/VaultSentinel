// Builds the Snapshot (types.ts) from the live sources.
// Morpho REST is the base (its failure aborts the build); GraphQL, Pharos and KyberSwap are
// supplements whose failure only turns fields to null and the source status to partial/unavailable.

import type {
  AssetData,
  Allocation,
  CuratorData,
  Key,
  MarketData,
  Snapshot,
  SourceStatus,
  VaultData,
  Warning,
} from '../types.js';
import { HttpClient } from '../sources/http.js';
import {
  MorphoRest,
  type CuratorItem,
  type MarketListItem,
  type V2AllocationItem,
  type VaultV1ListItem,
  type VaultV2ListItem,
} from '../sources/morpho-rest.js';
import { MorphoGql, type MarketSupplement, type VaultSupplement } from '../sources/morpho-gql.js';
import { Pharos, type PharosData } from '../sources/pharos.js';
import { KyberSwap } from '../sources/kyberswap.js';
import { CoinGecko } from '../sources/coingecko.js';
import { appendVolume, lastVolume, readVolumeFile, writeVolumeFile } from './volume-history.js';
import { CACHE_DIR, CHAINS, PRICE_HISTORY_DAYS, PRICE_HISTORY_DIR, V2_UNFOLD_MAX_DEPTH, VOLUME_HISTORY_DIR } from '../sources/config.js';
import { IssueLog } from '../sources/validate.js';
import { flattenVault, type Leg, type LoadedVault } from './allocations.js';
import { computeApy, oracleWholePrice, pMap, positionStats, ratio, units } from './metrics.js';
import {
  checkSeries,
  dayStart,
  DAY,
  mergePoints,
  needsBackfill,
  readPriceFile,
  window,
  writePriceFile,
  type HistoryIssue,
  type PriceFile,
} from './price-history.js';

export const ZERO = '0x0000000000000000000000000000000000000000';
export const key = (chainId: number, a: string): Key => `${chainId}:${a.toLowerCase()}`;
const STABLE_TAGS = ['stablecoin', 'usd-pegged'];

export interface BuildOptions {
  http: HttpClient;
  now?: Date;
  chains?: readonly number[];
  historyDir?: string;
  /** data/history/volumes by default. */
  volumeHistoryDir?: string;
  coingecko?: boolean;
  cacheDir?: string;
  /** Restrict the vault set (fixtures, tests). */
  selectVaults?: (v1: VaultV1ListItem[], v2: VaultV2ListItem[]) => { v1: VaultV1ListItem[]; v2: VaultV2ListItem[] };
  kyber?: boolean;
  /** Pharos on/off (default on; tests may disable it). */
  pharos?: boolean;
  /** Write data/history/prices files (default true). */
  writeHistory?: boolean;
  concurrency?: number;
}
export interface BuildReport {
  historyIssues: HistoryIssue[];
  allocationShareSums: { key: Key; sum: number }[];
  nullUsdAllocations: number;
  log: string[];
}

export async function buildSnapshot(opts: BuildOptions): Promise<{ snapshot: Snapshot; report: BuildReport }> {
  const now = opts.now ?? new Date();
  const nowSec = Math.floor(now.getTime() / 1000);
  const chains = opts.chains ?? CHAINS;
  const historyDir = opts.historyDir ?? PRICE_HISTORY_DIR;
  const conc = opts.concurrency ?? 3;
  const http = opts.http;
  const rest = new MorphoRest(http);
  const gql = new MorphoGql(http);
  const buildLog = new IssueLog('build');
  const sources: SourceStatus[] = [];
  const t0 = Date.now();
  const step = (m: string) => console.log(`[fetch +${Math.round((Date.now() - t0) / 1000)}s] ${m}`);

  // ---------- 1. vault lists ----------
  let v1List = (await rest.vaultsV1(chains)).filter((v) => chains.includes(v.chain_id));
  let v2List = (await rest.vaultsV2(chains)).filter((v) => chains.includes(v.chain_id));
  if (opts.selectVaults) ({ v1: v1List, v2: v2List } = opts.selectVaults(v1List, v2List));
  step(`vaults: ${v1List.length} V1, ${v2List.length} V2`);
  const curators = await rest.curators();
  const usePharos = opts.pharos !== false;
  // Other hosts run concurrently with Morpho, each behind its own unchanged per-host limiter.
  const pharosP: Promise<PharosData | null> =
    usePharos
      ? new Pharos(http, opts.cacheDir ?? CACHE_DIR).load(chains, now).catch((e: unknown) => {
          buildLog.add(`pharos: ${(e as Error).message}`);
          return null;
        })
      : Promise.resolve(null);

  // ---------- 2. vault details ----------
  const loaded = new Map<Key, LoadedVault>();
  const v1Details = new Map<Key, { root: Awaited<ReturnType<MorphoRest['vaultV1Root']>>; hist: Awaited<ReturnType<MorphoRest['vaultHistory']>>; withdrawable: bigint | null }>();
  const v2Details = new Map<Key, { root: Awaited<ReturnType<MorphoRest['vaultV2Root']>>; hist: Awaited<ReturnType<MorphoRest['vaultHistory']>>; withdrawable: bigint | null; idle: bigint | null }>();

  const loadV1 = async (c: number, a: string) => {
    const [state, allocs] = [await rest.vaultV1State(c, a), await rest.vaultV1Allocations(c, a)];
    const legs: Leg[] | null = allocs
      ? allocs.filter((x) => BigInt(x.supply_assets) > 0n).map((x) => ({ kind: 'market', marketId: x.market_id, assets: Number(BigInt(x.supply_assets)) }))
      : null;
    loaded.set(key(c, a), { version: 'v1', chainId: c, address: a, totalAssets: state ? BigInt(state.data.total_assets) : null, legs });
    return state;
  };
  const v2Legs = (allocs: V2AllocationItem[], idle: bigint | null): Leg[] => {
    const legs: Leg[] = [];
    if (idle !== null && idle > 0n) legs.push({ kind: 'idle', assets: Number(idle) });
    for (const al of allocs) {
      const t = al.target;
      if (t.type === 'blue_market') {
        for (const cap of al.caps) {
          if (cap.cap_type !== 'market_v1' || !('market_id' in cap)) continue;
          const amt = BigInt(('expected_supply_assets' in cap ? cap.expected_supply_assets : null) ?? cap.allocated_assets);
          if (amt > 0n) legs.push({ kind: 'market', marketId: cap.market_id, assets: Number(amt) });
        }
      } else {
        const adapterCap = al.caps.find((c) => c.cap_type === 'adapter');
        const amtStr = adapterCap ? (('real_assets' in adapterCap ? adapterCap.real_assets : null) ?? adapterCap.allocated_assets) : '0';
        const amt = BigInt(amtStr);
        if (amt === 0n) continue;
        if (t.type === 'vault_v1' || t.type === 'vault_v2')
          legs.push({ kind: 'vault', version: t.type === 'vault_v1' ? 'v1' : 'v2', address: t.vault_address, assets: Number(amt), adapter: al.adapter_address });
        else legs.push({ kind: 'unknown', assets: Number(amt), label: `adapter ${al.adapter_kind} ${al.adapter_address.toLowerCase()}` });
      }
    }
    return legs;
  };
  const loadV2 = async (c: number, a: string) => {
    const state = await rest.vaultV2State(c, a);
    const allocs = await rest.vaultV2Allocations(c, a);
    const idle = state ? BigInt(state.data.idle_assets) : null;
    loaded.set(key(c, a), { version: 'v2', chainId: c, address: a, totalAssets: state ? BigInt(state.data.total_assets) : null, legs: allocs ? v2Legs(allocs, idle) : null });
    return state;
  };

  await pMap(v1List, conc, async (v) => {
    const c = v.chain_id;
    const a = v.vault_address;
    const root = await rest.vaultV1Root(c, a);
    const state = await loadV1(c, a);
    const hist = await rest.vaultHistory('v1', c, a);
    v1Details.set(key(c, a), { root, hist, withdrawable: state ? BigInt(state.data.withdrawable_assets) : null });
  });
  step(`V1 details loaded`);
  await pMap(v2List, conc, async (v) => {
    const c = v.chain_id;
    const a = v.vault_address;
    const root = await rest.vaultV2Root(c, a);
    const state = await loadV2(c, a);
    const hist = await rest.vaultHistory('v2', c, a);
    v2Details.set(key(c, a), {
      root,
      hist,
      withdrawable: state ? BigInt(state.data.withdrawable_assets) : null,
      idle: state ? BigInt(state.data.idle_assets) : null,
    });
  });
  step(`V2 details loaded`);

  // Vaults reached through V2 adapters but not listed: load state + allocations (bounded depth).
  for (let depth = 0; depth < V2_UNFOLD_MAX_DEPTH; depth++) {
    const missing: { c: number; a: string; version: 'v1' | 'v2' }[] = [];
    for (const v of loaded.values())
      for (const l of v.legs ?? [])
        if (l.kind === 'vault' && !loaded.has(key(v.chainId, l.address)) && !missing.some((m) => m.c === v.chainId && m.a === l.address))
          missing.push({ c: v.chainId, a: l.address, version: l.version });
    if (missing.length === 0) break;
    step(`loading ${missing.length} vault(s) reached through adapters`);
    await pMap(missing, conc, async (m) => (m.version === 'v1' ? loadV1(m.c, m.a) : loadV2(m.c, m.a)));
  }

  // ---------- 3. markets really allocated to ----------
  const marketIds = new Map<number, Set<string>>();
  for (const v of loaded.values())
    for (const l of v.legs ?? [])
      if (l.kind === 'market') {
        const s = marketIds.get(v.chainId) ?? new Set<string>();
        s.add(l.marketId.toLowerCase());
        marketIds.set(v.chainId, s);
      }
  const marketParams = new Map<Key, MarketListItem>();
  for (const [c, ids] of marketIds) for (const m of await rest.marketsByIds(c, [...ids])) marketParams.set(key(c, m.market_id), m);
  const totalMarketIds = [...marketIds.values()].reduce((s, x) => s + x.size, 0);
  if (marketParams.size < totalMarketIds) buildLog.add(`${totalMarketIds - marketParams.size} allocated market(s) missing from the markets list`);
  step(`markets: ${marketParams.size} allocated`);

  // ---------- 4. tokens ----------
  const tokenKeys = new Map<Key, { c: number; a: string }>();
  const addToken = (c: number, a: string) => {
    if (a.toLowerCase() !== ZERO) tokenKeys.set(key(c, a), { c, a });
  };
  for (const v of v1List) addToken(v.chain_id, v.asset_address);
  for (const v of v2List) addToken(v.chain_id, v.asset_address);
  for (const m of marketParams.values()) {
    addToken(m.chain_id, m.loan_token);
    addToken(m.chain_id, m.collateral_token);
  }
  const tokens = new Map<Key, { meta: Awaited<ReturnType<MorphoRest['token']>>; price: number | null }>();
  await pMap([...tokenKeys.entries()], conc, async ([k, t]) => {
    const meta = await rest.token(t.c, t.a);
    const p = await rest.tokenPrice(t.c, t.a);
    tokens.set(k, { meta, price: p?.price ?? null });
  });
  step(`tokens: ${tokens.size}`);
  const decimalsOf = (k: Key): number | null => tokens.get(k)?.meta?.decimals ?? null;
  const priceOf = (k: Key): number | null => tokens.get(k)?.price ?? null;
  const usd = (raw: bigint | null, tokenKey: Key): number | null => {
    const d = decimalsOf(tokenKey);
    const p = priceOf(tokenKey);
    return raw === null || d === null || p === null ? null : units(raw, d) * p;
  };

  // ---------- 5. market details ----------
  const oracleCache = new Map<Key, Promise<bigint | null>>();
  const oraclePrice = (c: number, a: string) => {
    const k = key(c, a);
    if (!oracleCache.has(k)) oracleCache.set(k, rest.oraclePrice(c, a));
    return oracleCache.get(k)!;
  };
  const markets: Record<Key, MarketData> = {};
  // KyberSwap quotes start as soon as a market's collateral is known, overlapping the Morpho calls.
  const kyber = new KyberSwap(http);
  const kyberTasks: Promise<void>[] = [];
  const quoteMarket = async (m: MarketData) => {
    if (m.collateral === null || !((m.collateralUsd ?? 0) > 0)) return;
    const coll = tokens.get(m.collateral);
    const loan = tokens.get(m.loan);
    if (!coll?.meta || !loan?.meta || coll.price === null) return;
    if (coll.meta.address.toLowerCase() === loan.meta.address.toLowerCase()) return;
    try {
      m.exitQuotes = await kyber.exitQuotes({
        chainId: m.chainId,
        tokenIn: coll.meta.address.toLowerCase(),
        tokenOut: loan.meta.address.toLowerCase(),
        inDecimals: coll.meta.decimals,
        inPriceUsd: coll.price,
        outDecimals: loan.meta.decimals,
        capUsd: m.collateralUsd,
      });
    } catch (e) {
      buildLog.add(`kyberswap ${m.key}: ${(e as Error).message}`);
    }
  };
  let incompleteLiq = 0;
  let truncatedPositions = 0;
  const marketList = [...marketParams.entries()];
  let done = 0;
  await pMap(marketList, conc, async ([mk, m]) => {
    const c = m.chain_id;
    const loanK = key(c, m.loan_token);
    const idle = m.collateral_token.toLowerCase() === ZERO;
    const collK = idle ? null : key(c, m.collateral_token);
    const state = await rest.marketState(c, m.market_id);
    const liq = await rest.marketLiquidity(c, m.market_id);
    const supply = state ? BigInt(state.data.total_supply_assets) : null;
    const borrow = state ? BigInt(state.data.total_borrow_assets) : null;
    let collateral: bigint | null = null;
    let price: bigint | null = null;
    let pos: Awaited<ReturnType<MorphoRest['borrowPositions']>> = null;
    let liqs: Awaited<ReturnType<MorphoRest['liquidations']>> = null;
    if (!idle) {
      collateral = await rest.marketCollateral(c, m.market_id);
      price = m.oracle_address.toLowerCase() === ZERO ? null : await oraclePrice(c, m.oracle_address);
      if (borrow !== null) pos = await rest.borrowPositions(c, m.market_id, borrow);
      liqs = await rest.liquidations(c, m.market_id);
    }
    const stats = pos && borrow !== null ? positionStats(pos.positions, borrow, price, pos.complete) : null;
    if (pos && !pos.complete) truncatedPositions++;
    if (liqs && !liqs.complete) incompleteLiq++;
    const loanDec = decimalsOf(loanK);
    const collDec = collK ? decimalsOf(collK) : null;
    const realizedRaw = liqs ? liqs.rows.reduce((s, r) => s + BigInt(r.data.bad_debt_assets), 0n) : null;
    markets[mk] = {
      key: mk,
      chainId: c,
      marketId: m.market_id.toLowerCase(),
      loan: loanK,
      collateral: collK,
      lltv: ratio(BigInt(m.lltv_wad), 10n ** 18n),
      oracle: {
        address: m.oracle_address.toLowerCase(),
        type: null, // GraphQL supplement, filled below
        price: price !== null && loanDec !== null && collDec !== null ? oracleWholePrice(price, loanDec, collDec) : null,
      },
      supplyUsd: usd(supply, loanK),
      borrowUsd: usd(borrow, loanK),
      liquidityUsd: usd(liq ? BigInt(liq.data.market_liquidity) : null, loanK),
      reallocatableUsd: usd(liq ? BigInt(liq.data.reallocatable_liquidity) : null, loanK),
      utilization: supply !== null && borrow !== null && supply > 0n ? ratio(borrow, supply) : null,
      collateralUsd: idle ? null : usd(collateral, collK!),
      borrowerCount: idle ? 0 : (stats?.borrowerCount ?? null),
      borrowHhi: stats?.borrowHhi ?? null,
      topBorrowerShare: stats?.topBorrowerShare ?? null,
      ltvHistogram: stats?.ltvHistogram ?? [],
      positionsCoverage: stats?.positionsCoverage ?? null,
      unrealizedBadDebtUsd: idle ? 0 : usd(stats?.unrealizedBadDebtRaw ?? null, loanK),
      realizedBadDebtUsd: idle ? 0 : usd(realizedRaw, loanK),
      warnings: null,
      exitQuotes: [],
    };
    if (opts.kyber !== false) kyberTasks.push(quoteMarket(markets[mk]!));
    if (++done % 25 === 0) step(`markets detailed: ${done}/${marketList.length}`);
  });
  step(`market details done (${truncatedPositions} with positions read to the coverage target, ${incompleteLiq} with liquidation history cut)`);

  // ---------- 6. GraphQL supplement (never fatal) ----------
  const allV1 = v1List.map((v) => ({ chainId: v.chain_id, address: v.vault_address }));
  const allV2 = v2List.map((v) => ({ chainId: v.chain_id, address: v.vault_address }));
  let vaultSup = new Map<string, VaultSupplement>();
  let marketSup = new Map<string, MarketSupplement>();
  let vaultSupOk = false;
  let marketSupOk = false;
  try {
    vaultSup = await gql.vaults(allV1, allV2);
    vaultSupOk = vaultSup.size > 0;
    marketSup = await gql.markets([...marketParams.values()].map((m) => ({ chainId: m.chain_id, marketId: m.market_id })));
    marketSupOk = marketSup.size > 0;
  } catch (e) {
    buildLog.add(`gql supplement: ${(e as Error).message}`);
  }
  for (const m of Object.values(markets)) {
    const s = marketSup.get(m.key);
    if (s) {
      m.warnings = s.warnings;
      m.oracle.type = m.collateral === null ? null : s.oracleType;
    } else if (marketSupOk && m.collateral === null) m.warnings = [];
  }
  step(`GraphQL supplement: ${gql.status} (vaults ${vaultSup.size}, markets ${marketSup.size})`);

  // ---------- 7. price history ----------
  const historyIssues: HistoryIssue[] = [];
  const priceFiles = new Map<Key, PriceFile>();
  const histLog = new IssueLog('price-history');
  for (const [k] of tokenKeys) priceFiles.set(k, readPriceFile(historyDir, k, tokens.get(k)?.meta?.symbol ?? ''));
  const toBackfill = [...priceFiles.values()].filter(needsBackfill).map((f) => {
    const [c, a] = f.key.split(':') as [string, string];
    return { chainId: Number(c), address: tokenKeys.get(f.key)?.a ?? a };
  });
  const today = dayStart(nowSec);
  let backfilled = 0;
  if (toBackfill.length) {
    step(`price history: GraphQL backfill for ${toBackfill.length} asset(s)`);
    const hist = await gql.priceHistory(toBackfill, today - PRICE_HISTORY_DAYS * DAY, today);
    for (const [k, pts] of hist) {
      const f = priceFiles.get(k);
      if (!f) continue;
      f.points = mergePoints(f.points, pts.map((p) => ({ t: p.t, p: p.p, src: 'gql' as const })), today);
      f.backfilledAt = now.toISOString();
      backfilled++;
    }
    if (backfilled < toBackfill.length) histLog.add(`${toBackfill.length - backfilled} asset(s) without GraphQL history (kept for retry next run)`);
  }
  for (const [k, f] of priceFiles) {
    const p = priceOf(k);
    if (p !== null) f.points = mergePoints(f.points, [{ t: nowSec, p, src: 'rest' }], today);
    f.symbol = tokens.get(k)?.meta?.symbol ?? f.symbol;
    historyIssues.push(...checkSeries(k, f.points.filter((x) => x.t >= today - (PRICE_HISTORY_DAYS - 1) * DAY)));
    if (opts.writeHistory !== false) writePriceFile(historyDir, f);
  }
  const issueCount = (kind: HistoryIssue['kind']) => historyIssues.filter((i) => i.kind === kind).length;
  sources.push({
    id: 'price-history',
    status: histLog.count > 0 || historyIssues.length > 0 ? 'partial' : 'ok',
    asOf: now.toISOString(),
    note:
      `${priceFiles.size} assets, ${backfilled} backfilled from GraphQL this run; reported (not altered): ` +
      `${issueCount('gap')} gap(s), ${issueCount('non_positive')} non-positive, ${issueCount('jump')} day-over-day jump(s) > 50%` +
      (histLog.summary(3) ? ` | ${histLog.summary(3)}` : ''),
  });
  step(`price history: ${priceFiles.size} files, ${historyIssues.length} reported issue(s)`);

  // ---------- 8. Pharos ----------
  const pharos = await pharosP;
  // Pharos disabled (tests only): no call, no sources[] entry, pharos null, no uncovered list.
  if (usePharos) {
    sources.push(
      pharos
        ? { id: 'pharos', status: pharos.status, asOf: pharos.asOf, note: pharos.note }
        : { id: 'pharos', status: 'unavailable', asOf: now.toISOString(), note: 'failed' },
    );
    step(`Pharos: ${pharos?.status ?? 'unavailable'}`);
  }

  // ---------- 9. assets ----------
  const assets: Record<Key, AssetData> = {};
  for (const [k, t] of tokenKeys) {
    const tk = tokens.get(k);
    const meta = tk?.meta;
    if (!meta) {
      buildLog.add(`token ${k}: metadata unavailable, asset omitted`);
      continue;
    }
    const ph = pharos?.byKey.get(k) ?? null;
    const isStable = ph !== null || (meta.tags ?? []).some((x) => STABLE_TAGS.includes(x));
    assets[k] = {
      key: k,
      chainId: t.c,
      address: t.a.toLowerCase(),
      symbol: meta.symbol ?? '',
      name: meta.name ?? '',
      decimals: meta.decimals,
      tags: meta.tags ?? [], // null tags (API deviation) are reported in the morpho-rest note; the type has no null
      priceUsd: tk.price,
      priceHistory: window(priceFiles.get(k)?.points ?? [], nowSec, PRICE_HISTORY_DAYS),
      isStablecoin: isStable,
      pharos: ph,
      volume: null, // filled in step 10b for every collateral; null for assets that are no collateral
      collateralTotalUsd: null,
    };
  }

  // ---------- 10. KyberSwap exit quotes (started during step 5) ----------
  step(`KyberSwap: waiting for ${kyberTasks.length} market quote set(s)`);
  await Promise.all(kyberTasks);
  const kc = kyber.counts;
  sources.push({
    id: 'kyberswap',
    status: opts.kyber === false ? 'unavailable' : kc.unavailable === 0 && kc.stale === 0 ? 'ok' : kc.ok + kc.stale + kc.no_route > 0 ? 'partial' : 'unavailable',
    asOf: now.toISOString(),
    note: opts.kyber === false ? 'disabled' : `quotes: ${kc.ok} ok, ${kc.stale} stale, ${kc.no_route} no_route, ${kc.unavailable} unavailable` + (kyber.log.summary(3) ? ` | ${kyber.log.summary(3)}` : ''),
  });
  step(`KyberSwap: ${JSON.stringify(kc)}`);

  // ---------- 10b. 24 h volume of non-stable collaterals (CoinGecko, DexScreener fallback) ----------
  const volDir = opts.volumeHistoryDir ?? VOLUME_HISTORY_DIR;
  const collateralKeys = new Set(Object.values(markets).map((m) => m.collateral).filter((k): k is Key => k !== null && !!assets[k]));
  const cg = new CoinGecko(http);
  const idMap = opts.coingecko === false ? null : await cg.listIds();
  // collateralTotalUsd: every tracked market where the asset is collateral, summed across chains
  // for the same CoinGecko id (assets without an id: by their own key). Unknown if any part is unknown.
  const groupOf = (k: Key) => idMap?.get(k) ?? k;
  const groupTotal = new Map<string, number | null>();
  for (const m of Object.values(markets)) {
    if (!m.collateral || !assets[m.collateral]) continue;
    const g = groupOf(m.collateral);
    const cur = groupTotal.has(g) ? groupTotal.get(g)! : 0;
    groupTotal.set(g, cur === null || m.collateralUsd === null ? null : cur + m.collateralUsd);
  }
  for (const a of Object.values(assets)) a.collateralTotalUsd = collateralKeys.has(a.key) ? (groupTotal.get(groupOf(a.key)) ?? null) : 0;
  // Révision 2: every collateral, stablecoins included.
  const volReqs = [...collateralKeys].map((k) => ({ key: k, chainId: assets[k]!.chainId, address: assets[k]!.address }));
  if (opts.coingecko !== false && volReqs.length) {
    const files = new Map(volReqs.map((r) => [r.key, readVolumeFile(volDir, r.key)] as const));
    const res = await cg.volumes(volReqs, (k) => (files.get(k) ? lastVolume(files.get(k)!) : null), now);
    for (const [k, v] of res.byKey) {
      assets[k]!.volume = v;
      if (v.status === 'ok' && v.usd24h !== null && v.source && opts.writeHistory !== false)
        writeVolumeFile(volDir, appendVolume(files.get(k)!, { t: nowSec, v: v.usd24h, src: v.source }, v.id));
    }
    sources.push({ id: 'coingecko', status: res.status, asOf: now.toISOString(), note: res.note + '; DexScreener fallback; volumes: CoinGecko and DexScreener' });
    step(`volumes: ${res.note}`);
  } else {
    sources.push({ id: 'coingecko', status: 'unavailable', asOf: now.toISOString(), note: opts.coingecko === false ? 'disabled' : 'no non-stable collateral' });
    if (opts.coingecko === false) for (const r of volReqs) assets[r.key]!.volume = { usd24h: null, source: null, id: null, status: 'unavailable', asOf: null };
  }

  // ---------- 11. vaults ----------
  const marketLabel = (mk: Key): string => {
    const m = markets[mk];
    if (!m) return mk;
    const loan = assets[m.loan]?.symbol ?? '?';
    if (!m.collateral) return `idle ${loan}`;
    return `${assets[m.collateral]?.symbol ?? '?'}/${loan} ${(m.lltv * 100).toFixed(1)}%`;
  };
  const flatCtx = {
    vaults: loaded,
    isIdleMarket: (mk: Key) => (markets[mk] ? markets[mk].collateral === null : undefined),
    label: marketLabel,
    maxDepth: V2_UNFOLD_MAX_DEPTH,
  };

  const shareSums: { key: Key; sum: number }[] = [];
  let nullUsdAllocations = 0;
  const vaults: VaultData[] = [];
  const heldByTracked = new Map<Key, number>(); // tracked vault -> assets (raw) held by other tracked vaults
  const tracked = new Set<Key>([...v1List.map((v) => key(v.chain_id, v.vault_address)), ...v2List.map((v) => key(v.chain_id, v.vault_address))]);
  for (const v of loaded.values())
    if (tracked.has(key(v.chainId, v.address)))
      for (const l of v.legs ?? [])
        if (l.kind === 'vault') {
          const sub = key(v.chainId, l.address);
          if (tracked.has(sub)) heldByTracked.set(sub, (heldByTracked.get(sub) ?? 0) + l.assets);
        }

  const registry = new Map<string, CuratorItem>();
  for (const c of curators ?? []) for (const a of c.addresses) registry.set(key(a.chain_id, a.curator_address), c);
  const curatorAgg = new Map<string, CuratorData>();
  const curatorFor = (c: number, candidates: (string | null | undefined)[]): string => {
    const addrs = candidates.filter((x): x is string => !!x && x.toLowerCase() !== ZERO);
    for (const a of addrs) {
      const r = registry.get(key(c, a));
      if (r) {
        if (!curatorAgg.has(r.curator_id))
          curatorAgg.set(r.curator_id, { id: r.curator_id, name: r.name, verified: r.verified, known: true, vaults: [], aumUsd: 0, oldestVaultAt: null });
        return r.curator_id;
      }
    }
    const id = (addrs[0] ?? 'unknown').toLowerCase();
    if (!curatorAgg.has(id)) curatorAgg.set(id, { id, name: id, verified: false, known: false, vaults: [], aumUsd: 0, oldestVaultAt: null });
    return id;
  };

  const timelocksV2Names = new Set<string>();
  const buildVault = (version: 'v1' | 'v2', item: VaultV1ListItem | VaultV2ListItem) => {
    const c = item.chain_id;
    const vk = key(c, item.vault_address);
    const assetK = key(c, item.asset_address);
    const lv = loaded.get(vk);
    const det = version === 'v1' ? v1Details.get(vk) : v2Details.get(vk);
    const total = lv?.totalAssets ?? null;
    const flat = total !== null && total > 0n ? flattenVault(flatCtx, vk, Number(total)) : [];
    // flattenVault distributes exactly `total`, so shares sum to 1 (see allocations.ts for the denominator).
    const totalN = flat.reduce((s, f) => s + f.assets, 0);
    const price = priceOf(assetK);
    const dec = decimalsOf(assetK);
    const allocations: Allocation[] = flat
      .filter((f) => f.assets > 0)
      .map((f) => {
        const supplyUsd = price !== null && dec !== null ? (f.assets / 10 ** dec) * price : null;
        if (supplyUsd === null) nullUsdAllocations++;
        // Allocation.supplyUsd is typed number; an unknown asset price stays null (no invented 0) and is reported.
        return { market: f.market, label: f.label, supplyUsd: supplyUsd as number, share: totalN > 0 ? f.assets / totalN : 0, via: f.via };
      });
    const sum = allocations.reduce((s, a) => s + a.share, 0);
    if (allocations.length) shareSums.push({ key: vk, sum });
    const idleShare = totalN > 0 ? flat.filter((f) => f.cls === 'idle').reduce((s, f) => s + f.assets, 0) / totalN : 0;
    const unknownShare = totalN > 0 ? flat.filter((f) => f.cls === 'unknown').reduce((s, f) => s + f.assets, 0) / totalN : 0;
    const apy = computeApy(det?.hist ?? []);
    const sup = vaultSup.get(vk);
    let timelocks: VaultData['timelocks'] = [];
    let curatorCandidates: (string | null)[] = [item.curator, item.owner];
    if (version === 'v1') {
      const r = (det as { root: Awaited<ReturnType<MorphoRest['vaultV1Root']>> } | undefined)?.root;
      if (r) {
        timelocks = [{ name: 'timelock', seconds: r.data.timelock_seconds, abdicated: false }];
        curatorCandidates = [r.data.curator, item.curator, r.data.owner];
      }
    } else {
      const r = (det as { root: Awaited<ReturnType<MorphoRest['vaultV2Root']>> } | undefined)?.root;
      if (r) {
        timelocks = r.data.governance.timelocks.map((t) => ({ name: t.function_name, seconds: Number(t.timelock_seconds), abdicated: t.is_abdicated }));
        timelocks.forEach((t) => timelocksV2Names.add(t.name));
        curatorCandidates = [r.data.curator, item.curator, r.data.owner];
      }
    }
    const curatorId = curatorFor(c, curatorCandidates);
    const tvlUsd = usd(total, assetK);
    const vd: VaultData = {
      key: vk,
      version,
      chainId: c,
      address: item.vault_address.toLowerCase(),
      name: item.name ?? '',
      symbol: item.symbol ?? '',
      asset: assetK,
      curatorId,
      createdAt: item.creation_timestamp,
      tvlUsd,
      withdrawableUsd: usd(det?.withdrawable ?? null, assetK),
      idleShare,
      unknownShare,
      apy: { current: apy.current, avg30d: apy.avg30d, avg90d: apy.avg90d, daily: apy.daily, rewards: sup?.rewardsApy ?? null },
      timelocks,
      warnings: sup ? (sup.warnings as Warning[]) : null,
      allocations,
    };
    vaults.push(vd);
    const cur = curatorAgg.get(curatorId)!;
    cur.vaults.push(vk);
    const held = heldByTracked.get(vk) ?? 0;
    const ownUsd = tvlUsd === null ? 0 : Math.max(0, tvlUsd - (price !== null && dec !== null ? (held / 10 ** dec) * price : 0));
    cur.aumUsd += ownUsd;
    cur.oldestVaultAt = cur.oldestVaultAt === null ? item.creation_timestamp : Math.min(cur.oldestVaultAt, item.creation_timestamp);
  };
  for (const v of v1List) buildVault('v1', v);
  for (const v of v2List) buildVault('v2', v);

  // ---------- 12. uncovered stablecoins ----------
  const uncovered: Snapshot['uncoveredStablecoins'] = [];
  for (const a of Object.values(assets)) {
    if (!usePharos || a.pharos || !a.tags.some((t) => STABLE_TAGS.includes(t))) continue;
    let exposure = 0;
    for (const m of Object.values(markets)) {
      if (m.collateral === a.key) exposure += m.collateralUsd ?? 0;
      if (m.loan === a.key) exposure += m.supplyUsd ?? 0;
    }
    uncovered.push({ key: a.key, symbol: a.symbol, exposureUsd: exposure });
    buildLog.add(`stablecoin not covered by Pharos: ${a.symbol} ${a.key}`);
  }
  uncovered.sort((x, y) => y.exposureUsd - x.exposureUsd);

  // ---------- 13. sources ----------
  const restNote = [
    `${v1List.length} V1 + ${v2List.length} V2 vaults, ${Object.keys(markets).length} markets, ${Object.keys(assets).length} assets`,
    truncatedPositions ? `${truncatedPositions} market(s) with borrow positions read to ${'>='}99% of debt (see positionsCoverage)` : null,
    incompleteLiq ? `${incompleteLiq} market(s) with liquidation history cut at the page bound (realized bad debt is a lower bound)` : null,
    curators === null ? 'curator registry unavailable: every curator known=false' : null,
    rest.log.summary(6),
    buildLog.summary(4),
  ]
    .filter(Boolean)
    .join(' | ');
  sources.unshift(
    { id: 'morpho-rest', status: rest.log.count > 0 || curators === null ? 'partial' : 'ok', asOf: now.toISOString(), note: restNote },
    {
      id: 'morpho-gql',
      status: gql.status,
      asOf: now.toISOString(),
      note:
        `supplement: warnings, oracle type, rewards, price backfill; vaults ${vaultSup.size}/${allV1.length + allV2.length}, markets ${marketSup.size}/${marketParams.size}` +
        (gql.log.summary(4) ? ` | ${gql.log.summary(4)}` : ''),
    },
  );
  void vaultSupOk;

  const snapshot: Snapshot = {
    generatedAt: now.toISOString(),
    dataAsOf: new Date(Math.min(...(['state', 'kyber'] as const).map((k) => http.oldestFetchedAt.get(k) ?? now.getTime()))).toISOString(),
    chains: [...chains],
    sources,
    assets,
    markets,
    vaults,
    curators: [...curatorAgg.values()].sort((a, b) => b.aumUsd - a.aumUsd),
    uncoveredStablecoins: uncovered,
  };
  return {
    snapshot,
    report: { historyIssues, allocationShareSums: shareSums, nullUsdAllocations, log: [...rest.log.items, ...gql.log.items, ...buildLog.items] },
  };
}
