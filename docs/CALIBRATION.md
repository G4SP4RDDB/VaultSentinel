# Calibration MorphoWatcher

Généré par `pnpm run calibrate` (snapshot du 2026-12-17T19:21:19.776Z, config 2026-12-27.2). Ne pas éditer à la main.

232 vaults, $4B de TVL, 385 marchés évalués.

Cohérence des notes : vérifiée pour tous les vaults et marchés.

## Distribution des lettres

| Lettre | Vaults | Part | TVL | Part de la TVL |
|---|---:|---:|---:|---:|
| A | 99 | 43% | $2.1B | 54% |
| B | 15 | 6.5% | $95M | 2.4% |
| C | 34 | 15% | $731.1M | 19% |
| D | 13 | 5.6% | $126.4M | 3.2% |
| E | 22 | 9.5% | $111.5M | 2.8% |
| Ungraded | 49 | 21% | $765.6M | 19% |

Lettre abaissée par la règle « jamais meilleure que le collatéral ou l’oracle » : 79 vault(s).

Poids proposés (collatéral/curateur/oracle) : 60/25/15. Lettres qui changeraient avec d’autres poids :

- 50/30/20 : 0
- 70/20/10 : 0

## Qualité des marchés

| Vérification | High | Middle | Low | Ungraded |
|---|---:|---:|---:|---:|
| Actif | 166 | 78 | 47 | 94 |
| Perte en cas de krach | 344 | 4 | 6 | 31 |
| Oracle | 320 | 64 | 0 | 1 |
| **Marché (les trois)** | 132 | 102 | 53 | 98 |

## Les 15 plus gros vaults

| Vault | TVL | Lettre | Global | Collatéral | Curateur | Oracle | High | Middle | Low | Ungraded | Retraits |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Sentora x Spark RLUSD (RLUSD, 1) | $500M | A | 100 | 100 | 100 | 100 | 100% | 0% | 0% | 0% | ouverts |
| Steakhouse High Yield USDC Edition (USDC, 8453) | $388.5M | Ungraded | – | – | 100 | 60 | 11% | 62% | 0% | 27% | ouverts |
| Paypal USD Main (PYUSD, 1) | $342M | C | 76 | 60 | 100 | 100 | 20% | 80% | 0% | 0% | ouverts |
| Sentora RLUSD Main (RLUSD, 1) | $266.8M | C | 76 | 60 | 100 | 100 | 47% | 49% | 4.4% | 0% | ouverts |
| Gauntlet USDC Prime (USDC, 8453) | $266.6M | A | 97.5 | 100 | 90 | 100 | 100% | 0.16% | 0% | 0% | ouverts |
| Steakhouse Prime USDC (USDC, 8453) | $208.4M | A | 100 | 100 | 100 | 100 | 100% | 0.1% | 0% | 0% | ouverts |
| Gauntlet USDC Prime (USDC, 8453) | $207M | A | 97.5 | 100 | 90 | 100 | 100% | 0.16% | 0% | 0% | ouverts |
| Steakhouse Prime EURCV (EURCV, 1) | $162.4M | A | 100 | 100 | 100 | 100 | 85% | 9.4% | 0% | 5.1% | ouverts |
| Grove x Steakhouse USDC (USDC, 8453) | $149.6M | A | 100 | 100 | 100 | 100 | 100% | 0% | 0% | 0% | ouverts |
| Steakhouse Prime USDC (USDC, 1) | $109.1M | A | 100 | 100 | 100 | 100 | 93% | 7.1% | 0% | 0% | ouverts |
| Steakhouse USDC (USDC, 8453) | $92M | A | 100 | 100 | 100 | 100 | 100% | 0.2% | 0% | 0% | ouverts |
| Gauntlet USDC Prime (USDC, 1) | $83.1M | A | 97.5 | 100 | 90 | 100 | 98% | 2.4% | 0% | 0% | ouverts |
| Sentora Huma PST Main (PYUSD, 1) | $74.5M | Ungraded | – | – | 100 | 100 | 5% | 0% | 0% | 95% | ouverts |
| Sentora PRIME Main (PYUSD, 1) | $74.5M | C | 76 | 60 | 100 | 100 | 5.1% | 95% | 0% | 0% | ouverts |
| Steakhouse USDT (USDT, 1) | $67.2M | A | 100 | 100 | 100 | 100 | 97% | 2.5% | 0% | 0% | ouverts |

## Ce qui met de l’argent en low (les 15 premiers sur 59)

| Marché | Montant | Vaults | Raison |
|---|---:|---:|---|
| PT-reUSD-20MAY2027/USDC | $22.2M | 9 | Withdrawals or redemptions of PT-reUSD-20MAY2027 are suspended. |
| savUSD/USDC | $15.7M | 2 | savUSD is a stablecoin with stability grade D. |
| USD3/USDC | $12.9M | 4 | Withdrawals or redemptions of USD3 are suspended. |
| FXRP/RLUSD | $11.9M | 1 | FXRP would be hard to sell: $8k traded per day, and the deposits are worth 2,347 days of trading. |
| reUSD/USDC | $11.5M | 13 | Withdrawals or redemptions of reUSD are suspended. |
| USD3/USDT | $10.3M | 2 | Withdrawals or redemptions of USD3 are suspended. |
| yoUSD/USDC | $8.7M | 2 | yoUSD is a stablecoin with stability grade D. |
| wsrUSD/USDC | $5.9M | 4 | wsrUSD is a stablecoin with stability grade D. |
| Fonds inactifs en wARS | $5.6M | 1 | wARS is trading below its peg (6.1% below at the worst point). |
| strUSD/USDC | $5.2M | 2 | strUSD is a stablecoin with stability grade D. |
| AA_FalconXUSDC/USDC | $3.3M | 9 | AA_FalconXUSDC is a stablecoin with stability grade D. |
| OETH/USDC | $3.1M | 3 | OETH would be hard to sell: $32k traded per day, and the deposits are worth 159 days of trading. |
| PT-apxUSD-11FEB2027/apxUSD | $2.9M | 1 | apxUSD is trading below its peg (18% below at the worst point). |
| cbADA/USDC | $2.6M | 6 | cbADA would be hard to sell: $32k traded per day, and the deposits are worth 206 days of trading. |
| PT-fxSAVE-29APR2027/USDC | $2.5M | 2 | Morpho does not recognize PT-fxSAVE-29APR2027 as a collateral asset. |

## Ce qui met de l’argent en ungraded (les 15 premiers sur 95)

| Marché | Montant | Vaults | Raison |
|---|---:|---:|---|
| mGLO/USDC | $98.3M | 7 | mGLO is a stablecoin without a stability grade. |
| PST/PYUSD | $70.8M | 1 | No trading volume was found for PST. |
| wFalconX/USDC | $37.3M | 13 | No trading volume was found for wFalconX. |
| PST/USDC | $19.7M | 4 | No trading volume was found for PST. |
| mF-ONE/USDC | $13.7M | 10 | mF-ONE is a stablecoin without a stability grade. |
| steakEURCV/USDC | $12.8M | 2 | The price history is too short to simulate a crash (0 days, 60 needed). |
| PRIME/USDC | $12.3M | 2 | The price history is too short to simulate a crash (16 days, 60 needed). |
| ONyc/USDC | $11M | 2 | The price history is too short to simulate a crash (16 days, 60 needed). |
| mM1-USD/USDC | $8.6M | 1 | No trading volume was found for mM1-USD. |
| savETH/WETH | $7.1M | 1 | No trading volume was found for savETH. |
| USPC/USDC | $7.1M | 2 | No trading volume was found for USPC. |
| EUTBL/EURCV | $7M | 1 | EUTBL is a stablecoin without a stability grade. |
| aguaUSDCgc/USDC | $6M | 2 | No trading volume was found for aguaUSDCgc. |
| v-wmtUSDC/USDC | $5.6M | 1 | No trading volume was found for v-wmtUSDC. |
| mGLOeuro/EURCV | $5.2M | 1 | No trading volume was found for mGLOeuro. |

## Retraits bloqués (sans effet sur la lettre)

15 vault(s) dont moins de 1% est retirable, soit $21.9M de TVL.

Parts globales, pondérées par la TVL : high 66%, middle 21%, low 3.5%, ungraded 9%.
