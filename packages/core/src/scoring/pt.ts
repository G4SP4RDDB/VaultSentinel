// Pendle principal token detection, shared by the scoring and the site (browser-safe: no imports).
//
// Rule (moved from apps/web/src/lib/collateral.ts): Morpho's token record for the address, looked up by
// chain and address, has a symbol "PT-<underlying>-<maturity>" AND a name "PT <underlying> <maturity>".
// Both are required, never the symbol alone. The maturity is DDMMMYYYY, optionally followed by a
// parenthesized suffix ("-(2)" in the symbol, " (2)" in the name).

const PT_SYMBOL = /^PT-[A-Za-z0-9._+-]+-\d{1,2}[A-Z]{3}\d{4}(-\([A-Za-z0-9]+\))?$/;
const PT_NAME = /^PT .+ \d{1,2}[A-Z]{3}\d{4}( \([A-Za-z0-9]+\))?$/;

/** True when the token record (symbol and name of the same record) is a Pendle principal token. */
export function isPendlePT(a: { symbol: string; name: string } | null | undefined): boolean {
  if (!a) return false;
  return PT_SYMBOL.test(a.symbol) && PT_NAME.test(a.name);
}
