// The exit used in the bad debt risk of a market, in plain words.
import { config } from '@morphowatcher/core/config.ts';
import { recoveryLetter } from '@morphowatcher/core/scoring/market-letter.ts';
import type { MarketComponents } from '@morphowatcher/core/types.ts';
import { fmtUsd } from './format.ts';
import { chainName } from './links.ts';

type BadDebt = MarketComponents['badDebt'];

/** Null for a sale on the chain of the market, which needs no explanation. */
export function exitText(b: BadDebt): string | null {
  const x = b.exit;
  if (!x || x.kind === 'local' || b.recovery === null) return null;
  const n = Math.ceil(x.delayDays);
  const within = n === 0 ? '' : ` within ${n} ${n === 1 ? 'day' : 'days'}`;
  const where = x.chainId === null ? '' : chainName(x.chainId);
  const why = b.saleCost === null ? '' : ', where it is more liquid';
  const how = x.kind === 'redemption' ? `The collateral is assumed to be redeemed with its issuer${within}.`
    : n === 0 ? `The collateral is assumed to be sold on ${where}${why}.` : `The collateral is assumed to be moved to ${where}${within} and sold there${why}.`;
  if (x.access === 'open') return how;
  const cap = config.market.exits.restrictedLetter.value;
  const limited = recoveryLetter(config, b.recovery) < cap ? `, which limits the letter to ${cap}` : '';
  return `${how} ${x.kind === 'redemption' ? 'Redemption' : 'The transfer'} is restricted to approved holders${limited}.`;
}

export function costLabel(b: BadDebt): string {
  if (b.exit?.kind === 'redemption') return 'Redemption fee';
  const what = b.exit?.kind === 'bridge' ? 'moving and selling' : 'selling';
  return b.saleSizeUsd ? `Cost of ${what} ${fmtUsd(b.saleSizeUsd)}` : 'Sale cost';
}
