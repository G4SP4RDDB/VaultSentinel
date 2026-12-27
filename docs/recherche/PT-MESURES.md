# PT Pendle en collatéral : mesures de liquidité et de prix

> **Correction après relecture (17/12/2026, API Morpho à 17 h 45 UTC).** Les montants de PT-USD3-17DEC2026 ci-dessous viennent du snapshot du 16/12. Depuis, l'essentiel a été remboursé : la dette des trois marchés est passée de 24,6 M$ à environ 3,2 M$, et le collatéral de 32,5 M$ à environ 4,2 M de PT. La phrase « 0,59 M$ vendable sur 32,5 M$ » est donc dépassée : c'est environ 14 % du collatéral restant, soit une note F3 d'environ 37 et non 13. La dette sur PT-reUSD-20MAY2027 est restée stable, à environ 21,7 M$.

Étude quantitative du 2026-12-17. Lecture seule : aucune règle de score n'a été modifiée.
Le volet documentaire (conditions de rachat, oracles, incidents) est dans `PT-SECURITE.md`.

## À retenir

- **10 PT** dépassent 100 k$ de collatéral. Tous sont sur Ethereum (chainId 1). Total : **84,3 M$**.
- **2 PT sont échus** et toujours déposés : PT-USD3-17DEC2026 (32,5 M$, échu ce jour) et PT-reUSD-10DEC2026 (3,3 M$, échu depuis 7,7 jours).
- **Le PT n'est pas le goulot.** La première jambe (PT → jeton de sortie du SY) coûte moins de 0,7 % jusqu'à 1 M$ pour 8 PT sur 10. Le coût vient de la seconde jambe (jeton de sortie → USDC/USDT) et de la limite de sortie de Pendle.
- **USD3 est le cas le plus grave.** Le rachat du PT échu est exact (1 PT = 1,0000 USDC de USD3 à la valeur liquidative). Mais USD3 ne se rachète pas en USDC en ce moment (« ERC4626: redeem more than max »). Le marché secondaire de USD3 cote 3,3 % sous la valeur liquidative et perd 4,3 % à 1 M$, 34 % à 3 M$. Montant vendable avec moins de 2 % de perte : **0,59 M$ sur 32,5 M$**. L'oracle Morpho valorise à la valeur liquidative (≈ 1,000).
- **Les ordres à cours limité comptent beaucoup.** Ils multiplient la taille vendable à moins de 5 % par 1,3 à 4,8 (USDat 0,32 → 1,54 M$). Seul trUSD n'a aucun ordre acheteur (×1,0).
- **Le volume ne mesure pas la sortie des PT.** Volume 24 h ≈ 0 pour 4 PT dont la première jambe absorbe 0,26 à 2,15 M$.
- **Prix.** Le modèle prix ≈ (1 + taux implicite)^−T tient (pente médiane 0,98 sur 242 marchés). Le risque de taux est faible : 1ᵉʳ centile du rendement 1 jour dû au taux = −0,72 % au-delà de 180 jours, −0,09 % entre 7 et 14 jours. Les fortes baisses viennent du sous-jacent (apxUSD en dépeg, sUSDat, YU, eUSD).
- **Recommandation : F3 (devis de sortie à 2 %)**, avec ses limites (section 7). L'effet sur les vaults est faible : +1,3 point en moyenne, +4,0 au plus, 3 changements de note sur 17 vaults touchés.

## 1. Méthode

**Sélection.** Collatéral sommé par actif sur tous les marchés de `data/snapshot.json` (généré le 2026-12-16 16:28 UTC). Rapprochement avec les pools Pendle par l'adresse du PT (`chainId-adresse`), jamais par le symbole. Seuil : 100 k$. Les 10 PT retenus ont chacun un seul pool.

**Sources (toutes sans clé, récupérables chaque jour).**
- `GET /core/v2/markets/all` : échéance, liquidité du pool, volume 24 h, taux implicite, jetons de sortie. Copie du 2026-12-17 vers 17:14 UTC.
- `GET /core/v3/1/markets/{pool}/historical-data?time_frame=day` : prix quotidien du PT (USD), taux implicite, TVL du pool, volume. 1 CU par appel. 279 marchés : nos 29 PT (dont les petits) et 269 marchés « stables » échus sur Ethereum.
- `GET /core/v4/1/prices/{pt}/ohlcv?time_frame=day` : contrôle du prix et second volume.
- `GET /core/v1/prices/assets` : prix de référence de Pendle au moment du devis.
- `GET /core/v2/sdk/1/convert` (devis de transaction, 7 CU, 8 avec agrégateurs). Récepteur fictif `0x…dEaD`. Ce point d'accès GET est marqué obsolète au profit de `POST /v3/sdk/{chainId}/convert`.
- `GET /core/v2/limit-orders/book/1?market={pool}` : carnet d'ordres.

**Débit.** 721 appels, 2 771 CU, entre 17:16 et 17:51 UTC. Pause dès que le reste par minute passait sous 100 (moitié de 200). Aucun 429. Le client lit `x-computing-unit` et `x-ratelimit-remaining` à chaque appel.

**Ce que mesure `priceImpact`.** Vérifié sur 147 devis de première jambe :
`priceImpact = −(1 − montant reçu × prix du jeton reçu / (montant donné × prix du PT))`, avec les prix de `v1/prices/assets`. Écart maximal : 0,003 point de base. Il **inclut les frais** : à 1 k$, la perte vaut presque exactement les frais renvoyés (`fee.usd`), sauf siUSD (0,12 % de perte pour 0,014 % de frais : écart entre le prix Pendle et le pool). Ce n'est **pas** un écart avec l'oracle Morpho.

**Perte d'un devis.** `1 − (montant reçu × prix Pendle du jeton reçu) / montant en $`. Même référence pour les deux jambes. Pour la jambe 2, référence = prix Pendle du jeton de sortie et de l'actif prêté.

**Taille maximale à 2 % et 5 %.** Grille 1 k$, 100 k$, 300 k$, 1, 2, 3, 5, 10, 20 M$, puis le collatéral total. Arrêt au premier échec ou à plus de 5 %. Puis 4 pas de dichotomie géométrique par seuil. Précision : environ ±4 % de la taille. Un échec (« pool épuisé », « liquidité insuffisante », « limite de sortie ») compte comme une mesure : on ne peut pas vendre cette taille.

**Un devis est une photo.** Il vaut pour la minute où il a été pris. Contrôle : 19 devis repris 15 à 30 minutes plus tard (100 k$ et 1 M$). Écart maximal : 0,01 point. Les échecs se reproduisent.

**Limite de sortie de Pendle.** Depuis octobre 2026, chaque SY plafonne les sorties vers un autre jeton : environ max(1 M$ ; 10 % de l'offre) par heure, 25 M$ par heure et par chaîne. Notre récepteur fictif n'a aucun statut de « détenteur légitime ». La documentation Pendle dit qu'un collatéral saisi garde ce statut et que ces sorties sont débloquées « en général en quelques minutes ». Une taille bornée par cette limite est donc une **borne basse**.

## 2. Taille face à la liquidité

Collatéral : snapshot du 2026-12-16. Pool, volume 24 h et taux : `markets/all` du 2026-12-17. Volumes 7 j : moyenne des 7 derniers points quotidiens.

| PT (chainId 1) | Adresse | Échéance | Jours restants | Collatéral (M$) | Pool (M$) | Vol. 24 h (M$) | Vol. moy. 7 j v3 (M$) | Vol. moy. 7 j OHLCV (M$) | Coll./pool | Coll./vol. 24 h | Drapeau |
|---|---|---|---|---|---|---|---|---|---|---|---|
| USD3-17DEC2026 | `0x7f47c3e6…` | 2026-12-17 | -0,7 | 32,49 | 1,05 | 0,42 | 0,77 | 0,31 | 30,9 | 76 | **ÉCHU** |
| reUSD-20MAY2027 | `0x5fa2b8e7…` | 2027-05-20 | 153,3 | 24,62 | 3,55 | 0,30 | 1,58 | 0,40 | 6,9 | 81 |  |
| siUSD-7JAN2027 | `0x76543ac6…` | 2027-01-07 | 20,3 | 5,76 | 16,77 | 0,52 | 0,28 | 0,19 | 0,3 | 11 | échéance < 30 j |
| apyUSD-11FEB2027 | `0x60b1e75e…` | 2027-02-11 | 55,3 | 5,54 | 2,28 | 0,21 | 0,07 | 0,03 | 2,4 | 26 |  |
| apxUSD-11FEB2027 | `0x70a3b0fd…` | 2027-02-11 | 55,3 | 4,55 | 0,50 | 0,06 | 0,08 | 0,09 | 9,1 | 75 |  |
| reUSD-10DEC2026 | `0xecfafdc7…` | 2026-12-10 | -7,7 | 3,33 | 0,89 | 0,00 | — | 0,00 | 3,8 | ∞ (vol. 0) | **ÉCHU** |
| USDat-14JAN2027 | `0xba96292e…` | 2027-01-14 | 27,3 | 2,74 | 0,41 | 0,22 | 0,34 | 0,08 | 6,7 | 12 | échéance < 30 j |
| fxSAVE-29APR2027 | `0xc1ea9419…` | 2027-04-29 | 132,3 | 2,69 | 1,23 | 0,00 | 0,01 | 0,01 | 2,2 | ∞ (vol. 0) |  |
| sUSDat-14JAN2027 | `0x0b985c62…` | 2027-01-14 | 27,3 | 1,70 | 1,12 | 0,00 | 0,03 | 0,01 | 1,5 | 4588 | échéance < 30 j |
| trUSD-25FEB2027 | `0x93d246c1…` | 2027-02-25 | 69,3 | 0,84 | 0,65 | 0,00 | 0,00 | 0,00 | 1,3 | 608 |  |

- Les deux sources de volume ne concordent pas. Le volume v3 est 1,5 à 4 fois celui de l'OHLCV. Le v3 compte probablement aussi les échanges de YT qui passent par le pool : hypothèse, non vérifiée.
- Le pool de PT-USD3 vaut 1,05 M$ dans `markets/all` et 3,49 M$ dans l'historique du même jour. Source à vérifier.
- PT-siUSD est le seul PT dont le pool (16,8 M$) dépasse le collatéral.

## 3. Coût de sortie

### 3.1 Première jambe : PT → jeton de sortie du SY

Jeton de sortie = premier de `outputTokens` (le sous-jacent). Pour un PT échu, le devis est un **rachat** (`redeem-py`), pas une vente.

| PT | Mode | 1 k$ | 100 k$ | 300 k$ | 1 M$ | 3 M$ | Tout le collatéral | Max < 2 % | Max < 5 % | Ce qui bloque |
|---|---|---|---|---|---|---|---|---|---|---|
| USD3-17DEC2026 | rachat (échu) | 0,00 % | 0,00 % | 0,00 % | 0,00 % | limite de sortie | — | 2,64 | 2,64 | limite de sortie |
| reUSD-20MAY2027 | AMM + ordres | 0,11 % | 0,15 % | 0,16 % | 0,17 % | 0,17 % | — | 3,63 | 3,63 | limite de sortie |
| reUSD-20MAY2027 | AMM seul | 0,11 % | 0,23 % | 0,46 % | 1,11 % | pool épuisé | — | 1,83 | 2,51 | pool épuisé |
| siUSD-7JAN2027 | AMM + ordres | 0,12 % | 0,12 % | 0,13 % | 0,14 % | 0,17 % | 0,23 % | tout (5,76) | tout (5,76) | rien jusqu’au collatéral total |
| siUSD-7JAN2027 | AMM seul | 0,12 % | 0,12 % | 0,13 % | 0,15 % | 0,20 % | 0,27 % | tout (5,76) | tout (5,76) | rien jusqu’au collatéral total |
| apyUSD-11FEB2027 | AMM + ordres | 0,07 % | 0,08 % | 0,09 % | 0,65 % | — | — | 1,09 | 1,09 | liquidité insuffisante |
| apyUSD-11FEB2027 | AMM seul | 0,07 % | 0,15 % | 0,32 % | pool épuisé | — | — | 0,80 | 0,80 | pool épuisé |
| apxUSD-11FEB2027 | AMM + ordres | 0,05 % | 0,29 % | 0,66 % | liquidité insuffisante | — | — | 0,41 | 0,41 | liquidité insuffisante |
| apxUSD-11FEB2027 | AMM seul | 0,07 % | 0,59 % | pool épuisé | — | — | — | 0,26 | 0,26 | pool épuisé |
| reUSD-10DEC2026 | rachat (échu) | 0,00 % | -0,00 % | -0,00 % | 0,00 % | 0,00 % | 0,00 % | tout (3,33) | tout (3,33) | rien jusqu’au collatéral total |
| USDat-14JAN2027 | AMM + ordres | 0,01 % | 0,07 % | 0,07 % | 0,07 % | — | — | 1,54 | 1,54 | liquidité insuffisante |
| USDat-14JAN2027 | AMM seul | 0,01 % | 0,22 % | 0,58 % | pool épuisé | — | — | 0,32 | 0,32 | pool épuisé |
| fxSAVE-29APR2027 | AMM + ordres | 0,07 % | 0,12 % | 0,13 % | 0,18 % | — | liquidité insuffisante | 2,15 | 2,15 | liquidité insuffisante |
| fxSAVE-29APR2027 | AMM seul | 0,07 % | 0,36 % | 0,92 % | pool épuisé | — | — | 0,59 | 0,69 | pool épuisé |
| sUSDat-14JAN2027 | AMM + ordres | 0,02 % | 0,03 % | 0,08 % | 0,68 % | — | liquidité insuffisante | 1,22 | 1,22 | liquidité insuffisante |
| sUSDat-14JAN2027 | AMM seul | 0,02 % | 0,21 % | 0,45 % | pool épuisé | — | — | 0,93 | 0,93 | pool épuisé |
| trUSD-25FEB2027 | AMM + ordres | 0,06 % | 0,18 % | pool épuisé | — | — | — | 0,26 | 0,26 | pool épuisé |
| trUSD-25FEB2027 | AMM seul | 0,06 % | 0,18 % | pool épuisé | — | — | — | 0,26 | 0,26 | pool épuisé |

### 3.2 Seconde jambe : jeton de sortie → actif prêté

Agrégateurs KyberSwap et OKX via Pendle. Pour siUSD, fxSAVE et USD3, le SY sait aussi sortir directement en USDC :
- siUSD → USDC via le SY : 0,02 % à 100 k$, 0,07 % à 3 M$, échec au total (« contract rejected »).
- fxSAVE → USDC via le SY : 1,12 % à 100 k$, 1,18 % à 1 M$, échec au total. La jambe fxSAVE → USDC coûte 1,00 % à plat, ce qui ressemble à des frais de rachat.
- USD3 → USDC via le SY : **échec dès 100 k$** (« ERC4626: redeem more than max »). USD3 n'a pas de liquidité de rachat immédiate.

| PT | Sortie → actif prêté | 100 k$ | 300 k$ | 500 k$ | 1 M$ | 2 M$ | 3 M$ | 5 M$ | 10 M$ | Tout |
|---|---|---|---|---|---|---|---|---|---|---|
| USD3-17DEC2026 | USD3 → USDC | 0,01 % | 0,20 % | 1,23 % | 4,34 % | 7,88 % | 33,71 % | — | — | 94,56 % |
| USD3-17DEC2026 | USD3 → USDT | 0,01 % | 0,20 % | 1,22 % | 4,33 % | 8,25 % | 34,93 % | — | — | échec agrégateur |
| reUSD-20MAY2027 | reUSD → USDC | 0,05 % | 0,05 % | 0,06 % | 0,06 % | 0,07 % | 0,08 % | 0,11 % | 10,65 % | 64,00 % |
| reUSD-20MAY2027 | reUSD → USDT | 0,05 % | 0,05 % | 0,05 % | 0,06 % | 0,07 % | 0,08 % | 0,10 % | 10,64 % | 63,70 % |
| siUSD-7JAN2027 | iUSD → USDC | -0,11 % | -0,11 % | -0,11 % | -0,11 % | -0,11 % | -0,11 % | 1,31 % |  | 1,70 % |
| apyUSD-11FEB2027 | apyUSD → apxUSD | 0,37 % | 1,25 % | 1,52 % | 1,61 % | 3,92 % | 5,85 % | 10,15 % |  | 11,07 % |
| apyUSD-11FEB2027 | apyUSD → USDC | 0,41 % | 1,95 % | 6,64 % | 33,87 % | 74,17 % | — | — |  | échec agrégateur |
| apxUSD-11FEB2027 | apxUSD → USDC | 0,01 % | 1,33 % | 5,94 % | 33,11 % | 65,86 % | — |  |  | 84,39 % |
| reUSD-10DEC2026 | reUSD → USDC | 0,05 % | 0,05 % | 0,05 % | 0,06 % | 0,07 % | 0,08 % |  |  | 0,09 % |
| USDat-14JAN2027 | USDat (sortie du SY) → USDC | 0,07 % | 0,57 % | 1,92 % | 13,43 % | 50,53 % |  |  |  | 63,41 % |
| USDat-14JAN2027 | USDat (sortie du SY) → USDT | 0,07 % | 0,57 % | 1,90 % | 13,43 % | 50,44 % |  |  |  | 63,41 % |
| fxSAVE-29APR2027 | fxSAVE → USDC | 0,82 % | 1,00 % | 1,00 % | 1,00 % | 1,00 % |  |  |  | 1,00 % |
| sUSDat-14JAN2027 | sUSDat → USDC | 1,07 % | 4,33 % | 10,55 % | 39,06 % |  |  |  |  | 62,16 % |
| trUSD-25FEB2027 | trUSD (sortie du SY) → USDC | 0,02 % | 4,84 % | 44,16 % |  |  |  |  |  | — |

La perte négative de iUSD → USDC (−0,11 %) veut dire que Pendle valorise iUSD un peu sous le prix obtenu.

### 3.3 Ce que le carnet d'ordres ajoute

Côté acheteur de PT = `shortYieldEntries` (parier sur une baisse du taux, c'est acheter du PT). Ces ordres sont tous au-dessus du taux implicite courant, ce qui confirme le sens. Tailles en unités de PT, converties au prix Pendle. Profondeur à x % = ordres dont le prix est à moins de x % du prix courant, avec Δprix ≈ 1 − ((1+y₀)/(1+y))^T.

| PT | Ordres acheteurs de PT | Profondeur ≤ 1 % (M$) | ≤ 2 % | ≤ 5 % | Max AMM seul < 5 % (M$) | Max AMM + ordres < 5 % (M$) | AMM seul + carnet ≤ 2 % |
|---|---|---|---|---|---|---|---|
| reUSD-20MAY2027 | 10 | 10,17 | 10,17 | 11,41 | 2,51 | 3,63 | 12,68 |
| siUSD-7JAN2027 | 5 | 2,97 | 2,97 | 2,97 | 5,76 | 5,76 | 8,73 |
| apyUSD-11FEB2027 | 6 | 0,28 | 0,28 | 0,28 | 0,80 | 1,09 | 1,08 |
| apxUSD-11FEB2027 | 15 | 0,16 | 0,16 | 0,16 | 0,26 | 0,41 | 0,42 |
| USDat-14JAN2027 | 6 | 1,23 | 1,23 | 1,23 | 0,32 | 1,54 | 1,56 |
| fxSAVE-29APR2027 | 8 | 1,49 | 1,49 | 1,49 | 0,69 | 2,15 | 2,18 |
| sUSDat-14JAN2027 | 6 | 0,25 | 0,29 | 0,29 | 0,93 | 1,22 | 1,22 |
| trUSD-25FEB2027 | 0 | 0,00 | 0,00 | 0,00 | 0,26 | 0,26 | 0,26 |

**Contrôle croisé.** « Max AMM seul + carnet à 2 % » retrouve « max AMM + ordres » à ±5 % pour apyUSD, apxUSD, USDat, fxSAVE, sUSDat et trUSD. Pour reUSD-20MAY2027 et siUSD, la mesure s'arrête avant le carnet : limite de sortie pour reUSD, collatéral entièrement vendu pour siUSD. Les carnets de USD3 et reUSD-10DEC2026 n'existent plus (404, PT échus).

## 4. Historique des prix

Prix quotidien du PT en USD à 00:00 UTC (`historical-data`). Rendements entre jours consécutifs, seulement quand le pool dépasse 500 k$ aux deux dates, pour écarter les pools presque vides. Échantillon : **242 marchés** avec au moins 10 rendements, dont 230 échus, **24 102 rendements**, de 2023-03 à 2026-12.

**Décomposition.** Prix modèle en actif comptable : m = (1 + y)^−τ. Rendement du PT = Δln m (taux + passage du temps) + reste (sous-jacent en USD). « Taux » = −τ × Δln(1 + y).

### 4.1 Nos PT

| PT | Rendements (jours) | Période | Vol. annualisée | dont taux | dont sous-jacent | Part de variance due au taux | Pire 1 j | Pire 7 j | Pente prix/taux |
|---|---|---|---|---|---|---|---|---|---|
| USD3-17DEC2026 | 188 | 2026-06-12 → 2026-12-16 | 6,14 % | 2,19 % | 5,71 % | 13 % | -1,25 % | -1,59 % | 1,03 |
| reUSD-20MAY2027 | < 10 | — | — | — | — | — | — | — | — |
| siUSD-7JAN2027 | 80 | 2026-09-29 → 2026-12-17 | 1,18 % | 1,16 % | 0,17 % | 98 % | -0,36 % | -0,41 % | 1,00 |
| apyUSD-11FEB2027 | 47 | 2026-11-01 → 2026-12-17 | 42,39 % | 1,71 % | 42,36 % | 0 % | -10,85 % | -15,27 % | 0,98 |
| apxUSD-11FEB2027 | 23 | 2026-11-07 → 2026-12-02 | 17,23 % | 3,52 % | 16,25 % | 4 % | -1,99 % | -4,31 % | 1,83 |
| reUSD-10DEC2026 | 174 | 2026-06-19 → 2026-12-09 | 1,50 % | 1,16 % | 0,73 % | 72 % | -0,29 % | -0,41 % | 1,14 |
| USDat-14JAN2027 | 107 | 2026-08-26 → 2026-12-10 | 1,67 % | 1,70 % | 0,59 % | 89 % | -0,31 % | -0,65 % | 0,92 |
| fxSAVE-29APR2027 | 49 | 2026-10-30 → 2026-12-17 | 1,09 % | 1,14 % | 0,27 % | 95 % | -0,13 % | -0,26 % | 0,93 |
| sUSDat-14JAN2027 | 104 | 2026-08-29 → 2026-12-17 | 23,95 % | 1,72 % | 23,92 % | 1 % | -6,96 % | -13,30 % | 0,74 |
| trUSD-25FEB2027 | 21 | 2026-11-27 → 2026-12-17 | 0,50 % | 0,27 % | 0,34 % | 38 % | -0,05 % | -0,05 % | 1,37 |

- PT-reUSD-20MAY2027 : 24 rendements seulement, pool sous 500 k$ au début. Sans filtre : vol. 5,5 %, pire 1 j −0,46 %, pire 7 j −0,67 %, presque tout dû au taux.
- PT-apxUSD-11FEB2027 : le filtre coupe la série au 2026-12-02, avant le dépeg. Sans filtre : 65 rendements, vol. 36,9 %, pire 1 j −10,5 %, pire 7 j −15,3 %.
- **Contrôle croisé avec `priceHistory` du snapshot** (mêmes jours) : écart médian 0,04 % à 0,09 % pour reUSD, USDat, trUSD, fxSAVE et siUSD. Écart médian 0,56 % à 0,66 % pour apyUSD, apxUSD, sUSDat et USD3 (pointes à 12,9 %, 11,7 %, 4,5 % et 2,0 %). Pour USD3, Pendle prend le prix de marché de USD3, Morpho la valeur liquidative.

### 4.2 Le modèle de prix tient

Pente de la régression (rendement du PT hors passage du temps) sur (rendement dû au taux) : médiane **0,98**, 10ᵉ centile 0,45, 90ᵉ centile 1,08 (242 marchés). Le prix suit donc bien (1 + y)^−τ. Les pentes basses viennent des marchés où le sous-jacent bouge beaucoup.

### 4.3 La volatilité baisse avec l'échéance

Groupé sur l'échantillon. Δy = variation quotidienne du taux implicite, en points.

| Jours restants | Rendements | Écart-type de Δy / jour | Vol. annualisée due au taux | 1ᵉʳ centile du rendement 1 j | 1ᵉʳ centile dû au taux | Vol. totale (médiane par marché) |
|---|---|---|---|---|---|---|
| > 180 | 958 | 0,35 pt | 3,65 % | −2,39 % | −0,72 % | 5,27 % |
| 90-180 | 5 874 | 0,60 pt | 3,78 % | −0,67 % | −0,62 % | 2,84 % |
| 30-90 | 11 534 | 1,03 pt | 3,72 % | −0,46 % | −0,34 % | 1,57 % |
| 14-30 | 3 215 | 2,05 pt | 2,27 % | −0,33 % | −0,21 % | 0,84 % |
| 7-14 | 1 402 | 2,59 pt | 1,56 % | −0,24 % | −0,09 % | 0,59 % |
| < 7 | 1 175 | non fiable | non fiable | −0,30 % | −0,15 % | 0,51 % |

- Le taux implicite bouge plus près de l'échéance, mais la durée baisse plus vite. Le risque de taux sur le prix diminue donc.
- Sous 7 jours, le taux implicite affiché devient très bruité (écart-type > 100 points) : la décomposition n'a plus de sens. Le prix, lui, reste calme.
- Sur 102 baisses de plus de 1 % en un jour, 25 seulement viennent surtout du taux. Les pires baisses de l'échantillon viennent toutes du sous-jacent : YU (−32,6 % en 1 j, 2025), apyUSD (−11,5 %), eUSD (−7,4 %), sUSDat (−7,2 %). 4 marchés sur 242 ont perdu plus de 5 % en 7 jours.

## 5. Oracle Morpho face au prix de vente

Oracle : prix du snapshot (actif prêté par unité de PT). Vente : meilleur devis PT → actif prêté (agrégateurs + ordres, ou sortie directe du SY), en unités d'actif prêté par PT.
LIF = min(1,15 ; 1 / (0,3 × LLTV + 0,7)). Gain du liquidateur = LIF × vente / oracle − 1. Marge avant mauvaise dette pour une position à LTV = LLTV : vente / oracle / LLTV − 1.

| Marché | LLTV | LIF | Oracle | Vente 100 k$ | Écart | Vente 1 M$ | Écart | Gain du liquidateur à 1 M$ | Marge avant mauvaise dette à 1 M$ |
|---|---|---|---|---|---|---|---|---|---|
| reUSD-20MAY2027/USDC | 91,5 % | 1,026 | 0,9657 | 0,9601 | -0,57 % | 0,9598 | -0,60 % | 2,00 % | 8,63 % |
| USD3-17DEC2026/USDC | 86,0 % | 1,044 | 0,9998 | 0,9675 | -3,23 % | 0,9249 | -7,49 % | -3,44 % | 7,57 % |
| USD3-17DEC2026/USDT | 91,5 % | 1,026 | 1,0008 | 0,9684 | -3,24 % | 0,9258 | -7,50 % | -5,08 % | 1,09 % |
| USD3-17DEC2026/USDC | 86,0 % | 1,044 | 0,9997 | 0,9675 | -3,22 % | 0,9249 | -7,48 % | -3,43 % | 7,58 % |
| siUSD-7JAN2027/USDC | 86,0 % | 1,044 | 0,9912 | 0,9956 | 0,44 % | 0,9954 | 0,42 % | 4,83 % | 16,77 % |
| reUSD-10DEC2026/USDC | 91,5 % | 1,026 | 1,0000 | 0,9968 | -0,32 % | 0,9967 | -0,33 % | 2,27 % | 8,93 % |
| apyUSD-11FEB2027/USDC | 86,0 % | 1,044 | 0,8728 | 0,8854 | 1,44 % | 0,5797 | -33,58 % | -30,67 % | -22,77 % |
| apxUSD-11FEB2027/apxUSD | 94,5 % | 1,017 | 0,9691 | 0,9786 | 0,98 % | échec | — | — | — |
| USDat-14JAN2027/USDC | 91,5 % | 1,026 | 0,9963 | 0,9949 | -0,14 % | 0,8536 | -14,32 % | -12,07 % | -6,36 % |
| fxSAVE-29APR2027/USDC | 91,5 % | 1,026 | 0,9667 | 0,9818 | 1,56 % | 0,9795 | 1,32 % | 3,98 % | 10,74 % |
| apyUSD-11FEB2027/apxUSD | 91,5 % | 1,026 | 0,9691 | 0,9607 | -0,87 % | 0,9433 | -2,67 % | -0,12 % | 6,37 % |
| apxUSD-11FEB2027/USDC | 86,0 % | 1,044 | 0,8728 | 0,9021 | 3,36 % | échec | — | — | — |
| sUSDat-14JAN2027/USDC | 91,5 % | 1,026 | 0,8492 | 0,9203 | 8,37 % | 0,5572 | -34,39 % | -32,67 % | -28,29 % |
| trUSD-25FEB2027/USDC | 94,5 % | 1,017 | 0,9759 | 0,9768 | 0,10 % | échec | — | — | — |
| reUSD-20MAY2027/USDT | 91,5 % | 1,026 | 0,9657 | 0,9610 | -0,48 % | 0,9607 | -0,51 % | 2,09 % | 8,73 % |
| USDat-14JAN2027/USDT | 91,5 % | 1,026 | 0,9974 | 0,9958 | -0,16 % | 0,8544 | -14,34 % | -12,09 % | -6,38 % |

- **USD3** : à 100 k$, le gain du liquidateur est de +1,0 % (LLTV 86 %) mais de −0,7 % sur le marché USDT à 91,5 %. Personne n'a intérêt à liquider ce marché, même pour 100 k$. À 1 M$, toutes les liquidations perdent de l'argent.
- **apyUSD/USDC, USDat, sUSDat** : la vente de 1 M$ coûte 14 % à 34 %. Une position à la LLTV laisserait une mauvaise dette si elle était liquidée d'un bloc. Une liquidation en tranches de 100 k$ reste rentable.
- **sUSDat** et **apxUSD/USDC** : l'oracle est **sous** le marché (−8,4 % et −3,4 % à 100 k$). C'est plus prudent pour le prêteur, mais l'emprunteur peut être liquidé sans que le prix de marché ait baissé.
- Pour siUSD, fxSAVE et reUSD, l'écart reste sous 0,6 % et la marge dépasse 8 %.

## 6. Formules testées

Toutes donnent une note de liquidité 0-100 qui remplace « 0, volume introuvable ». Elles utilisent uniquement des données Pendle récupérables chaque jour sans clé.

- **F1 : volume Pendle dans la règle actuelle.** R = collatéral / volume, note = 100 × 0,5^√R. Volume = moyenne 7 j de `historical-data` (variante : 24 h de `markets/all`).
- **F2 : profondeur.** Même courbe avec R = collatéral / (liquidité du pool + ordres acheteurs à moins de 2 %). Variante sans carnet.
- **F3 : devis de sortie.** S = plus grande taille vendable PT → actif prêté avec une perte totale (jambe 1 + jambe 2) de 2 % au plus. Pour un PT échu, jambe 1 = rachat. Note = 100 × min(1 ; S / collatéral)^0,5, puis moyenne pondérée par le collatéral de chaque actif prêté. Coût : environ 25 devis × 7 CU par PT et par jour, soit environ 1 750 CU par jour pour 10 PT (quota : 200 000 par semaine).

### 6.1 Notes par PT

| PT | Collatéral (M$) | S 2 % par actif prêté (M$) | Règle actuelle | F1 vol. 7 j | F1 vol. 24 h | F2 pool + carnet | F2 sans carnet | F3 devis 2 % | F3 1 % | F3 5 % | F3 k = 1 | F3 courbe actuelle |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| USD3-17DEC2026 | 32,49 | USDC 0,59, USDT 0,59 | 0 | 1 | 0 | 2 | 2 | 13 | 12 | 19 | 2 | 1 |
| reUSD-20MAY2027 | 24,62 | USDC 3,58, USDT 3,58 | 0 | 6 | 0 | 40 | 16 | 38 | 38 | 38 | 15 | 16 |
| siUSD-7JAN2027 | 5,76 | USDC 5,76 | 0 | 4 | 10 | 69 | 67 | 100 | 84 | 100 | 100 | 50 |
| apyUSD-11FEB2027 | 5,54 | apxUSD 0,64, USDC 0,29 | 0 | 0 | 3 | 36 | 34 | 28 | 17 | 35 | 8 | 9 |
| apxUSD-11FEB2027 | 4,55 | apxUSD 0,40, USDC 0,30 | 0 | 1 | 0 | 16 | 12 | 28 | 24 | 29 | 8 | 8 |
| reUSD-10DEC2026 | 3,33 | USDC 3,31 | 0 | 0 | 0 | 26 | 26 | 100 | 100 | 100 | 99 | 50 |
| USDat-14JAN2027 | 2,74 | USDC 0,49, USDT 0,49 | 0 | 14 | 9 | 41 | 17 | 43 | 35 | 46 | 18 | 20 |
| fxSAVE-29APR2027 | 2,69 | USDC 2,10 | 0 | 0 | 0 | 50 | 36 | 88 | 23 | 89 | 78 | 46 |
| sUSDat-14JAN2027 | 1,70 | USDC 0,13 | 0 | 0 | 0 | 47 | 43 | 28 | 0 | 43 | 8 | 8 |
| trUSD-25FEB2027 | 0,84 | USDC 0,15 | 0 | 0 | 0 | 46 | 46 | 42 | 38 | 56 | 18 | 19 |

S est interpolé (log-linéaire) entre les devis mesurés. Au-delà du dernier devis réussi, la perte est inconnue et compte comme un échec.

### 6.2 Effet sur les vaults

Moteur de score copié tel quel (`packages/core/src` à 17:24 UTC, lecture seule). Contrôle : la copie reproduit `data/scores.json` sur les 232 vaults, à 0,01 point près. La note de chaque PT est injectée sous forme de volume équivalent. 17 vaults bougent de plus de 0,05 point.

| Scénario | Δ moyen | Δ max | Changements de note |
|---|---|---|---|
| F1 vol. 7 j | +0,17 | +0,68 | 0 |
| F1 vol. 24 h | +0,06 | +0,32 | 0 |
| F2 pool + carnet | +1,12 | +4,14 | 2 (Pendle Ecosystem USDC B+→A-, Wintermute USDC Select B+→A-) |
| F2 sans carnet | +0,66 | +2,11 | 1 |
| F2 demi-ratio 0,5 / 2 | +0,82 / +1,40 | +2,82 / +5,44 | 1 / 3 |
| **F3 2 %** | **+1,27** | **+4,00** | **3** (les deux ci-dessus, KPK USDC Yield B-→B) |
| F3 1 % / 5 % | +1,12 / +1,34 | +4,00 / +4,00 | 3 / 3 |
| F3 exposant 1 | +0,73 | +3,16 | 2 |
| F3 avec la courbe actuelle | +0,55 | +1,70 | 1 |
| F3 sans limite de sortie | +1,27 | +4,00 | 3 |
| Historique reconstruit seul | +0,79 | +5,15 | 2 |
| F3 + historique reconstruit | +1,88 | +9,15 | 5 (Pendle Ecosystem USDC B+→A) |

| Vault | Base | F1 7 j | F2 | F3 | F3 + historique |
|---|---|---|---|---|---|
| Pendle Ecosystem USDC (1:0x55c1…) | 78,8 B+ | 79,5 B+ | 83,0 A- | 82,8 A- | 88,0 A |
| Yearn OG USDC (1:0xf9bd…) | 81,3 A- | 81,4 A- | 83,4 A- | 84,4 A- | 84,4 A- |
| Pendle Ecosystem High Yield USDC (1:0xcf60…) | 76,5 B+ | 76,9 B+ | 79,0 B+ | 79,4 B+ | 81,6 A- |
| Yearn OG USDC (1:0xb885…) | 81,2 A- | 81,3 A- | 82,7 A- | 83,4 A- | 83,4 A- |
| Saturn Confidential Tokenized Equity Vault | 70,5 B | 70,9 B | 72,9 B | 72,5 B | 72,5 B |
| Re Ecosystem Vault | 81,8 A- | 82,1 A- | 83,3 A- | 83,3 A- | 83,9 A- |
| RockawayX Confidential RWA USDC | 78,1 B+ | 78,4 B+ | 79,6 B+ | 79,5 B+ | 80,1 A- |
| KPK USDC Yield | 69,1 B- | 69,2 B- | 70,0 B- | 70,4 B | 70,3 B |
| Flowdesk Confidential High Yield USDT | 62,0 C+ | 62,1 C+ | 62,1 C+ | 62,7 C+ | 62,7 C+ |
| Gauntlet USDC Core | 80,8 A- | 80,9 A- | 81,5 A- | 81,5 A- | 82,3 A- |
| 7 autres vaults | | | | | +0,0 à +0,5 |

**Historique reconstruit.** Pour un PT à historique court, on prolonge vers le passé : prix du sous-jacent (snapshot) × (1 + y₀)^−τ, y₀ = premier taux implicite connu. Une première version a importé une pointe d'un jour dans le prix de siUSD (1,047 → 1,358 → 1,049 le 2026-01-12). Résultat : un faux choc de −23 % en 7 jours et −8,4 points pour Yearn OG. Un filtre (point à plus de 5 % de ses deux voisins quand ceux-ci concordent à 1 %) a retiré cette pointe et une autre sur apyUSD. Non applicable à apxUSD (aucun jour commun) ni à trUSD (sous-jacent absent du snapshot).

### 6.3 Résultats absurdes

**F1 (volume).**
- Toutes les notes restent entre 0 et 14 : le volume quotidien des PT est minuscule face au collatéral. Rien ne change par rapport à aujourd'hui.
- reUSD-10DEC2026 a 0 alors qu'il se rachète en entier et se vend en USDC à 0,09 % de perte.
- sUSDat : 370 $ de volume 24 h pour 1,2 M$ vendables sur Pendle.
- Les deux sources de volume Pendle diffèrent d'un facteur 1,5 à 4.

**F2 (pool + carnet).**
- Ne voit pas la seconde jambe. apyUSD a 36 alors qu'1 M$ vers USDC coûte 34 %. sUSDat a 47 alors que 300 k$ vers USDC coûtent 4,3 %.
- Ne voit pas l'échéance. reUSD-10DEC2026 a 26 alors qu'il se rachète sans perte.
- Le carnet peut disparaître en une transaction. Avec le carnet, reUSD-20MAY2027 passe de 16 à 40.

**F3 (devis).**
- USD3 passe de 0 à 13. Un PT échu sur un jeton sans rachat gagne des points. C'est vrai pour toutes les formules : la règle actuelle (0) est déjà le plancher.
- Effet de seuil. À 1 %, fxSAVE tombe de 88 à 23 (frais fixe de 1 % sur fxSAVE → USDC) et sUSDat de 28 à 0.
- La limite de sortie borne reUSD-20MAY2027 à 3,6 M$ pour un portefeuille anonyme. Avec 10 M$ d'ordres à moins de 1 %, un liquidateur reconnu pourrait vendre plus : la note serait alors d'environ 64 au lieu de 38 (non mesuré).
- Le numérateur est le collatéral total. Une liquidation réelle ne vend que la part des positions touchées.
- Avec la courbe actuelle (R = collatéral / S), la note ne peut pas dépasser 50, car S est mesuré jusqu'au collatéral total au plus. D'où le choix de min(1 ; S / C)^0,5.

## 7. Recommandation

**F3, à quatre conditions.**
1. S inclut les deux jambes et la sortie directe du SY quand elle existe. Sans la seconde jambe, USD3, USDat, sUSDat et apyUSD/USDC paraissent liquides.
2. Lisser : médiane des S quotidiens sur 7 jours, pour ne pas suivre un ordre posé ou retiré une heure.
3. Signaler la borne. Si S est borné par la limite de sortie, le dire dans l'alerte et ne pas présenter S comme un plafond de marché.
4. Migrer vers `POST /v3/sdk/{chainId}/convert` : le GET est obsolète.

**Ce que F3 ne règle pas.** Il ne remplace pas une alerte sur les PT échus dont le jeton sous-jacent ne se rachète pas (USD3) ou sur les oracles éloignés du marché (sUSDat, apxUSD/USDC). L'effet sur les notes reste faible (+4 points au plus), parce que la liquidité ne pèse que 30 points au plus par marché. Le risque mesuré ici tient surtout dans la seconde jambe, l'échéance et l'oracle. Une note de liquidité seule ne les capte pas.

**Prix.** Pas de nouvelle formule nécessaire : le risque de taux est petit et la volatilité du rapport PT/prêt capte déjà le sous-jacent. L'historique reconstruit comble les historiques courts (pénalité « historique insuffisant » sur 16 marchés PT), mais seulement avec le filtre de pointes. Sans filtre, il importe les erreurs de prix du sous-jacent.

## 8. Limites

- Une seule journée de devis (17:16-17:51 UTC), reprise une fois 15 à 30 minutes plus tard. Rien sur la stabilité d'un jour à l'autre.
- Le collatéral vient du snapshot de la veille (2026-12-16 16:28 UTC).
- Les devis simulent une vente d'un seul bloc. Les liquidations Morpho se font souvent en tranches, et la limite de sortie se recharge en une heure.
- Les prix de référence sont ceux de Pendle. Pour USD3 (marché) et siUSD (iUSD), ils diffèrent d'autres sources.
- Le seuil de 500 k$ de pool écarte une partie de l'histoire (début de reUSD-20MAY2027, dépeg d'apxUSD).
- L'échantillon historique compte surtout des stablecoins à rendement. Rien sur les PT d'ETH ou de BTC.

## 9. Fichiers

Scripts et données brutes : `/private/tmp/claude-501/s/834056368565/scratchpad/pt-study/` (dossier temporaire, peut être effacé).
- `pendle.mjs` (client à débit limité), `quotes.mjs` et `supp.mjs` (devis), `fetch-hist.mjs` (historiques), `hist.mjs` et `hist2.mjs` (analyse), `book.mjs`, `summarize.mjs`, `formulas.mjs`, `tables.mjs`, `core/effect.ts` (effet sur les vaults).
- Brut : `quotes.jsonl`, `supp.jsonl`, `hist/` (279 fichiers), `ohlcv/`, `calls.log` (721 appels avec CU et reste).
