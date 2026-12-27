# Calibration MorphoWatcher

Généré par `pnpm calibrate` à partir de `data/snapshot.json` (snapshot du 2026-12-17T19:21:19.776Z, config 2026-12-17.3). Ne pas éditer à la main.

232 vaults, $4B de TVL, 400 marchés, 40 curateurs.

Invariant d’explicabilité (100 − Σ points = note, à 0,01 près) : vérifié pour tous les vaults.

Scores de liquidité coupés (Révision 3, R6) : pas d’axe liquidité, poids effectifs Collateral 46.7%, Yield 26.7%, Curator 26.7% ; pas de positions ; collatéral non stable noté sur la volatilité seule.

Sources :

- morpho-rest : partial (69 V1 + 163 V2 vaults, 400 markets, 218 assets \| 6 market(s) with borrow positions read to >=99% of debt (see positionsCoverage) \| 2 market(s) with liquidation history cut at the page bound (realized bad debt is a lower bound) \| token 1:0x9a1bFb2B9E3d1959Ed11636bc56DB0aB7b4473A9: tags null (OpenAPI says string[]); tags unknown \| token 1:0x14d60E7FDC0D71d8611742720E4C50E7a974020c: tags null (OpenAPI says string[]); tags unknown \| token 1:0xdC169AbE56461A2E0c034Da431Ac2a3ebf596094: tags null (OpenAPI says string[]); tags unknown \| token 1:0x997E2Efbce91D170B00EA402e35a66C887EE1da9: tags null (OpenAPI says string[]); tags unknown \| token 1:0x12D706F0aDFF3BE5d9Fa119424A85388FeCD6960: tags null (OpenAPI says string[]); tags unknown \| token 1:0xDBDC1Ef57537E34680B898E1FEBD3D68c7389bCB: tags null (OpenAPI says string[]); tags unknown \| ... (+61 more) \| stablecoin not covered by Pharos: PT-trUSD-26NOV2026 1:0x7191878f1fe834b28f4d0cead0e4375b814c4abb \| stablecoin not covered by Pharos: stakedao-frxsUSDS 1:0x62923a64d7940be920fd5cdc27873ab8eec59f9f \| stablecoin not covered by Pharos: PT-strUSD-26NOV2026 1:0x74299580811e1c3c1a2831db079ba0a8f513998f)
- morpho-gql : ok (supplement: warnings, oracle type, rewards, price backfill; vaults 232/232, markets 400/400)
- price-history : partial (218 assets, 0 backfilled from GraphQL this run; reported (not altered): 917 gap(s), 0 non-positive, 2 day-over-day jump(s) > 50%)
- pharos : ok (550 coins, 503 contracts on tracked chains (ethereum=1 base=8453); data: Pharos (MIT) \| breakdowns: 366 report cards (methodology 10.64, as of 2026-12-17T18:18:08.000Z); 1 without breakdown: usdt-tether: final round(min(88.9652, caps)) = 89 vs published 87)
- kyberswap : ok (quotes: 668 ok, 0 stale, 168 no_route, 0 unavailable)
- coingecko : ok (194 collaterals: 92 ok (89 CoinGecko, 3 DexScreener), 0 stale, 102 none, 0 unavailable; DexScreener fallback; volumes: CoinGecko and DexScreener)

## Distribution des notes

| Lettre | Vaults | Part | TVL | Part de la TVL |
|---|---:|---:|---:|---:|
| A+ | 36 | 16% | $981.9M | 25% |
| A | 48 | 21% | $1.2B | 31% |
| A- | 44 | 19% | $840.7M | 21% |
| B+ | 46 | 20% | $317.3M | 8% |
| B | 18 | 7.8% | $416.3M | 11% |
| B- | 13 | 5.6% | $41.2M | 1% |
| C+ | 15 | 6.5% | $77.7M | 2% |
| C | 5 | 2.2% | $19.5M | 0.49% |
| C- | 3 | 1.3% | $820k | 0.02% |
| D | 2 | 0.86% | $5.7M | 0.14% |
| F | 2 | 0.86% | $5.6M | 0.14% |

| Axe | Moyenne | Médiane | Min | Max |
|---|---:|---:|---:|---:|
| Collateral | 77.2 | 77.5 | 14 | 100 |
| Liquidity | coupé | – | – | – |
| Yield | 84.7 | 93.6 | 17 | 100 |
| Curator | 88 | 89 | 53.1 | 100 |
| **Note finale** | 80.2 | 81.6 | 39 | 100 |

## Les 15 plus gros vaults USDC (V1 et V2, Ethereum et Base)

| Vault | V | Chaîne | TVL | Note | Lettre | Collat. | Liq. | Rdt | Cur. | Plafonds |
|---|---|---:|---:|---:|---|---:|---:|---:|---:|---|
| Steakhouse High Yield USDC Edition | v2 | 8453 | $388.5M | 81.8 | A- | 64 | – | 100 | 95 | – |
| Gauntlet USDC Prime | v1 | 8453 | $266.6M | 87.8 | A | 77 | – | 100 | 94 | – |
| Steakhouse Prime USDC | v2 | 8453 | $208.4M | 91.5 | A+ | 82 | – | 100 | 100 | – |
| Gauntlet USDC Prime | v2 | 8453 | $207M | 87.9 | A | 77 | – | 100 | 94 | – |
| Grove x Steakhouse USDC | v2 | 8453 | $149.6M | 89.2 | A | 77 | – | 100 | 100 | – |
| Steakhouse Prime USDC | v2 | 1 | $109.1M | 85.2 | A | 68 | – | 100 | 100 | – |
| Steakhouse USDC | v1 | 8453 | $92M | 89.2 | A | 77 | – | 100 | 100 | – |
| Gauntlet USDC Prime | v2 | 1 | $83.1M | 86.1 | A | 74 | – | 100 | 94 | – |
| Steakhouse USDC | v1 | 1 | $52.4M | 86.5 | A | 71 | – | 100 | 100 | – |
| Osero x Gauntlet USDC Prime | v2 | 8453 | $40.1M | 87.6 | A | 77 | – | 100 | 94 | – |
| Steakhouse High Yield USDC | v2 | 1 | $34.1M | 80 | B+ | 70 | – | 95 | 95 | 79.99 (actif) |
| Wintermute USDC Select | v2 | 1 | $32.4M | 65 | C+ | 77 | – | 99 | 88 | 79.99, 64.99 (actif) |
| Clearstar cbAssets Vault | v2 | 8453 | $31.1M | 87.4 | A | 78 | – | 100 | 91 | – |
| Spark USDC Vault | v1 | 8453 | $28.2M | 91.6 | A+ | 82 | – | 100 | 100 | – |
| RockawayX USDC Yield | v2 | 1 | $25.6M | 78 | B+ | 71 | – | 79 | 89 | 79.99 |

**Steakhouse High Yield USDC Edition** (8453:0xbeeff2490feffa212fac2f6553682c219e6a8845, A-, 81.8) : 3 principales alertes

- −10.91 pt : collateral USDe: stability grade C (external source) (USDe/USDC)
- −2.62 pt : collateral mGLO: stablecoin without a stability grade (not rated by the external source) (mGLO/USDC)
- −2.05 pt : Unknown oracle (USDe/USDC)

**Gauntlet USDC Prime** (8453:0xee8f4ec5672f09119b96ab6fb59c27e1b7e44b61, A, 87.8) : 3 principales alertes

- −3.08 pt : severe shock of −35% over 7 days → expected loss of 1.6% of supply (WETH/USDC)
- −2.23 pt : severe shock of −28% over 7 days → expected loss of 0.5% of supply (cbBTC/USDC)
- −1.9 pt : cbBTC: 24h volume $413.8M → volume part 100/100; $2.3B of collateral deposited, 5.4 days of volume → deposit / volume part 74/100; collateral score 87/100 (cbBTC/USDC)

**Steakhouse Prime USDC** (8453:0xbeef0e0834849acc03f0089f01f4f1eeb06873c9, A+, 91.5) : 3 principales alertes

- −3.45 pt : severe shock of −28% over 7 days → expected loss of 0.5% of supply (cbBTC/USDC)
- −2.95 pt : cbBTC: 24h volume $413.8M → volume part 100/100; $2.3B of collateral deposited, 5.4 days of volume → deposit / volume part 74/100; collateral score 87/100 (cbBTC/USDC)
- −1.91 pt : plausible shock of −6.5% in 1 day against a real margin of 10% (LLTV 86%): 0.64x the margin (cbBTC/USDC)

**Gauntlet USDC Prime** (8453:0x050ce30b927da55177a4914ec73480238bad56f0, A, 87.9) : 3 principales alertes

- −3.08 pt : severe shock of −35% over 7 days → expected loss of 1.6% of supply (WETH/USDC)
- −2.27 pt : severe shock of −28% over 7 days → expected loss of 0.5% of supply (cbBTC/USDC)
- −1.94 pt : cbBTC: 24h volume $413.8M → volume part 100/100; $2.3B of collateral deposited, 5.4 days of volume → deposit / volume part 74/100; collateral score 87/100 (cbBTC/USDC)

**Grove x Steakhouse USDC** (8453:0xbeef0786756810478b88982de00f3cd7fdb8e7c7, A, 89.2) : 3 principales alertes

- −3.5 pt : severe shock of −35% over 7 days → expected loss of 1.6% of supply (WETH/USDC)
- −2.11 pt : severe shock of −28% over 7 days → expected loss of 0.5% of supply (cbBTC/USDC)
- −1.93 pt : plausible shock of −8.7% in 1 day against a real margin of 10% (LLTV 86%): 0.85x the margin (WETH/USDC)

**Steakhouse Prime USDC** (1:0xbeef088055857739c12cd3765f20b7679def0f51, A, 85.2) : 3 principales alertes

- −5.05 pt : wstETH: 24h volume $14M → volume part 72/100; $446.7M of collateral deposited, 32 days of volume → deposit / volume part 49/100; collateral score 60/100 (wstETH/USDC)
- −3.93 pt : severe shock of −35% over 7 days → expected loss of 1.1% of supply (wstETH/USDC)
- −2.65 pt : plausible shock of −8.7% in 1 day against a real margin of 10% (LLTV 86%): 0.85x the margin (wstETH/USDC)

**Steakhouse USDC** (8453:0xbeef010f9cb27031ad51e3333f9af9c6b1228183, A, 89.2) : 3 principales alertes

- −3.16 pt : severe shock of −35% over 7 days → expected loss of 1.6% of supply (WETH/USDC)
- −2.04 pt : severe shock of −28% over 7 days → expected loss of 0.5% of supply (cbBTC/USDC)
- −1.74 pt : plausible shock of −8.7% in 1 day against a real margin of 10% (LLTV 86%): 0.85x the margin (WETH/USDC)

**Gauntlet USDC Prime** (1:0x8c106eedad96553e64287a5a6839c3cc78afa3d0, A, 86.1) : 3 principales alertes

- −3.6 pt : wstETH: 24h volume $14M → volume part 72/100; $446.7M of collateral deposited, 32 days of volume → deposit / volume part 49/100; collateral score 60/100 (wstETH/USDC)
- −2.8 pt : severe shock of −35% over 7 days → expected loss of 1.1% of supply (wstETH/USDC)
- −1.89 pt : plausible shock of −8.7% in 1 day against a real margin of 10% (LLTV 86%): 0.85x the margin (wstETH/USDC)

**Steakhouse USDC** (1:0xbeef01735c132ada46aa9aa4c54623caa92a64cb, A, 86.5) : 3 principales alertes

- −3.4 pt : wstETH: 24h volume $14M → volume part 72/100; $446.7M of collateral deposited, 32 days of volume → deposit / volume part 49/100; collateral score 60/100 (wstETH/USDC)
- −2.65 pt : severe shock of −35% over 7 days → expected loss of 1.1% of supply (wstETH/USDC)
- −1.79 pt : plausible shock of −8.7% in 1 day against a real margin of 10% (LLTV 86%): 0.85x the margin (wstETH/USDC)

**Osero x Gauntlet USDC Prime** (8453:0x8c1e205c408b90a0dddbd53594049a379557c651, A, 87.6) : 3 principales alertes

- −3.5 pt : severe shock of −35% over 7 days → expected loss of 1.6% of supply (WETH/USDC)
- −2.11 pt : severe shock of −28% over 7 days → expected loss of 0.5% of supply (cbBTC/USDC)
- −1.93 pt : plausible shock of −8.7% in 1 day against a real margin of 10% (LLTV 86%): 0.85x the margin (WETH/USDC)

**Steakhouse High Yield USDC** (1:0xbeeff2c5bf38f90e3482a8b19f12e5a6d2fca757, B+, 80) : 3 principales alertes

- −7.94 pt : collateral AA_FalconXUSDC: stability grade D (external source) (AA_FalconXUSDC/USDC)
- −3.22 pt : cap 79.99: 28% of the vault lent against non-stable collateral that is not rated (wFalconX 28%, wmGLO 0.16%, PT-srUSDe-2APR2026 0%, PT-siUSD-26MAR2026 0%)
- −2.31 pt : PRIME: 24h volume $2.3M → volume part 45/100; $117.9M of collateral deposited, 52 days of volume → deposit / volume part 40/100; collateral score 43/100 (PRIME/USDC)

**Wintermute USDC Select** (1:0xa2eaad0d586cf9fd73bb2c09cf6a7e3e187d68cd, C+, 65) : 3 principales alertes

- −20.91 pt : cap 64.99: 22% of the vault lent against collateral whose withdrawals or redemptions are suspended (USD3 13%, PT-reUSD-20MAY2027 8.4%). Instant redemptions of reUSD (Re Protocol) are not available: the on-chain instant-redemption buffer is empty. The last instant redemption on Ethereum was executed on 14 December 2026 at 13:38 UTC; since then the Daily Instant Redemption Vault holds about 1.4 sUSDe on Ethereum and 0.07 sUSDe on Base, while about 139.5 million reUSD remain outstanding. Re says it will reopen instant redemptions as capital from its reinsurance contracts is released, without a date. This is a suspension of instant withdrawals, not a loss: Re says reUSD remains fully backed, but its backing is mostly reinsurance capital that cannot be turned into cash the same day. Pendle principal tokens on reUSD redeem into reUSD and are exposed to the same delay. Suspended since December 14, 2026; checked on December 17, 2026; source: Re Protocol docs: smart contract addresses (reUSD on Ethereum and Base, InstantRedemption, Daily Instant Redemption Vault) https://docs.re.xyz/protocol/smart-contract-addresses; Re Protocol docs: redemption process and liquidity (instant buffer, caps, queue below 1% of supply) https://docs.re.xyz/protocol/redemption-process-and-liquidity; On-chain: last instant reUSD redemption on Ethereum (InstantRedemption 0xa31deebb…2a40), 14 Dec 2026 13:38 UTC https://etherscan.io/tx/0xa419bed2b92f7dfb0e80cfa99e7ca75583f06b5662a4f4b297957112ebeffb55; On-chain: Daily Instant Redemption Vault on Ethereum, about 1.4 sUSDe left https://etherscan.io/address/0x5C454f5526e41fBE917b63475CD8CA7E4631B147; The Defiant: Re announces higher reUSD spread and possible exit queue https://thedefiant.io/news/defi/re-announces-higher-reusd-spread-and-possible-exit-queue; The Defiant: Re plans to restore instant reUSD exits instead of queue https://thedefiant.io/news/defi/re-plans-to-restore-instant-reusd-exits-instead-of-queue; Webacy: reUSD redemption run (alerting vendor; covers reUSD and USD3) https://www.webacy.com/blog/reusd-redemption-run-webacy-alerts. Instant withdrawals from USD3 (3Jane) are not available: on 17 December 2026 the USD3 vault reports a withdrawal limit of zero, and maxRedeem is zero for its largest holders (the Pendle SY, the USD3l vault and the Curve USD3/frxUSD pool). The vault holds about 25,000 USDC in cash for about 111 million USDC of assets, most of it lent out as credit lines; liquidity returns as borrowers repay. This is a suspension of instant withdrawals, not a loss: the issuer is reported to say USD3 remains fully backed. Tokens that wrap USD3 (USD3l, the Stake DAO USD3/frxUSD LP, about 92% USD3 by pool balance) and the Pendle principal token on USD3 are exposed to the same delay. Suspended since December 15, 2026; checked on December 17, 2026; source: On-chain: USD3 vault (availableWithdrawLimit 0, maxRedeem 0 for the largest holders, 25,000 USDC idle) https://etherscan.io/address/0x056b269eb1f75477a8666ae8c7fe01b64dd55ecc; 3Jane docs: suppliers (USD3 redeemable up to the tranche ratio) https://docs.3jane.xyz/architecture/core-money-market/suppliers; GlobalEye24: Stablecoin protocols Re and 3Jane limit redemptions after run https://globaleye24.com/news/stablecoin-protocols-re-and-3jane-limit-redemptions-after-run-5570; Webacy: reUSD redemption run (alerting vendor; covers reUSD and USD3) https://www.webacy.com/blog/reusd-redemption-run-webacy-alerts.
- −7.36 pt : collateral USD3: stability grade C- (external source) (USD3/USDC)
- −1.33 pt : shortest timelock (increaseAbsoluteCap) of 3 days: depositors have little time to exit before a risk change

**Clearstar cbAssets Vault** (8453:0x91c056b6d4311a743614fbc03ac32d4e6a2d3a3c, A, 87.4) : 3 principales alertes

- −6.86 pt : cbXRP: 24h volume $4.2M → volume part 54/100; $104.1M of collateral deposited, 25 days of volume → deposit / volume part 53/100; collateral score 54/100 (cbXRP/USDC)
- −1.33 pt : shortest timelock (addAdapter) of 3 days: depositors have little time to exit before a risk change
- −1.05 pt : Clearstar manages $55.7M across tracked vaults

**Spark USDC Vault** (8453:0x7bfa7c4f149e7415b73bdedfe609237e29cbf34a, A+, 91.6) : 3 principales alertes

- −3.49 pt : severe shock of −28% over 7 days → expected loss of 0.5% of supply (cbBTC/USDC)
- −2.98 pt : cbBTC: 24h volume $413.8M → volume part 100/100; $2.3B of collateral deposited, 5.4 days of volume → deposit / volume part 74/100; collateral score 87/100 (cbBTC/USDC)
- −1.93 pt : plausible shock of −6.5% in 1 day against a real margin of 10% (LLTV 86%): 0.64x the margin (cbBTC/USDC)

**RockawayX USDC Yield** (1:0xe0181090c22579b6a217f1522cbf8c9f1f0c1965, B+, 78) : 3 principales alertes

- −5.69 pt : collateral mF-ONE: stablecoin without a stability grade (not rated by the external source) (mF-ONE/USDC)
- −2.54 pt : ONyc: 24h volume $3M → volume part 49/100; $17.9M of collateral deposited, 6 days of volume → deposit / volume part 73/100; collateral score 61/100 (ONyc/USDC)
- −2.12 pt : concentrated borrowers: weighted HHI 0.42, 0.68 on ONyc/USDC

## Avant / après

Avant : `scores.json` du snapshot 2026-12-16T16:28:28.378Z (config 2026-12-17.2). Après : ce document (snapshot 2026-12-17T19:21:19.776Z, config 2026-12-17.3). **Snapshots différents : une partie des écarts vient des données.**

| Lettre | Avant : vaults (TVL) | Après : vaults (TVL) |
|---|---:|---:|
| A+ | 53 ($802.7M) | 36 ($981.9M) |
| A | 40 ($572.7M) | 48 ($1.2B) |
| A- | 45 ($1.3B) | 44 ($840.7M) |
| B+ | 42 ($1.1B) | 46 ($317.3M) |
| B | 19 ($65.9M) | 18 ($416.3M) |
| B- | 15 ($48.1M) | 13 ($41.2M) |
| C+ | 7 ($16M) | 15 ($77.7M) |
| C | 3 ($8.1M) | 5 ($19.5M) |
| C- | 2 ($438k) | 3 ($820k) |
| D | 2 ($5.7M) | 2 ($5.7M) |
| F | 4 ($37.5M) | 2 ($5.6M) |

| Vault | V | Chaîne | TVL | Avant | Après | Raison |
|---|---|---:|---:|---|---|---|
| Steakhouse High Yield USDC Edition | v2 | 8453 | $388.5M | 81.7 A- | 81.8 A- | écarts diffus |
| Gauntlet USDC Prime | v1 | 8453 | $266.6M | 78.8 B+ | 87.8 A | Collateral 58 → 77 (+9 pt de note) |
| Steakhouse Prime USDC | v2 | 8453 | $208.4M | 84.5 A- | 91.5 A+ | Collateral 67 → 82 (+7 pt de note) |
| Gauntlet USDC Prime | v2 | 8453 | $207M | 78.8 B+ | 87.9 A | Collateral 58 → 77 (+9.1 pt de note) |
| Grove x Steakhouse USDC | v2 | 8453 | $149.6M | 79.8 B+ | 89.2 A | Collateral 57 → 77 (+9.4 pt de note) |
| Steakhouse Prime USDC | v2 | 1 | $109.1M | 85.5 A | 85.2 A | écarts diffus |
| Steakhouse USDC | v1 | 8453 | $92M | 80.3 A- | 89.2 A | Collateral 58 → 77 (+8.9 pt de note) |
| Gauntlet USDC Prime | v2 | 1 | $83.1M | 85 A | 86.1 A | Collateral 71 → 74 (+1.1 pt de note) |
| Steakhouse USDC | v1 | 1 | $52.4M | 85.3 A | 86.5 A | Collateral 69 → 71 (+1.2 pt de note) |
| Osero x Gauntlet USDC Prime | v2 | 8453 | $40.1M | 78.2 B+ | 87.6 A | Collateral 57 → 77 (+9.4 pt de note) |
| Steakhouse High Yield USDC | v2 | 1 | $34.1M | 88.1 A | 80 B+ | plafond cap.collateral-not-rated apparu ; Collateral 80 → 70 (−4.8 pt de note) |
| Wintermute USDC Select | v2 | 1 | $32.4M | 84.9 A- | 65 C+ | plafond cap.collateral-not-rated apparu ; plafond cap.withdrawals-suspended apparu ; Collateral 75 → 77 (+1.3 pt de note) |
| Clearstar cbAssets Vault | v2 | 8453 | $31.1M | 88.8 A | 87.4 A | Collateral 81 → 78 (−1.4 pt de note) |
| Spark USDC Vault | v1 | 8453 | $28.2M | 84.5 A- | 91.6 A+ | Collateral 67 → 82 (+7.1 pt de note) |
| RockawayX USDC Yield | v2 | 1 | $25.6M | 39 F | 78 B+ | plafond cap.defaulted disparu (retirait 41.7 pt) ; plafond cap.collateral-not-rated apparu ; Collateral 76 → 71 (−2.2 pt de note) |

### Vaults qui montent de deux lettres ou plus (23)

| Vault | Chaîne | TVL | Avant | Après | Raison |
|---|---:|---:|---|---|---|
| Gauntlet USDC Prime | 8453 | $266.6M | 78.8 B+ | 87.8 A | Collateral 58 → 77 (+9 pt de note) |
| Steakhouse Prime USDC | 8453 | $208.4M | 84.5 A- | 91.5 A+ | Collateral 67 → 82 (+7 pt de note) |
| Gauntlet USDC Prime | 8453 | $207M | 78.8 B+ | 87.9 A | Collateral 58 → 77 (+9.1 pt de note) |
| Grove x Steakhouse USDC | 8453 | $149.6M | 79.8 B+ | 89.2 A | Collateral 57 → 77 (+9.4 pt de note) |
| Osero x Gauntlet USDC Prime | 8453 | $40.1M | 78.2 B+ | 87.6 A | Collateral 57 → 77 (+9.4 pt de note) |
| Spark USDC Vault | 8453 | $28.2M | 84.5 A- | 91.6 A+ | Collateral 67 → 82 (+7.1 pt de note) |
| RockawayX USDC Yield | 1 | $25.6M | 39 F | 78 B+ | plafond cap.defaulted disparu (retirait 41.7 pt) ; plafond cap.collateral-not-rated apparu ; Collateral 76 → 71 (−2.2 pt de note) |
| Steakhouse Confidential Prime USDC | 1 | $17.4M | 83.2 A- | 93.3 A+ | Collateral 66 → 87 (+10.1 pt de note) |
| Galaxy USDC Quality | 1 | $9M | 84.4 A- | 90.2 A+ | Collateral 75 → 87 (+5.8 pt de note) |
| RockawayX Tori Ecosystem | 1 | $6.2M | 39 F | 69.5 B- | plafond cap.defaulted disparu (retirait 23.6 pt) ; plafond cap.collateral-not-rated apparu ; Collateral 38 → 58 (+9.2 pt de note) ; Yield 79 → 71 (−2.3 pt de note) |
| Steakhouse Prime USDC | 8453 | $6M | 78.9 B+ | 88.1 A | Collateral 55 → 74 (+9.2 pt de note) |
| SoSoValue x Unified Labs USDC | 8453 | $3.3M | 74.8 B | 84.8 A- | Collateral 67 → 82 (+7.1 pt de note) ; Yield 89 → 100 (+3 pt de note) |
| Bitso USDC Prime | 8453 | $2.3M | 78.4 B+ | 87.1 A | Collateral 57 → 76 (+8.8 pt de note) |
| Pangolins USDC | 8453 | $1.4M | 78.5 B+ | 85.6 A | Collateral 67 → 82 (+7.1 pt de note) |
| Gauntlet USDC Core | 8453 | $1.3M | 77.1 B+ | 86.5 A | Collateral 57 → 77 (+9.4 pt de note) |
| ARCHITECT Global Value | 8453 | $972k | 72.7 B | 81.9 A- | Collateral 55 → 74 (+9.2 pt de note) |
| Bitwise Liquid Prime USDC | 8453 | $577k | 71.6 B | 81.8 A- | Collateral 53 → 75 (+10.2 pt de note) |
| Wintermute USDT Prime | 1 | $437k | 79.2 B+ | 89.9 A | Collateral 60 → 83 (+10.7 pt de note) |
| Hyperithm USDT Core | 1 | $114k | 77 B+ | 88.4 A | Collateral 59 → 83 (+11.4 pt de note) |
| Farcaster x Steakhouse Prime | 8453 | $99k | 84.5 A- | 91.6 A+ | Collateral 67 → 82 (+7.1 pt de note) |
| EURCV Prime | 1 | $46k | 60 C+ | 74.5 B | Collateral 55 → 86 (+14.5 pt de note) |
| Gauntlet EURC Core | 1 | $21k | 84.2 A- | 91.9 A+ | Collateral 73 → 89 (+7.7 pt de note) |
| Saturn USDC | 1 | $3k | 67.7 B- | 80 B+ | plafond cap.collateral-not-rated apparu ; Collateral 44 → 94 (+23.3 pt de note) ; Yield 90 → 86 (−1 pt de note) |

### Vaults qui baissent de deux lettres ou plus (42)

| Vault | Chaîne | TVL | Avant | Après | Raison |
|---|---:|---:|---|---|---|
| Sentora Huma PST Main | 1 | $74.5M | 95.6 A+ | 80 B+ | plafond cap.collateral-not-rated apparu |
| Sentora PRIME Main | 1 | $74.5M | 94.3 A+ | 81.6 A- | Collateral 96 → 68 (−12.8 pt de note) |
| Steakhouse High Yield USDC | 1 | $34.1M | 88.1 A | 80 B+ | plafond cap.collateral-not-rated apparu ; Collateral 80 → 70 (−4.8 pt de note) |
| Wintermute USDC Select | 1 | $32.4M | 84.9 A- | 65 C+ | plafond cap.collateral-not-rated apparu ; plafond cap.withdrawals-suspended apparu ; Collateral 75 → 77 (+1.3 pt de note) |
| Gauntlet USDC Frontier | 1 | $21.6M | 86.6 A | 80 B+ | plafond cap.collateral-not-rated apparu ; Collateral 81 → 72 (−4.2 pt de note) |
| 3F x Steakhouse USDC | 1 | $15.6M | 96.5 A+ | 80 B+ | plafond cap.collateral-not-rated apparu |
| Huma USDC Main | 1 | $11.9M | 92.7 A+ | 80 B+ | plafond cap.collateral-not-rated apparu |
| Flowdesk Confidential High Yield USDT | 1 | $11.2M | 66.8 B- | 58.1 C | plafond cap.withdrawals-suspended apparu ; Collateral 74 → 54 (−9.1 pt de note) |
| KPK ETH Yield | 1 | $10.9M | 94.2 A+ | 80 B+ | plafond cap.collateral-not-rated apparu ; Collateral 99 → 89 (−4.6 pt de note) |
| Pendle Ecosystem USDC | 1 | $9.8M | 88.3 A | 65 C+ | plafond cap.collateral-not-rated apparu ; plafond cap.withdrawals-suspended apparu |
| Galaxy USDC Enhanced | 1 | $9.5M | 90 A+ | 80 B+ | plafond cap.collateral-not-rated apparu ; Collateral 90 → 86 (−1.7 pt de note) |
| M1 USDC | 1 | $8.6M | 91.7 A+ | 80 B+ | plafond cap.collateral-not-rated apparu |
| Re Ecosystem Vault | 1 | $7.3M | 80.5 A- | 65 C+ | plafond cap.withdrawals-suspended apparu |
| RockawayX Confidential RWA USDC | 1 | $6.7M | 85.5 A | 75.5 B+ | plafond cap.collateral-not-rated apparu ; Collateral 95 → 75 (−9.2 pt de note) ; Yield 66 → 63 (−0.7 pt de note) |
| Gauntlet USDC RWA | 1 | $6.2M | 88.2 A | 65 C+ | plafond cap.withdrawals-suspended apparu ; Collateral 82 → 70 (−5.6 pt de note) |
| Pendle Ecosystem High Yield USDC | 1 | $5.9M | 85.4 A | 65 C+ | plafond cap.collateral-not-rated apparu ; plafond cap.withdrawals-suspended apparu ; Collateral 91 → 85 (−2.8 pt de note) ; Yield 73 → 76 (+0.8 pt de note) |
| RockawayX USPC ecosystem vault | 1 | $5.8M | 95.4 A+ | 80 B+ | plafond cap.collateral-not-rated apparu |
| Gauntlet USDC RWA | 1 | $5.2M | 86.5 A | 65 C+ | plafond cap.collateral-not-rated apparu ; plafond cap.withdrawals-suspended apparu ; Collateral 80 → 72 (−3.6 pt de note) |
| Gauntlet USDC Core | 1 | $3.5M | 81.6 A- | 65 C+ | plafond cap.collateral-not-rated apparu ; plafond cap.withdrawals-suspended apparu ; Collateral 68 → 64 (−1.9 pt de note) |
| Galaxy WETH Quality | 1 | $3.4M | 91.6 A+ | 79.9 B+ | Collateral 98 → 72 (−11.9 pt de note) |
| Yearn OG USDC | 1 | $2.5M | 86.6 A | 77.4 B+ | Collateral 85 → 66 (−8.8 pt de note) |
| Hyperithm USDC Apex | 1 | $2.3M | 85.3 A | 80 B+ | plafond cap.collateral-not-rated apparu ; Collateral 79 → 82 (+1.4 pt de note) ; Yield 94 → 91 (−1 pt de note) |
| Moonwell Flagship ETH | 8453 | $2.3M | 94.3 A+ | 84.8 A- | Collateral 98 → 78 (−9.7 pt de note) |
| Yearn OG USDC | 1 | $1.9M | 87 A | 79.5 B+ | Collateral 87 → 70 (−7.6 pt de note) |
| Kabu WETH | 8453 | $1.2M | 91.5 A+ | 81.2 A- | Collateral 93 → 77 (−7.6 pt de note) ; Yield 94 → 84 (−2.6 pt de note) |
| Birch Hill Groma Ecosystem USDC | 8453 | $766k | 88.6 A | 80 B+ | plafond cap.collateral-not-rated apparu ; Collateral 99 → 94 (−2.4 pt de note) |
| SingularV ETH | 1 | $567k | 91.3 A+ | 81.8 A- | Collateral 99 → 78 (−9.7 pt de note) |
| UltraYield USDC | 8453 | $382k | 61.8 C+ | 54 C- | Collateral 57 → 40 (−7.9 pt de note) |
| Re7 WETH | 1 | $373k | 87.7 A | 79.4 B+ | Collateral 99 → 80 (−8.8 pt de note) |
| MEV Capital wETH | 1 | $342k | 90.7 A+ | 81.9 A- | Collateral 99 → 80 (−8.8 pt de note) |
| Yield Clearstar USDC | 8453 | $276k | 93 A+ | 82.6 A- | Collateral 90 → 68 (−10.4 pt de note) |
| Presto USDC Forte | 1 | $209k | 89.7 A | 80 B+ | plafond cap.collateral-not-rated apparu |
| Waterline InfiniFi USDC | 1 | $155k | 75.7 B+ | 63.7 C+ | Collateral 63 → 46 (−7.9 pt de note) ; Yield 86 → 71 (−4.1 pt de note) |
| Apostro VNX Swiss Franc VCHF | 8453 | $153k | 65.2 B- | 60 C | Collateral 61 → 50 (−5.3 pt de note) |
| MEV CAPITAL USDC  | 1 | $131k | 72.9 B | 65 C+ | plafond cap.withdrawals-suspended apparu |
| Yearn OG USDC V2 | 8453 | $103k | 91.6 A+ | 79.2 B+ | Collateral 90 → 64 (−12.4 pt de note) |
| Clearstar ETH Reactor | 8453 | $48k | 95.8 A+ | 80 B+ | plafond cap.collateral-not-rated apparu ; Yield 95 → 100 (+1.3 pt de note) |
| Gauntlet USDC Frontier | 8453 | $41k | 90.5 A+ | 82.1 A- | Collateral 86 → 68 (−8.4 pt de note) |
| RockawayX NUVA Ecosystem | 1 | $2k | 85.4 A | 80 B+ | plafond cap.collateral-not-rated apparu |
| RockawayX wETH | 1 | $2k | 79 B+ | 67.9 B- | Collateral 97 → 73 (−11.1 pt de note) |
| Figure USDC Main | 1 | $11 | 93.7 A+ | 81.1 A- | Collateral 100 → 71 (−13.3 pt de note) ; Yield 88 → 90 (+0.8 pt de note) |
| Re Enhanced Vault | 1 | $1 | 70.9 B | 65 C+ | plafond cap.withdrawals-suspended apparu |

**RockawayX USDC Yield** (1:0xe0181090c22579b6a217f1522cbf8c9f1f0c1965) : avant 39 F, plafonds : 39 (exposure to a defaulted asset: strUSD (stability grade F, external source), 5% of the vault as collateral) ; après 78 B+, plafonds : 79.99 (28% of the vault lent against non-stable collateral that is not rated (wFalconX 11%, PT-fxSAVE-29APR2027 7.8%, etrUSD 5%, PT-siUSD-7JAN2027 1.9%, PT-reUSD-20MAY2027 1.8%)). Pharos reste dans le calcul (usePharos = true) : le plafond « actif défaillant » dû à la note F de strUSD est conservé.

## Sensibilité aux poids des axes

Chaque poids est augmenté puis diminué de 0.05 ; les poids sont renormalisés pour sommer à 1.

| Axe | Poids | Variation | Écart moyen de note | Écart max | Lettres changées |
|---|---:|---:|---:|---:|---:|
| Collateral | 0.35 | +0.05 | 0.46 | 1.63 | 17 |
| Collateral | 0.35 | −0.05 | 0.52 | 1.86 | 23 |
| Yield | 0.2 | +0.05 | 0.66 | 2.7 | 31 |
| Yield | 0.2 | −0.05 | 0.76 | 3.08 | 25 |
| Curator | 0.2 | +0.05 | 0.52 | 2.11 | 19 |
| Curator | 0.2 | −0.05 | 0.6 | 2.41 | 23 |

## Collatéraux non stables : volume et dépôt / volume (R8)

Note = 50 % part volume + 50 % part dépôt / volume. Part volume = 100 × log10(volume 24 h / $100k) / log10($100M / $100k), bornée 0-100. Part dépôt / volume = 100 × 0,5^((R / 30)^0.5), R = collatéral total / volume 24 h. Pénalité de marché = 50 × (1 − note / 100). Volatilité : donnée seulement. PT Pendle et volume non fiable : « Not rated », 0 point.

143 collatéraux non stables, $6.8B déposés : 62 notés ($6.4B), 81 « Not rated » ($325.1M).

| Actif | Chaîne | Collatéral total | Volume 24 h | R (jours) | Part volume | Part dépôt / volume | Note | Volatilité annualisée (info) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| cbBTC | 1 | $2.3B | $413.8M | 5.45 | 100 | 74 | 87 | 65% |
| cbBTC | 8453 | $2.3B | $413.8M | 5.45 | 100 | 74 | 87 | 65% |
| wstETH | 1 | $446.7M | $14M | 32 | 72 | 49 | 60 | 66% |
| WBTC | 1 | $287.3M | $204.6M | 1.4 | 100 | 86 | 93 | 63% |
| kBTC | 1 | $283.3M | $5.2M | 54 | 57 | 39 | 48 | 62% |
| WETH | 8453 | $135.5M | $440.8M | 0.31 | 100 | 93 | 97 | 66% |
| PST | 1 | $123.1M | aucun | – | – | – | Not rated (no trading volume found) | 0.89% |
| PRIME | 1 | $117.9M | $2.3M | 52 | 45 | 40 | 43 | 1.4% |
| PRIME | 8453 | $117.9M | $2.3M | 52 | 45 | 40 | 43 | – |
| weETH | 1 | $104.4M | $3.1M | 33 | 50 | 48 | 49 | 66% |
| weETH | 8453 | $104.4M | $3.1M | 33 | 50 | 48 | 49 | 5.7% |
| cbXRP | 8453 | $104.1M | $4.2M | 25 | 54 | 53 | 54 | 75% |
| wFalconX | 1 | $43.3M | aucun | – | – | – | Not rated (no trading volume found) | 2.2% |
| cbETH | 8453 | $40.9M | $3.9M | 10 | 53 | 66 | 60 | 69% |
| PT-reUSD-20MAY2027 | 1 | $26.2M | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |
| FXRP | 1 | $18.6M | $8k (DEX) | 2,347 | 0 | 0 | 0 | 71% |
| WETH | 1 | $17.9M | $257.3M | 0.07 | 100 | 97 | 98 | 66% |
| ONyc | 1 | $17.9M | $3M | 6.04 | 49 | 73 | 61 | – |
| VVV | 8453 | $17.3M | $38.4M | 0.45 | 86 | 92 | 89 | 151% |
| mM1-USD | 1 | $16.2M | aucun | – | – | – | Not rated (no trading volume found) | 4.3% |
| SOL | 8453 | $13.6M | $12.5M | 1.09 | 70 | 88 | 79 | 71% |
| USPC | 1 | $13.1M | aucun | – | – | – | Not rated (no trading volume found) | 0.24% |
| AUTO | 1 | $11.9M | $160k | 75 | 7 | 34 | 20 | 0.7% |
| JitoSOL | 8453 | $11.5M | $9.6M | 1.2 | 66 | 87 | 77 | 71% |
| savETH | 1 | $9.8M | aucun | – | – | – | Not rated (no trading volume found) | 7% |
| USD3l | 1 | $9M | aucun | – | – | – | Not rated (no trading volume found) | – |
| cbZEC | 8453 | $8.6M | $1.4M | 6.02 | 38 | 73 | 56 | 130% |
| dCOMP | 1 | $8.3M | aucun | – | – | – | Not rated (no trading volume found) | 102% |
| wstETH | 8453 | $8.2M | $785k | 10 | 30 | 66 | 48 | 5.5% |
| rETH | 8453 | $7.6M | $2.7M | 2.77 | 48 | 81 | 64 | 6.4% |
| rETH | 1 | $7.6M | $2.7M | 2.77 | 48 | 81 | 64 | 68% |
| mGLOeuro | 1 | $7M | aucun | – | – | – | Not rated (no trading volume found) | – |
| v-wmtUSDC | 1 | $6.7M | aucun | – | – | – | Not rated (no trading volume found) | 0.12% |
| cbADA | 8453 | $6.5M | $32k | 206 | 0 | 16 | 8 | 82% |
| aguaUSDCgc | 1 | $6.3M | aucun | – | – | – | Not rated (no trading volume found) | 0.14% |
| PT-apyUSD-11FEB2027 | 1 | $5.2M | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |
| OETH | 1 | $5M | $32k | 159 | 0 | 20 | 10 | 65% |
| PT-apxUSD-11FEB2027 | 1 | $4.8M | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |
| cbDOGE | 8453 | $4.4M | $25k | 180 | 0 | 18 | 9 | 79% |
| etrUSD | 1 | $4.2M | aucun | – | – | – | Not rated (no trading volume found) | 0.59% |
| PT-USD3-17DEC2026 | 1 | $3.9M | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 3.2% |
| AERO | 8453 | $3.6M | $32.9M | 0.11 | 84 | 96 | 90 | – |
| GRO | 8453 | $3.6M | aucun | – | – | – | Not rated (no trading volume found) | 0.37% |
| v-wmtUSDT | 1 | $3.5M | aucun | – | – | – | Not rated (no trading volume found) | 0.15% |
| PT-siUSD-7JAN2027 | 1 | $3.4M | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 1.7% |
| cbHYPE | 8453 | $3.4M | $2.8M | 1.21 | 48 | 87 | 68 | 73% |
| PT-reUSD-10DEC2026 | 1 | $3.3M | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 1.7% |
| LBTC | 1 | $2.9M | $13.5M | 0.22 | 71 | 94 | 83 | 64% |
| LBTC | 8453 | $2.9M | $13.5M | 0.22 | 71 | 94 | 83 | 5.4% |
| PT-USD3-15JUL2027 | 1 | $2.8M | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |
| PT-USDat-14JAN2027 | 1 | $2.7M | $0 (DEX) | 91,279,296 | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 2.3% |
| PT-fxSAVE-29APR2027 | 1 | $2.7M | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 1.9% |
| CarryTradeUSDTRYLeverage | 1 | $2.7M | aucun | – | – | – | Not rated (no trading volume found) | 2.4% |
| yoUSD Edge | 1 | $2.6M | aucun | – | – | – | Not rated (no trading volume found) | 0.43% |
| wmGLO | 1 | $2.6M | aucun | – | – | – | Not rated (no trading volume found) | 1.7% |
| PT-sUSDat-14JAN2027 | 1 | $1.7M | $0 (DEX) | 58,277,804 | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 19% |
| cbLTC | 8453 | $1.6M | $271k | 5.91 | 14 | 74 | 44 | 84% |
| MORPHO | 1 | $1.1M | $15.6M | 0.07 | 73 | 97 | 85 | 87% |
| ssftUSD | 1 | $955k | aucun | – | – | – | Not rated (no trading volume found) | 5.1% |
| tBTC | 1 | $896k | $6.2M | 0.14 | 60 | 95 | 78 | 63% |
| PT-trUSD-25FEB2027 | 1 | $836k | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |
| superOETHb | 8453 | $825k | $13k | 65 | 0 | 36 | 18 | 71% |
| uniBTC | 8453 | $738k | $1k | 636 | 0 | 4 | 2 | 92% |
| wJAAA | 1 | $644k | aucun | – | – | – | Not rated (no trading volume found) | 0.45% |
| aFXArbUSDTRY | 1 | $622k | aucun | – | – | – | Not rated (no trading volume found) | 1.7% |
| v-wmtWBTC | 1 | $500k | aucun | – | – | – | Not rated (no trading volume found) | 2.3% |
| stakedao-PYcrvUSD | 1 | $438k | aucun | – | – | – | Not rated (no trading volume found) | – |
| LsETH | 1 | $407k | $7k | 61 | 0 | 37 | 19 | 69% |
| stakedao-sfrxUSD2 | 1 | $396k | aucun | – | – | – | Not rated (no trading volume found) | – |
| NGI+ | 1 | $318k | aucun | – | – | – | Not rated (no trading volume found) | 3.1% |
| stBRL | 1 | $288k | aucun | – | – | – | Not rated (no trading volume found) | 38% |
| ONDO | 1 | $267k | $51.9M | 0.01 | 91 | 99 | 95 | 101% |
| stakedao-USGfrxUSD | 1 | $236k | aucun | – | – | – | Not rated (no trading volume found) | – |
| PGNGI+ | 1 | $208k | aucun | – | – | – | Not rated (no trading volume found) | 2.6% |
| wsuperOETHb | 8453 | $179k | aucun | – | – | – | Not rated (no trading volume found) | 21% |
| stakedao-frxSVUSD | 1 | $176k | aucun | – | – | – | Not rated (no trading volume found) | – |
| SYRUP | 1 | $169k | $4.2M | 0.04 | 54 | 97 | 76 | 111% |
| stakedao-frxUsDOLA | 1 | $159k | aucun | – | – | – | Not rated (no trading volume found) | 2.5% |
| stakedao-USD3frxUSD | 1 | $112k | aucun | – | – | – | Not rated (no trading volume found) | – |
| yoETH | 8453 | $101k | aucun | – | – | – | Not rated (no trading volume found) | 5.8% |
| UNI | 1 | $93k | $173.6M | 0 | 100 | 100 | 100 | 107% |
| XAUE | 1 | $90k | aucun | – | – | – | Not rated (no trading volume found) | 1.8% |
| PT-strUSD-25FEB2027 | 1 | $84k | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |
| ENA | 1 | $65k | $381.5M | 0 | 100 | 100 | 100 | 130% |
| stakedao-frxsUSDe | 1 | $54k | aucun | – | – | – | Not rated (no trading volume found) | – |
| SPCXc | 8453 | $53k | $7.2M | 0.01 | 62 | 99 | 80 | 61% |
| deSPXA | 8453 | $49k | $442k | 0.11 | 22 | 96 | 59 | 22% |
| stakedao-crvfrxUSD | 1 | $30k | aucun | – | – | – | Not rated (no trading volume found) | 1.5% |
| SPYon | 1 | $29k | $1.2M | 0.02 | 36 | 98 | 67 | 22% |
| mBASIS | 8453 | $22k | aucun | – | – | – | Not rated (no trading volume found) | 1.3% |
| wUSCC | 1 | $17k | aucun | – | – | – | Not rated (no trading volume found) | 0.7% |
| PT-sUSDE-25FEB2027 | 1 | $16k | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |
| AAPLc | 8453 | $12k | $3.8M | 0 | 53 | 99 | 76 | 24% |
| GOOGLc | 8453 | $12k | $10.2M | 0 | 67 | 100 | 83 | 42% |
| SolvBTC | 1 | $9k | $871 | 11 | 0 | 66 | 33 | 7% |
| mHyperBTC | 1 | $8k | aucun | – | – | – | Not rated (no trading volume found) | 62% |
| AMZNc | 8453 | $3k | $12.8M | 0 | 70 | 100 | 85 | 45% |
| METAc | 8453 | $2k | $17M | 0 | 74 | 100 | 87 | 52% |
| NVDAc | 8453 | $2k | $37.5M | 0 | 86 | 100 | 93 | 84% |
| ETH+ | 1 | $2k | $95k | 0.02 | 0 | 98 | 49 | 12% |
| nvPRIME | 1 | $1k | aucun | – | – | – | Not rated (no trading volume found) | 3.2% |
| PT-sUSDS-26NOV2026 | 1 | $1k | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 0.52% |
| EIGEN | 1 | $713 | $15.9M | 0 | 73 | 100 | 87 | 114% |
| TSLAon | 1 | $685 | $2.9M | 0 | 49 | 100 | 74 | 56% |
| COMP | 1 | $433 | $12.3M | 0 | 70 | 100 | 85 | 99% |
| VIRTUAL | 8453 | $287 | $13.2M | 0 | 71 | 100 | 85 | 65% |
| mWIN | 1 | $235 | aucun | – | – | – | Not rated (no trading volume found) | 1.2% |
| hgETH | 1 | $127 | aucun | – | – | – | Not rated (no trading volume found) | 22% |
| MSFTc | 8453 | $62 | $2.7M | 0 | 48 | 100 | 74 | 35% |
| YFI | 1 | $45 | $6.5M | 0 | 60 | 100 | 80 | 75% |
| YFI | 8453 | $45 | $6.5M | 0 | 60 | 100 | 80 | 77% |
| PT-USDS-14AUG2025 | 1 | $25 | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 0.84% |
| PT-sUSDE-13AUG2026 | 1 | $5 | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 0.66% |
| Ultra_USD | 1 | $3 | aucun | – | – | – | Not rated (no trading volume found) | 0.16% |
| QQQon | 1 | $2 | $1.4M | 0 | 38 | 100 | 69 | 33% |
| edgeUSDx | 1 | $2 | aucun | – | – | – | Not rated (no trading volume found) | 0.14% |
| tETH | 1 | $2 | $643 | 0 | 0 | 99 | 50 | 9.5% |
| STRCon | 1 | $2 | $544k | 0 | 25 | 100 | 62 | – |
| USDi | 1 | $2 | aucun | – | – | – | Not rated (no trading volume found) | 0.4% |
| jrUSDe | 1 | $1 | $1 | 0.88 | 0 | 89 | 44 | 1.6% |
| oTFY | 1 | $1 | aucun | – | – | – | Not rated (no trading volume found) | 0.51% |
| Ultra_BTC | 1 | $1 | aucun | – | – | – | Not rated (no trading volume found) | 6.2% |
| MSTRon | 1 | $1 | $888k | 0 | 32 | 100 | 66 | – |
| PT-sUSDD-27AUG2026 | 1 | $0 | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 1.7% |
| PT-USDe-31JUL2025 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |
| PT-sUSDE-31JUL2025 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 3% |
| ROY-ST-apyUSD | 1 | – | aucun | – | – | – | Not rated (no trading volume found) | – |
| bitusdcp | 8453 | – | aucun | – | – | – | Not rated (no trading volume found) | – |
| PT-sNUSD-4JUN2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 5.9% |
| srNUSD | 1 | – | aucun | – | – | – | Not rated (no trading volume found) | 4.6% |
| PT-cUSD-23JUL2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 15% |
| PT-USDG-28MAY2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 0.84% |
| armUSDCp | 1 | – | aucun | – | – | – | Not rated (no trading volume found) | – |
| PT-fxSAVE-29OCT2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 0.76% |
| PT-sUSDD-26NOV2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 1.7% |
| PT-USDG-24SEP2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 1% |
| steakUSDC | 8453 | – | aucun | – | – | – | Not rated (no trading volume found) | 21% |
| PT-srUSDe-2APR2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 3.9% |
| PT-siUSD-26MAR2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 3.5% |
| PT-USDai-18JUN2026-(ARB) | 8453 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 5.3% |
| PT-srUSDe-25JUN2026 | 1 | – | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | 0.69% |
| sNUSD | 1 | – | aucun | – | – | – | Not rated (no trading volume found) | 4.7% |
| PT-sUSDS-27MAY2027 | 1 | $0 | aucun | – | – | – | Not rated (Pendle principal token, no scoring method adopted yet) | – |

## Collatéraux stables : note de stabilité (Pharos)

Note de stabilité seule ; volume, ratio et volatilité affichés pour information, sans points.

| Actif | Chaîne | Note / DEWS | Collatéral total | Volume 24 h | R (info) | Volatilité annualisée (info) |
|---|---:|---|---:|---:|---:|---:|
| USDe | 1 | C / CALM | $348.6M | $19.7M | 18 | 0.67% |
| USDe | 8453 | C / CALM | $348.6M | $19.7M | 18 | 0.53% |
| mGLO | 8453 | non noté | $103.6M | aucun | – | 1.9% |
| sUSDe | 1 | C- | $61.3M | $2.4M | 26 | 3.1% |
| sUSDe | 8453 | C- | $61.3M | $2.4M | 26 | 2% |
| syrupUSDC | 1 | C | $53.2M | $848k | 63 | 2.1% |
| syrupUSDC | 8453 | C | $53.2M | $848k | 63 | 0.92% |
| apyUSD | 1 | F | $38.5M | $8k | 4,567 | 18% |
| USD3 | 1 | C- | $38M | $1.3M | 29 | 0.15% |
| sUSDS | 1 | B- | $28.4M | $147k | 193 | 0.91% |
| mF-ONE | 1 | non noté | $21.1M | aucun | – | 0.84% |
| reUSD | 1 | non noté | $18.1M | $7.7M | 2.36 | 1.5% |
| reUSD | 8453 | non noté | $18.1M | $7.7M | 2.36 | 1.5% |
| stUSDS | 1 | C+ | $17.1M | $1.4M | 12 | 24% |
| savUSD | 1 | D | $14.3M | aucun | – | 3.2% |
| fxSAVE | 1 | C | $11.9M | $2k | 6,049 | 1.3% |
| strUSD | 1 | D | $9.4M | $32k | 290 | 4.5% |
| yoUSD | 1 | D | $8M | aucun | – | 0.15% |
| EUTBL | 1 | non noté | $6.9M | aucun | – | 1.8% |
| wsrUSD | 1 | D | $6.6M | aucun | – | 13% |
| wsrUSD | 8453 | D | $6.6M | aucun | – | 0.96% |
| XAUt | 1 | A- / CALM | $6.2M | $101.6M | 0.06 | 30% |
| sUSN | 8453 | C- | $5.2M | aucun | – | 0.43% |
| savUSD | 8453 | D | $4.7M | aucun | – | 3.3% |
| AA_FalconXUSDC | 1 | D | $4.4M | aucun | – | 2.6% |
| sUSDat | 1 | D | $3.8M | $354k | 11 | 31% |
| siUSD | 1 | D | $3.7M | aucun | – | 39% |
| sUSDai | 1 | C- | $1.8M | $5.5M | 0.33 | 13% |
| sUSN | 1 | C- | $1.7M | $47k | 36 | 2% |
| PAXG | 1 | B+ / WATCH | $1.3M | $52.6M | 0.02 | 30% |
| PAXG | 8453 | B+ / WATCH | $1.3M | $52.6M | 0.02 | 26% |
| eurSAFO | 1 | non noté | $762k | aucun | – | 1.5% |
| syrupUSDT | 1 | C | $721k | $100k | 7.22 | 2.6% |
| mHYPER | 1 | non noté | $625k | aucun | – | 1.3% |
| syzUSD | 8453 | D | $513k | aucun | – | – |
| USDC | 8453 | A+ / CALM | $382k | $14.7B | 0 | 12% |
| USDC | 1 | A+ / CALM | $382k | $14.7B | 0 | 24% |
| yoUSD | 8453 | D | $334k | aucun | – | 0.84% |
| stakedao-frxsUSDS | 1 | non couvert | $135k | aucun | – | 0.44% |
| syzUSD | 1 | D | $103k | aucun | – | 3.4% |
| iUSD | 1 | C / WATCH | $8k | $826 | 9.69 | 39% |
| sUSDD | 1 | C+ | $472 | $85 | 5.57 | 1.8% |
| PT-strUSD-26NOV2026 | 1 | non couvert | $420 | aucun | – | 4.6% |
| USCC | 1 | non noté | $9 | aucun | – | 0.75% |
| stcUSD | 1 | C+ | $7 | aucun | – | 18% |
| sDOLA | 1 | C- | $5 | $283k | 0 | 3.2% |
| ftUSD | 1 | C+ / CALM | $4 | $23k | 0 | 5.3% |
| USDT | 1 | A+ / WATCH | $0 | $48.6B | 0 | 7.5% |
| steakEURCV | 1 | B- | – | aucun | – | – |
| PT-trUSD-26NOV2026 | 1 | non couvert | – | aucun | – | 2.2% |
| steakUSDC | 1 | C+ | – | aucun | – | – |

## Plafonds R9 : collatéral non noté et retraits suspendus

### Collatéral non stable « Not rated » (plafond B+)

44 vaults au-dessus du seuil ($384.9M), 28 sous le seuil (alerte sans point).

| Vault | Chaîne | TVL | Note brute | Note | Points du plafond | Détail |
|---|---:|---:|---:|---:|---:|---|
| Sentora Huma PST Main | 1 | $74.5M | 96.1 | 80 B+ | 16.1 | cap 79.99: 95% of the vault lent against non-stable collateral that is not rated (PST 95%) |
| Steakhouse High Yield USDC | 1 | $34.1M | 83.2 | 80 B+ | 3.2 | cap 79.99: 28% of the vault lent against non-stable collateral that is not rated (wFalconX 28%, wmGLO 0.16%, PT-srUSDe-2APR2026 0%, PT-siUSD-26MAR2026 0%) |
| Wintermute USDC Select | 1 | $32.4M | 85.9 | 65 C+ | 0 | cap 79.99: 27% of the vault lent against non-stable collateral that is not rated (v-wmtUSDC 17%, PT-reUSD-20MAY2027 8.4%, PT-USDat-14JAN2027 1.6%, PT-USDG-24SEP |
| RockawayX USDC Yield | 1 | $25.6M | 78 | 78 B+ | 0 | cap 79.99: 28% of the vault lent against non-stable collateral that is not rated (wFalconX 11%, PT-fxSAVE-29APR2027 7.8%, etrUSD 5%, PT-siUSD-7JAN2027 1.9%, PT- |
| KPK USDC Yield | 1 | $23.9M | 73.4 | 73.4 B | 0 | cap 79.99: 20% of the vault lent against non-stable collateral that is not rated (PT-siUSD-7JAN2027 16%, ssftUSD 4.2%, srNUSD 0%, PT-sNUSD-4JUN2026 0%, sNUSD 0% |
| Gauntlet USDC Frontier | 1 | $21.6M | 82.7 | 80 B+ | 2.7 | cap 79.99: 25% of the vault lent against non-stable collateral that is not rated (wFalconX 17%, PT-reUSD-20MAY2027 8.1%, PT-sUSDS-26NOV2026 0%, PT-sUSDD-26NOV20 |
| 3F x Steakhouse USDC | 1 | $15.6M | 96.8 | 80 B+ | 16.8 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (wFalconX 82%, wmGLO 14%, wJAAA 4.1%, wUSCC 0.11%) |
| Huma USDC Main | 1 | $11.9M | 92.8 | 80 B+ | 12.8 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (PST 100%) |
| Waterline Reservoir USDC | 1 | $11.4M | 73.3 | 73.3 B | 0 | cap 79.99: 52% of the vault lent against non-stable collateral that is not rated (aguaUSDCgc 52%) — no effect, score already lower |
| KPK ETH Yield | 1 | $10.9M | 89.8 | 80 B+ | 9.9 | cap 79.99: 66% of the vault lent against non-stable collateral that is not rated (savETH 66%) |
| Smokehouse USDC | 1 | $10.5M | 84.6 | 80 B+ | 4.6 | cap 79.99: 28% of the vault lent against non-stable collateral that is not rated (wFalconX 28%, wmGLO 0.06%, PT-sUSDS-26NOV2026 0%) |
| Pendle Ecosystem USDC | 1 | $9.8M | 88.3 | 65 C+ | 0 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (PT-reUSD-20MAY2027 100%, PT-sUSDE-25FEB2027 0.17%) — no effect, lower cap (64 |
| Galaxy USDC Enhanced | 1 | $9.5M | 88.5 | 80 B+ | 8.5 | cap 79.99: 53% of the vault lent against non-stable collateral that is not rated (PST 53%) |
| M1 USDC | 1 | $8.6M | 91.8 | 80 B+ | 11.8 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (mM1-USD 100%) |
| Wintermute USDT Select | 1 | $8M | 81.1 | 80 B+ | 1.1 | cap 79.99: 47% of the vault lent against non-stable collateral that is not rated (v-wmtUSDT 40%, PT-reUSD-20MAY2027 7.5%, PT-USDat-14JAN2027 0%) |
| Keyrock USDC | 1 | $7.2M | 87 | 80 B+ | 7 | cap 79.99: 31% of the vault lent against non-stable collateral that is not rated (USPC 17%, wFalconX 11%, wmGLO 3.5%) |
| RockawayX Confidential RWA USDC | 1 | $6.7M | 75.5 | 75.5 B+ | 0 | cap 79.99: 56% of the vault lent against non-stable collateral that is not rated (PST 41%, PT-reUSD-20MAY2027 13%, PT-reUSD-10DEC2026 2.3%, wFalconX 0.03%, oTFY |
| 3Jane Ecosystem Vault | 1 | $6.5M | 68.9 | 59 C | 0 | cap 79.99: 37% of the vault lent against non-stable collateral that is not rated (USD3l 37%, PT-USD3-17DEC2026 0%) — no effect, lower cap (59) applied |
| RockawayX Tori Ecosystem | 1 | $6.2M | 69.5 | 69.5 B- | 0 | cap 79.99: 36% of the vault lent against non-stable collateral that is not rated (etrUSD 23%, PT-trUSD-25FEB2027 12%, PT-strUSD-25FEB2027 0.97%) — no effect, sc |
| Pendle Ecosystem High Yield USDC | 1 | $5.9M | 83.3 | 65 C+ | 0 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (PT-reUSD-20MAY2027 63%, PT-USD3-15JUL2027 36%, PT-USDat-14JAN2027 0.98%) — no |
| RockawayX USPC ecosystem vault | 1 | $5.8M | 95.4 | 80 B+ | 15.4 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (USPC 100%) |
| Belem RWA EURCV | 1 | $5.2M | 71.3 | 71.3 B | 0 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (mGLOeuro 100%) — no effect, score already lower |
| Gauntlet USDC RWA | 1 | $5.2M | 82.9 | 65 C+ | 0 | cap 79.99: 40% of the vault lent against non-stable collateral that is not rated (wFalconX 25%, PT-reUSD-20MAY2027 15%, PT-reUSD-10DEC2026 0%) — no effect, lowe |
| Apyx apxUSD | 1 | $5.1M | 57.3 | 39 F | 0 | cap 79.99: 92% of the vault lent against non-stable collateral that is not rated (PT-apxUSD-11FEB2027 56%, PT-apyUSD-11FEB2027 35%) — no effect, lower cap (39)  |
| Wintermute Confidential WBTC | 1 | $4.6M | 76.1 | 76.1 B+ | 0 | cap 79.99: 25% of the vault lent against non-stable collateral that is not rated (armUSDCp 16%, v-wmtWBTC 9.4%) — no effect, score already lower |
| Saturn Confidential Tokenized Equity Vault | 1 | $3.5M | 74.4 | 74.4 B | 0 | cap 79.99: 78% of the vault lent against non-stable collateral that is not rated (PT-sUSDat-14JAN2027 43%, PT-USDat-14JAN2027 35%) — no effect, score already lo |
| Gauntlet USDC Core | 1 | $3.5M | 79.2 | 65 C+ | 0 | cap 79.99: 25% of the vault lent against non-stable collateral that is not rated (PT-reUSD-20MAY2027 25%) — no effect, lower cap (64.99) applied |
| Api3 dCOMP USDC | 1 | $2.8M | 66.8 | 66.8 B- | 0 | cap 79.99: 44% of the vault lent against non-stable collateral that is not rated (dCOMP 44%) — no effect, score already lower |
| Hyperithm USDC Apex | 1 | $2.3M | 85.8 | 80 B+ | 5.8 | cap 79.99: 77% of the vault lent against non-stable collateral that is not rated (wFalconX 43%, PT-USDat-14JAN2027 34%, mHyperBTC 0.08%, PT-reUSD-10DEC2026 0%,  |
| KPK USDC Yield RWA | 1 | $2.1M | 77.4 | 77.4 B+ | 0 | cap 79.99: 43% of the vault lent against non-stable collateral that is not rated (wFalconX 43%) — no effect, score already lower |
| Frax Ecosystem Accelerator | 1 | $935k | 67.8 | 67.8 B- | 0 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (stakedao-sfrxUSD2 37%, stakedao-USGfrxUSD 22%, stakedao-frxUsDOLA 16%, staked |
| Birch Hill Groma Ecosystem USDC | 8453 | $766k | 86.3 | 80 B+ | 6.3 | cap 79.99: 95% of the vault lent against non-stable collateral that is not rated (GRO 95%) |
| 9Summits Piku Ecosystem USDC | 1 | $667k | 74.3 | 74.3 B | 0 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (aFXArbUSDTRY 70%, CarryTradeUSDTRYLeverage 30%) — no effect, score already lo |
| Flowmark fGenesis | 1 | $419k | 83.2 | 80 B+ | 3.2 | cap 79.99: 95% of the vault lent against non-stable collateral that is not rated (NGI+ 49%, PGNGI+ 39%, PST 6.8%) |
| Stake DAO frxUSD High Yield | 1 | $340k | 54.8 | 54.8 C- | 0 | cap 79.99: 65% of the vault lent against non-stable collateral that is not rated (stakedao-PYcrvUSD 59%, stakedao-crvfrxUSD 6.3%, stakedao-frxUsDOLA 0%) — no ef |
| Tenbin USDC | 1 | $302k | 89.2 | 80 B+ | 9.2 | cap 79.99: 70% of the vault lent against non-stable collateral that is not rated (stBRL 70%) |
| Presto USDC Forte | 1 | $209k | 90 | 80 B+ | 10 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (wFalconX 100%) |
| Touchstone XAUT | 1 | $181k | 83.1 | 80 B+ | 3.1 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (XAUE 100%) |
| UltraYield USDC Core | 1 | $102k | 83.4 | 80 B+ | 3.4 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (Ultra_USD 53%, edgeUSDx 47%) |
| Clearstar ETH Reactor | 8453 | $48k | 97.5 | 80 B+ | 17.5 | cap 79.99: 99% of the vault lent against non-stable collateral that is not rated (yoETH 96%, wsuperOETHb 3.1%) |
| Saturn USDC | 1 | $3k | 90 | 80 B+ | 10.1 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (PT-sUSDat-14JAN2027 100%, PT-USDat-14JAN2027 0%) |
| RockawayX NUVA Ecosystem | 1 | $2k | 85.6 | 80 B+ | 5.6 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (nvPRIME 100%) |
| UltraYield cbBTC Core | 1 | $2k | 83.8 | 80 B+ | 3.8 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (Ultra_BTC 100%) |
| Touchstone USDT | 1 | $15 | 75 | 75 B | 0 | cap 79.99: 100% of the vault lent against non-stable collateral that is not rated (XAUE 100%) — no effect, score already lower |

### Retraits suspendus (plafond C+)

13 vaults au-dessus du seuil ($88.4M), 16 sous le seuil (alerte sans point).

| Vault | Chaîne | TVL | Note brute | Note | Points du plafond | Détail |
|---|---:|---:|---:|---:|---:|---|
| Wintermute USDC Select | 1 | $32.4M | 85.9 | 65 C+ | 20.9 | cap 64.99: 22% of the vault lent against collateral whose withdrawals or redemptions are suspended (USD3 13%, PT-reUSD-20MAY2027 8.4%). Instant redemptions of r |
| Flowdesk Confidential High Yield USDT | 1 | $11.2M | 58.1 | 58.1 C | 0 | cap 64.99: 87% of the vault lent against collateral whose withdrawals or redemptions are suspended (USD3 87%, PT-reUSD-20MAY2027 0%). Instant withdrawals from U |
| Pendle Ecosystem USDC | 1 | $9.8M | 88.3 | 65 C+ | 23.3 | cap 64.99: 100% of the vault lent against collateral whose withdrawals or redemptions are suspended (PT-reUSD-20MAY2027 100%). Instant redemptions of reUSD (Re  |
| Re Ecosystem Vault | 1 | $7.3M | 80.6 | 65 C+ | 15.6 | cap 64.99: 100% of the vault lent against collateral whose withdrawals or redemptions are suspended (reUSD 83%, PT-reUSD-20MAY2027 17%, PT-reUSD-10DEC2026 0%).  |
| 3Jane Ecosystem Vault | 1 | $6.5M | 68.9 | 59 C | 0 | cap 64.99: 100% of the vault lent against collateral whose withdrawals or redemptions are suspended (USD3 63%, USD3l 37%, PT-USD3-17DEC2026 0%). Instant withdra |
| Gauntlet USDC RWA | 1 | $6.2M | 82.7 | 65 C+ | 17.7 | cap 64.99: 24% of the vault lent against collateral whose withdrawals or redemptions are suspended (reUSD 24%). Instant redemptions of reUSD (Re Protocol) are n |
| Pendle Ecosystem High Yield USDC | 1 | $5.9M | 83.3 | 65 C+ | 18.3 | cap 64.99: 63% of the vault lent against collateral whose withdrawals or redemptions are suspended (PT-reUSD-20MAY2027 63%). Instant redemptions of reUSD (Re Pr |
| Gauntlet USDC RWA | 1 | $5.2M | 82.9 | 65 C+ | 17.9 | cap 64.99: 40% of the vault lent against collateral whose withdrawals or redemptions are suspended (reUSD 25%, PT-reUSD-20MAY2027 15%, PT-reUSD-10DEC2026 0%). I |
| Gauntlet USDC Core | 1 | $3.5M | 79.2 | 65 C+ | 14.2 | cap 64.99: 44% of the vault lent against collateral whose withdrawals or redemptions are suspended (PT-reUSD-20MAY2027 25%, reUSD 19%). Instant redemptions of r |
| MEV CAPITAL USDC  | 1 | $131k | 72.9 | 65 C+ | 8 | cap 64.99: 90% of the vault lent against collateral whose withdrawals or redemptions are suspended (reUSD 90%). Instant redemptions of reUSD (Re Protocol) are n |
| SingularV USDC | 1 | $131k | 76.5 | 65 C+ | 11.5 | cap 64.99: 31% of the vault lent against collateral whose withdrawals or redemptions are suspended (reUSD 31%). Instant redemptions of reUSD (Re Protocol) are n |
| Dialectic AUSD RWA | 1 | $61 | 64.3 | 64.3 C+ | 0 | cap 64.99: 63% of the vault lent against collateral whose withdrawals or redemptions are suspended (reUSD 63%). Instant redemptions of reUSD (Re Protocol) are n |
| Re Enhanced Vault | 1 | $1 | 71 | 65 C+ | 6 | cap 64.99: 100% of the vault lent against collateral whose withdrawals or redemptions are suspended (reUSD 100%). Instant redemptions of reUSD (Re Protocol) are |

## Vaults à 50 % d’idle ou plus

Leur note de collatéral décrit le cash d’aujourd’hui, pas les marchés vers lesquels le curateur peut allouer.

| Vault | V | Chaîne | TVL | Idle | Collat. | Note | Lettre |
|---|---|---:|---:|---:|---:|---:|---|
| Sentora x Spark RLUSD | v2 | 1 | $500M | 93% | 95 | 97.8 | A+ |
| Steakhouse Prime EURCV | v2 | 1 | $162.4M | 73% | 82 | 91 | A+ |
| sky.money USDS Flagship | v2 | 1 | $20M | 85% | 85 | 81 | A- |
| KPK wARS Yield | v2 | 1 | $5.7M | 99% | 67 | 49 | D |
| Steakhouse tGBP | v2 | 1 | $4.9M | 92% | 82 | 75.9 | B+ |
| Metronome msETH Vault | v1 | 8453 | $4.6M | 100% | 100 | 95.1 | A+ |
| Vault Bridge WBTC | v1 | 1 | $3.7M | 100% | 100 | 86.4 | A |
| Juno MXNB Prime | v2 | 8453 | $2.5M | 60% | 75 | 73.8 | B |
| KPK wBRL Yield | v2 | 1 | $995k | 95% | 78 | 68.1 | B- |
| Moonwell Frontier cbBTC | v1 | 8453 | $770k | 51% | 94 | 87.4 | A |
| RockawayX Midas USDC Prime | v2 | 8453 | $617k | 90% | 84 | 85.8 | A |
| Gauntlet WBTC Core | v1 | 1 | $463k | 100% | 100 | 94 | A+ |
| Moonwell Frontier cbBTC | v2 | 8453 | $376k | 51% | 94 | 88 | A |
| Gauntlet eUSD Core | v1 | 1 | $339k | 84% | 79 | 83.8 | A- |
| Smokehouse DAI | v1 | 1 | $201k | 100% | 92 | 94.7 | A+ |
| Sentora mWIN Main | v2 | 1 | $197k | 100% | 96 | 84.1 | A- |
| Gauntlet cbBTC Core | v1 | 8453 | $163k | 100% | 100 | 97.1 | A+ |
| Extrafi XLend WETH | v1 | 8453 | $89k | 97% | 100 | 96.9 | A+ |
| Smokehouse WSTETH | v1 | 1 | $77k | 100% | 100 | 98.7 | A+ |
| Waterline infiniFi USDC | v1 | 1 | $57k | 100% | 100 | 95.5 | A+ |
| Api3 Core USDC | v2 | 1 | $53k | 100% | 100 | 91 | A+ |
| Steakhouse Ethena USDtb | v1 | 1 | $51k | 88% | 81 | 85.1 | A |
| Ethena x Steakhouse USDC | v2 | 8453 | $47k | 100% | 100 | 99 | A+ |
| Apyx USDC | v2 | 1 | $46k | 100% | 100 | 94.8 | A+ |
| Steakhouse ETH | v1 | 8453 | $28k | 100% | 100 | 100 | A+ |
| Flagship USDT | v1 | 1 | $13k | 100% | 99 | 86.8 | A |
| Purinta USDC | v2 | 1 | $5k | 100% | 100 | 81.6 | A- |
| Keyrock RLUSD | v2 | 1 | $736 | 100% | 99 | 94.1 | A+ |
| Keyrock Prime USDT | v2 | 1 | $251 | 80% | 91 | 90.8 | A+ |
| Sentora OUSD Core | v2 | 8453 | $3 | 100% | 88 | 93.1 | A+ |
| Grove x Steakhouse USDG | v2 | 1 | $1 | 100% | 100 | 100 | A+ |
| Grove x Steakhouse USDG | v2 | 1 | $1 | 93% | 99 | 88.8 | A |
| Steakhouse ARSs | v2 | 1 | $0 | 100% | 100 | 86.3 | A |
| UltraYield WETH Core | v2 | 1 | $0 | 100% | 100 | 94.4 | A+ |

## Plafonds : déclenchés et actifs

| Plafond | Vaults concernés | Plafond actif (retire des points) | Points retirés (moyenne quand actif) |
|---|---:|---:|---:|
| cap.collateral-not-rated | 44 | 23 | 8.2 |
| cap.withdrawals-suspended | 13 | 10 | 15.4 |
| cap.defaulted | 3 | 2 | 17.1 |
| cap.unrecognized-collateral | 2 | 2 | 8 |
| cap.active-depeg | 2 | 1 | 15.3 |
| cap.red-warning | 1 | 1 | 23.3 |

Plafonds de marché (marchés distincts) :

| Plafond | Marchés concernés | Actif |
|---|---:|---:|
| collateral.cap-grade-d | 18 | 14 |
| collateral.cap-grade-f | 2 | 1 |

## Fréquence des règles

Pour repérer les pénalités qui frappent tout le monde ou personne. « Vaults touchés » : au moins une alerte de la règle retirant des points.

| Règle | Vaults touchés | Part | Points moyens retirés (vaults touchés) | Alertes « indisponible » |
|---|---:|---:|---:|---:|
| collateral.collateral-liquidity | 171 | 74% | 5.12 | 0 |
| curator.timelock | 159 | 69% | 1.32 | 0 |
| collateral.margin | 140 | 60% | 1.88 | 0 |
| collateral.expected-loss | 137 | 59% | 1.51 | 0 |
| curator.aum | 136 | 59% | 2.64 | 0 |
| yield.hhi | 122 | 53% | 3.95 | 0 |
| yield.volatility | 114 | 49% | 1.37 | 2 |
| curator.bad-debt-realized | 86 | 37% | 0.05 | 0 |
| collateral.stability-grade-collateral | 81 | 35% | 9.61 | 0 |
| curator.age | 57 | 25% | 1.04 | 0 |
| curator.incident | 53 | 23% | 2 | 0 |
| collateral.oracle-type | 46 | 20% | 0.72 | 1 |
| collateral.stability-grade-loan | 41 | 18% | 2.61 | 0 |
| yield.surplus | 39 | 17% | 2.82 | 2 |
| collateral.stability-early-warning-loan | 33 | 14% | 0.66 | 0 |
| collateral.history | 29 | 13% | 1.74 | 0 |
| yield.spike | 26 | 11% | 2.98 | 2 |
| collateral.idle-stability | 24 | 10% | 2.36 | 0 |
| yield.rewards | 24 | 10% | 4.95 | 0 |
| cap.collateral-not-rated | 23 | 9.9% | 8.16 | 0 |
| collateral.cap-grade-d | 22 | 9.5% | 0.89 | 0 |
| collateral.stability-depeg-collateral | 11 | 4.7% | 0.15 | 0 |
| cap.withdrawals-suspended | 10 | 4.3% | 15.36 | 0 |
| collateral.bad-debt-realized | 9 | 3.9% | 0.2 | 0 |
| collateral.stability-early-warning-collateral | 6 | 2.6% | 0.08 | 81 |
| collateral.stability-depeg-loan | 4 | 1.7% | 2.59 | 0 |
| collateral.unknown-share | 3 | 1.3% | 13.87 | 0 |
| cap.defaulted | 2 | 0.86% | 17.06 | 0 |
| cap.unrecognized-collateral | 2 | 0.86% | 8 | 0 |
| curator.unverified | 1 | 0.43% | 3.2 | 0 |
| curator.unknown | 1 | 0.43% | 2.67 | 0 |
| cap.red-warning | 1 | 0.43% | 23.26 | 0 |
| cap.active-depeg | 1 | 0.43% | 15.29 | 0 |
| cap.red-warning-info | 0 | 0% | – | 0 |
| collateral.collateral-not-rated | 0 | 0% | – | 0 |
| collateral.cap-grade-f | 0 | 0% | – | 0 |
| collateral.bad-debt-unrealized | 0 | 0% | – | 0 |
| collateral.price-glitch-collateral | 0 | 0% | – | 0 |
| cap.unrecognized-missing | 0 | 0% | – | 1 |
| collateral.warnings | 0 | 0% | – | 1 |

## Stablecoins non couverts par Pharos

| Actif | Clé | Exposition |
|---|---|---:|
| stakedao-frxsUSDS | 1:0x62923a64d7940be920fd5cdc27873ab8eec59f9f | $135k |
| PT-strUSD-26NOV2026 | 1:0x74299580811e1c3c1a2831db079ba0a8f513998f | $420 |
| PT-trUSD-26NOV2026 | 1:0x7191878f1fe834b28f4d0cead0e4375b814c4abb | $0 |

