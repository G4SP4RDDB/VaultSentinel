# MorphoWatcher : architecture et contrats

Ce document est le contrat entre les modules. `packages/core/src/types.ts` le transcrit ; en cas de conflit, on corrige les deux ensemble.

## Principes

1. **Aucune donnée inventée.** Une valeur absente vaut `null`, donne la qualité `ungraded` avec sa raison : jamais un zéro, jamais « low », jamais un défaut silencieux.
2. Un actif est identifié par **adresse + chainId** (clé `"{chainId}:{adresse en minuscules}"`), jamais par symbole.
3. Chaque vérification porte une raison courte en anglais, affichable telle quelle.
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
  src/scoring/   index.ts  quality.ts  market.ts  market-letter.ts  asset.ts  exits.ts  conversion.ts  vault.ts  curator.ts  context.ts  history.ts  invariant.ts  pt.ts  math.ts
  src/cli/       fetch.ts  score.ts  calibrate.ts  record-fixtures.ts
  test/          *.test.ts  fixtures/ (réponses API réelles)
apps/web/        Astro statique
data/
  incidents.json       registre éditorial, une URL source par entrée au minimum
  suspensions.json     registre des retraits suspendus, tenu à la main, obligatoire (même vide)
  exits.json           registre des sorties hors du marché local (rachat, pont), tenu à la main, obligatoire (même vide)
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

Détail de la note : avec la clé seulement, `GET /api/report-cards/v9` (une requête, ~10 Mo, cache 12 h) réduit à l'arrivée en `PharosInfo.breakdown` (piliers et poids, moyenne pondérée, plafond doux « headroom », multiplicateur de peg, ajustement de déploiement, bonus, plafonds, note finale) et `nrReasons`. Chaque étape est vérifiée à 0,01 près jusqu'à `arrondi(min(preCap, plafonds)) = score` ; fiche d'une autre publication que la note (lettre ou score différents), fiche non notée ou calcul qui ne retombe pas : `breakdown` null, raison dans la note de la source. Sans clé ou en erreur : `breakdown` null, le fetch continue. Registre `data/suspensions.json` : chargeur strict `sources/suspensions.ts`. Registre `data/exits.json` : chargeur strict `sources/exits.ts`, mêmes règles ; un pont liste un contrat par chaîne, sur deux chaînes au moins ; `into`, réservé aux rachats, liste les actifs obtenus. `pnpm score` avertit si une entrée ne correspond à aucun actif du snapshot, porte un autre symbole ou date de plus de 90 jours.
Un depeg est actif si `endedAtISO` est null. Échelle Pharos différente de la nôtre (A+ dès 87) : on raisonne sur la **lettre**.
Un stablecoin est un actif présent chez Pharos, ou tagué `stablecoin` ou `usd-pegged` par Morpho. Tagué mais absent de Pharos : « non couvert », logué et listé dans `uncoveredStablecoins`.

### KyberSwap (slippage)
`https://aggregator-api.kyberswap.com/{ethereum|base}/api/v1/routes?tokenIn&tokenOut&amountIn`, sans clé, header `x-client-id: morphowatcher`. Pour chaque paire collatéral/prêt utilisée : une quote de référence (~1 000 $), puis 100 k$, 1 M$, 3 M$, 10 M$ et 50 M$, plafonnées au collatéral total du marché. Slippage = 1 − (prix obtenu / prix de référence). Fallback : dernière quote en cache de moins de 7 jours (`stale`), sinon `unavailable`. Le code 4009 (« amountIn is greater than max allowed ») signifie que la taille ne passe pas : `no_route` aussi. Ces quotes donnent le coût de vente dans la lettre d'un marché. « Aucune route » est un résultat (`no_route`), pas une panne.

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

/** Vente cotée relevée à la main : fraction perdue, contre dollars. */
export interface HandQuote { sizeUsd: number; cost: number }
export interface RegistrySource { title: string; url: string; date: string }
/**
 * Actif obtenu par la conversion, ou seulement détenu en route (`held` : sa qualité compte, pas son coût de vente).
 * `asset` : actif du snapshot, avec des cotations relevées à la main si le snapshot n'en a pas de la bonne taille. `external` : actif absent des données.
 */
export type ExitInto =
  | { asset: Key; held?: true | undefined; quotes?: HandQuote[] | undefined; source?: RegistrySource | undefined }
  | { external: { symbol: string; volume24hUsd: number; quotes: HandQuote[]; date: string; source: RegistrySource }; held?: true | undefined };

/**
 * Registre des sorties hors du marché local, data/exits.json, tenu à la main : rachat par l'émetteur, ou pont vers une autre chaîne.
 * Jamais déduit d'un symbole. N'agit que sur la composante « risque de bad debt » d'un marché. Textes en anglais.
 */
export interface ExitEntry {
  id: string; kind: 'redemption' | 'bridge';
  assets: { chainId: number; address: string; symbol: string }[]; // adresses en minuscules ; pont : les contrats d'un même actif, un par chaîne
  access: 'open' | 'restricted';                 // restricted : réservé à des détenteurs agréés
  delayDays: number | null; feeShare: number | null; // null : inconnu, la sortie n'est pas utilisée
  dailyLimitUsd: number | null;                  // null : aucune limite connue
  into?: ExitInto[] | undefined;                 // rachat seulement : actifs obtenus ou détenus en route ; le collatéral peut alors être noté comme eux
  checkedAt: string; summary: string;            // checkedAt AAAA-MM-JJ
  sources: { title: string; url: string; date: string }[];
}

export type Quality = 'high' | 'middle' | 'low' | 'ungraded';
export type Letter = 'A' | 'B' | 'C' | 'D' | 'E';
export type Shares = Record<Quality, number>;

/** Une vérification. `reason` : phrase courte en anglais, affichable telle quelle. */
export interface Check {
  quality: Quality;
  reason: string;
  value: number | null;                          // mesure : actif stable = score de stabilité ; autre = profondeur (0-100) ; perte = fraction ; oracle = null
}
/** Une composante de la lettre d'un marché. `value` : mesure de la vérification d'origine, s'il y en a une. */
export interface Component { letter: Letter | null; value: number | null; reason: string } // null : Ungraded
/** Sortie retenue pour vendre le collatéral : la meilleure des sorties disponibles. `recovery` se recalcule depuis `fall` et `cost`. */
export interface MarketExit {
  kind: 'local' | 'bridge' | 'redemption';
  id: string | null;                             // entrée de data/exits.json ; null : vente locale
  chainId: number | null;                        // chaîne de la vente ; null : rachat
  access: 'open' | 'restricted';
  delayDays: number;
  fallDays: number; fall: number;                // fenêtre (délai compris) et pire baisse sur cette fenêtre
  cost: number;                                  // frais de l'entrée + coût de vente ; vente locale : saleCost
  conversion: { fee: number; sales: { symbol: string; cost: number }[] } | null; // entrée avec `into` : cost = fee + la vente la plus chère des actifs obtenus
}
/** Lettre d'un actif obtenu ou détenu pendant une conversion. */
export interface IntoRating { symbol: string; key: Key | null; held: boolean; quality: Quality; measure: Measure; letter: Letter } // key null : hors des données
export type Measure = 'stability' | 'depth' | 'registry'; // registry : défaut, suspension ou avertissement Morpho
export interface MarketComponents {
  badDebt: Component & {                         // value = recovery
    lltv: number;
    fall1d: number | null;                       // pire baisse sur 1 jour du ratio collatéral/prêt, 365 jours, sans exception pour une même devise
    saleSizeUsd: number | null;                  // taille d'une des ventes de la liquidation, après fall1d
    saleCost: number | null;                     // vente locale : fraction perdue à la vente ; 1 : vente impossible ; null : aucune cotation
    recovery: number | null;                     // part récupérée d'un prêt à la LLTV ; plus de 1 : marge restante
    exit: MarketExit | null;                     // sortie retenue ; null : aucune n'est mesurable, donc recovery null
    history: { id: string; symbols: string[]; crash: Quality } | null; // historique du collatéral trop court : baisses mesurées sur les actifs de l'entrée `id` ; crash : vérification 2 refaite avec elles
  };
  collateral: Component & {
    measure: Measure;                            // mesure qui donne la lettre : celle de l'actif, ou de l'actif obtenu
    conversion: { id: string; ownLetter: Letter | null; ownMeasure: Measure; into: IntoRating[] } | null; // lettre de l'actif obtenu, à la place de la sienne
  };
  oracle: Component;
  loan: Component;                               // actif prêté
}
/** Évaluation d'un marché, une seule fois, indépendante du vault. */
export interface MarketRating {
  letter: Letter | null;                         // la pire des quatre composantes ; null : Ungraded ; sans effet sur les vaults
  components: MarketComponents;
  quality: Quality;                              // une vérification low suffit pour low ; sinon ungraded s'il en manque une ; sinon la pire ; sans la monnaie
  currency: Check;                               // actif prêté : même règle que la monnaie d'un vault ; compte dans `letter`, pas dans `quality`
  checks: { asset: Check; crashLoss: Check; oracle: Check };
  worstFall: number | null;                      // pire baisse sur 7 jours du ratio collatéral/prêt, 365 jours ; null si non mesurée
}
/** Un marché dans un vault. Ses vérifications sont dans ScoreOutput.markets[market]. */
export interface VaultMarket {
  market: Key; share: number;                    // part normalisée du vault
  quality: Quality;                              // qualité du marché combinée à celle de la monnaie du vault
  marketQuality: Quality | null;                 // null : marché absent du snapshot (compté ungraded)
}
/** Axe calculé sur des parts : table de lettres sur la partie notée, puis A 100, B 80, C 60, D 40, E 20. */
export interface ShareAxis {
  score: number | null; letter: Letter | null;   // null : plus de 20 % de parts ungraded
  shares: Shares;                                // collatéral : du vault entier ; oracle : de l'argent prêté (tout à 0 si rien n'est prêté)
}
export interface CuratorCheck {
  id: 'verified' | 'age' | 'managed' | 'incidents' | 'timelock';
  points: number | null;                         // 0 à 20 ; null : donnée absente, retirée du dénominateur
  reason: string;
}
export interface CuratorAxis { score: number | null; checks: CuratorCheck[] } // null : trop de données absentes
export interface Withdrawals { status: 'open' | 'blocked' | 'unknown'; withdrawableUsd: number | null; shareOfTvl: number | null }
export interface VaultScore {
  key: Key;
  letter: Letter | null;                         // null : Ungraded
  overall: number | null;                        // moyenne pondérée des axes, 0-100
  letterBeforeLimit: Letter | null;              // lettre de `overall`, avant « jamais meilleure que le collatéral ou l'oracle »
  loweredByCurator: boolean;                     // curateur faible : la lettre a perdu un cran (jamais vrai pour un E resté E)
  axes: { collateral: ShareAxis; curator: CuratorAxis; oracle: ShareAxis };
  shares: Shares;                                // parts du vault par qualité (toutes vérifications + monnaie) ; somme = 1
  currency: Check;                               // actif du vault
  idleShare: number;                             // fonds non prêtés et marchés sans collatéral : qualité de la monnaie
  unreadableShare: number;                       // allocation illisible : ungraded
  markets: VaultMarket[];                        // part décroissante ; Σ share + idleShare + unreadableShare = 1
  withdrawals: Withdrawals;                      // avis séparé, sans effet sur la lettre
}
/** Faits sur un curateur. Bad debt au prorata de ses dépôts actuels, sans effet sur les notes ; partial : borne basse, données manquantes. */
export interface CuratorFacts { id: string; incidents: string[]; unrealizedBadDebtUsd: number; realizedBadDebtUsd: number; partial: boolean }
export interface ScoreOutput {
  generatedAt: string; configVersion: string;
  markets: Record<Key, MarketRating>;            // tous les marchés du snapshot qui ont un collatéral
  vaults: VaultScore[]; curators: CuratorFacts[];
}
```

## Scoring

Le site répond à une question : à quel point ce vault est-il risqué, vu la qualité de ce contre quoi il prête ? Ni le rendement ni la liquidité n'entrent dans la note. Les seuils sont dans `config.ts` ; les valeurs ci-dessous sont celles de la version 2026-12-31.1. Chaque marché reçoit aussi sa propre lettre, sans effet sur celle des vaults.

### Qualités

`high`, `middle`, `low`, `ungraded`. Combinaison : une vérification `low` suffit pour `low` ; sinon `ungraded` s'il en manque une ; sinon la pire.

### Vérifications d'un marché (`market.ts`)

1. **Actif.** Défaillant (`incidents.json`), suspendu (`suspensions.json`) ou `unrecognized_collateral_asset` : `low`. Stablecoin : `low` si un depeg à la baisse est en cours ; sinon note de stabilité A+ à B- `high`, C+ à C- `middle`, D et F `low`, sans note `ungraded`. Autre actif : profondeur de marché de 50 ou plus `high`, de 20 ou plus `middle`, sinon `low` ; PT Pendle, volume ou dépôts absents ou périmés : `ungraded`.
   Profondeur = 50 % `100 × log(V / 100 k$) / log(100 M$ / 100 k$)` (bornée à 0-100) + 50 % `100 × 0,5^((R / 30)^0,5)`, V le volume 24 h, R les dépôts en collatéral de toutes les chaînes divisés par V.
2. **Perte en cas de krach.** La pire baisse sur 7 jours du ratio collatéral/prêt des 365 derniers jours est appliquée aux emprunteurs d'aujourd'hui (histogramme de LTV, bonus de liquidation compris, aucune liquidation entre-temps). On garde le maximum entre cette perte et la bad debt non réalisée, rapportées à l'offre : moins de 2 % `high`, moins de 10 % `middle`, sinon `low`. Bad debt sous 1 $ ignorée. Paire de même devise : bad debt seule. Aucune dette : 0. Moins de 60 jours de prix, positions ou bad debt absentes : `ungraded`, sauf si la partie mesurée est déjà `low`.
3. **Oracle.** `unrecognized_oracle` ou `incorrect_oracle_configuration` : `low`. Type `Unknown` ou `CustomOracle` : `middle`. Type null : `ungraded`. Sinon `high`. Avertissements indisponibles : dit dans la raison.

### Lettre d'un marché (`market-letter.ts`)

Note le marché seul, pour ses prêteurs. **La pire de quatre composantes**, publiées dans `MarketRating.components`. Un E mesuré donne E même si une autre composante manque ; sinon une composante manquante donne `ungraded`. La note des vaults ne l'utilise pas : elle part de `quality` et `checks`, inchangés.

1. **Risque de bad debt.** Un emprunteur est à la LLTV et la pire baisse d'un jour de l'année se reproduit : quelle part du prêt est récupérée ?
   `part = (1 − baisse) / LLTV × min(1 / bonus de liquidation, 1 − coût de vente)`
   - Baisse : ratio collatéral/prêt sur 1 jour, 365 jours, mêmes nettoyage et minimum de 60 jours que la vérification 2, sans exemption pour une même devise.
   - Taille d'une vente : max(dette liquidable après la baisse, 10 % de la dette) / 10. Dette liquidable : tranches d'histogramme à `LLTV × (1 − baisse)` ou plus.
   - Coût : slippage de `exitQuotes`, interpolé depuis (0, 0), négatif ramené à 0. Au-delà de la plus grande taille cotée : vente impossible (coût 1, part 0) si une taille supérieure est `no_route`, sinon dernier coût connu. Aucune cotation : composante manquante, jamais E. Aucune dette : coût 0.
   - Lettres : 100 % A, 90 % B, 85 % C, 75 % D, sinon E (bornes incluses).
   - Puis la vérification 2 (positions actuelles et bad debt existante) : `middle` limite à C, `low` donne E, `ungraded` rend la composante manquante.
   - Sortie : le coût ci-dessus est celui de la vente locale. Une entrée de `data/exits.json` ajoute une autre sortie (`exits.ts`), avec la baisse sur `1 + délai` jours (arrondi au jour supérieur) :
     - pont : frais + coût d'une vente de même taille sur l'autre chaîne, lu dans les marchés du même actif dont le prêt a la même devise (ou est le même actif, relié par une entrée de pont). Le moins cher est retenu. Il faut une cotation de cette taille ou plus, sinon la sortie est indisponible ;
     - rachat : frais seuls. Jamais pour un collatéral suspendu.
   - Indisponible aussi : délai ou frais inconnus, délai de plus de 7 jours, montant à sortir (taille × 10) au-dessus de `limite par jour × (1 + délai)`, frais et coût de 100 % ou plus.
   - Accès restreint : lettre C au mieux. La sortie retenue a la meilleure lettre, puis la meilleure part récupérée ; à égalité, la vente locale. Une sortie ne dégrade donc jamais une composante mesurée ; si la vente locale n'est pas cotée, elle la rend mesurable. Elle est publiée dans `badDebt.exit`.
   - Historique : si celui du collatéral manque ou compte moins de 60 jours, une conversion (ci-dessous) apporte celui des actifs de sa route : pire baisse de tous, tous requis. La vérification 2 est alors refaite avec cette baisse, pour cette composante seulement. Publié dans `badDebt.history`.
2. **Qualité du collatéral.** Défaut, suspension ou avertissement Morpho : E. Stablecoin : `high` A, `middle` C, `low` E. Autre actif, par profondeur : `high` A, `middle` B, `low` C, car le coût de vente compte déjà dans la première composante.
   - **Conversion (`conversion.ts`).** Un collatéral que chacun peut échanger en moins d'un jour contre un autre actif est noté comme cet actif. Il faut une entrée `redemption` avec `into`, un accès libre, un délai connu et inférieur à 1 jour, des frais connus, et un montant à sortir (taille × 10) connu et inférieur ou égal à `dailyLimitUsd`. Aucune conversion pour un collatéral en défaut, suspendu ou signalé par Morpho. Une entrée avec `into` qui ne remplit pas ces conditions n'est pas utilisée du tout.
   - Lettre : la pire des actifs de `into`, y compris ceux seulement détenus en route (`held`). Stablecoin : note de stabilité ; autre actif : profondeur, avec ses dépôts et ceux du collatéral converti ; actif hors des données (`external`) : volume relevé à la main. Un actif sans note : pas de lettre héritée. Elle ne remplace qu'une lettre absente ou une lettre de profondeur moins bonne, jamais une note de stabilité. Publié dans `collateral.conversion`.
   - Dans la composante 1, le coût est `frais + vente la plus chère des actifs obtenus` (sans `held`) : 0 pour l'actif prêté, ou pour un stablecoin de même devise sans cotation manuelle ; sinon cotation du snapshot de cette taille ou plus ; sinon `quotes` de l'entrée, en dollars, pour un prêt en dollars seulement. Aucune cotation : la conversion ne sert pas à cette composante.
3. **Oracle** et 4. **actif prêté** (`currency`) : `high` A, `middle` C, `low` E.

Les mesures (`fall1d`, `saleSizeUsd`, `saleCost` pour la vente locale, `exit` et `recovery` pour la sortie retenue) sont publiées ; l'invariant recalcule la part récupérée et toutes les lettres. Seuils et plafonds : `config.market`.

Limites : seuils choisis, non calibrés ; une année calme flatte un actif ; les prix quotidiens ignorent les chutes en séance ; une sortie absente du registre est ignorée ; les volumes, limites et cotations relevés à la main vieillissent ; une conversion relevée aujourd'hui s'applique à un snapshot plus ancien ; la taille d'une vente vient de la baisse sur 1 jour, même quand la sortie prend plus longtemps ; une limite par jour est supposée entièrement disponible pour ce marché ; le rachat est supposé se faire à la valeur de l'oracle ; un délai plus long relève aussi le montant permis par la limite.

### Monnaie du vault

Stablecoin : même règle que ci-dessus. Autre actif : `high` sauf défaillant ou suspendu. La qualité d'un marché dans un vault se combine à celle de la monnaie ; le cash et les marchés sans collatéral prennent la qualité de la monnaie ; une allocation illisible est `ungraded`.

### Trois axes, de 0 à 100 (`vault.ts`, `curator.ts`)

- **Qualité du collatéral (60 %)** : parts du vault selon les vérifications 1 et 2 et la monnaie.
- **Oracle (15 %)** : parts de l'argent prêté selon la seule vérification 3 ; rien de prêté : 100.
- Pour ces deux axes, les parts `ungraded` sont mises de côté (plus de 20 % : axe `ungraded`), le reste est ramené à 100 %, puis la première ligne vraie donne la lettre :

| Condition (strictement plus de) | Lettre | Points |
|---|---|---:|
| 25 % low | E | 20 |
| 5 % low | D | 40 |
| 1 % low ou 50 % middle | C | 60 |
| 10 % middle | B | 80 |
| sinon | A | 100 |

- **Curateur (25 %)** : cinq questions à 20 points. Vérifié par Morpho ; plus ancien vault suivi d'au moins 365 jours ; au moins 10 M$ gérés ; aucune perte dans le registre d'incidents (`exposed` : 10 points) ; plus court délai pertinent d'au moins 3 jours (pouvoirs tous abandonnés : oui). Une question sans donnée sort du dénominateur ; à partir de trois, l'axe est `ungraded`.

### Lettre du vault

Moyenne pondérée des axes : A dès 85, B dès 70, C dès 55, D dès 40, sinon E. **La lettre n'est jamais meilleure que celle du collatéral ni que celle de l'oracle.** `ungraded` (lettre null) si l'un de ces deux axes l'est, ou si plus de 20 % du vault l'est toutes vérifications confondues. Si seul le curateur est `ungraded`, les deux autres se partagent son poids.

**Curateur faible.** Après cette limite, un score de curateur de 60 ou moins (`config.curator.weakMax`) retire une lettre. E reste E, `ungraded` reste `ungraded`, un axe curateur `ungraded` n'a aucun effet. `loweredByCurator` n'est vrai que si la lettre a réellement baissé.

**Les poids 60 / 25 / 15 sont une proposition que l'utilisateur n'a pas confirmée.** Ils sont à un seul endroit, `config.axes`. Avec les données du 17 décembre 2026, l'axe curateur ne change des lettres que par la règle du curateur faible (15 vaults).

### Retraits

Avis séparé, sans effet sur la lettre : `blocked` si moins de 1 % du vault est retirable, `open` sinon, `unknown` si la donnée manque.

### Invariant

`invariant.ts` recalcule chaque lettre, axe et part à partir des vérifications publiées ; le CLI `score` et le build du site échouent au moindre écart.

### Limites connues

Effets de seuil ; seuils et poids choisis, non calibrés sur des pertes ; une lettre n'est pas une probabilité ; elle décrit l'allocation du jour. **Après la fermeture de l'API GraphQL (2027-01-31), le type d'oracle devient null : sans autre source, tout vault qui prête devient `ungraded`.**

## Site

- Statique, en anglais, lisible sans JavaScript. Style inspiré des pages publiques de Morpho, feuille de style écrite ici, polices système. « Independent project, not affiliated with Morpho » est dans l'en-tête de chaque page.
- Une information n'apparaît qu'une fois par page. Fiche vault : lettre et radar des trois axes, puis marchés groupés Low, Middle, Ungraded, High, chacun avec sa raison, dépliable ; explications secondaires dans une infobulle native (`popover`).
- Filtres et tri des listes dans l'URL (`src/scripts/list-core.ts` ; `list.ts` pour une ligne par élément, `pairs.ts` pour les marchés).
- Liste `/markets/` : une ligne par paire collatéral / actif prêté (« cbBTC / USDC »), toutes chaînes et tous seuils confondus, par dépôts décroissants ; elle se déplie sur ses marchés, ou ouvre directement le marché s'il est seul. Un actif est le même d'une chaîne à l'autre s'il a le même id CoinGecko ou le même id Pharos, jamais sur son symbole (`groupPairs`, `src/lib/market.ts`). Seules exceptions, listées par adresse dans `SAME_ASSET` : WETH et wstETH, dont les id CoinGecko diffèrent sur Base. Deux paires d'actifs distincts mais de mêmes symboles sont distinguées par le logo de leur chaîne. Une paire n'a pas de note propre : sa ligne montre les lettres de ses marchés. Les filtres portent sur les marchés ; lettres, seuils et totaux suivent les marchés retenus. Un total incomplet s'affiche « At least ».
- Marchés : une page par marché qui a un collatéral, `/markets/{chaîne}/{marketId}/` (lettre, quatre composantes avec leurs raisons, vaults notés qui y prêtent). Dans une fiche vault, un marché ouvert montre les vérifications High, Middle, Low, car la note des vaults les utilise encore.
- Le nom de la source des notes de stabilité n'apparaît que sous `/collateral/` (`scripts/check-names.mjs`).
- Logos : `@web3icons/core`, version figée, servis par le site sous `/logos/`. Un token reçoit un logo par son adresse, jamais par son symbole (`src/lib/logos.ts`) ; sans logo, son symbole en texte.
- Thème clair ou sombre selon le système (`prefers-color-scheme`), sans réglage dans le site.

### Connexion d'un wallet

Lecture seule. Le bouton de l'en-tête (`src/scripts/wallet.ts`) découvre les wallets par EIP-6963, avec `window.ethereum` en secours, et ne demande que l'adresse (`eth_requestAccounts`) : jamais de signature, de transaction ni de changement de chaîne. « Disconnect wallet » efface l'adresse et tente `wallet_revokePermissions`.

- Aucun backend. L'adresse reste dans le navigateur (`localStorage`, clé `mw-wallet`, avec le `rdns` du wallet) et n'est envoyée qu'à `api.morpho.org`.
- La page `/positions/` (`src/scripts/positions.ts`) lit en direct, avec pagination, `/v0/vaults-v1/users/{adresse}/positions`, `/v0/vaults-v2/users/{adresse}/positions` et `/v0/blue/users/{adresse}/positions`. Au moindre échec, la page affiche une erreur, jamais un portefeuille partiel.
- Prêts directs : seules les lignes avec `supply_shares > 0` comptent ; un emprunt ou un collatéral n'est pas un dépôt. Montant = `supply_shares × (total_supply_assets + 1) / (total_supply_shares + 1 000 000)`, arrondi vers le bas, avec les totaux lus dans `/v0/blue/markets/{chaîne}:{marketId}/state` pour les seuls marchés notés détenus (4 requêtes à la fois, 100 marchés au plus, erreur au-delà).
- Les notes et les prix sont ceux du build : la page contient une ligne par vault et par marché noté dans des `<template>`, le navigateur ne garde que les lignes détenues. Un actif sans prix est affiché en quantité de tokens. Les vaults et marchés détenus mais non notés sont seulement comptés, ensemble ; un dépôt dont le montant est nul est ignoré.
- Logique pure et testée : `src/lib/positions.ts`, sans dépendance à Node.
