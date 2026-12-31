# À discuter avec un expert

Sujets mis de côté. **Rien de ce document n'est dans le score**, sauf la section 3, qui interroge des choix déjà appliqués à la note des marchés.

## 1. Concentration des déposants (whales)

**Question** : un gros déposant rend-il un vault plus risqué, et comment le mesurer ?

**Hypothèse** : oui pour la sortie, pas pour la probabilité de perte sur les prêts.
- Si la whale sort la première, elle vide le cash disponible et les autres attendent les remboursements.
- Les retraits vident d'abord les marchés liquides : ceux qui restent sont exposés aux marchés difficiles.

**Mesures du 2026-12-16** (API Morpho REST, `/v0/vaults-v1|v2/{vault}/positions`, triées par parts décroissantes ; TVL et retirable du snapshot de 15:30 UTC). 15 vaults regardés : les 14 plus gros et RockawayX USDC Yield. Dans 10 cas, le premier déposant détient plus que le montant retirable.

| Vault | Chaîne | TVL | Retirable | 1er déposant | 5 premiers | 1er > retirable |
|---|---|---:|---:|---:|---:|---|
| Sentora x Spark RLUSD V2 | Ethereum | 500 M$ | 464 M$ | 100 % (500 M$) | 100 % | oui |
| Steakhouse High Yield USDC Edition V2 | Base | 385 M$ | 33 M$ | 1,3 % (5 M$) | 5 % | non |
| Paypal USD Main V2 | Ethereum | 342 M$ | 88 M$ | 63,5 % (217 M$) | 79 % | oui |
| Gauntlet USDC Prime V1 | Base | 269 M$ | 113 M$ | 79,5 % (213 M$) | 84 % | oui |
| Sentora RLUSD Main V2 | Ethereum | 266 M$ | 121 M$ | 69,9 % (186 M$) | 88 % | oui |
| Gauntlet USDC Prime V2 | Base | 208 M$ | 104 M$ | 58,5 % (122 M$) | 81 % | oui |
| Steakhouse Prime USDC V2 | Base | 206 M$ | 104 M$ | 33,0 % (68 M$) | 54 % | non |
| Steakhouse Prime EURCV V2 | Ethereum | 161 M$ | 119 M$ | 84,6 % (137 M$) | 96 % | oui |
| Grove x Steakhouse USDC V2 | Base | 147 M$ | 104 M$ | 53,3 % (78 M$) | 77 % | non |
| Steakhouse Prime USDC V2 | Ethereum | 104 M$ | 24 M$ | 26,0 % (27 M$) | 55 % | oui |
| Steakhouse USDC V1 | Base | 92 M$ | 86 M$ | 4,1 % (4 M$) | 11 % | non |
| Gauntlet USDC Prime V2 | Ethereum | 84 M$ | 24 M$ | 13,1 % (11 M$) | 39 % | non |
| Sentora PRIME Main V2 | Ethereum | 76 M$ | 4 M$ | 27,4 % (21 M$) | 74 % | oui |
| Sentora Huma PST Main V2 | Ethereum | 75 M$ | 4 M$ | 41,0 % (31 M$) | 93 % | oui |
| RockawayX USDC Yield V2 | Ethereum | 26 M$ | 1 M$ | 28,6 % (7,5 M$) | 61 % | oui |

La même adresse (`0x2Bf5d9a2326Ad3C5Ef8208F91Af79C3ca1F0F67c`) est première dans quatre vaults : Paypal USD Main, Sentora RLUSD Main, Gauntlet USDC Prime V2 (Base) et Steakhouse Prime USDC (Base), environ 593 M$ au total.

**Piste de règle, non retenue à ce stade** : pénalité de l'axe liquidité selon `1er déposant / retirable` : 25 %→0, 50 %→5, 100 %→15, 200 %→20.

**À demander à l'expert**
- Comment distinguer une whale d'une plateforme qui regroupe des milliers de clients ? L'API ne le dit pas.
- Faut-il tenir compte d'une même adresse dominante dans plusieurs vaults ?
- Faut-il comparer au montant retirable, à la TVL, ou aux deux ?
- Le premier déposant peut-il aussi être un facteur de stabilité (partenaire engagé, trésorerie de protocole) ?

## 2. Autres points ouverts

- **Seuil du pire marché** : coupure nette à 5 % du vault. Un marché à 4,9 % échappe à la règle. Rendre le poids progressif entre 0 et 5 % ?
- **Liquidité des collatéraux non stables** : 50/100 quand le total déposé égale un jour de volume. Est-ce le bon point ? Un volume sur 24 h est bruité et peut être gonflé artificiellement.
- **Jetons remboursables auprès de l'émetteur** (cbBTC, wstETH, fonds tokenisés) : leur volume sous-estime-t-il leur vraie liquidité ?
- **Poids** 60 % liquidité et 40 % volatilité, choisis sans étalonnage.

## 3. Note des marchés : choix à valider

Règle actuelle dans `docs/ARCHITECTURE.md`, « Lettre d'un marché ». Les vaults ne l'utilisent pas.

- **Seuils de la part récupérée** (100 % A, 90 % B, 85 % C, 75 % D) : B doit-il commencer à 90 % ou à 95 % ? À 90 %, un marché BTC à 86 % de LLTV (part d'environ 93 à 95 %) est B ; à 95 %, il serait C, sauf si l'échelle entière est décalée.
- **Fenêtre d'un jour** : est-ce le bon délai pour des liquidateurs actifs ? Une chute de plusieurs jours, un week-end ou un oracle lent demandent-ils 3 jours ? Les prix quotidiens ignorent aussi les chutes en séance.
- **Vente en dix parts** : la liquidité onchain se reconstitue-t-elle dix fois dans la journée ? Le minimum de 10 % de la dette est-il réaliste ?
- **Plafonds de liquidité** (profondeur moyenne : B au mieux ; faible : C au mieux) : trop doux, ou double compte avec le coût de vente ?
- **Jetons remboursables auprès de l'émetteur** (fonds tokenisés, USDe et mGLO sur Base) : leur marché onchain est mince, la vente paraît ruineuse et la note tombe à E. Le rachat et le pont vers une autre chaîne comptent désormais s'ils figurent dans `data/exits.json`. À valider : le délai maximal de 7 jours ; le plafond C quand l'accès est réservé à des détenteurs agréés ; faut-il partager la limite par jour entre tous les marchés qui utilisent la même sortie, et relever la taille de la vente quand le délai s'allonge ?
- **Collatéral convertible en moins d'un jour** : il est noté comme l'actif obtenu (FXRP comme XRP, dCOMP comme COMP). À valider : le seuil d'un jour ; la capacité par jour comparée à la dette liquidable et non à tout le dépôt (FXRP : 1,05 M$ à sortir pour 1,1 M$ de capacité, mais 10,5 M$ de dette) ; la vente en dix parts pour un actif peu liquide (dCOMP : vendre 420 000 $ de COMP coûte environ 15 %, tout vendre d'un coup environ 80 %, et le marché obtient pourtant A grâce à sa LLTV de 62,5 %) ; le risque propre au contrat de conversion, qui n'est pas noté.
