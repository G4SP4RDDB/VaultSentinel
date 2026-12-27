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
