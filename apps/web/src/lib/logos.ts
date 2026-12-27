// Logos from @web3icons/core (MIT, pinned version), served by this site as /logos/*.svg.
// A token gets a logo by its address, never by its symbol: anyone can name a token "USDC".
import base from '@web3icons/core/svgs/networks/branded/base.svg.js';
import ethereum from '@web3icons/core/svgs/networks/branded/ethereum.svg.js';
import cbbtc from '@web3icons/core/svgs/tokens/branded/CBBTC.svg.js';
import dai from '@web3icons/core/svgs/tokens/branded/DAI.svg.js';
import eurc from '@web3icons/core/svgs/tokens/branded/EURC.svg.js';
import pyusd from '@web3icons/core/svgs/tokens/branded/PYUSD.svg.js';
import usdc from '@web3icons/core/svgs/tokens/branded/USDC.svg.js';
import usdt from '@web3icons/core/svgs/tokens/branded/USDT.svg.js';

export const LOGO_FILES: Record<string, string> = { base, ethereum, cbbtc, dai, eurc, pyusd, usdc, usdt };

const CHAIN_LOGO: Record<number, string> = { 1: 'ethereum', 8453: 'base' };
const TOKEN_LOGO: Record<string, string> = {
  '1:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 'usdc',
  '8453:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': 'usdc',
  '1:0xdac17f958d2ee523a2206206994597c13d831ec7': 'usdt',
  '1:0x6c3ea9036406852006290770bedfcaba0e23a0e8': 'pyusd',
  '1:0x1abaea1f7c830bd89acc67ec4af516284b1bc33c': 'eurc',
  '8453:0x60a3e35cc302bfa44cb288bc5a4f316fdb1adb42': 'eurc',
  '1:0x6b175474e89094c44da98b954eedeac495271d0f': 'dai',
  '1:0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf': 'cbbtc',
  '8453:0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf': 'cbbtc',
};

export const chainLogo = (id: number): string | null => CHAIN_LOGO[id] ?? null;
export const tokenLogo = (key: string): string | null => TOKEN_LOGO[key.toLowerCase()] ?? null;
