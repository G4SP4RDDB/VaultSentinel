// Transcription de docs/ARCHITECTURE.md, section « Types ». En cas de conflit, corriger les deux ensemble.

export type Key = string; // "{chainId}:{adresse ou marketId en minuscules}"

export interface DepegEvent { id: string; direction: string; peakBps: number; startedAt: string; endedAt: string | null }
export interface PharosInfo {
  id: string; symbol: string; grade: string | null; score: number | null; ratingStatus: string;
  pegCurrency: string | null; listingClass: string | null;
  dewsScore: number | null; dewsBand: string | null; priceUsd: number | null;
  activeDepeg: DepegEvent | null; depegs90d: DepegEvent[];
  asOf: string; url: string;
  nrReasons: string[];                           // raisons « non noté » de la fiche Pharos (vide si notée ou fiche absente)
  breakdown: PharosBreakdown | null;             // null : pas de clé, erreur, fiche absente, non notée, autre publication que la note, ou calcul qui ne retombe pas sur la note
}
/**
 * Détail de la note Pharos (GET /api/report-cards/v9), réduit à l'arrivée. Chaîne de calcul, dans l'ordre :
 *   weightedMean   = Σ pillars[i].weight × pillars[i].score  (+ Σ pillarsPricedUnknown weight × score)
 *   qualityScore   = plafond doux « headroom » : weightedMean ramené vers weakestScore + headroom (valeur publiée par Pharos)
 *   baseScore      = qualityScore × pegMultiplier
 *   deploymentAdjustedScore = baseScore − deploymentPoints
 *   preCapScore    = deploymentAdjustedScore + Σ adjustments[].points
 *   finalScore     = arrondi(min(preCapScore, caps[].limit)) = PharosInfo.score
 * Chaque égalité est vérifiée à 0,01 près ; sinon breakdown = null.
 */
export interface PharosBreakdown {
  asOf: string;                                  // date de la publication des fiches (asOfSec)
  methodology: string;                           // ex. "10.64"
  pillars: { pillar: 'backing' | 'exit' | 'control' | string; weight: number; score: number }[]; // piliers notés
  pillarsPricedUnknown: { pillar: string; weight: number; score: number; reason: string }[];     // pilier inconnu compté à un score fixe
  weightedMean: number;
  headroom: { weakestPillar: string; weakestScore: number; points: number; method: string };
  qualityScore: number;
  pegMultiplier: number;
  baseScore: number;
  deploymentPoints: number;
  deploymentAdjustedScore: number;
  adjustments: { label: string; points: number }[];
  preCapScore: number;
  caps: { kind: string; limit: number; reason: string; binding: boolean }[];
  bindingCap: { kind: string; limit: number; reason: string } | null;
  finalScore: number;
  weakestPillar: { pillar: string; score: number } | null;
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

/**
 * Registre des suspensions de retrait instantané, data/suspensions.json, tenu à la main.
 * Jamais déduit d'un symbole : chaque lien jeton → actif est prouvé on-chain ou par une API.
 * Seules les entrées `suspended` agissent. Textes en anglais.
 */
export type SuspensionStatus = 'suspended' | 'lifted';
export type SuspensionRelation = 'direct' | 'wrapper' | 'pt';
export interface SuspensionAsset { chainId: number; address: string; symbol: string; relation: SuspensionRelation } // address en minuscules
export interface SuspensionSource { title: string; url: string; date: string }                                       // date AAAA-MM-JJ
export interface Suspension {
  id: string; status: SuspensionStatus;
  since: string; checkedAt: string;              // AAAA-MM-JJ ; checkedAt affiché, à revérifier au-delà de 14 jours
  summary: string;                               // suspension du retrait instantané, pas une perte
  assets: SuspensionAsset[]; sources: SuspensionSource[];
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

/** Qualité d'une vérification, d'un marché. `ungraded` : une donnée manque ; ce n'est ni `low` ni 0. */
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
