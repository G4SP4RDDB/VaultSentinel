# Sécurité d'un PT Pendle comme collatéral sur Morpho

> Version du 2026-12-17.

## En bref

- Un PT est d'abord aussi sûr que son sous-jacent. Les chutes à deux chiffres mesurées sont liées à l'actif (USD0++, apxUSD), pas au taux.
- Aucune grosse perte de prêteur Morpho due à un PT n'a été trouvée : environ 6 750 $ de bad debt réalisée sur 502 marchés.
- Le point faible est la sortie. Sur quatre des six PT testés le 17/12/2026, le marché n'absorbe qu'une petite part du collatéral déposé sur Morpho.
- Les PT **ont** un AMM, celui de Pendle. Mais le carnet d'ordres compte vraiment, et il peut porter l'essentiel de la profondeur.
- Le type d'oracle décide qui perd en cas d'écart : l'emprunteur (TWAP) ou le prêteur (prix linéaire, fixe ou NAV).

Trois niveaux de preuve sont distingués : **[Fait]** lu dans une source primaire ou mesuré, **[Avis]** opinion d'une équipe de risque, **[Déduction]** raisonnement de ce rapport. Les numéros [S1], [M1]… renvoient aux sources et aux mesures en fin de document.

## 1. Que rembourse un PT ?

**[Fait]** À l'échéance, 1 PT donne droit à 1 unité d'**accounting asset**, pas à 1 yield token. « PT is redeemable 1:1 for the accounting asset, NOT the underlying asset » [S1]. Exemple de la doc : 1 PT-ezETH vaut 1 ETH d'ezETH, pas 1 ezETH.

**[Fait]** Ce que le contrat verse réellement est du **SY**, l'enveloppe du yield token. La quantité est `SY = PT / PY index` [S2]. Le PT ne verse donc jamais de dollars. Il verse un jeton qui est censé valoir 1 accounting asset.

**[Fait]** Pendle le dit aussi : « Pendle can not provide a perfect PT to Asset price because Asset price is not well defined ». Il garantit le nombre de sUSDe, pas que sUSDe se convertisse en USDe [S3]. Une autre page parle pourtant d'un remboursement « guaranteed » à 1:1 [S4]. **[Déduction]** Les deux pages ne se contredisent que si on lit « guaranteed » en dollars : la garantie porte sur le SY.

### Quand le porteur reçoit moins

| Cas | Ce qui se passe | Niveau |
|---|---|---|
| Depeg de l'accounting asset | Le PT rend bien 1 unité, mais elle vaut moins d'un dollar | [Fait], voir apxUSD en partie 6 |
| Perte du yield token | Le PY index ne baisse jamais (`max(SY.exchangeRate(), pyIndexStored)`). Si le taux tombe de 1,20 à 1,15, 120 PT rendent 100 SY, soit 115 USDe et non 120 [S2] | [Fait] |
| Index gonflé par erreur | « The Watermark Rate can become artificially elevated due to factors such as oracle mispricing » et reste en vigueur ensuite [S5] | [Fait] |
| Pause du SY | Le contrat de base du SY bloque tout transfert quand il est en pause (`_beforeTokenTransfer … whenNotPaused`), et l'owner décide [S6]. Le remboursement et l'AMM utilisent ce transfert, donc les deux s'arrêtent | Code [Fait], conséquence [Déduction] |
| File d'attente du sous-jacent | Le porteur reçoit son yield token, mais ne peut pas en sortir en cash. Cas réel en décembre 2026 : reUSD | [Fait] |
| Plafond de sortie Pendle | Depuis fin 2026, un rate limiter plafonne la conversion du SY en jeton : environ le plus grand de 1 M$ ou 10 % de l'offre par heure et par actif, 25 M$ par heure et par chaîne [S7]. Au-delà, la transaction échoue, rien n'est perdu | [Fait] |
| Faille d'un contrat Pendle | Pendle écrit que le PT « could lose value significantly in a short duration, leading to bad debt » [S8]. Aucun cas trouvé | Risque théorique |

### Après l'échéance

**[Fait]** Le PT ne s'annule pas. Il reste remboursable sans YT et sans frais de protocole [S9]. Il ne rapporte plus rien : le rendement va à la trésorerie Pendle [S9]. L'AMM refuse les échanges après l'échéance [S10].

**[Fait]** Nuance relevée dans le code : la doc dit que le remboursement utilise l'index figé à l'échéance [S2], mais `_calcSyRedeemableFromPY` calcule la part du porteur avec l'index **courant** et envoie l'écart à la trésorerie [S11]. Le porteur garde donc une valeur constante en accounting asset.

**[Déduction]** Pour un emprunteur Morpho, c'est un piège : le collatéral s'arrête de croître, la dette continue. La partie 6 en montre un cas (PT-slvlUSD).

## 2. Peut-on vendre un PT avant l'échéance ?

### AMM ou carnet d'ordres : les deux

**[Fait]** Chaque échéance a son propre pool **PT/SY sur l'AMM de Pendle**. Les 85 marchés Pendle non échus au 17/12/2026 en ont tous un avec de la liquidité [M5]. L'idée que « les PT ne sont pas sur un AMM » est donc fausse. Elle vient sans doute du fait que les PT sont peu visibles sur les DEX et agrégateurs généralistes.

**[Fait]** Pendle a aussi un **carnet d'ordres**. Les ordres sont signés hors chaîne et exécutés on-chain [S22]. Un échange passe d'abord par les ordres, puis par l'AMM : « A taker swap fills resting limit orders first » [S12].

**[Avis]** LlamaRisk refuse de compter sur le carnet en période de stress : les ordres « cannot be assumed present » [S12]. Un ordre peut être annulé à tout moment.

**[Fait, mesure M6]** Le carnet n'est pas négligeable pour autant. Pour PT-reUSD-20MAY2027, il affichait environ 11,9 M d'ordres d'achat de PT, contre 3,55 M$ de pool. La vente simulée de 3 M PT ne coûtait que 0,1 % de plus que celle de 10 000 PT, presque entièrement grâce aux ordres.

### Les limites de l'AMM

- **[Fait]** La courbe est concentrée dans une plage de taux. Hors de cette plage, « selling PT » peut devenir impossible [S13]. Le code refuse tout échange qui porterait la part de PT au-delà de 96 % du pool [S23].
- **[Fait]** Cas réel : fin 2024, l'AMM de PT-USD0++ était borné à 30 % d'implied APY, et le carnet d'ordres a dépassé 50 % [S24]. L'oracle TWAP lit l'AMM seul : il ne voyait pas ce prix.
- **[Fait]** L'AMM ferme à l'échéance.

### Ce qu'un liquidateur peut utiliser

1. **Vendre le PT** (ordres puis AMM), contre du SY. Voie principale.
2. **Racheter du YT et rembourser PT + YT** en SY. Possible à tout moment, mais acheter du YT fait baisser le PT. **[Déduction]** C'est la même liquidité vue de l'autre côté, pas une réserve en plus.
3. **Garder le PT jusqu'à l'échéance**. Demande du capital et du temps.

Ensuite il reste à **sortir du SY** : vendre ou rembourser le sous-jacent, dans la limite du rate limiter de Pendle et de la file d'attente de l'émetteur.

### Mesure : combien peut-on vendre aujourd'hui ?

**[Fait, mesure M6]** Ventes de PT contre USDC simulées le 17/12/2026 sur Ethereum. À un LLTV de 91,5 %, le bonus de liquidation est de 2,6 %. On cherche donc la plus grande vente dont le prix reste à moins de 2,55 % de celui d'une vente de 10 000 PT.

| PT | Pool | Collatéral Morpho | Vente dans la marge | Première taille testée au-delà | Part du collatéral |
|---|---:|---:|---:|---|---:|
| reUSD-20MAY2027 | 3,55 M$ | 26,1 M$ | 3 M PT | 5 M : refusé, « above the current exit limit » | 11 à 19 % |
| apyUSD-11FEB2027 | 2,28 M$ | 5,1 M$ | 0,3 M PT | 0,5 M : −3,7 % ; 1 M : −29 % | 5 à 9 % |
| apxUSD-11FEB2027 | 0,50 M$ | 4,7 M$ | 0,4 M PT | 1 M : liquidité insuffisante | 8 à 19 % |
| USD3-15JUL2027 | 2,83 M$ | 2,8 M$ | 0,3 M PT | 0,6 M : −2,6 % | 10 à 20 % |
| siUSD-7JAN2027 | 16,8 M$ | 3,4 M$ | 3 M PT | 7 M : −20 % | 87 % ou plus |
| fxSAVE-29APR2027 | 1,23 M$ | 2,7 M$ | 2 M PT | 3 M : liquidité insuffisante | 73 % ou plus |

La part est calculée en valeur (PT vendus × prix obtenu). Un jour calme, un seul instant, des tailles espacées : ce sont des ordres de grandeur. Le liquidateur n'a pas toujours à tout vendre d'un coup, et les ordres se renouvellent.

**[Déduction]** La taille du pool seule trompe dans les deux sens : 3,55 M$ de pool absorbent 3 M PT de reUSD sans effet, 2,28 M$ de pool n'en absorbent pas 0,5 M d'apyUSD.

## 3. Comment varie le prix d'un PT ?

### La formule

**[Fait]** `P = (1 + y)^(−t)`, avec `y` l'implied APY et `t` les années restantes. En taux continu, `P = e^(−r·t)` et `∂ln P / ∂r = −t` : « the modified duration of the PT equals its time to expiry » [S12].

En clair : la baisse en pourcentage vaut environ la hausse du taux multipliée par les années restantes. Calcul pour un PT à 10 % :

| Jours restants | Prix | Taux à 15 % | Taux à 20 % |
|---:|---:|---:|---:|
| 14 | 0,9964 | −0,17 % | −0,33 % |
| 30 | 0,9922 | −0,36 % | −0,71 % |
| 90 | 0,9768 | −1,09 % | −2,12 % |
| 180 | 0,9541 | −2,17 % | −4,20 % |
| 365 | 0,9091 | −4,35 % | −8,33 % |

Ce tableau est exprimé en accounting asset. Le prix en dollars ajoute le risque de l'actif : `P_$ = P_taux × prix de l'accounting asset`.

### Ce qu'on observe

**[Fait, mesure M1]** 199 PT utilisés comme collatéral sur Morpho, historique quotidien de l'API Pendle, 179 exploitables (TVL d'au moins 1 M$). Pire baisse **due au seul taux** de chaque PT :
- sur 1 jour : médiane −0,29 %, pire décile −1,03 % ;
- sur 7 jours : médiane −0,37 %, pire décile −1,33 % ;
- maximum sur 7 jours : −4,20 % (PT-apxUSD-5NOV2026, du 31/05 au 03/06/2026, implied APY de 11,0 à 23,1 %). Le −8,9 % de PT-DUSD renvoyé par l'API est un artefact, vérifié heure par heure, et il est exclu.

**[Fait, mesure M2]** Les mêmes PT, **en dollars**, 156 PT cotés autour d'un dollar. Pire baisse sur 7 jours en clôture : médiane −0,74 %, pire décile −5,49 %, maximum −18,9 % (PT-apyUSD-5NOV2026).

**[Déduction]** C'est le résultat central. Le taux seul fait perdre quelques pour cent au pire. Les chutes à deux chiffres viennent toutes de l'actif sous-jacent. Un PT est donc d'abord aussi sûr que son sous-jacent.

Limites : les données quotidiennes manquent les creux de quelques minutes. Les PT morts avant d'atteindre 1 M$ sont exclus. Certains PT partagent le même sous-jacent, les chiffres ne sont pas indépendants.

### Ce qui fait bouger le taux

**[Fait]** Acheter du YT fait monter l'implied APY et baisser le PT, car `P(PT) + P(YT) = P(sous-jacent)` [S13]. C'est le mécanisme d'août 2026.
**[Fait]** Le 10 octobre 2025, USDe est tombé à 0,65 $ sur Binance [S14]. PT-sUSDe-27NOV2025 est resté entre 0,988 et 0,995 $ et son taux entre 6,7 et 7,7 % [M3]. Une panique de marché ne touche pas forcément les PT.

## 4. Quels oracles pour un PT sur Morpho ?

| Type | Comment il calcule | Quand il se trompe | Qui perd |
|---|---|---|---|
| **TWAP Pendle** (souvent 900 s) | Moyenne du taux implicite de l'AMM | Pool mince poussé par un gros ordre ; ignore le carnet | Emprunteurs, liquidés à tort (reUSD, août 2026) |
| **Linear discount** | `1 − temps restant × taux fixe` | Le taux du marché dépasse le taux fixe : prix trop haut | Prêteurs |
| **Fixe / sous-jacent à 1 $** | Suppose la parité | Depeg du sous-jacent | Prêteurs (USD0++, janvier 2025) |
| **NAV / exchange rate** | Valeur comptable | Le marché baisse plus vite que la NAV | Prêteurs (apxUSD, juin 2026 [S16]) |
| **Minimum de deux prix** | Le plus bas du TWAP et du linéaire | Protège le prêteur, garde la fragilité du TWAP | Emprunteurs |

**[Fait]** Un oracle complet est un produit de deux étages : le prix du PT en accounting asset, puis le prix de cet accounting asset. Il faut classer les deux. Un TWAP soigné ne protège de rien si le second étage est fixé à 1.

**[Fait]** Pendle recommande désormais le linear discount, pour sa résistance à la manipulation [S4]. **[Avis]** Chaos Labs en montre la limite : si le marché s'écarte trop de l'oracle, le LTV réel dépasse 100 % et un arbitragiste peut laisser la perte au prêteur [S24]. Les deux positions sont vraies : le choix déplace le risque, il ne le supprime pas.

**[Fait]** Après l'échéance, les oracles de PT observés affichent 1,0, même si la sortie du sous-jacent est fermée.

### Détection automatique

**[Fait, mesure M7]** L'API Morpho donne l'adresse de l'oracle et de ses feeds, pas leur nature. Un appel on-chain aux feeds suffit souvent. Testé sur les 22 marchés PT actifs de plus de 100 000 $ d'emprunts :
- `twapDuration()` et `market()` répondent : TWAP Pendle (durées vues : 900, 1500, 1800 s) ;
- `baseDiscountPerYear()` et `maturity()` répondent : linear discount, avec son taux ;
- `description()` contient « Ojo PT Feed » : enveloppe Ojo ;
- `primaryOracle()` et `backupOracle()` répondent : méta-oracle.

Certains feeds restent non classés (siUSD, fxSAVE, strUSD, et les PT d'Apyx de février 2027). Il faut garder une catégorie « non identifié ».

## 5. Comment les équipes de risque règlent-elles leurs paramètres ?

**[Fait]** Paramètres proposés sur les forums. Leur mise en œuvre exacte n'a pas été vérifiée on-chain.

| PT | Date | LTV | Bonus | Discount initial / max | Source |
|---|---|---:|---:|---|---|
| PT-eUSDe-14AUG2025 (Aave) | 2025-05-19 | 87,1 % | 4,1 % | 9,04 % / 29,78 % | [S25] |
| PT-sUSDe-25SEP2025 (Aave) | 2025-06-17 | 85,7 % | 5,6 % | 7,69 % / 31,11 % | [S26] |
| PT-USDe-7MAY2026 (Aave) | 2026-01-23 | 87,2 % | 4,4 % | 4,95 % / 25,69 % | [S27] |
| PT-sUSDe-28JAN2027 (Aave Plasma) | 2026-11-13 | 90,0 % (LT 92,0 %) | 4,95 % | 4,40 % / 9,05 % | [S28] |
| PT-syrupUSDC-28AUG2025, PT-USDe-25SEP2025 (Spark, Morpho) | 2025-06-13 | LLTV 91,5 % | 2,6 % (formule Morpho) | 15 % fixe | [S29] |

Méthodes :
- **Chaos Labs, février 2025 [S24]** : oracle linéaire dont le taux est ajusté, seuil de liquidation lié au plus bas prix de l'AMM, et *killswitch* qui met le LTV à 0 quand l'AMM est épuisé. Cela bloque les nouveaux emprunts, pas les pertes déjà là.
- **LlamaRisk, juin 2026 [S12]** : même logique, mais avec des règles on-chain. Le taux maximal et le seuil de liquidation sont tirés des paramètres du pool et du temps restant. Déployé sur Ethereum le 21 août 2026 ; l'activation dépendait encore d'un vote au moment du dernier message lu.
- **Morpho** : rien de tout cela. LLTV et oracle sont fixes à vie, sans pause au niveau du marché [S17]. Le curateur ne peut agir que sur ses propres allocations et plafonds.

**[Avis]** Les caps ne suivent pas toujours la liquidité du pool. Pour PT-sUSDe-28JAN2027, LlamaRisk recommande un supply cap de 25 M PT pour un pool d'environ 1,04 M$ [S28].

**[Déduction]** À LLTV 91,5 %, la marge du prêteur Morpho est `1 − 0,915 × 1,0262 = 6,1 %`. Un choc de taux de +10 points sur 90 jours la laisse intacte (−2,1 %). Les chutes du sous-jacent d'apyUSD la dépassent largement.

## 6. Incidents réels

### 6.1 Incidents où un PT a chuté ou causé une bad debt

#### PT-USD0++, 10 janvier 2025 : l'émetteur change la règle de remboursement
- **Chute [M3]** : prix de marché de PT-USD0++-27MAR2025, 0,9607 $ le 9 janvier → 0,8687 $ le 10 janvier (−9,6 %). PT-USD0++-26JUN2025 : 0,9219 → 0,8068 $ (−12,5 %).
- **Cause** : Usual fixe un prix plancher de 0,87 $ pour USD0++. « The announcement caused an immediate “depeg”, with USD0++ dropping to as low as $0.89 » [S15].
- **Sur Morpho [M4]** : 29,2 M$ de dette liquidée sur PT-USD0++-27MAR2025/USDC, dont 21,9 M$ le 11 et 7,2 M$ le 12 janvier.
- **Bad debt** : 50 $ réalisés et 300 $ non réalisés selon l'API Morpho. « Usual Money actively facilitated liquidations to prevent bad debt » [S15]. Sans cette aide, le résultat aurait pu être différent : les liquidations « were unprofitable because the asset's market rate fell below thresholds of $0.975 for PT markets » [S15].

#### PT-apxUSD et PT-apyUSD, juin 2026 : le sous-jacent perd sa parité
- **Chute [M3]**, prix de marché en dollars :
  - PT-apyUSD-18JUN2026 : 0,9915 $ le 2 juin → 0,7416 $ au plus bas le 5 juin (−25 %), clôture du jour 0,8225 $ ;
  - PT-apyUSD-5NOV2026 : 0,8784 $ le 22 juin → 0,6381 $ au plus bas le 26 juin (−27 %) ;
  - PT-apxUSD-18JUN2026 : 0,9945 $ le 2 juin → 0,8867 $ au plus bas le 6 juin (−10,8 %), puis 0,8676 $ le 17 juin, la veille de l'échéance.
- **Cause** : apxUSD est adossé aux actions STRC de Strategy, qui ont baissé avec le bitcoin. « saw its largest depeg to date, declining to $0.909 » [S16].
- **Sur Morpho [M4]** : environ 7,6 M$ de dette liquidée sur les cinq principaux marchés PT d'Apyx sur la période.
- **Bad debt** : Steakhouse écrit le 10 juin « The event did not cause any bad debt » [S16]. L'API Morpho montre ensuite 4 415 $ de bad debt réalisée sur PT-apxUSD-18JUN2026/USDC (Base). **[Déduction]** Les deux sont compatibles, car la note est antérieure à la fin de l'épisode.
- **Le pull to par n'a pas protégé** : à un jour de l'échéance, le PT valait 0,87 $, parce que l'actif remboursé valait moins d'un dollar.

#### PT-reUSD-10DEC2026, 25 août 2026 : un petit achat de YT déclenche 36 M$ de liquidations
- **Chute** : prix de marché 0,9708 → 0,942 $ en moins d'une heure (−3,0 %) [M3]. Prix de l'**oracle** : 0,97099 → 0,94409, « 277.09 bps below the pre-sequence value » [S17]. Implied APY : de 10,6 % [M3] à environ 20 % au pic, selon la presse [S18].
- **Cause** : « Wallet 0x854e…690d spent 320,000 SY-reUSD in 11 consecutive swapExactSyForYt trades » [S17]. L'oracle prenait le plus bas entre un TWAP Pendle de 15 minutes et un prix linéaire. Le pool avait 8,97 M$ de liquidité, le marché Morpho 67,5 M$ de collatéral et 52,2 M$ de dette [S18].
- **Effet** : 33 liquidations en 14 minutes, 36,14 M$ remboursés. Vérifié sur l'API Morpho pour le marché USDC : 35 188 279,71 USDC [M4].
- **Bad debt** : zéro. Les emprunteurs ont payé, pas les prêteurs. Le prix est remonté à 0,969 $ le jour même.
- **Manipulation ?** L'analyse on-chain écrit que « The transaction sequence strongly supports coordination. It does not prove that » [S17]. Re a dit enquêter [S18].

#### PT-slvlUSD-25SEP2025, depuis septembre 2025 : une dette oubliée après l'échéance
- **Pas de chute de prix.** L'API Morpho affiche **1,78 M$ de bad debt non réalisée**, la plus grosse de tous les marchés PT.
- **Ce chiffre est trompeur [M4].** La dette n'était que de 5 091 lvlUSD le 28/09/2025, 3 jours après l'échéance, et d'environ 5 581 après les liquidations de novembre 2025. À 100 % d'utilisation, le taux a grimpé sans limite et la dette a été multipliée par plus de 300, sans collatéral ni nouvel emprunt.
- **Leçon** : le montant de bad debt d'un marché échu abandonné mesure surtout des intérêts fictifs. Même effet, plus petit, sur PT-USR-25SEP2025/USDC (Base) : 16 012 $ affichés.

#### Bilan sur tout Morpho
**[Fait, mesure M4]** 502 marchés Morpho ont un PT pour collatéral (199 PT, cinq chaînes). Au 17/12/2026, la bad debt **réalisée** totale vaut **environ 6 750 $**, hors deux marchés sans prix en dollars (35 et 317 unités de jeton prêté). Aucune bad debt importante causée par un PT n'a été trouvée sur Morpho. Cela ne prouve pas que le risque est faible : deux épisodes ont été contenus par une aide de l'émetteur ou par une marge suffisante.

### 6.2 Incidents sur le sous-jacent, où les PT étaient seulement exposés

#### reUSD, décembre 2026 : ruée au remboursement, **en cours**
- L'offre sur Ethereum est passée de 265,6 M à 138,0 M entre le 6 et le 15 décembre, « a 48% drop » [S19].
- Le 10 décembre était aussi la date d'échéance du PT-reUSD [S19]. Le marché Morpho portait encore 104,9 M$ d'emprunts le 5 décembre, et 2,8 M$ le 17 [M4].
- « By Dec 15, both Re and 3Jane […] had stopped instant withdrawals » [S19].
- Le prix n'a presque pas bougé : « never moved more than 0.13% from its reference value » [S19]. **Une mesure de volatilité n'aurait rien vu.**
- Bad debt : aucune relevée à ce jour. Exposition restante au 17/12 : 20,9 M$ d'emprunts USDC sur PT-reUSD-20MAY2027 [M4].

#### USD3 (3Jane), échéance du PT le 17 décembre 2026, **en cours**
- Réserve de cash vide depuis le 22 novembre selon Bitquery, cité par Webacy [S19]. Environ 3,2 M$ d'emprunts Morpho restaient adossés au PT échéant ce jour [M4].

#### USDe, 10 octobre 2025
- USDe à 0,65 $ sur Binance [S14]. PT-sUSDe presque inchangé [M3].

#### Resolv USR, 22 mars 2026
- 80 millions d'USR créés sans contrepartie [S20]. **Aucun PT Resolv n'était vivant** : le dernier avait expiré le 26 février 2026 [M5].

#### Stream xUSD, novembre 2025
- **Aucun PT touché** : le seul PT-xUSD avait expiré le 25 septembre 2025 [M5]. Aucun PT-deUSD ne figure dans la liste Pendle.

#### Penpie, 3 septembre 2024
- 27 M$ volés à Penpie, un protocole construit sur Pendle. Pendle a mis ses contrats en pause et dit avoir protégé environ 105 M$ : « Pendle contracts have now been unpaused » [S21]. Aucune perte pour les porteurs de PT trouvée. Pendant une pause, un liquidateur ne peut pas vendre.

### 6.3 Ce qui n'a pas été trouvé
- Faille des contrats Pendle de base ayant causé une perte de PT : aucune.
- Bad debt due à un assèchement de liquidité près de l'échéance : aucune.
- Chute du prix des PT d'Apyx en décembre 2026 (PT-apyUSD-11FEB2027 : 0,9431 → 0,7391 $ entre le 1er et le 4 décembre) : mesurée [M3], mais aucune source n'en explique la cause.

## 7. Synthèse : comment noter un PT

**Tout ce qui suit est une proposition [Déduction].** Les seuils devront être calibrés.

| Composante | Mesure proposée | Donnée | Automatique ? |
|---|---|---|---|
| 1. Qualité du sous-jacent | Score de l'accounting asset **et** du yield token (stabilité, réserves, remboursement) | Scores existants | Oui pour le prix ; partiel pour les files d'attente |
| 2. Capacité de sortie | PT vendables sous la marge de liquidation ÷ collatéral PT de **tous** les marchés Morpho | Quote Pendle + API Morpho | Oui |
| 3. Risque de taux | `années restantes × choc de taux`, choc borné par le taux max de l'AMM | API Pendle (`impliedApy`, `yieldRange`, échéance) | Oui |
| 4. Type d'oracle | Les deux étages classés comme en partie 4 | Appels on-chain | En grande partie |
| 5. Temps restant / échu | Échu : noter le sous-jacent et son délai de sortie, plus un PT | Date d'échéance | Oui |
| 6. Protocole | Même valeur pour tous les PT, SY pausable et upgradable signalé | Lecture du contrat | Partiel |

**Combinaison.** Les composantes 1 et 3 s'additionnent dans un choc de prix : `choc = choc du sous-jacent + durée × choc de taux`. Il se compare à la marge du prêteur. La composante 2 dit si la liquidation peut se faire à temps. Le sous-jacent doit **plafonner** la note : un bon pool ne rachète pas un mauvais actif.

**Liquidité.** Donner deux chiffres : avec le carnet, et un cas prudent sans lui. Le cas sans carnet n'a pas été mesuré ici : le quote Pendle mélange les deux.

### Ce que je ne noterais pas
- **La volatilité historique du PT.** Elle baisse mécaniquement avec le temps restant, et l'historique est court. Elle n'aurait rien vu sur reUSD en décembre 2026.
- **Le volume CoinGecko ou DexScreener.** Un volume inconnu y est un trou de source. L'API Pendle donne le volume, mais il mesure l'activité, pas la profondeur.
- **L'implied APY comme preuve de danger.** Il mélange points, demande de levier et risque.
- **« Aucun incident passé » comme un bonus.**
- **La bad debt non réalisée d'un marché échu et abandonné**, sans vérifier la dette d'origine.

### Points en conflit avec les règles actuelles (`ARCHITECTURE.md`, Révision 2)
1. **R1, liquidité = collatéral / volume 24 h** : inadaptée aux PT. Remplacer par la capacité de sortie. La donnée existe, donc inutile de mettre 0 faute de volume.
2. **R1, volatilité du PT** : remplacer par durée × choc de taux + choc du sous-jacent.
3. **R2, slippage non noté** : pour un PT, c'est le paramètre le plus utile.
4. **R3, pénalité sous 60 jours d'historique** : elle punit un PT parce qu'il est neuf. Le calcul par la durée n'a pas besoin d'historique du PT.
5. **Bad debt non réalisée ÷ offre** : donnerait la pénalité maximale à PT-slvlUSD pour une dette d'origine d'environ 5 000 $.

### Ce qui n'a pas pu être vérifié
- Les quotes sont d'un seul jour calme. Rien ne dit que le carnet tiendrait en stress.
- Bloomberg Law [S14] et The Block sur Resolv [S20] n'ont été lus que par extraits de recherche.
- Paramètres de Gauntlet, Steakhouse et Block Analitica : pas de source primaire ouverte.
- L'intention derrière l'achat de YT du 25 août 2026 n'est pas prouvée.

## Sources

- [S1] Pendle, PT : https://docs.pendle.finance/pendle-v2/ProtocolMechanics/YieldTokenization/PT
- [S2] Pendle, Yield Tokenization : https://docs.pendle.finance/pendle-v2-dev/Contracts/YieldTokenization
- [S3] Pendle, How to Integrate PT and LP Oracle : https://docs.pendle.finance/llms-full.txt (section du même nom)
- [S4] Pendle, Oracle Overview : https://docs.pendle.finance/llms-full.txt (section « Pendle Oracle Overview »)
- [S5] Pendle, Negative Yield : https://docs.pendle.finance/pendle-v2/ProtocolMechanics/NegativeYield
- [S6] Code SYBaseUpg.sol : https://github.com/pendle-finance/Pendle-SY-Public/blob/main/contracts/core/StandardizedYield/SYBaseUpg.sol
- [S7] Pendle, Rate Limiter : https://docs.pendle.finance/pendle-v2/ProtocolMechanics/RateLimiter
- [S8] Pendle, PT as Collateral : https://docs.pendle.finance/llms-full.txt (section du même nom)
- [S9] Pendle, Fees : https://docs.pendle.finance/pendle-v2/ProtocolMechanics/Mechanisms/Fees
- [S10] Pendle, PendleMarket : https://docs.pendle.finance/pendle-v2-dev/Contracts/PendleMarket
- [S11] Code PendleYieldToken.sol : https://github.com/pendle-finance/pendle-core-v2-public/blob/main/contracts/core/YieldContracts/PendleYieldToken.sol
- [S12] LlamaRisk, 2026-06-09 : https://governance.aave.com/t/arfc-upgrade-pt-risk-oracle-to-protocol-owned-infrastructure-on-cre/25119
- [S13] Pendle, AMM : https://docs.pendle.finance/pendle-v2/ProtocolMechanics/LiquidityEngines/AMM
- [S14] Bloomberg Law, octobre 2025, lu par extrait de recherche seulement : https://news.bloomberglaw.com/crypto/third-largest-stablecoin-briefly-loses-dollar-peg-in-crypto-rout
- [S15] Leviathan News, 2025-01-13 : https://leviathannews.substack.com/p/collateral-damage-usd0-depeg-leaves
- [S16] Steakhouse, 2026-06-10 : https://kitchen.steakhouse.financial/p/defi-markets-update-2026-06-10
- [S17] Analyse on-chain PT-reUSD (auteur : kanveuler) : https://hackmd.io/@kanveuler/BJe_n1ivGe
- [S18] SpotedCrypto, 2026-08-25, mis à jour le 2026-11-12 (source secondaire, cite CoinDesk et The Defiant) : https://www.spotedcrypto.com/pt-reusd-morpho-liquidation-explained/
- [S19] Webacy, 2026-12-17 (vend un service d'alerte, donc partie intéressée) : https://www.webacy.com/blog/reusd-redemption-run-webacy-alerts
- [S20] The Block, 2026-03-22, lu par extrait de recherche seulement : https://www.theblock.co/post/394582/resolvs-usr-stablecoin-depegs-after-attacker-mints-80-million-unbacked-tokens-extracts-roughly-25-million
- [S21] The Block, 2024-09-04 : https://www.theblock.co/news/regulation/2024-09-04-pendle-says-it-saved-105-million-that-could-have-been-further-drained-amid-penpie-hack-314616
- [S22] Pendle, Limit Order : https://docs.pendle.finance/pendle-v2-dev/LimitOrder/Overview
- [S23] Code MarketMathCore.sol : https://github.com/pendle-finance/pendle-core-v2-public/blob/main/contracts/core/Market/MarketMathCore.sol
- [S24] Chaos Labs, 2025-02-06 : https://governance.aave.com/t/20962
- [S25] Aave, PT-eUSDe : https://governance.aave.com/t/22076
- [S26] Aave, PT-sUSDe-25SEP2025 : https://governance.aave.com/t/22313
- [S27] Aave, PT-USDe et PT-sUSDe-7MAY2026 : https://governance.aave.com/t/23882
- [S28] Aave, PT-sUSDe-28JAN2027 (analyse LlamaRisk du 2026-11-13) : https://governance.aave.com/t/25902
- [S29] Forum Sky, Spark, 2025-06-13 : https://forum.sky.money/t/june-26-2025-proposed-changes-to-spark-for-upcoming-spell/26663

## Mesures de ce rapport (2026-12-17)

- [M1] API Pendle `/core/v3/{chainId}/markets/{market}/historical-data`, pas quotidien, prix recalculé par `(1 + impliedApy)^(−t)`.
- [M2] API Pendle `/core/v4/{chainId}/prices/{pt}/ohlcv`, pas quotidien, clôtures.
- [M3] Mêmes endpoints, pas horaire, autour des dates citées. Les plus bas peuvent refléter de petits volumes.
- [M4] API Morpho : `badDebt` et `realizedBadDebt` (GraphQL), `/v0/blue/markets/{id}/transactions?type=liquidate`, `/state/history`.
- [M5] API Pendle `/core/v2/markets/all`, 870 marchés, dates d'échéance.
- [M6] API Pendle `/core/v2/sdk/1/convert` (vente de PT contre USDC, agrégateur activé) et `/core/v2/limit-orders/book/1`. Collatéral : API Morpho, tous marchés du PT.
- [M7] Appels `eth_call` aux feeds des oracles Morpho.
