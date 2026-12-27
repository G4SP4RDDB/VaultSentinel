// External and internal links. Every URL that comes from the data is validated before it is emitted.

export const CHAINS: Record<number, { name: string; explorer: string; morpho: string }> = {
  1: { name: 'Ethereum', explorer: 'https://etherscan.io', morpho: 'ethereum' },
  8453: { name: 'Base', explorer: 'https://basescan.org', morpho: 'base' },
};

export function chainName(id: number): string {
  return CHAINS[id]?.name ?? `chain ${id}`;
}

const ADDR = /^0x[0-9a-f]{40}$/i;
const MARKET_ID = /^0x[0-9a-f]{64}$/i;

export function isAddress(a: string): boolean {
  return ADDR.test(a);
}

/** Well-formed http(s) URL with no credentials, otherwise null. Option: restrict the host. */
export function safeUrl(raw: unknown, hosts?: string[]): string | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  if (hosts && !hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) return null;
  return u.href;
}

export function explorerAddress(chainId: number, address: string): string | null {
  const c = CHAINS[chainId];
  if (!c || !isAddress(address)) return null;
  return `${c.explorer}/address/${address.toLowerCase()}`;
}

export function explorerToken(chainId: number, address: string): string | null {
  const c = CHAINS[chainId];
  if (!c || !isAddress(address)) return null;
  return `${c.explorer}/token/${address.toLowerCase()}`;
}

export function morphoVaultUrl(chainId: number, address: string): string | null {
  const c = CHAINS[chainId];
  if (!c || !isAddress(address)) return null;
  return `https://app.morpho.org/${c.morpho}/vault/${address.toLowerCase()}`;
}

export function morphoMarketUrl(chainId: number, marketId: string): string | null {
  const c = CHAINS[chainId];
  if (!c || !MARKET_ID.test(marketId)) return null;
  return `https://app.morpho.org/${c.morpho}/market/${marketId.toLowerCase()}`;
}

/** "1:0xAbC" -> { chainId: 1, address: "0xabc" }. */
export function splitKey(key: string): { chainId: number; address: string } {
  const i = key.indexOf(':');
  const chainId = Number(key.slice(0, i));
  return { chainId: Number.isFinite(chainId) ? chainId : 0, address: key.slice(i + 1).toLowerCase() };
}

/** Safe URL segment: lowercase letters, digits, hyphens. */
export function slug(s: string): string {
  const out = s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return out || 'x';
}

/** Prefixes the internal path with the base path (GitHub Pages under a sub-path). */
export function href(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const p = path.replace(/^\/+/, '');
  return `${base}/${p}`;
}

export function vaultPath(key: string): string {
  const { chainId, address } = splitKey(key);
  return `vaults/${chainId}/${slug(address)}/`;
}
