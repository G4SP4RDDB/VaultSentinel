# Calibration MorphoWatcher

Généré par `pnpm run calibrate` (snapshot du 2026-12-17T19:21:19.776Z, config 2026-12-27.3). Ne pas éditer à la main.

232 vaults, $4B de TVL, 385 marchés évalués.

Cohérence des notes : vérifiée pour tous les vaults et marchés.

## Distribution des lettres

| Lettre | Vaults | Part | TVL | Part de la TVL |
|---|---:|---:|---:|---:|
| A | 86 | 37% | $2.1B | 54% |
| B | 28 | 12% | $99.9M | 2.5% |
| C | 32 | 14% | $729.1M | 18% |
| D | 15 | 6.5% | $128.4M | 3.2% |
| E | 22 | 9.5% | $111.5M | 2.8% |
| Ungraded | 49 | 21% | $765.6M | 19% |

Lettre abaissée par la règle « jamais meilleure que le collatéral ou l’oracle » : 79 vault(s).

Lettre abaissée d’un cran par un curateur faible (score de 60 ou moins) : 15 vault(s).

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
| PT-reUSD-20MAY2027/USDC | $22.2M | 9 | Redemption of this asset is reported as suspended. Conversion into cash may be delayed. |
| savUSD/USDC | $15.7M | 2 | The external stability grade of this stablecoin is D. |
| USD3/USDC | $12.9M | 4 | Redemption of this asset is reported as suspended. Conversion into cash may be delayed. |
| FXRP/RLUSD | $11.9M | 1 | Market liquidity is very low. Liquidations may not cover the debt, exposing lenders to losses. |
| reUSD/USDC | $11.5M | 13 | Redemption of this asset is reported as suspended. Conversion into cash may be delayed. |
| USD3/USDT | $10.3M | 2 | Redemption of this asset is reported as suspended. Conversion into cash may be delayed. |
| yoUSD/USDC | $8.7M | 2 | The external stability grade of this stablecoin is D. |
| wsrUSD/USDC | $5.9M | 4 | The external stability grade of this stablecoin is D. |
| Fonds inactifs en wARS | $5.6M | 1 | This stablecoin is trading below its peg, with a maximum deviation of 6.1%. |
| strUSD/USDC | $5.2M | 2 | The external stability grade of this stablecoin is D. |
| AA_FalconXUSDC/USDC | $3.3M | 9 | The external stability grade of this stablecoin is D. |
| OETH/USDC | $3.1M | 3 | Market liquidity is very low. Liquidations may not cover the debt, exposing lenders to losses. |
| PT-apxUSD-11FEB2027/apxUSD | $2.9M | 1 | This stablecoin is trading below its peg, with a maximum deviation of 18%. |
| cbADA/USDC | $2.6M | 6 | Market liquidity is very low. Liquidations may not cover the debt, exposing lenders to losses. |
| PT-fxSAVE-29APR2027/USDC | $2.5M | 2 | Morpho flags this asset as unrecognized collateral. |

## Ce qui met de l’argent en ungraded (les 15 premiers sur 95)

| Marché | Montant | Vaults | Raison |
|---|---:|---:|---|
| mGLO/USDC | $98.3M | 7 | No stability grade is available for this stablecoin. Its quality cannot be assessed. |
| PST/PYUSD | $70.8M | 1 | No trading volume was found for this asset. Market liquidity cannot be assessed. |
| wFalconX/USDC | $37.3M | 13 | No trading volume was found for this asset. Market liquidity cannot be assessed. |
| PST/USDC | $19.7M | 4 | No trading volume was found for this asset. Market liquidity cannot be assessed. |
| mF-ONE/USDC | $13.7M | 10 | No stability grade is available for this stablecoin. Its quality cannot be assessed. |
| steakEURCV/USDC | $12.8M | 2 | The price history is too short (0 days, minimum: 60). The potential loss cannot be assessed. |
| PRIME/USDC | $12.3M | 2 | The price history is too short (16 days, minimum: 60). The potential loss cannot be assessed. |
| ONyc/USDC | $11M | 2 | The price history is too short (16 days, minimum: 60). The potential loss cannot be assessed. |
| mM1-USD/USDC | $8.6M | 1 | No trading volume was found for this asset. Market liquidity cannot be assessed. |
| savETH/WETH | $7.1M | 1 | No trading volume was found for this asset. Market liquidity cannot be assessed. |
| USPC/USDC | $7.1M | 2 | No trading volume was found for this asset. Market liquidity cannot be assessed. |
| EUTBL/EURCV | $7M | 1 | No stability grade is available for this stablecoin. Its quality cannot be assessed. |
| aguaUSDCgc/USDC | $6M | 2 | No trading volume was found for this asset. Market liquidity cannot be assessed. |
| v-wmtUSDC/USDC | $5.6M | 1 | No trading volume was found for this asset. Market liquidity cannot be assessed. |
| mGLOeuro/EURCV | $5.2M | 1 | No trading volume was found for this asset. Market liquidity cannot be assessed. |

## Retraits bloqués (sans effet sur la lettre)

15 vault(s) dont moins de 1% est retirable, soit $21.9M de TVL.

Parts globales, pondérées par la TVL : high 66%, middle 21%, low 3.5%, ungraded 9%.
