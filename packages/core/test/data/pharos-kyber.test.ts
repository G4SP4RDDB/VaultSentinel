import { gzipSync, gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildContractIndex, parseChainRegistry, readTar } from '../../src/sources/pharos.js';
import { amountFor } from '../../src/sources/kyberswap.js';
import { IssueLog } from '../../src/sources/validate.js';

function tarEntry(name: string, content: string): Buffer {
  const data = Buffer.from(content);
  const h = Buffer.alloc(512);
  h.write(name, 0, 100);
  h.write('0000644\0', 100);
  h.write(data.length.toString(8).padStart(11, '0') + '\0', 124);
  h.write('0', 156);
  h.write('ustar\0', 257);
  h.write('        ', 148);
  let sum = 0;
  for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return Buffer.concat([h, data, Buffer.alloc((512 - (data.length % 512)) % 512)]);
}

describe('Pharos contracts', () => {
  it('reads a tarball and maps chain names to EVM chain ids from the registry', () => {
    const registry = `export const CHAINS = {\n  ethereum:  { name: "Ethereum", evmChainId: 1, type: "evm" },\n  base:      { name: "Base", evmChainId: 8453, type: "evm" },\n  tron: { name: "Tron", evmChainId: null, type: "tron" },\n};`;
    const coin = JSON.stringify({ id: 'usdc-circle', symbol: 'USDC', contracts: [
      { chain: 'ethereum', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' },
      { chain: 'base', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' },
      { chain: 'tron', address: 'TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8' },
      { chain: 'arbitrum', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831' },
    ] });
    const tgz = gzipSync(Buffer.concat([
      tarEntry('pharos-watch-main/shared/types/chain-identity.ts', registry),
      tarEntry('pharos-watch-main/shared/data/stablecoins/coins/usdc-circle.json', coin),
      Buffer.alloc(1024),
    ]));
    const entries = [...readTar(gunzipSync(tgz))];
    expect(entries.map((e) => e.name)).toHaveLength(2);
    const chainIds = parseChainRegistry(entries[0]!.data.toString());
    expect(chainIds).toEqual({ ethereum: 1, base: 8453 });
    const idx = buildContractIndex([JSON.parse(entries[1]!.data.toString())], chainIds, [1, 8453], new IssueLog('t'));
    expect(idx).toEqual({
      '1:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 'usdc-circle',
      '8453:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': 'usdc-circle',
    });
  });
});

describe('KyberSwap amounts', () => {
  it('builds integer amounts without float notation', () => {
    expect(amountFor(1000, 1, 6)).toBe('1000000000');
    expect(amountFor(1_000_000, 44000, 8)).toBe('2272727272');
    expect(amountFor(1000, 2000, 18)).toBe('500000000000000000');
    expect(amountFor(1000, 0, 18)).toBeNull();
  });
});
