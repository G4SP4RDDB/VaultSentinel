import { describe, expect, it } from 'vitest';
import {
  attrNum, byUsd, deposit, fetchPortfolio, firstAccount, fmtDeposit, MAX_MARKETS, MAX_PAGES, parseMarket, parsePage, parseStored, parseVault, toAssets, unratedText, type Fetch,
} from '../src/lib/positions.ts';

const USER = '0x' + 'a'.repeat(40);
const vault = (c: string) => '0x' + c.repeat(40);
const entry = (c: string, assets = '1000000', chain = 1) => ({ chain_id: chain, last_indexed_block: '1', vault_address: vault(c), shares: '1', assets });
const id = (c: string) => '0x' + c.repeat(64);
const supply = (c: string, shares: string, over = {}) => ({ chain_id: 1, market_id: id(c), supply_shares: shares, borrow_shares: '0', collateral_assets: '0', ...over });
const state = (assets: string, shares: string) => ({ data: { total_supply_assets: assets, total_supply_shares: shares } });
const page = (data: unknown[], cursor: string | null = null) => ({ params: {}, data, cursor });
const signal = () => new AbortController().signal;
/** Fake API: one answer per list (vaults-v1, vaults-v2, blue) or market key, and per cursor, and the URLs asked. */
const api = (answer: (list: string, cursor: string | null) => unknown) => {
  const urls: string[] = [];
  const get: Fetch = async (url) => {
    urls.push(url);
    const u = new URL(url);
    const body = answer(u.pathname.endsWith('/state') ? u.pathname.split('/')[4]! : u.pathname.split('/')[2]!, u.searchParams.get('cursor'));
    return body instanceof Response ? body : Response.json(body);
  };
  return { get, urls };
};

describe('stored wallet', () => {
  it('reads a valid one, in lowercase', () => {
    expect(parseStored(JSON.stringify({ address: vault('A'), rdns: 'io.metamask' }))).toEqual({ address: vault('a'), rdns: 'io.metamask' });
    expect(parseStored(JSON.stringify({ address: USER, rdns: null }))).toEqual({ address: USER, rdns: null });
  });
  it('rejects anything else', () => {
    for (const x of [null, '', '{', 'null', '[]', '"0x"', '{}']) expect(parseStored(x)).toBeNull();
    for (const x of [{ address: '0x12', rdns: null }, { address: USER }, { address: USER, rdns: 3 }, { address: USER, rdns: '' }, { address: [USER], rdns: null }, { address: `${USER}"><b>`, rdns: null }]) {
      expect(parseStored(JSON.stringify(x))).toBeNull();
    }
  });
  it('takes the first account only if it is an address', () => {
    expect(firstAccount([vault('B'), USER])).toBe(vault('b'));
    for (const x of [[], null, 'x', [1], ['0x1'], USER]) expect(firstAccount(x)).toBeNull();
  });
});

describe('positions page of the API', () => {
  it('builds lowercase keys', () => {
    expect(parsePage(page([entry('B', '5', 8453)], 'n'), parseVault)).toEqual({ items: [{ key: `8453:${vault('b')}`, assets: '5' }], cursor: 'n' });
  });
  it('throws on a malformed response', () => {
    const bad = [null, [], {}, { data: {}, cursor: null }, { data: [] }, { data: [], cursor: 3 }, { data: [], cursor: '' }, page([null]),
      page([{ ...entry('b'), chain_id: '1' }]), page([{ ...entry('b'), chain_id: 0 }]), page([{ ...entry('b'), vault_address: '0x1' }]),
      page([{ ...entry('b'), assets: 5 }]), page([{ ...entry('b'), assets: '-5' }]), page([{ ...entry('b'), assets: null }])];
    for (const x of bad) expect(() => parsePage(x, parseVault), JSON.stringify(x)).toThrow();
  });
});

describe('market positions', () => {
  it('reads the supply only', () => {
    expect(parsePage(page([supply('A', '5', { chain_id: 8453, borrow_shares: '9' })]), parseMarket).items).toEqual([{ key: `8453:${id('a')}`, shares: '5' }]);
    for (const x of [{ market_id: vault('a') }, { supply_shares: 5 }, { supply_shares: null }, { supply_shares: '-1' }, { chain_id: 0 }]) {
      expect(() => parsePage(page([supply('a', '5', x)]), parseMarket), JSON.stringify(x)).toThrow();
    }
  });
  it('converts shares like the contract, rounding down, without losing digits', () => {
    expect(toAssets('1000000', '0', '0')).toBe('1');
    expect(toAssets('999999', '0', '0')).toBe('0');
    expect(toAssets('1500000', '1', '1000000')).toBe('1');
    expect(toAssets('273694118421250582033', '1109841742092063', '990616719137063307800')).toBe('306634393828521');
    const big = '9'.repeat(60);
    expect(toAssets(big, big, big)).toBe(String((BigInt(big) * (BigInt(big) + 1n)) / (BigInt(big) + 1000000n)));
  });
});

describe('fetchPortfolio', () => {
  const load = (get: Fetch, rated: (k: string) => boolean = () => true, s = signal()) => fetchPortfolio(USER, rated, s, get);
  it('follows the cursor of the lists, once per vault, without empty positions', async () => {
    const { get, urls } = api((list, cursor) => {
      if (list === 'blue') return page([]);
      if (list === 'vaults-v2') return page([entry('d'), entry('b', '9')]);
      return cursor === null ? page([entry('b'), entry('c', '0')], 'a+/=') : page([entry('B', '7'), entry('b', '3', 8453)]);
    });
    const p = await load(get);
    expect(p.markets).toEqual([]);
    expect(p.vaults.sort((a, b) => a.key.localeCompare(b.key))).toEqual([
      { key: `1:${vault('b')}`, assets: '1000000' }, { key: `1:${vault('d')}`, assets: '1000000' }, { key: `8453:${vault('b')}`, assets: '3' },
    ]);
    expect(urls).toHaveLength(4);
    expect(urls).toContain(`https://api.morpho.org/v0/vaults-v1/users/${USER}/positions?limit=100&cursor=a%2B%2F%3D`);
  });
  it('converts the rated markets, counts the others, ignores loans and collateral', async () => {
    const { get, urls } = api((list, cursor) => {
      if (list === 'blue') return cursor === null ? page([supply('a', '2000000'), supply('b', '0', { borrow_shares: '7', collateral_assets: '8' })], 'n') : page([supply('c', '5'), supply('d', '1')]);
      return list.startsWith('vaults') ? page([]) : state('10', '4000000');
    });
    const p = await load(get, (k) => k !== `1:${id('c')}`);
    expect(p).toEqual({ vaults: [], markets: [{ key: `1:${id('a')}`, assets: '4' }], unratedMarkets: 1 });
    expect(urls.filter((u) => u.endsWith('/state')).sort()).toEqual(['a', 'd'].map((c) => `https://api.morpho.org/v0/blue/markets/1:${id(c)}/state`));
  });
  it('reads at most 4 markets at a time and refuses more than the cap', async () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => supply('a', '2000000', { market_id: `0x${i.toString(16).padStart(64, '0')}` }));
    let now = 0, max = 0;
    const slow = (n: number): Fetch => async (url) => {
      if (!url.endsWith('/state')) return Response.json(page(url.includes('/blue/') ? many(n) : []));
      max = Math.max(max, ++now);
      await new Promise((r) => setTimeout(r, 1));
      now--;
      return Response.json(state('10', '4000000'));
    };
    expect((await load(slow(20))).markets).toHaveLength(20);
    expect(max).toBe(4);
    await expect(load(slow(MAX_MARKETS + 1))).rejects.toThrow('markets');
  });
  it('fails as a whole when one request fails', async () => {
    const ok = (list: string) => (list === 'blue' ? page([supply('a', '5')]) : list.startsWith('vaults') ? page([entry('b')]) : state('1', '1'));
    const failing = (at: string, x: unknown) => load(api((l) => (l === at ? x : ok(l))).get);
    for (const at of ['vaults-v1', 'vaults-v2', 'blue', `1:${id('a')}`]) {
      await expect(failing(at, new Response('', { status: 500 })), at).rejects.toThrow('HTTP 500');
      await expect(failing(at, { data: 1 }), at).rejects.toThrow('positions:');
    }
    await expect(failing(`1:${id('a')}`, { data: { total_supply_assets: '1' } })).rejects.toThrow('market state');
  });
  it('fails instead of truncating a list that never ends', async () => {
    const { get, urls } = api((l) => page([], l === 'vaults-v1' ? 'again' : null));
    await expect(load(get)).rejects.toThrow('pages');
    expect(urls).toHaveLength(MAX_PAGES + 2);
  });
  it('passes the abort signal on and never asks for an invalid address', async () => {
    const c = new AbortController();
    const p = load((_, init) => new Promise((_ok, no) => init.signal?.addEventListener('abort', () => no(new Error('aborted')))), undefined, c.signal);
    c.abort();
    await expect(p).rejects.toThrow('aborted');
    const { get, urls } = api(() => page([]));
    await expect(fetchPortfolio('0x1/../x', () => true, signal(), get)).rejects.toThrow('address');
    expect(urls).toHaveLength(0);
  });
});

describe('deposit', () => {
  it('converts to dollars, never to 0 for a small amount', () => {
    expect(fmtDeposit(deposit('3013073784854', 6, 1), 'USDC')).toBe('$3.01M');
    expect(fmtDeposit(deposit('5', 6, 1), 'USDC')).toBe('<$1');
  });
  it('shows tokens without a price, nothing without decimals', () => {
    expect(fmtDeposit(deposit('1500000000000000000', 18, null), 'WETH')).toBe('1.5 WETH');
    expect(fmtDeposit(deposit('1', 18, null), 'WETH')).toBe('<0.0001 WETH');
    expect(deposit('1', null, 1)).toEqual({ tokens: null, usd: null });
    expect(fmtDeposit(deposit('1', null, 1), 'WETH')).toBeNull();
  });
  it('reads a missing attribute as missing', () => {
    expect([attrNum(''), attrNum(undefined), attrNum('x'), attrNum('0'), attrNum('1.5')]).toEqual([null, null, null, 0, 1.5]);
  });
  it('sorts by dollars, unpriced last', () => {
    expect([{ usd: null }, { usd: 1 }, { usd: 5 }, { usd: null }].sort(byUsd).map((x) => x.usd)).toEqual([5, 1, null, null]);
  });
  it('counts the deposits without a rating', () => {
    expect(unratedText(1)).toBe('1 deposit is in a vault or market not rated by MorphoWatcher.');
    expect(unratedText(4)).toBe('4 deposits are in vaults or markets not rated by MorphoWatcher.');
  });
});
