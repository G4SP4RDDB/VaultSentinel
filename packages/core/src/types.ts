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
 * Registre des suspensions de retrait instantané (R9), data/suspensions.json, tenu à la main.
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
