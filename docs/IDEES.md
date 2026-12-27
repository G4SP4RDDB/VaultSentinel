# Idées pour plus tard

Rien de ce document n'est commencé. Attendre le feu vert de l'utilisateur.

## 1. Graphe de liquidation en fonction du prix (demandé le 2026-12-16)

**But** : montrer, pour un marché, combien de dette devient liquidable quand le prix du collatéral baisse.

- **Axe horizontal** : prix du collatéral, avec la baisse en % depuis le prix actuel.
- **Axe vertical** : dette liquidable cumulée, en $ et en % de la dette du marché.
- **Repères possibles** : prix actuel, choc plausible et choc sévère de l'actif.
- **Emplacements possibles** : une courbe par marché, et une vue par vault pondérée par ses allocations.

**Données** : déjà dans `data/snapshot.json`, champ `markets[].ltvHistogram` (part de la dette par tranche de LTV de 1 point), avec `lltv`, `borrowUsd`, `oracle.price` et `positionsCoverage`.
**Calcul** : une position est liquidable après une baisse `d` si `LTV / (1 − d) ≥ LLTV`, donc si `LTV ≥ LLTV × (1 − d)`.

**Limites à afficher**
- Précision d'environ un point de LTV. Pour plus fin, relire les positions (`/v0/blue/markets/{market}/positions/health`).
- Photo à un instant donné : les emprunteurs peuvent rembourser ou ajouter du collatéral pendant la baisse.
- « Liquidable » ne veut pas dire « perdu » : la perte n'arrive que si la vente ne couvre pas la dette.
- Dans une vue par vault, des collatéraux différents ne baissent pas forcément ensemble.

**À décider** : par marché, par vault ou par collatéral ; information seule ou élément du score.

## 2. Refaire la note des collatéraux non stables (demandé le 2026-12-27)

**But** : répondre à « peut-on vendre ce collatéral assez vite, et à quel prix ? ». Aujourd'hui, la note de l'actif vient seulement du volume sur 24 h et du rapport dépôts / volume (`marketDepth` dans `packages/core/src/scoring/quality.ts`).

**Défauts constatés** (snapshot du 2026-12-17)
- La moyenne des deux moitiés compense : jrUSDe (1 $ de volume) et tETH (643 $) sont Middle.
- Dès 100 M$ de volume par jour, un actif est toujours High, quels que soient ses dépôts.
- La nature de l'actif ne compte pas : VVV a 89, cbBTC 87. Le test de stress compense peu (High pour 250 marchés sur 288).
- Volume d'un seul jour : weETH (49) et kBTC (48) sont juste sous le seuil de 50.
- Le volume est mondial, peut être gonflé et ignore le remboursement chez l'émetteur (wstETH, cbBTC, cbDOGE).
- wstETH a deux notes : 60 sur Ethereum, 48 sur Base.
- 71 actifs sur 143 sont Ungraded : 48 sans volume et 23 PT Pendle.

**Pistes, dans l'ordre proposé**
1. Mesurer la perte à la revente avec les devis KyberSwap, déjà collectés (`markets[].exitQuotes`).
2. Prendre la pire des deux moitiés au lieu de leur moyenne.
3. Utiliser le volume médian sur 30 jours (`data/history/volumes`, à laisser s'accumuler).
4. Ajouter un contrôle de l'actif : émetteur, remboursement possible, dépendance à un bridge.
5. Choisir une méthode pour les PT Pendle (voir `docs/recherche/`).

**Avant de coder** : simuler sur le snapshot et lister les notes qui changent.

**À décider** : les seuils, la taille de vente à tester, et le traitement des actifs remboursables chez l'émetteur.
