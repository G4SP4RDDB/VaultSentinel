// Deposits of a wallet in vaults and, directly, in markets, read live from the Morpho REST API. Pure and browser-safe: no Node, no DOM.
import { fmtNum, fmtUsd } from './format.ts';
import { isAddress } from './links.ts';

const API = 'https://api.morpho.org';
export const MAX_PAGES = 20;
/** Rated markets of one wallet whose totals are read; beyond, an error rather than a partial list. */
export const MAX_MARKETS = 100;
const CONCURRENCY = 4;
const TIMEOUT_MS = 15_000;

/** `rdns`: identifier the wallet announces (EIP-6963), null for a bare window.ethereum. */
export interface StoredWallet { address: string; rdns: string | null }
/** `key`: "{chainId}:{lowercase vault address or market id}"; `assets`: whole number of the asset's smallest units. */
export interface Position { key: string; assets: string }
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** First account of a wallet response, in lowercase; null if there is none or it is not an address. */
export function firstAccount(accounts: unknown): string | null {
  const a: unknown = Array.isArray(accounts) ? accounts[0] : null;
  return typeof a === 'string' && isAddress(a) ? a.toLowerCase() : null;
}

/** Wallet kept in localStorage; null if missing or invalid. */
export function parseStored(raw: string | null): StoredWallet | null {
  if (!raw) return null;
  let x: unknown;
  try {
    x = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(x)) return null;
  const address = firstAccount([x['address']]);
  const rdns = x['rdns'];
  if (!address || !(rdns === null || (typeof rdns === 'string' && rdns !== '' && rdns.length <= 255))) return null;
  return { address, rdns };
}

const isCount = (x: unknown): x is string => typeof x === 'string' && /^\d{1,78}$/.test(x);
const isZero = (n: string) => /^0+$/.test(n);
const MARKET_ID = /^0x[0-9a-f]{64}$/i;

function chainOf(x: Record<string, unknown>): number {
  const chain = x['chain_id'];
  if (typeof chain !== 'number' || !Number.isSafeInteger(chain) || chain <= 0) throw new Error('positions: invalid chain_id');
  return chain;
}

/** One page of a list, each entry read by `entry`. Throws on any unexpected shape. */
export function parsePage<T>(raw: unknown, entry: (x: Record<string, unknown>) => T): { items: T[]; cursor: string | null } {
  if (!isObj(raw) || !Array.isArray(raw['data'])) throw new Error('positions: unexpected response');
  const cursor = raw['cursor'];
  if (!(cursor === null || (typeof cursor === 'string' && cursor !== ''))) throw new Error('positions: invalid cursor');
  const items = raw['data'].map((x: unknown) => {
    if (!isObj(x)) throw new Error('positions: invalid entry');
    return entry(x);
  });
  return { items, cursor };
}

export function parseVault(x: Record<string, unknown>): Position {
  const { vault_address: vault, assets } = x;
  if (typeof vault !== 'string' || !isAddress(vault)) throw new Error('positions: invalid vault_address');
  if (!isCount(assets)) throw new Error('positions: invalid assets');
  return { key: `${chainOf(x)}:${vault.toLowerCase()}`, assets };
}

/** `shares`: supply only. Borrowed money and collateral are not deposits. */
export function parseMarket(x: Record<string, unknown>): { key: string; shares: string } {
  const { market_id: id, supply_shares: shares } = x;
  if (typeof id !== 'string' || !MARKET_ID.test(id)) throw new Error('positions: invalid market_id');
  if (!isCount(shares)) throw new Error('positions: invalid supply_shares');
  return { key: `${chainOf(x)}:${id.toLowerCase()}`, shares };
}

/** Assets of supply shares, rounded down, with the virtual assets and shares of the Morpho contract. */
export function toAssets(shares: string, totalAssets: string, totalShares: string): string {
  return String((BigInt(shares) * (BigInt(totalAssets) + 1n)) / (BigInt(totalShares) + 1_000_000n));
}

async function getJson(path: string, get: Fetch, signal: AbortSignal): Promise<unknown> {
  const res = await get(`${API}${path}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
  });
  if (!res.ok) throw new Error(`positions: HTTP ${res.status}`);
  return res.json();
}

/** Every page of a list, each key once. */
async function fetchList<T extends { key: string }>(path: string, entry: (x: Record<string, unknown>) => T, get: Fetch, signal: AbortSignal): Promise<T[]> {
  const out = new Map<string, T>();
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query: string = cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`;
    const parsed: { items: T[]; cursor: string | null } = parsePage(await getJson(`${path}?limit=100${query}`, get, signal), entry);
    for (const x of parsed.items) if (!out.has(x.key)) out.set(x.key, x);
    cursor = parsed.cursor;
    if (cursor === null) return [...out.values()];
  }
  throw new Error(`positions: more than ${MAX_PAGES} pages`);
}

async function marketAssets(p: { key: string; shares: string }, get: Fetch, signal: AbortSignal): Promise<Position> {
  const raw = await getJson(`/v0/blue/markets/${p.key}/state`, get, signal);
  const state = isObj(raw) ? raw['data'] : null;
  const assets = isObj(state) ? state['total_supply_assets'] : null, shares = isObj(state) ? state['total_supply_shares'] : null;
  if (!isCount(assets) || !isCount(shares)) throw new Error('positions: invalid market state');
  return { key: p.key, assets: toAssets(p.shares, assets, shares) };
}

/** `vaults`: all of them. `markets`: only the rated ones, the others are counted in `unratedMarkets`. */
export interface Portfolio { vaults: Position[]; markets: Position[]; unratedMarkets: number }

/** Deposits of a wallet. Rejects if any request fails: never a partial portfolio. Amounts of 0 are left out. */
export async function fetchPortfolio(address: string, isRated: (marketKey: string) => boolean, signal: AbortSignal, get: Fetch = (u, i) => fetch(u, i)): Promise<Portfolio> {
  if (!isAddress(address)) throw new Error('positions: invalid address');
  const stop = new AbortController();
  const both = AbortSignal.any([signal, stop.signal]);
  try {
    const [v1, v2, all] = await Promise.all([
      fetchList(`/v0/vaults-v1/users/${address}/positions`, parseVault, get, both),
      fetchList(`/v0/vaults-v2/users/${address}/positions`, parseVault, get, both),
      fetchList(`/v0/blue/users/${address}/positions`, parseMarket, get, both),
    ]);
    const vaults = [...new Map([...v2, ...v1].map((p) => [p.key, p] as const)).values()];
    const supplied = all.filter((p) => !isZero(p.shares));
    const rated = supplied.filter((p) => isRated(p.key));
    if (rated.length > MAX_MARKETS) throw new Error(`positions: more than ${MAX_MARKETS} markets`);
    const markets: Position[] = [];
    const queue = [...rated];
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) markets.push(await marketAssets(p, get, both));
    }));
    const some = (p: Position) => !isZero(p.assets);
    return { vaults: vaults.filter(some), markets: markets.filter(some), unratedMarkets: supplied.length - rated.length };
  } finally {
    stop.abort(); // after a failure, the other requests are useless
  }
}

/** Number written in a data attribute; null when empty or unreadable. */
export function attrNum(s: string | undefined): number | null {
  const n = s ? Number(s) : Number.NaN;
  return Number.isFinite(n) ? n : null;
}

/** Attributes of a ready-made row, read back by scripts/positions.ts. */
export function liveAttrs(key: string, asset: { decimals: number; priceUsd: number | null; symbol: string } | null) {
  return { 'data-key': key, 'data-decimals': asset?.decimals ?? '', 'data-price': asset?.priceUsd ?? '', 'data-symbol': asset?.symbol ?? '' };
}

/** Deposit in tokens and in dollars; null for what cannot be computed. */
export function deposit(assets: string, decimals: number | null, priceUsd: number | null): { tokens: number | null; usd: number | null } {
  const tokens = decimals === null ? null : Number(assets) / 10 ** decimals;
  return { tokens, usd: tokens === null || priceUsd === null ? null : tokens * priceUsd };
}

/** In dollars, otherwise in tokens; null when neither is known. A small amount never reads as 0. */
export function fmtDeposit(d: { tokens: number | null; usd: number | null }, symbol: string): string | null {
  if (d.usd !== null) return d.usd > 0 && d.usd < 1 ? '<$1' : fmtUsd(d.usd);
  if (d.tokens === null || symbol === '') return null;
  const n = d.tokens > 0 && d.tokens < 0.0001 ? '<0.0001' : fmtNum(d.tokens, d.tokens < 1 ? 4 : 2);
  return `${n} ${symbol}`;
}

/** Largest first, without a dollar value last. */
export function byUsd(a: { usd: number | null }, b: { usd: number | null }): number {
  if (a.usd === null || b.usd === null) return a.usd === b.usd ? 0 : a.usd === null ? 1 : -1;
  return b.usd - a.usd;
}

export function unratedText(n: number): string {
  return n === 1 ? '1 deposit is in a vault or market not rated by MorphoWatcher.' : `${n} deposits are in vaults or markets not rated by MorphoWatcher.`;
}
