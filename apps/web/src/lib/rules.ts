import { config } from '@morphowatcher/core/config.ts';
// Alert -> rule link on the Methodology page (build time only).

/** Anchor of the rule (Methodology page) that produced an alert. */
export function ruleAnchor(alertId: string): string {
  const base = alertId.split(':')[0] ?? alertId;
  const exact: Record<string, string> = {
    'collateral.history': 'r-shock',
    'collateral.margin': 'r-margin',
    'collateral.expected-loss': 'r-loss',
    'collateral.at-risk': 'r-at-risk',
    'collateral.volatility': 'r-non-stable',
    'collateral.collateral-liquidity': 'r-non-stable',
    'collateral.collateral-not-rated': 'r-non-stable',
    'collateral.exit': 'r-tranches',
    'collateral.oracle-type': 'r-oracle',
    'collateral.warnings': 'r-oracle',
    'collateral.idle': 'r-idle',
    'collateral.idle-stability': 'r-idle',
    'collateral.market-missing': 'r-missing',
    'collateral.unknown-share': 'r-missing',
    'collateral.no-allocation': 'r-missing',
    'collateral.cap-depeg': 'r-market-caps',
    'collateral.cap-grade-d': 'r-market-caps',
    'collateral.cap-grade-f': 'r-market-caps',
    'liquidity.withdrawable': 'r-panic',
    'liquidity.normal-exit': 'r-normal-exit',
    'liquidity.panic-exit': 'r-panic',
    'liquidity.above-tvl': 'r-normal-exit',
    'liquidity.utilization': 'r-utilization',
    'yield.rewards': 'r-rewards',
    'yield.spike': 'r-spike',
    'yield.surplus': 'r-surplus',
    'yield.hhi': 'r-hhi',
    'yield.volatility': 'r-vol-apy',
    'curator.aum': 'r-aum',
    'curator.age': 'r-age',
    'curator.unverified': 'r-verified',
    'curator.unknown': 'r-verified',
    'curator.incident': 'r-incidents',
    'curator.timelock': 'r-timelock',
    'cap.red-warning': 'r-cap-red',
    'cap.red-warning-info': 'r-cap-red',
    'cap.unrecognized-collateral': 'r-cap-unrecognized',
    'cap.unrecognized-missing': 'r-cap-unrecognized',
    'cap.bad-debt': 'r-cap-bad-debt',
    'cap.bad-debt-missing': 'r-cap-bad-debt',
    'cap.defaulted': 'r-cap-defaulted',
    'cap.active-depeg': 'r-cap-depeg',
    'cap.collateral-not-rated': 'r-cap-not-rated',
    'cap.withdrawals-suspended': 'r-cap-suspended',
  };
  // R6: with liquidity scores off, the liquidity rules are not on the Methodology page.
  if (base.startsWith('liquidity.') && !config.useLiquidityScores) return 'liquidity-not-scored';
  if (exact[base]) return exact[base];
  if (base.startsWith('collateral.stability')) return 'r-stability';
  if (base.startsWith('collateral.bad-debt')) return 'r-bad-debt';
  if (base.startsWith('collateral.nonstable') || base.startsWith('collateral.non-stable') || base.startsWith('collateral.liquidity') || base.startsWith('collateral.collateral-')) return 'r-non-stable';
  if (base.startsWith('curator.bad-debt')) return 'r-curator-bad-debt';
  const axis = base.split('.')[0] ?? '';
  return axis === 'cap' ? 'caps' : `axis-${axis}`;
}
