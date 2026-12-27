// Source-side parameters (network, cache, rate limits, quote sizes).
// Scoring parameters live in ../config.ts, owned by the scoring module.

import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '../../../..');
export const DATA_DIR = path.join(REPO_ROOT, 'data');
export const CACHE_DIR = path.join(DATA_DIR, 'cache');
export const PRICE_HISTORY_DIR = path.join(DATA_DIR, 'history', 'prices');
export const VOLUME_HISTORY_DIR = path.join(DATA_DIR, 'history', 'volumes');
export const SNAPSHOT_PATH = path.join(DATA_DIR, 'snapshot.json');

export const CHAINS = [1, 8453] as const;
export type ChainId = (typeof CHAINS)[number];

/** Generic client identifier: never put a person's name, email or path here. */
export const CLIENT_ID = 'morphowatcher';
export const USER_AGENT = 'morphowatcher/0.1 (+risk grading of Morpho vaults)';

export const MORPHO_REST_BASE = 'https://api.morpho.org';
export const MORPHO_GQL_URL = 'https://api.morpho.org/graphql';
export const MORPHO_OPENAPI_URL = 'https://docs.morpho.org/openapi.json';

export const PHAROS_API = 'https://api.pharos.watch';
export const PHAROS_SITE = 'https://pharos.watch';
/** Only host that receives the optional Pharos API key (env PHAROS_API_KEY), as `x-api-key`. */
export const PHAROS_API_HOST = 'api.pharos.watch';
export const PHAROS_DATASETS = ['scores-latest', 'top-stablecoins', 'depeg-history'] as const;
/** One tarball of the MIT repo, instead of one request per coin file. */
export const PHAROS_REPO_TARBALL = 'https://codeload.github.com/TokenBrice/pharos-watch/tar.gz/refs/heads/main';
export const PHAROS_COINS_DIR_IN_REPO = 'shared/data/stablecoins/coins/';

export const COINGECKO_BASE = 'https://api.coingecko.com/api/v3';
/** CoinGecko platform id -> EVM chain id (only the tracked chains). */
export const COINGECKO_PLATFORM: Record<string, number> = { ethereum: 1, base: 8453 };
export const DEXSCREENER_BASE = 'https://api.dexscreener.com';
export const DEXSCREENER_BATCH = 30;
/** Pairs below this liquidity are ignored (fake pairs can report huge volumes). */
export const DEXSCREENER_MIN_LIQUIDITY_USD = 10_000;
export const VOLUME_STALE_MAX_MS = 7 * 24 * 3600 * 1000;

export const KYBER_BASE = 'https://aggregator-api.kyberswap.com';
export const KYBER_CHAIN_SLUG: Record<number, string> = { 1: 'ethereum', 8453: 'base' };
/** Reference quote then exit sizes in USD (capped at the market's collateral). */
export const KYBER_REFERENCE_USD = 1_000;
export const KYBER_SIZES_USD = [100_000, 1_000_000, 3_000_000, 10_000_000, 50_000_000] as const;
/** A cached quote younger than this may be served as `stale` when the live call fails. */
export const KYBER_STALE_MAX_MS = 7 * 24 * 3600 * 1000;

/**
 * Rate limits per host. Morpho documents 750 req/min and a severe-abuse threshold of
 * 834 req / 10 min (7-day block); REST and GraphQL share it. We stay well below.
 */
export const RATE_LIMITS: Record<string, { perMinute: number; per10Min: number; concurrency: number }> = {
  'api.morpho.org': { perMinute: 70, per10Min: 650, concurrency: 2 },
  'aggregator-api.kyberswap.com': { perMinute: 45, per10Min: 400, concurrency: 1 },
  // The Pharos API key allows 60 req/min, counted across every user of the key: stay at 40.
  'api.pharos.watch': { perMinute: 40, per10Min: 300, concurrency: 1 },
  'pharos.watch': { perMinute: 20, per10Min: 100, concurrency: 1 },
  'api.coingecko.com': { perMinute: 5, per10Min: 30, concurrency: 1 },
  'api.dexscreener.com': { perMinute: 30, per10Min: 200, concurrency: 1 },
  'codeload.github.com': { perMinute: 5, per10Min: 10, concurrency: 1 },
  'docs.morpho.org': { perMinute: 5, per10Min: 10, concurrency: 1 },
};

const H = 3600 * 1000;
/** Disk-cache TTLs (ms). Reruns inside these windows cost no request. */
export const TTL = {
  static: 7 * 24 * H, // market params, token metadata, vault roots
  state: 6 * H, // vault/market state, allocations, positions, oracle prices
  history: 20 * H, // daily histories
  list: 6 * H,
  liquidations: 24 * H,
  pharos: 12 * H,
  pharosRepo: 7 * 24 * H,
  gql: 20 * H,
  kyber: 6 * H,
  cgList: 24 * H, // CoinGecko coin list (id <-> address): metadata, not refetched by MW_FRESH
  volume: 6 * H,
} as const;

/** Borrow positions: stop paging once this share of total borrow is covered. */
export const POSITIONS_COVERAGE_TARGET = 0.99;
export const POSITIONS_PAGE_SIZE = 1000;
export const POSITIONS_MAX_PAGES = 20;
/** Liquidations: page through all; hard stop for safety (documented as partial if hit). */
export const LIQUIDATIONS_PAGE_SIZE = 1000;
export const LIQUIDATIONS_MAX_PAGES = 10;

export const PRICE_HISTORY_DAYS = 365;
/** Day-over-day move beyond which a history point is reported as suspicious (not altered). */
export const PRICE_JUMP_SUSPICIOUS = 0.5;
export const V2_UNFOLD_MAX_DEPTH = 4;
export const GQL_BATCH_ASSETS = 8;
