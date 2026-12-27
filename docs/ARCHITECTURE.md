# MorphoWatcher : architecture et contrats

Ce document est le contrat entre les modules. `packages/core/src/types.ts` le transcrit ; en cas de conflit, on corrige les deux ensemble.

## Principes

1. **Aucune donnée inventée.** Une valeur absente vaut `null`, produit une alerte « donnée indisponible », et n'est jamais remplacée par un défaut silencieux.
2. Un actif est identifié par **adresse + chainId** (clé `"{chainId}:{adresse en minuscules}"`), jamais par symbole.
3. Chaque pénalité produit une alerte lisible en français, avec sa valeur et son impact en points.
4. Tous les paramètres vivent dans `packages/core/src/config.ts`. Aucun seuil en dur dans le scoring.
5. Le scoring est une fonction pure `Snapshot -> ScoreOutput` : ni réseau, ni horloge (l'heure vient de `snapshot.generatedAt`).

## Commandes

`pnpm run fetch && pnpm score && pnpm build`. Le mot `run` est obligatoire pour `fetch` : `pnpm fetch` est une commande native de pnpm qui masque le script et sort en succès sans rien faire.

Le fetch s'appuie sur un cache disque (`data/cache`, TTL par catégorie). `MW_FRESH=1` ignore les réponses en cache d'état, de listes, d'historiques, de GraphQL (warnings, prix), de Pharos et de quotes (seules les métadonnées statiques restent en cache ; le repli `stale` KyberSwap reste permis en cas d'échec) ; le journal de débit persistant n'est jamais remis à zéro ni contourné. Le job quotidien l'utilise. `MW_OFFLINE=1` sert uniquement le cache.

Deux dates dans le snapshot : `generatedAt` (début du fetch, seule horloge du scoring) et `dataAsOf` (`fetchedAt` le plus ancien des réponses d'état réellement utilisées : états de vaults et de marchés, allocations, positions, prix d'oracle et de tokens, quotes KyberSwap ; hors métadonnées statiques et historiques). Le site affiche `dataAsOf` comme date des données. Les quotes servies en repli `stale` ne comptent pas : elles portent leur propre statut. Avec `MW_FRESH=1`, `dataAsOf` est postérieur à `generatedAt` (de quelques secondes) ; avec le cache, il peut être antérieur de plusieurs heures.

## Arborescence

```
package.json  pnpm-workspace.yaml  tsconfig.base.json
packages/core/
  src/types.ts  config.ts
  src/sources/   morpho-rest.ts  morpho-gql.ts  pharos.ts  kyberswap.ts  http.ts (cache, retry, débit)
  src/normalize/ build-snapshot.ts ...
  src/scoring/   index.ts  collateral.ts  liquidity.ts  yield.ts  curator.ts  caps.ts  math.ts
  src/cli/       fetch.ts  score.ts  calibrate.ts  record-fixtures.ts
  test/          *.test.ts  fixtures/ (réponses API réelles)
apps/web/        Astro statique
data/
  incidents.json       registre éditorial, une URL source par entrée au minimum
  history/prices/      {chainId}-{adresse}.json, versionné, complété à chaque run
  history/volumes/     {chainId}-{adresse}.json, volume 24 h quotidien, versionné
  cache/               ignoré par git
  snapshot.json        sortie de fetch
  scores.json          sortie de score
```

## Sources

### Morpho REST (socle), https://api.morpho.org
OpenAPI : https://docs.morpho.org/openapi.json. Types générés depuis ce document, réponses validées par Zod. Débit documenté : 750 requêtes/min par IP, et un seuil d'abus à 834 requêtes par 10 min. **Rester sous 80 requêtes/min**, avec cache disque et respect de `Retry-After`. Utilisation vérifiée en réel le 2026-12-16 (Ethereum 1, Base 8453 : 69 vaults V1, 163 V2) :

- `/v0/vaults-v1` et `/v0/vaults-v2` : `chain_ids=1,8453&limit=1000`
- V1 : `/v0/vaults-v1/{c}:{a}` (timelock_seconds, guardian), `/state`, `/allocations`, `/state/history?lookback=ninety_days` (share_price_ray quotidien)
- V2 : `/v0/vaults-v2/{c}:{a}` (governance.timelocks), `/v1/vaults-v2/{c}:{a}/state`, `/allocations`, `/state/history?lookback=ninety_days`, `/withdrawal-options`
- Marchés : `/v0/blue/markets/{c}:{id}`, `/state`, `/borrow-positions?limit=1000` (triées par dette décroissante, paginées), `/liquidity` (reallocatable_liquidity), `/transactions?type=liquidate` (bad_debt_assets)
- `/v0/oracles/{c}:{a}/state` (prix échelle 1e36 ajusté des décimales), `/v0/tokens/{c}:{a}` (tags), `/v0/tokens/{c}:{a}/price`
- `/v0/curators?limit=1000` (nom, verified, adresses par chaîne)

`/v0/vaults-v1/{v}/markets/{m}/reallocatable-liquidity` figure dans l'OpenAPI mais renvoie 404 en réel : ne pas l'utiliser.
Dans `/allocations` V2, l'allocation par marché est `caps[]` avec `cap_type: "market_v1"` (`expected_supply_assets`). `target.type: "vault_v1"` est un adapter MetaMorpho à déplier ; `vault_v2` aussi, récursivement, avec garde anti-cycle.

### Morpho GraphQL (appoint, ferme le 2027-01-31)
Isolé dans `morpho-gql.ts`, types générés par introspection (graphql-codegen). Sert **seulement** à ce que REST n'a pas : `Asset.historicalPriceUsd` (365 jours, amorçage de `data/history/prices/`), `warnings` des vaults et des marchés, `Oracle.type`, APY avec et sans rewards. Une panne ou la fermeture ne doit **jamais** faire échouer le fetch : la source passe `unavailable`, les champs passent `null`. Ensuite l'historique de prix continue par ajout quotidien depuis REST.

### Pharos, https://pharos.watch (MIT, créditer Pharos)
- Notes, en direct : `https://api.pharos.watch/api/safety-grades`. Clé facultative `PHAROS_API_KEY` (environnement, ou `.env` à la racine chargé par `pnpm run fetch`) : envoyée en `x-api-key` à `api.pharos.watch` seulement (https, jamais sur une redirection vers un autre hôte), masquée dans le cache, les fixtures et les messages d'erreur. Limite de la clé : 60/min pour tous ses utilisateurs ; on plafonne l'hôte à 40/min, concurrence 1. Sans clé, accès public comme avant.
- Datasets sans clé, quotidiens : `https://pharos.watch/datasets/{scores-latest,top-stablecoins,depeg-history}/latest.json` (dewsScore, dewsBand, pegScore, prix, depegs sur 90 jours)
- Contrats par chaîne : repo https://github.com/TokenBrice/pharos-watch, `shared/data/stablecoins/coins/*.json` (`contracts[].chain`, `.address`)

Détail de la note (R10) : avec la clé seulement, `GET /api/report-cards/v9` (une requête, ~10 Mo, cache 12 h) réduit à l'arrivée en `PharosInfo.breakdown` (piliers et poids, moyenne pondérée, plafond doux « headroom », multiplicateur de peg, ajustement de déploiement, bonus, plafonds, note finale) et `nrReasons`. Chaque étape est vérifiée à 0,01 près jusqu'à `arrondi(min(preCap, plafonds)) = score` ; fiche d'une autre publication que la note (lettre ou score différents), fiche non notée ou calcul qui ne retombe pas : `breakdown` null, raison dans la note de la source. Sans clé ou en erreur : `breakdown` null, le fetch continue. Registre `data/suspensions.json` (R9) : chargeur strict `sources/suspensions.ts`.
Un depeg est actif si `endedAtISO` est null. Échelle Pharos différente de la nôtre (A+ dès 87) : on raisonne sur la **lettre**.
Un stablecoin est un actif présent chez Pharos, ou tagué `stablecoin` ou `usd-pegged` par Morpho. Tagué mais absent de Pharos : « non couvert », logué et listé dans `uncoveredStablecoins`.

### KyberSwap (slippage)
`https://aggregator-api.kyberswap.com/{ethereum|base}/api/v1/routes?tokenIn&tokenOut&amountIn`, sans clé, header `x-client-id: morphowatcher`. Pour chaque paire collatéral/prêt utilisée : une quote de référence (~1 000 $), puis 100 k$, 1 M$, 3 M$, 10 M$ et 50 M$, plafonnées au collatéral total du marché. Slippage = 1 − (prix obtenu / prix de référence). Fallback : dernière quote en cache de moins de 7 jours (`stale`), sinon `unavailable`. Le code 4009 (« amountIn is greater than max allowed ») signifie que la taille ne passe pas : `no_route` aussi. « Aucune route » est un résultat (`no_route`), pas une panne.

### CoinGecko (volume 24 h des collatéraux non stables), secours DexScreener
`https://api.coingecko.com/api/v3/coins/list?include_platform=true` (adresse + chaîne → id, plateformes `ethereum` et `base`), puis `/coins/markets?vs_currency=usd&per_page=250&ids=…` (`total_volume`, mondial, CEX et DEX). Sans clé, deux appels par run. Actif absent de CoinGecko : `https://api.dexscreener.com/tokens/v1/{ethereum|base}/{30 adresses max}`, somme des `volume.h24` des paires où il est `baseToken` (DEX seulement).
Statuts : `ok` ; `stale` (API en panne, dernière valeur de moins de 7 jours) ; `none` (API joignables, aucun volume trouvé : c'est un résultat) ; `unavailable` (panne sans valeur récente).
DexScreener : chaque paire comptée une fois, seulement si l'actif en est le `baseToken`, et ignorée sous 10 k$ de liquidité (une fausse paire peut afficher un volume énorme). Il ne sert qu'aux actifs absents de CoinGecko ou dont le volume y est nul. Volume pour tous les collatéraux, stablecoins compris ; `null` pour un actif qui n'est collatéral d'aucun marché suivi. Chaque valeur `ok` est ajoutée à `data/history/volumes/{chainId}-{adresse}.json` (un point par jour, versionné comme les prix) ; c'est aussi la source du repli `stale`. La liste des ids CoinGecko est une métadonnée (cache 24 h, non refaite par `MW_FRESH`).

## Types

```ts
export type Key = string; // "{chainId}:{adresse ou marketId en minuscules}"

export interface DepegEvent { id: string; direction: string; peakBps: number; startedAt: string; endedAt: string | null }
export interface PharosInfo {
  id: string; symbol: string; grade: string | null; score: number | null; ratingStatus: string;
  pegCurrency: string | null; listingClass: string | null;
  dewsScore: number | null; dewsBand: string | null; priceUsd: number | null;
  activeDepeg: DepegEvent | null; depegs90d: DepegEvent[];
  asOf: string; url: string;
}
export interface AssetData {
  key: Key; chainId: number; address: string; symbol: string; name: string; decimals: number; tags: string[];
  priceUsd: number | null;
  priceHistory: { t: number; p: number }[];      // quotidien, croissant, 365 jours max
  isStablecoin: boolean; pharos: PharosInfo | null;
  volume: { usd24h: number | null; source: 'coingecko' | 'dexscreener' | null; id: string | null; status: 'ok' | 'stale' | 'none' | 'unavailable'; asOf: string | null } | null; // rempli pour tout actif utilisé comme collatéral (stables compris) ; null sinon
  collateralTotalUsd: number | null; // déposé en collatéral sur tous les marchés suivis, additionné entre chaînes pour un même id CoinGecko
}
export interface ExitQuote { sizeUsd: number; slippage: number | null; status: 'ok' | 'stale' | 'no_route' | 'unavailable' }
export interface Warning { type: string; level: 'YELLOW' | 'RED' }
export interface MarketData {
  key: Key; chainId: number; marketId: string;
  loan: Key; collateral: Key | null;             // null = marché idle
  lltv: number;                                  // 0.86
  oracle: { address: string; type: string | null; price: number | null }; // price = prêt par collatéral, en unités entières
  supplyUsd: number | null; borrowUsd: number | null; liquidityUsd: number | null; reallocatableUsd: number | null;
  utilization: number | null; collateralUsd: number | null;
  borrowerCount: number | null; borrowHhi: number | null; topBorrowerShare: number | null;
  ltvHistogram: { ltv: number; debtShare: number }[]; // tranches de 1 point, LTV au prix oracle, pondéré par la dette
  positionsCoverage: number | null;              // part de la dette couverte par les positions lues
  unrealizedBadDebtUsd: number | null;           // somme de max(0, dette - collatéral)
  realizedBadDebtUsd: number | null;             // liquidations, historique complet
  warnings: Warning[] | null;                    // null = source indisponible
  exitQuotes: ExitQuote[];
}
export interface Allocation { market: Key | null; label: string; supplyUsd: number; share: number; via: Key[] } // market null = idle ou adapter non lisible
export interface VaultData {
  key: Key; version: 'v1' | 'v2'; chainId: number; address: string; name: string; symbol: string; asset: Key;
  curatorId: string; createdAt: number; tvlUsd: number | null; withdrawableUsd: number | null;
  idleShare: number; unknownShare: number;       // unknownShare = adapters qu'on ne sait pas déplier
  apy: { current: number | null; avg30d: number | null; avg90d: number | null; daily: { t: number; apy: number }[]; // nets, hors rewards, tirés du share price
         rewards: number | null };               // part rewards, null si indisponible
  timelocks: { name: string; seconds: number; abdicated: boolean }[];
  warnings: Warning[] | null;
  allocations: Allocation[];                     // dépliées jusqu'aux marchés, somme des shares ~ 1
}
export interface CuratorData {
  id: string; name: string; verified: boolean; known: boolean; // known=false : adresse hors registre
  vaults: Key[]; aumUsd: number; oldestVaultAt: number | null; // AUM des vaults suivis, sans double compte V2 -> V1
}
export interface SourceStatus { id: string; status: 'ok' | 'partial' | 'unavailable'; asOf: string; note: string | null }
export interface Snapshot {
  generatedAt: string;                           // début du fetch ; horloge du scoring
  dataAsOf: string;                              // fetchedAt le plus ancien des réponses d'état utilisées (états, allocations, positions, oracles, quotes)
  chains: number[]; sources: SourceStatus[];
  assets: Record<Key, AssetData>; markets: Record<Key, MarketData>; vaults: VaultData[]; curators: CuratorData[];
  uncoveredStablecoins: { key: Key; symbol: string; exposureUsd: number }[];
}
export interface Incident {
  id: string; date: string; title: string; summary: string;
  curators: { id: string; name: string; impact: 'loss' | 'exposed' | 'no_loss'; role: string; sources: string[] }[];  // chaque nom vérifié dans ses sources
  assets: { key: Key; symbol: string; defaulted: boolean; sources: string[] }[];
  sources: { url: string; publisher: string; quote: string }[];
}

export type Axis = 'collateral' | 'liquidity' | 'yield' | 'curator';
export interface Alert {
  id: string; axis: Axis | 'cap'; severity: 'info' | 'warning' | 'critical';
  message: string; value: number | null;
  axisPoints: number;                            // points retirés sur l'axe (0-100)
  finalPoints: number;                           // points retirés sur la note finale
  market: Key | null;
}
export interface MarketScore { market: Key; score: number; cap: number | null; share: number; plausibleShock: number | null;
  expectedLoss: number | null; collateralAtRisk: { drop: number; share: number }[]; exitSlippage: number | null;
  collateralScore: { score: number | null; liquidity: number | null; volatility: number | null; ratio: number | null; annualVol: number | null } | null; // collatéral stable : score, liquidity et volatility null (note de stabilité seule), ratio affiché pour information ; null : idle
  alerts: Alert[] }
export interface VaultScore {
  key: Key; score: number; grade: string; rawScore: number;
  axes: Record<Axis, { score: number; weight: number } | null>; // poids effectifs (renormalisés) ; null : axe désactivé (R6 : liquidité quand useLiquidityScores = false)
  caps: { id: string; max: number; message: string }[];
  alerts: Alert[]; markets: MarketScore[];
  positions: { amountUsd: number; score: number; grade: string; liquidityScore: number; rawScore: number }[]; // score et grade du vault = ceux de la position de référence (10 k$) ; vide quand useLiquidityScores = false
}
export interface CuratorScore { id: string; score: number; alerts: Alert[]; incidents: string[]; unrealizedBadDebtUsd: number; realizedBadDebtUsd: number }
export interface ScoreOutput { generatedAt: string; configVersion: string; vaults: VaultScore[]; curators: CuratorScore[] }
```

## Scoring

Toutes les courbes sont des interpolations linéaires par points `[x, pénalité]` dans la config. Les valeurs ci-dessous sont les **points de départ** de la calibration.

**Invariant d'explicabilité (testé)** : `100 − Σ finalPoints = score`, à 0,01 près, plafonds compris. Si les pénalités d'un axe ou d'un marché dépassent 100, on les réduit au prorata. Un plafond de marché ou de vault est lui-même une alerte qui porte l'écart restant.

### Axe 1, collatéral (35 %)
Note d'axe = 70 % de la moyenne pondérée par allocation + 30 % du pire marché pesant au moins 5 %. Une alerte de marché de pénalité `p` pèse donc `p × (0,7 × part + 0,3 si pire marché)`. L'idle vaut 100 moins la moitié de la pénalité Pharos de l'actif du vault (note, depegs, DEWS) : du cash en stablecoin fragile n'est pas sans risque. `unknownShare` est noté comme un marché à 40, avec alerte.

Par marché, score = 100 − pénalités :
- **Choc plausible** S : 99e percentile de la baisse sur 1 jour du ratio collatéral/prêt, 365 jours. Choc sévère : pire baisse sur 7 jours. Moins de 60 points d'historique : pénalité 15 « historique insuffisant ».
- **Incitation de liquidation** Morpho : `LIF = min(1,15 ; 1 / (0,3 × LLTV + 0,7))`.
- **Marge réelle** : `marge = 1 − LLTV × LIF`, pénalité sur `S / marge` : 0,5→0, 1→15, 2→40.
- **Perte attendue** sous le choc sévère, sur l'histogramme de LTV, avec le même slippage que la liquidité de sortie (taille d'une tranche) : pour chaque tranche, `max(0, 1 − (1 − choc)(1 − slippage) / (ltv × LIF))` pondéré par la dette, puis rapporté à l'offre : 0→0, 1 %→15, 5 %→40, 20 %→70.
- **Collatéral à risque** : part de la dette liquidable à −10, −20, −30 % ; pénalité sur −20 % : 10 %→0, 40 %→6, 80 %→12.
- **Note du collatéral non stable** (hors stablecoins) = 60 % liquidité + 40 % volatilité. Pénalité de marché = `50 × (1 − note / 100)`, en deux alertes : liquidité (30 points au plus) et volatilité (20 au plus). Elle remplace les anciennes pénalités de volatilité et de slippage de sortie pour ces collatéraux ; le slippage continue de servir à la perte attendue.
  - **Liquidité** : `100 × 0,5^(R / 1)`, avec `R = collateralTotalUsd / volume 24 h`. La note est divisée par deux chaque fois que le collatéral grossit d'un volume quotidien : R 0,1→93, 0,5→71, 1→50, 2→25, 5→3. `none` : 0. `unavailable` : pas de note, pénalité fixe de 5 et alerte.
  - **Volatilité** : `100 × 0,5^(V / 0,8)`, V = la pire des volatilités annualisées 90 et 365 jours du ratio collatéral/prêt : 10 %→92, 40 %→71, 80 %→50, 150 %→27. Historique insuffisant : la pénalité existante de 15 s'applique à la place.
- **Liquidité de sortie** (pénalité pour les stablecoins seulement) : slippage pour vendre le collatéral liquidable sous le choc sévère (réparti en tranches horaires sur les 7 jours du choc, donc divisé par 168 ; plancher 100 k$, interpolé entre les quotes, slippage négatif ramené à 0), rapporté à `LIF − 1` : 0,5→0, 1→10, 3→25. `no_route` : 25. `unavailable` : 5.
- **Oracle** : `unrecognized_oracle` 25, `incorrect_oracle_configuration` 50, type inconnu ou custom 6.
- **Bad debt** : non réalisée / offre 0→0, 0,5 %→15, 2 %→45 ; réalisée / offre 0→0, 1 %→6, 5 %→12.
- **Pharos**, pour tout collatéral stable, et à moitié pour l'actif prêté : A+ 0, A 2, A- 5, B+ 8, B 12, B- 17, C+ 24, C 32, C- 40, D 50, F 70, non noté 35, non couvert 35. Depegs 90 jours par amplitude max : 100 bps→3, 300→10, 1000→25. DEWS par bande, les vraies valeurs étant à lire dans la doc Pharos.
- **Paire stable/stable de même devise** : marge, perte attendue, collatéral à risque et volatilité ne s'appliquent pas, le score vient de Pharos (plus sortie, oracle et bad debt).
- **Plafonds de marché** : stable noté D 45, noté F 20, depeg actif 35.

#### Pourquoi des tranches horaires
Liquidations réelles lues via `/transactions?type=liquidate` le 2026-12-16 (montants remboursés, pics par marché) :

| Marché | Pic sur 1 jour | Pic sur 1 heure | Plus grosse transaction | Bad debt lue |
|---|---:|---:|---:|---:|
| cbBTC/USDC Base | 120,5 M$ (2026-12-05) | 33,2 M$ | 5,0 M$ | 0 $ |
| cbXRP/USDC Base | 7,8 M$ (2026-12-04) | 2,4 M$ | 0,2 M$ | 0 $ |
| WETH/USDC Base | 7,8 M$ (2026-12-05) | 6,4 M$ | 1,0 M$ | 0 $ |
| cbETH/USDC Base | 2,1 M$ (2026-12-04) | 1,1 M$ | 0,15 M$ | 0 $ |

Les liquidateurs fractionnent, et la liquidité revient en moins d'une heure. Une tranche horaire de cbBTC vaut environ 3 M$, dix fois moins que le pic observé. **Limite** : c'est démontré pour des actifs très échangés ; pour un collatéral peu traité, l'hypothèse est optimiste. Pour les deux marchés dont l'historique dépasse 10 000 liquidations (cbBTC/USDC et WETH/USDC sur Base), seules les plus récentes sont lues.

### Axe 2, liquidité (25 %)
- Part retirable immédiatement : 50 %→0, 20 %→15, 10 %→30, 2 %→60, 0→75.
- Utilisation pondérée, la capacité du public allocator comptant comme offre (`borrow / (supply + reallocatable)`) : 90 %→0, 95 %→8, 100 %→25.
- Taille : 10 M$→0, 1 M$→6, 100 k$→15, 0→25.

### Axe 3, yield (20 %)
- Part des rewards dans l'APY : 20 %→0, 50 %→15, 100 %→35.
- Pic : APY courant / moyenne 30 j et 90 j (le pire des deux), ignoré si l'écart est inférieur à 0,5 point : 1,25→0, 2→15, 4→35.
- Surplus par rapport à la médiane des vaults du même actif, en points d'APY 30 j, au moins 5 pairs : 1→0, 3→12, 8→35.
- HHI des emprunteurs pondéré par allocation : 0,25→0, 0,5→12, 0,8→30, 1→40.
- Volatilité (écart type) de l'APY quotidien sur 90 j, en points : 1→0, 3→8, 10→20.

### Axe 4, curator (20 %)
- AUM : 100 M$→0, 10 M$→8, 1 M$→18, 0→25. Ancienneté : 365 j→0, 180→6, 30→18, 0→22. Non vérifié : 12. Hors registre : 10 de plus.
- Bad debt non réalisée puis réalisée, au prorata des marchés alloués, rapportée à l'AUM.
- Incidents, selon `impact` : `loss` (pertes ou bad debt rapportées) 25, `exposed` (exposition sans perte chiffrée) 10, `no_loss` (aucune perte déclarée) 0 avec alerte info. Demi-vie 365 jours, 40 au maximum.
- Timelock, V1 : `timelock`. V2 : le plus court parmi `increaseAbsoluteCap`, `increaseRelativeCap`, `addAdapter`, `setIsAllocator`, hors fonctions abdiquées : 0→22, 1 j→14, 3 j→5, 7 j→0.

### Plafonds du vault
Warning RED Morpho 64 · plus de 10 % de collatéral non reconnu 59 · bad debt non réalisée > 1 % de la TVL 49 · exposition > 1 % à un actif défaillant (incidents `defaulted`, ou Pharos F) 39 · exposition > 5 % à un stablecoin en depeg actif 49.

Lettres : A+ 90, A 85, A- 80, B+ 75, B 70, B- 65, C+ 60, C 55, C- 50, D 40, F en dessous.

## Révision 2 (demandes de l'utilisateur, 2026-12-16) : prioritaire sur tout ce qui précède

### R1. Collatéraux : stables par la note de stabilité, les autres par volatilité + liquidité
**Pharos reste dans le calcul** (`config.usePharos = true`), avec toutes ses règles : notes, DEWS, depegs, plafonds D/F et depeg, actif prêté à moitié, idle, stablecoins non couverts. **Son nom n'apparaît sur aucune page du site** : alertes, libellés et config disent « note de stabilité ». Ne jamais la présenter comme notre propre évaluation : « source externe ». Le crédit reste dans le README et dans `NOTICE`.

Collatéral **non stable** : note = 60 % liquidité + 40 % volatilité ; pénalité de marché = `50 × (1 − note / 100)`, en deux alertes.
- **Liquidité** = `100 × 0,5^(R^0,5)`, `R = collatéral total déposé / volume 24 h`. R 0,05→86, 0,3→68, 1→50, 5,7→19, 17→6, 36→2.
- **Volatilité** = `100 × 0,5^(V / 0,8)`.

Collatéral **stable** : la note de stabilité seule. Volume et ratio sont affichés pour information.

### R2. Le slippage DEX ne compte plus dans la note
La liquidité est mesurée une seule fois, par le volume. La perte attendue n'utilise plus que le choc de prix. Les quotes KyberSwap et les tranches horaires restent affichées à titre d'information sur la fiche vault, sans points.

### R3. Chocs adaptés à l'actif
La pénalité « collatéral à risque à −20 % » disparaît du score (−10/−20/−30 % restent affichés). Le risque de prix est porté par la marge réelle (choc plausible) et la perte attendue (choc sévère), tirés de l'historique de chaque actif.

### R4. Score selon la position
L'axe liquidité dépend du montant déposé P. Position de référence : 10 000 $.
- **Sortie normale** : `P / montant retirable` : 0,01→0, 0,1→5, 0,5→20, 1→40, 2 et plus→50. Retirable nul : 50.
- **Sortie en panique** : part du vault retirable immédiatement, identique pour tous : 50 %→0, 20 %→6, 10 %→12, 2 %→24, 0→30.
- **Utilisation pondérée** : inchangée (25 au plus).
- La pénalité de taille du vault disparaît. Si P dépasse la TVL, une alerte le dit.
`scoring/position.ts` est une fonction pure, sans import Node, utilisée par le score **et** par le navigateur. `VaultScore.positions` contient les notes pour 1 k$, 10 k$, 100 k$, 1 M$, 10 M$ ; `score` et `grade` sont ceux de 10 k$. L'invariant tient pour chaque montant.

### R5. Curator et plafonds
- `setIsAllocator` sort de la liste des timelocks V2.
- `deposit_disabled` (RED) ne plafonne plus : alerte info. Les autres warnings RED plafonnent toujours à 64.
- « Actif défaillant » : registre d'incidents, ou note de stabilité F.
- « Depeg actif » : inchangé (Pharos).


## Révision 3 (demandes de l'utilisateur, 2026-12-17) : prioritaire sur tout ce qui précède

### R6. Plus aucun score de liquidité, pour l'instant
Drapeau `config.useLiquidityScores = false` (réversible, le code et ses tests restent).
- **Axe liquidité du vault** : retiré du score. Plus d'alerte de sortie normale, de sortie en panique ni d'utilisation, plus de points. Les poids des trois autres axes sont ramenés à 100 % en gardant leurs proportions : collatéral 35/75, rendement 20/75, curateur 20/75.
- **Position** : sans cet axe, le montant déposé ne change plus rien. `VaultScore.positions` est vide et le sélecteur « My position » disparaît.
- **Collatéral non stable** : note = volatilité seule. Plus d'alerte ni de pénalité de liquidité ou de volume inconnu. La pénalité de marché de la volatilité reste `50 × 0,4 × (1 − volatilité / 100)`, soit 20 points au plus : retirer la liquidité ne doit pas alourdir la volatilité.
- Restent affichés comme **données, sans points ni couleur de score** : montant retirable, utilisation, volume 24 h, ratio R, slippage.

### R7. Page Collateral
Tous les collatéraux, avec un score visuel en couleur. Pour les stablecoins, lien vers leur fiche Pharos : c'est la seule page où ce nom apparaît.

## Révision 4 (demandes de l'utilisateur, 2026-12-17) : prioritaire sur tout ce qui précède

### R8. Collatéral non stable, hors PT : liquidité et volume seulement
- **Note = 50 % volume + 50 % dépôt / volume** (courbe revue : l'utilisateur veut WETH, WBTC et cbBTC beaucoup plus haut).
  - Volume = `100 × log10(volume 24 h / 100 000 $) / 3`, borné entre 0 et 100 : 100 k$→0, 1 M$→33, 10 M$→67, 100 M$ et plus→100.
  - Dépôt / volume = `100 × 0,5^((R / 30)^0,5)`, `R = collatéral total déposé / volume 24 h` : 50 quand le dépôt vaut 30 jours de volume.
  - Repères (snapshot du 16/12) : WETH 97-98, WBTC 93, cbBTC 87, wstETH 82, weETH 73, kBTC 55, PRIME 34, FXRP 0.
- **La volatilité ne compte plus** dans cette note ni dans la pénalité de marché ; elle reste affichée comme donnée. La marge réelle et la perte attendue (R3) ne changent pas.
- Pénalité de marché = `50 × (1 − note / 100)`, en une seule alerte.
- **Pas de volume fiable (`none`, `stale`, `unavailable`) : « Not rated »**, note `null`, aucun point retiré. Jamais 0.
- **PT Pendle : « Not rated »** tant que leur méthode propre n'est pas adoptée (voir `docs/recherche/`). Ni volume ni volatilité ne les note.
- L'axe liquidité **du vault** et le sélecteur de position restent retirés (R6).

### R9. Garde-fous au niveau du vault
Part = somme des allocations du vault vers les marchés concernés.
1. **`collateral-not-rated`** : plus de 20 % du vault sur des collatéraux non stables « Not rated » (PT compris) → note plafonnée à B+.
2. **`withdrawals-suspended`** : plus de 20 % du vault sur des collatéraux du registre `data/suspensions.json` → note plafonnée à C+.
- Seuils et plafonds dans la config. Sous le seuil : alerte affichée avec la part, sans point. Le plafond le plus bas l'emporte. L'invariant tient.
- Les stablecoins non notés gardent leur règle actuelle, sans double peine.

**`data/suspensions.json`**, tenu à la main comme `incidents.json`, jamais déduit d'un symbole :
`[{ id, status: "suspended" | "lifted", since, checkedAt, summary, assets: [{ chainId, address, symbol, relation: "direct" | "wrapper" | "pt" }], sources: [{ title, url, date }] }]`
Textes en anglais. Seules les entrées `suspended` agissent. `checkedAt` est affiché ; au-delà de 14 jours, l'alerte dit que l'information doit être revérifiée.

### R10. Une page par collatéral : `/collateral/{chain}/{address}/`
Toute la ligne est cliquable sur la page Collateral, et chaque collatéral d'une fiche vault y mène. Contenu :
1. **En-tête** : symbole, nom, type, chaîne, adresse, jauge en couleur, alertes (rachats suspendus, « Not rated » avec la raison).
2. **Détail de la note**, dont la somme doit être visible et retomber sur la note affichée :
   - *non stable, hors PT* : part volume et part dépôt / volume, avec valeurs d'entrée, formule, poids et points ;
   - *stablecoin* : Backing (40 %), Exit (35 %), Control (25 %), puis ajustements et plafonds jusqu'à la note finale, avec la raison d'un plafond actif. Source nommée et liée : Pharos ;
   - *PT* : « Not rated », échéance et jours restants. Pas de note de méthode en attente ;
   - *sans volume* ou *non noté par la source* : la raison exacte, jamais 0.
3. **Données sans points** : prix et historique, volatilité, pertes à la revente (devis DEX), volume et sa source.
4. **Où il est utilisé** : marchés (actif prêté, LLTV, offre, dette, utilisation) et vaults exposés (part, montant, note), avec liens.

**Données** : `GET /api/report-cards/v9` (clé requise, une seule requête d'environ 10 Mo pour les 366 jetons). N'en garder que le nécessaire par actif : piliers, poids, note pondérée, multiplicateur, ajustements, plafonds, raisons, date. Note et détail doivent venir de la même publication ; sinon, afficher la note sans le détail. Sans clé, le site se construit quand même, sans le détail.
Le nom Pharos est permis sur `/collateral/` **et sur les pages `/collateral/…/`**, nulle part ailleurs.

### R11. Fiche vault : menu dépliant des collatéraux, détaillés par marché
- Une ligne par collatéral, fermée par défaut : symbole, jauge de note, part du vault, montant alloué, nombre de marchés, alertes. Tri par part décroissante.
- Un clic ouvre la ligne et montre **chaque marché** de ce collatéral où le vault prête : actif prêté, LLTV, part et montant du vault, offre, dette, utilisation, liquidité disponible, oracle, points perdus avec leur raison, lien Morpho.
- Plusieurs lignes peuvent rester ouvertes ; boutons « Expand all » et « Collapse all ». Un second clic ferme.
- Les fonds inactifs et les parts non lisibles ont leur propre ligne. La somme des parts doit donner 100 %.
- Même principe sur la page Collateral : la ligne s'ouvre sur ses marchés, avec un lien vers la page du collatéral.
- `<details>` natif ou bouton avec `aria-expanded` : clavier, téléphone, et contenu lisible sans JavaScript.
