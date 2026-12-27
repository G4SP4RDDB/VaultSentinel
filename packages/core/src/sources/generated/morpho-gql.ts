export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  Address: { input: string; output: string; }
  BigInt: { input: string | number; output: string | number; }
  HexString: { input: string; output: string; }
  MarketId: { input: string; output: string; }
};

/** Account */
export type Account = {
  /**
   * Account adress.
   * @deprecated GraphQL API retirement
   */
  address: Scalars['Address']['output'];
  /**
   * Additional information about the account.
   * @deprecated GraphQL API retirement
   */
  metadata: PaginatedAddressMetadata;
};


/** Account */
export type AccountMetadataArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};

export type ActiveAdapterData = {
  /**
   * The adapter. Null if the adapter is not recognized.
   * @deprecated GraphQL API retirement
   */
  adapter?: Maybe<VaultV2Adapter>;
  /** @deprecated GraphQL API retirement */
  adapterAddress: Scalars['Address']['output'];
};

/** Adapter cap data */
export type AdapterCapData = ActiveAdapterData & {
  /**
   * The adapter. Null if the adapter is not recognized.
   * @deprecated GraphQL API retirement
   */
  adapter?: Maybe<VaultV2Adapter>;
  /** @deprecated GraphQL API retirement */
  adapterAddress: Scalars['Address']['output'];
};

export type AddressMetadata = {
  /** @deprecated GraphQL API retirement */
  metadata: Metadata;
};

/** Aragon address metadata */
export type AragonAddressMetadata = {
  /** @deprecated GraphQL API retirement */
  description?: Maybe<Scalars['String']['output']>;
  /** @deprecated GraphQL API retirement */
  ensDomain?: Maybe<Scalars['String']['output']>;
  /** @deprecated GraphQL API retirement */
  name?: Maybe<Scalars['String']['output']>;
};

/** Asset */
export type Asset = ChainReference & {
  /**
   * ERC-20 token contract address
   * @deprecated GraphQL API retirement
   */
  address: Scalars['Address']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  decimals: Scalars['Float']['output'];
  /**
   * Historical price in USD, for display purpose
   * @deprecated GraphQL API retirement
   */
  historicalPriceUsd: Array<FloatDataPoint>;
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /**
   * Token logo URI, for display purpose
   * @deprecated GraphQL API retirement
   */
  logoURI?: Maybe<Scalars['String']['output']>;
  /** @deprecated GraphQL API retirement */
  name: Scalars['String']['output'];
  /**
   * Current asset price in USD.
   * @deprecated GraphQL API retirement
   */
  price?: Maybe<AssetPrice>;
  /** @deprecated GraphQL API retirement */
  symbol: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  tags?: Maybe<Array<Scalars['String']['output']>>;
  /**
   * Morpho Vault V1
   * @deprecated GraphQL API retirement
   */
  vault?: Maybe<Vault>;
  /** @deprecated GraphQL API retirement */
  yield?: Maybe<AssetYield>;
};


/** Asset */
export type AssetHistoricalPriceUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Asset */
export type AssetPriceArgs = {
  maxLag?: InputMaybe<Scalars['Int']['input']>;
};

export type AssetOrderBy =
  | 'Address';

/** Asset price */
export type AssetPrice = {
  /**
   * Asset price in USD, for display purpose.
   * @deprecated GraphQL API retirement
   */
  usd: Scalars['Float']['output'];
};

export type AssetReference = {
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
};

/** Selector for an asset by chain ID and address */
export type AssetSelectorInput = {
  /** Asset address */
  address: Scalars['Address']['input'];
  /** Chain ID */
  chainId: Scalars['Int']['input'];
};

/** Asset yield */
export type AssetYield = {
  /**
   * Asset yield (APR)
   * @deprecated GraphQL API retirement
   */
  apr: Scalars['Float']['output'];
};

export type AssetsFilters = {
  /** Filter by token contract address. Case insensitive. */
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Filter assets that are listed by specific curators */
  curator_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter assets that are listed as collateral on at least one market */
  isCollateralAsset?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter assets that are listed as loan on at least one market */
  isLoanAsset?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter assets that are listed on at least one market (collateral or loan) */
  isMarketAsset?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter assets that are listed by at least one vault */
  isVaultAsset?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by listed status */
  listed?: InputMaybe<Scalars['Boolean']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  /** Filter by token symbol */
  symbol_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by token's tags */
  tags_in?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type BadDebtRealizedMarketWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  badDebtAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  badDebtShare: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  badDebtUsd?: Maybe<Scalars['Float']['output']>;
  /** @deprecated GraphQL API retirement */
  totalSupplyAssets: Scalars['BigInt']['output'];
};

export type BadDebtUnrealizedMarketWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  badDebtAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  badDebtShare: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  badDebtUsd?: Maybe<Scalars['Float']['output']>;
  /** @deprecated GraphQL API retirement */
  totalSupplyAssets: Scalars['BigInt']['output'];
};

export type BadDebtUnrealizedVaultV2MarketExposure = {
  /** @deprecated GraphQL API retirement */
  chainId: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  exposureAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  marketId: Scalars['MarketId']['output'];
};

export type BadDebtUnrealizedVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  markets: Array<BadDebtUnrealizedVaultV2MarketExposure>;
  /** @deprecated GraphQL API retirement */
  totalAssets: Scalars['BigInt']['output'];
};

export type BigIntDataPoint = {
  /** @deprecated GraphQL API retirement */
  x: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  y?: Maybe<Scalars['BigInt']['output']>;
};

/** Block */
export type Block = {
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /** @deprecated GraphQL API retirement */
  number: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['BigInt']['output'];
};

export type CacheControlScope =
  | 'PRIVATE'
  | 'PUBLIC';

/** Event data for cap-related operation */
export type CapEventData = {
  /** @deprecated GraphQL API retirement */
  cap: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  market: Market;
};

/** Chain */
export type Chain = {
  /** @deprecated GraphQL API retirement */
  currency: Scalars['String']['output'];
  /**
   * Latest block of the chain
   * @deprecated GraphQL API retirement
   */
  headBlock?: Maybe<Block>;
  /** @deprecated GraphQL API retirement */
  id: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  network: Scalars['String']['output'];
};

export type ChainReference = {
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
};

/** Oracle creation tx */
export type ChainlinkOracleV2Event = {
  /** @deprecated GraphQL API retirement */
  blockNumber: Scalars['BigInt']['output'];
  /**
   * Transaction caller address
   * @deprecated GraphQL API retirement
   */
  caller: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  chainId: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  txHash: Scalars['HexString']['output'];
};

/** Amount of collateral at risk of liquidation at collateralPriceRatio * oracle price */
export type CollateralAtRiskDataPoint = {
  /** @deprecated GraphQL API retirement */
  collateralAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  collateralPriceRatio: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  collateralUsd: Scalars['Float']['output'];
};

/** Collateral cap data */
export type CollateralCapData = {
  /**
   * The collateral asset to which this cap is associated. Null if the asset is not recognized.
   * @deprecated GraphQL API retirement
   */
  collateralToken?: Maybe<Asset>;
};

/** Vault curator */
export type Curator = {
  /** @deprecated GraphQL API retirement */
  addresses: Array<CuratorAddress>;
  /**
   * Curator logo URI, for display purpose
   * @deprecated GraphQL API retirement
   */
  image?: Maybe<Scalars['String']['output']>;
  /** @deprecated GraphQL API retirement */
  name: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  socials: Array<CuratorSocial>;
  /**
   * Current state
   * @deprecated GraphQL API retirement
   */
  state?: Maybe<CuratorState>;
  /** @deprecated GraphQL API retirement */
  verified: Scalars['Boolean']['output'];
};

/** Curator Address */
export type CuratorAddress = {
  /** @deprecated GraphQL API retirement */
  address: Scalars['String']['output'];
  /**
   * Additional information about the address.
   * @deprecated GraphQL API retirement
   */
  metadata?: Maybe<PaginatedAddressMetadata>;
};


/** Curator Address */
export type CuratorAddressMetadataArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};

/** Filtering options for curators. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type CuratorFilters = {
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  ownerOnly?: InputMaybe<Scalars['Boolean']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  verified?: InputMaybe<Scalars['Boolean']['input']>;
};

export type CuratorSocial = {
  /** @deprecated GraphQL API retirement */
  type: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  url: Scalars['String']['output'];
};

/** Vault curator state */
export type CuratorState = {
  /**
   * Assets Under Management. Total assets managed by the curator, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  aum: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  curatorId: Scalars['ID']['output'];
};

export type CustomMetadata = {
  /** @deprecated GraphQL API retirement */
  content?: Maybe<Scalars['String']['output']>;
};

export type FloatDataPoint = {
  /** @deprecated GraphQL API retirement */
  x: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  y?: Maybe<Scalars['Float']['output']>;
};

/** IRM curve data point */
export type IrmCurveDataPoint = {
  /**
   * Borrow APY at utilization rate
   * @deprecated GraphQL API retirement
   */
  borrowApy: Scalars['Float']['output'];
  /**
   * Supply APY at utilization rate
   * @deprecated GraphQL API retirement
   */
  supplyApy: Scalars['Float']['output'];
  /**
   * Market utilization rate
   * @deprecated GraphQL API retirement
   */
  utilization: Scalars['Float']['output'];
};

export type IncorrectOracleConfigurationMarketWarningMetadata = {
  /** @deprecated Never emitted. */
  expectedScaleFactor?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated Never emitted. */
  expectedScaleFactorExponent?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated Never emitted. */
  scaleFactor?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated Never emitted. */
  type: Scalars['String']['output'];
};

export type IntDataPoint = {
  /** @deprecated GraphQL API retirement */
  x: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  y?: Maybe<Scalars['Int']['output']>;
};

export type InvalidNameVaultWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  reason: Scalars['String']['output'];
};

export type InvalidSymbolVaultWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  reason: Scalars['String']['output'];
};

export type LowLiquidityVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  totalAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  withdrawableLiquidity: Scalars['BigInt']['output'];
};

export type LowLiquidityVaultWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  totalAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  withdrawableLiquidity: Scalars['BigInt']['output'];
};

/** Morpho Blue market */
export type Market = ChainReference & {
  /**
   * Market bad debt values
   * @deprecated GraphQL API retirement
   */
  badDebt?: Maybe<MarketBadDebt>;
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  collateralAsset?: Maybe<Asset>;
  /**
   * Block number at which the market was created
   * @deprecated GraphQL API retirement
   */
  creationBlockNumber: Scalars['Int']['output'];
  /**
   * Timestamp at which the market was created
   * @deprecated GraphQL API retirement
   */
  creationTimestamp: Scalars['BigInt']['output'];
  /**
   * Current IRM curve at different utilization thresholds for display purpose
   * @deprecated GraphQL API retirement
   */
  currentIrmCurve?: Maybe<Array<IrmCurveDataPoint>>;
  /**
   * State history
   * @deprecated GraphQL API retirement
   */
  historicalState?: Maybe<MarketHistory>;
  /**
   * IRM contract address
   * @deprecated GraphQL API retirement
   */
  irmAddress: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  listed: Scalars['Boolean']['output'];
  /**
   * Liquidation LTV
   * @deprecated GraphQL API retirement
   */
  lltv: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  loanAsset: Asset;
  /**
   * On-chain market ID
   * @deprecated GraphQL API retirement
   */
  marketId: Scalars['MarketId']['output'];
  /** @deprecated GraphQL API retirement */
  morphoBlue: MorphoBlue;
  /** @deprecated GraphQL API retirement */
  oracle?: Maybe<Oracle>;
  /**
   * Pre-liquidation contracts deployed for this market with known default parameters
   * @deprecated GraphQL API retirement
   */
  preLiquidations: PaginatedPreLiquidations;
  /**
   * Public allocator shared liquidity available reallocations
   * @deprecated Vaults V1 public allocator data is being removed from the API.
   */
  publicAllocatorSharedLiquidity?: Maybe<Array<PublicAllocatorSharedLiquidity>>;
  /**
   * Market realized bad debt values
   * @deprecated GraphQL API retirement
   */
  realizedBadDebt?: Maybe<MarketBadDebt>;
  /** @deprecated Vaults V1 public allocator data is being removed from the API. */
  reallocatableLiquidityAssets: Scalars['BigInt']['output'];
  /**
   * Current state
   * @deprecated GraphQL API retirement
   */
  state?: Maybe<MarketState>;
  /**
   * Whitelisted vaults having the market enabled or still allocated.
   * @deprecated GraphQL API retirement
   */
  supplyingVaultV2s: Array<VaultV2>;
  /**
   * Whitelisted vaults having the market enabled with a non-zero cap.
   * @deprecated GraphQL API retirement
   */
  supplyingVaults: Array<Vault>;
  /** @deprecated GraphQL API retirement */
  warnings: Array<MarketWarning>;
};


/** Morpho Blue market */
export type MarketCurrentIrmCurveArgs = {
  numberOfPoints?: InputMaybe<Scalars['Int']['input']>;
};


/** Morpho Blue market */
export type MarketPreLiquidationsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};

/** Bad debt realized in the market */
export type MarketBadDebt = {
  /**
   * Amount of bad debt realized in the market in underlying units.
   * @deprecated GraphQL API retirement
   */
  underlying: Scalars['BigInt']['output'];
  /**
   * Amount of bad debt realized in the market in USD.
   * @deprecated GraphQL API retirement
   */
  usd?: Maybe<Scalars['Float']['output']>;
};

/** Market collateral at risk of liquidation */
export type MarketCollateralAtRisk = {
  /**
   * Total collateral at risk of liquidation at certain prices thresholds.
   * @deprecated GraphQL API retirement
   */
  collateralAtRisk?: Maybe<Array<CollateralAtRiskDataPoint>>;
  /** @deprecated GraphQL API retirement */
  market: Market;
};

/** Filtering options for markets. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type MarketFilters = {
  /** Filter by greater than or equal to given apy at target utilization */
  apyAtTarget_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given apy at target utilization */
  apyAtTarget_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given borrow APY */
  borrowApy_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given borrow APY */
  borrowApy_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given borrow asset amount, in USD. */
  borrowAssetsUsd_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given borrow asset amount, in USD. */
  borrowAssetsUsd_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given borrow asset amount, in underlying token units. */
  borrowAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given borrow asset amount, in underlying token units. */
  borrowAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given borrow shares amount */
  borrowShares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given borrow shares amount */
  borrowShares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Filter by collateral asset address. Case insensitive. */
  collateralAssetAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by collateral asset selector (chainId + address) */
  collateralAssetSelector_in?: InputMaybe<Array<AssetSelectorInput>>;
  /** Filter by collateral asset tags. */
  collateralAssetTags_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Deprecated. Country-specific blacklist semantics are no longer stored in the legacy public schema; this only applies the global metadata blacklist. */
  countryCode?: InputMaybe<Scalars['String']['input']>;
  /** Filter by greater than or equal to given fee rate */
  fee_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given fee rate */
  fee_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by market irm address */
  irmAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  isIdle?: InputMaybe<Scalars['Boolean']['input']>;
  listed?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by greater than or equal to given lltv */
  lltv_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given lltv */
  lltv_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by loan asset address. Case insensitive. */
  loanAssetAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by loan asset selector (chainId + address) */
  loanAssetSelector_in?: InputMaybe<Array<AssetSelectorInput>>;
  /** Filter by loan asset tags. */
  loanAssetTags_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to given net borrow APY */
  netBorrowApy_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given net borrow APY */
  netBorrowApy_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given net supply APY */
  netSupplyApy_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given net supply APY */
  netSupplyApy_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by market oracle address. Case insensitive. */
  oracleAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  search?: InputMaybe<Scalars['String']['input']>;
  /** Filter by market selector (chainId + uniqueKey) */
  selector_in?: InputMaybe<Array<MarketSelectorInput>>;
  /** Filter by greater than or equal to given supply APY */
  supplyApy_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given supply APY */
  supplyApy_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given supply asset amount, in USD. */
  supplyAssetsUsd_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given supply asset amount, in USD. */
  supplyAssetsUsd_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given supply asset amount, in underlying token units. */
  supplyAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given supply asset amount, in underlying token units. */
  supplyAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given supply shares amount */
  supplyShares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given borrow shares amount */
  supplyShares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by market unique key */
  uniqueKey_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to given utilization rate */
  utilization_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given utilization rate */
  utilization_lte?: InputMaybe<Scalars['Float']['input']>;
};

/** Market state history */
export type MarketHistory = {
  /**
   * All Time Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  allTimeBorrowApy: Array<FloatDataPoint>;
  /**
   * All Time Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  allTimeSupplyApy: Array<FloatDataPoint>;
  /**
   * AdaptiveCurveIRM APY if utilization was at target
   * @deprecated GraphQL API retirement
   */
  apyAtTarget: Array<FloatDataPoint>;
  /**
   * Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  borrowApy: Array<FloatDataPoint>;
  /**
   * Amount borrowed on the market, in underlying units. Amount increases as interests accrue.
   * @deprecated GraphQL API retirement
   */
  borrowAssets: Array<BigIntDataPoint>;
  /**
   * Amount borrowed on the market, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  borrowAssetsUsd: Array<FloatDataPoint>;
  /**
   * Amount borrowed on the market, in market share units. Amount does not increase as interest accrue.
   * @deprecated GraphQL API retirement
   */
  borrowShares: Array<BigIntDataPoint>;
  /**
   * Amount of collateral in the market, in underlying units
   * @deprecated GraphQL API retirement
   */
  collateralAssets: Array<BigIntDataPoint>;
  /**
   * Amount of collateral in the market, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  collateralAssetsUsd: Array<FloatDataPoint>;
  /**
   * Daily Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  dailyBorrowApy: Array<FloatDataPoint>;
  /**
   * Daily Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  dailyNetBorrowApy: Array<FloatDataPoint>;
  /**
   * Daily Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  dailyNetSupplyApy: Array<FloatDataPoint>;
  /**
   * Daily Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  dailySupplyApy: Array<FloatDataPoint>;
  /**
   * Amount available to borrow on the market, in underlying units
   * @deprecated GraphQL API retirement
   */
  liquidityAssets: Array<BigIntDataPoint>;
  /**
   * Amount available to borrow on the market, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  liquidityAssetsUsd: Array<FloatDataPoint>;
  /**
   * Monthly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  monthlyBorrowApy: Array<FloatDataPoint>;
  /**
   * Monthly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  monthlyNetBorrowApy: Array<FloatDataPoint>;
  /**
   * Monthly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  monthlyNetSupplyApy: Array<FloatDataPoint>;
  /**
   * Monthly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  monthlySupplyApy: Array<FloatDataPoint>;
  /**
   * Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  netBorrowApy: Array<FloatDataPoint>;
  /**
   * Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  netSupplyApy: Array<FloatDataPoint>;
  /**
   * Quarterly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  quarterlyBorrowApy: Array<FloatDataPoint>;
  /**
   * Quarterly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  quarterlyNetBorrowApy: Array<FloatDataPoint>;
  /**
   * Quarterly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  quarterlyNetSupplyApy: Array<FloatDataPoint>;
  /**
   * Quarterly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  quarterlySupplyApy: Array<FloatDataPoint>;
  /**
   * AdaptiveCurveIRM rate per second if utilization was at target
   * @deprecated GraphQL API retirement
   */
  rateAtTarget: Array<BigIntDataPoint>;
  /**
   * Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  supplyApy: Array<FloatDataPoint>;
  /**
   * Amount supplied on the market, in underlying units. Amount increases as interests accrue.
   * @deprecated GraphQL API retirement
   */
  supplyAssets: Array<BigIntDataPoint>;
  /**
   * Amount supplied on the market, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  supplyAssetsUsd: Array<FloatDataPoint>;
  /**
   * Amount supplied on the market, in market share units. Amount does not increase as interest accrue.
   * @deprecated GraphQL API retirement
   */
  supplyShares: Array<BigIntDataPoint>;
  /**
   * Utilization rate
   * @deprecated GraphQL API retirement
   */
  utilization: Array<FloatDataPoint>;
  /**
   * Weekly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  weeklyBorrowApy: Array<FloatDataPoint>;
  /**
   * Weekly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  weeklyNetBorrowApy: Array<FloatDataPoint>;
  /**
   * Weekly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  weeklyNetSupplyApy: Array<FloatDataPoint>;
  /**
   * Weekly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  weeklySupplyApy: Array<FloatDataPoint>;
  /**
   * Yearly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  yearlyBorrowApy: Array<FloatDataPoint>;
  /**
   * Yearly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  yearlyNetBorrowApy: Array<FloatDataPoint>;
  /**
   * Yearly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  yearlyNetSupplyApy: Array<FloatDataPoint>;
  /**
   * Yearly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  yearlySupplyApy: Array<FloatDataPoint>;
};


/** Market state history */
export type MarketHistoryAllTimeBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryAllTimeSupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryApyAtTargetArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryBorrowAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryBorrowAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryBorrowSharesArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryCollateralAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryCollateralAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryDailyBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryDailyNetBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryDailyNetSupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryDailySupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryLiquidityAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryLiquidityAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryMonthlyBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryMonthlyNetBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryMonthlyNetSupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryMonthlySupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryNetBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryNetSupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryQuarterlyBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryQuarterlyNetBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryQuarterlyNetSupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryQuarterlySupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryRateAtTargetArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistorySupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistorySupplyAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistorySupplyAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistorySupplySharesArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryUtilizationArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryWeeklyBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryWeeklyNetBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryWeeklyNetSupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryWeeklySupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryYearlyBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryYearlyNetBorrowApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryYearlyNetSupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market state history */
export type MarketHistoryYearlySupplyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

export type MarketOrderBy =
  | 'ApyAtTarget'
  | 'AvgBorrowApy'
  | 'AvgNetBorrowApy'
  | 'BorrowApy'
  | 'BorrowAssets'
  | 'BorrowAssetsUsd'
  | 'BorrowShares'
  | 'CollateralAssetSymbol'
  | 'DailyBorrowApy'
  | 'DailyNetBorrowApy'
  | 'Fee'
  | 'LiquidityAssetsUsd'
  | 'Lltv'
  | 'LoanAssetSymbol'
  | 'NetBorrowApy'
  | 'NetSupplyApy'
  | 'RateAtUTarget'
  | 'SizeUsd'
  | 'SupplyApy'
  | 'SupplyAssets'
  | 'SupplyAssetsUsd'
  | 'SupplyShares'
  | 'TotalLiquidityUsd'
  | 'UniqueKey'
  | 'Utilization';

/** Market parameters */
export type MarketParams = {
  /** @deprecated GraphQL API retirement */
  collateralToken: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  id: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  irm: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  lltv: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  loanToken: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  oracle: Scalars['Address']['output'];
};

/** Market position */
export type MarketPosition = {
  /**
   * Health factor of the position, computed as collateral value divided by borrow value.
   * @deprecated GraphQL API retirement
   */
  healthFactor?: Maybe<Scalars['Float']['output']>;
  /**
   * State history
   * @deprecated GraphQL API retirement
   */
  historicalState?: Maybe<MarketPositionHistory>;
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /** @deprecated GraphQL API retirement */
  listed: Scalars['Boolean']['output'];
  /** @deprecated GraphQL API retirement */
  market: Market;
  /**
   * Price variation required for the given position to reach its liquidation threshold (scaled by WAD)
   * @deprecated GraphQL API retirement
   */
  priceVariationToLiquidationPrice?: Maybe<Scalars['Float']['output']>;
  /**
   * Current state
   * @deprecated GraphQL API retirement
   */
  state?: Maybe<MarketPositionState>;
  /** @deprecated GraphQL API retirement */
  user: User;
};

/** Filtering options for market positions. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type MarketPositionFilters = {
  /** Filter by greater than or equal to given borrow shares */
  borrowShares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given borrow shares */
  borrowShares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Filter by greater than or equal to given collateral amount, in underlying token units. */
  collateral_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given collateral amount, in underlying token units. */
  collateral_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given health factor */
  healthFactor_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given health factor */
  healthFactor_lte?: InputMaybe<Scalars['Float']['input']>;
  marketListed?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by market unique key */
  marketUniqueKey_in?: InputMaybe<Array<Scalars['String']['input']>>;
  search?: InputMaybe<Scalars['String']['input']>;
  /** Filter by greater than or equal to given supply shares */
  supplyShares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given supply shares */
  supplyShares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by user address. Case insensitive. */
  userAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
};

/** Market position state history */
export type MarketPositionHistory = {
  /**
   * Borrow assets history.
   * @deprecated GraphQL API retirement
   */
  borrowAssets?: Maybe<Array<BigIntDataPoint>>;
  /**
   * Borrow assets history, in USD.
   * @deprecated GraphQL API retirement
   */
  borrowAssetsUsd?: Maybe<Array<FloatDataPoint>>;
  /**
   * Borrow shares history.
   * @deprecated GraphQL API retirement
   */
  borrowShares?: Maybe<Array<BigIntDataPoint>>;
  /**
   * Collateral history.
   * @deprecated GraphQL API retirement
   */
  collateral?: Maybe<Array<BigIntDataPoint>>;
  /**
   * Collateral value history, in USD.
   * @deprecated GraphQL API retirement
   */
  collateralUsd?: Maybe<Array<FloatDataPoint>>;
  /**
   * Collateral value history, in loan assets.
   * @deprecated GraphQL API retirement
   */
  collateralValue?: Maybe<Array<BigIntDataPoint>>;
  /**
   * Margin history, in loan assets.
   * @deprecated GraphQL API retirement
   */
  margin?: Maybe<Array<BigIntDataPoint>>;
  /**
   * Margin history, in USD.
   * @deprecated GraphQL API retirement
   */
  marginUsd?: Maybe<Array<FloatDataPoint>>;
  /**
   * Supply assets history.
   * @deprecated GraphQL API retirement
   */
  supplyAssets?: Maybe<Array<BigIntDataPoint>>;
  /**
   * Supply assets history, in USD.
   * @deprecated GraphQL API retirement
   */
  supplyAssetsUsd?: Maybe<Array<FloatDataPoint>>;
  /**
   * Supply shares history.
   * @deprecated GraphQL API retirement
   */
  supplyShares?: Maybe<Array<BigIntDataPoint>>;
};


/** Market position state history */
export type MarketPositionHistoryBorrowAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistoryBorrowAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistoryBorrowSharesArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistoryCollateralArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistoryCollateralUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistoryCollateralValueArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistoryMarginArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistoryMarginUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistorySupplyAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistorySupplyAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Market position state history */
export type MarketPositionHistorySupplySharesArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

export type MarketPositionOrderBy =
  | 'BorrowShares'
  | 'Collateral'
  | 'HealthFactor'
  | 'SupplyShares';

/** Market position state */
export type MarketPositionState = {
  /**
   * The latest borrow assets indexed for this position.
   * @deprecated GraphQL API retirement
   */
  borrowAssets?: Maybe<Scalars['BigInt']['output']>;
  /**
   * The latest borrow assets indexed for this position, in USD.
   * @deprecated GraphQL API retirement
   */
  borrowAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Profit & Loss of the position's borrow side (due to the loan interest) since its inception, in loan assets.
   * @deprecated GraphQL API retirement
   */
  borrowPnl?: Maybe<Scalars['BigInt']['output']>;
  /**
   * Profit & Loss of the position's borrow side since its inception, quoted in USD using the loan asset's latest price.
   * @deprecated GraphQL API retirement
   */
  borrowPnlUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Time-Weighted Average Return of the position's borrow side since its inception.
   * @deprecated GraphQL API retirement
   */
  borrowRoe?: Maybe<Scalars['Float']['output']>;
  /**
   * The latest borrow shares indexed for this position.
   * @deprecated GraphQL API retirement
   */
  borrowShares: Scalars['BigInt']['output'];
  /**
   * The latest collateral assets indexed for this position.
   * @deprecated GraphQL API retirement
   */
  collateral: Scalars['BigInt']['output'];
  /**
   * The latest collateral assets indexed for this position, in USD.
   * @deprecated GraphQL API retirement
   */
  collateralUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Value of the collateral in loan asset units, as computed by the market oracle.
   * @deprecated GraphQL API retirement
   */
  collateralValue?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /**
   * Margin of the position (collateralValue - borrowAssets).
   * @deprecated GraphQL API retirement
   */
  margin?: Maybe<Scalars['BigInt']['output']>;
  /**
   * Margin of the position in USD (collateralUsd - borrowAssetsUsd).
   * @deprecated GraphQL API retirement
   */
  marginUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The latest supply assets indexed for this position.
   * @deprecated GraphQL API retirement
   */
  supplyAssets?: Maybe<Scalars['BigInt']['output']>;
  /**
   * The latest supply assets indexed for this position, in USD.
   * @deprecated GraphQL API retirement
   */
  supplyAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The latest supply shares indexed for this position.
   * @deprecated GraphQL API retirement
   */
  supplyShares: Scalars['BigInt']['output'];
  /**
   * The latest update timestamp.
   * @deprecated GraphQL API retirement
   */
  timestamp: Scalars['BigInt']['output'];
};

/** Selector for a market by chain ID and market ID (unique key) */
export type MarketSelectorInput = {
  /** Chain ID */
  chainId: Scalars['Int']['input'];
  /** Market unique key (on-chain ID) */
  marketId: Scalars['MarketId']['input'];
};

/** Morpho Blue market state */
export type MarketState = {
  /**
   * All Time Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  allTimeBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * All Time Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  allTimeNetBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * All Time Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  allTimeNetSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * All Time Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  allTimeSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Apy at target utilization
   * @deprecated GraphQL API retirement
   */
  apyAtTarget: Scalars['Float']['output'];
  /**
   * 6h average borrow APY excluding rewards (6h timeframe is subject to change).
   * @deprecated GraphQL API retirement
   */
  avgBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * 6h average borrow APY including rewards (6h timeframe is subject to change).
   * @deprecated GraphQL API retirement
   */
  avgNetBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * 6h average supply APY including rewards (6h timeframe is subject to change).
   * @deprecated GraphQL API retirement
   */
  avgNetSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * 6h average supply APY excluding rewards (6h timeframe is subject to change).
   * @deprecated GraphQL API retirement
   */
  avgSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Biweekly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  biweeklyBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Biweekly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  biweeklyNetBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Biweekly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  biweeklyNetSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Biweekly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  biweeklySupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Block information
   * @deprecated GraphQL API retirement
   */
  block: Block;
  /**
   * Block number of the state
   * @deprecated GraphQL API retirement
   */
  blockNumber: Scalars['BigInt']['output'];
  /**
   * Instantaneous Borrow APY
   * @deprecated GraphQL API retirement
   */
  borrowApy: Scalars['Float']['output'];
  /**
   * Amount borrowed on the market, in underlying units. Amount increases as interests accrue.
   * @deprecated GraphQL API retirement
   */
  borrowAssets: Scalars['BigInt']['output'];
  /**
   * Amount borrowed on the market, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  borrowAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Amount borrowed on the market, in market share units. Amount does not increase as interest accrue.
   * @deprecated GraphQL API retirement
   */
  borrowShares: Scalars['BigInt']['output'];
  /**
   * Amount of collateral in the market, in underlying units
   * @deprecated GraphQL API retirement
   */
  collateralAssets?: Maybe<Scalars['BigInt']['output']>;
  /**
   * Amount of collateral in the market, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  collateralAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Daily Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  dailyBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Daily Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  dailyNetBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Daily Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  dailyNetSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Market collateral price change percentage (24h). Null if there is no historical data
   * @deprecated GraphQL API retirement
   */
  dailyPriceVariation?: Maybe<Scalars['Float']['output']>;
  /**
   * Daily Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  dailySupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Fee rate
   * @deprecated GraphQL API retirement
   */
  fee: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /**
   * Amount available to borrow on the market, in underlying units
   * @deprecated GraphQL API retirement
   */
  liquidityAssets: Scalars['BigInt']['output'];
  /**
   * Amount available to borrow on the market, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  liquidityAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Monthly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  monthlyBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Monthly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  monthlyNetBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Monthly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  monthlyNetSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Monthly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  monthlySupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Instantaneous Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  netBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Instantaneous Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  netSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Collateral price
   * @deprecated GraphQL API retirement
   */
  price?: Maybe<Scalars['BigInt']['output']>;
  /**
   * Quarterly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  quarterlyBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Quarterly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  quarterlyNetBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Quarterly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  quarterlyNetSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Quarterly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  quarterlySupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Rate at target utilization
   * @deprecated GraphQL API retirement
   */
  rateAtTarget?: Maybe<Scalars['BigInt']['output']>;
  /**
   * Market state rewards
   * @deprecated GraphQL API retirement
   */
  rewards: Array<MarketStateReward>;
  /**
   * Total size of the market. This is the sum of all assets that are allocated or can be reallocated to this market.
   * @deprecated Vaults V1 public allocator shared liquidity is being removed from the API. Use supplyAssets instead.
   */
  size: Scalars['BigInt']['output'];
  /**
   * Total size of the market. This is the sum of all assets that are allocated or can be reallocated to this market, in USD for display purpose.
   * @deprecated Vaults V1 public allocator shared liquidity is being removed from the API. Use supplyAssetsUsd instead.
   */
  sizeUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Instantaneous Supply APY
   * @deprecated GraphQL API retirement
   */
  supplyApy: Scalars['Float']['output'];
  /**
   * Amount supplied on the market, in underlying units. Amount increases as interests accrue.
   * @deprecated GraphQL API retirement
   */
  supplyAssets: Scalars['BigInt']['output'];
  /**
   * Amount supplied on the market, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  supplyAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Amount supplied on the market, in market share units. Amount does not increase as interest accrue.
   * @deprecated GraphQL API retirement
   */
  supplyShares: Scalars['BigInt']['output'];
  /**
   * Last update timestamp.
   * @deprecated GraphQL API retirement
   */
  timestamp: Scalars['BigInt']['output'];
  /**
   * Amount available to borrow on the market, including shared liquidity.
   * @deprecated Vaults V1 public allocator shared liquidity is being removed from the API. Use liquidityAssets instead.
   */
  totalLiquidity: Scalars['BigInt']['output'];
  /**
   * Amount available to borrow on the market, including shared liquidity, in USD for display purpose.
   * @deprecated Vaults V1 public allocator shared liquidity is being removed from the API. Use liquidityAssetsUsd instead.
   */
  totalLiquidityUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Utilization rate
   * @deprecated GraphQL API retirement
   */
  utilization: Scalars['Float']['output'];
  /**
   * Weekly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  weeklyBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Weekly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  weeklyNetBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Weekly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  weeklyNetSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Weekly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  weeklySupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Yearly Borrow APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  yearlyBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Yearly Borrow APY including rewards
   * @deprecated GraphQL API retirement
   */
  yearlyNetBorrowApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Yearly Supply APY including rewards
   * @deprecated GraphQL API retirement
   */
  yearlyNetSupplyApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Yearly Supply APY excluding rewards
   * @deprecated GraphQL API retirement
   */
  yearlySupplyApy?: Maybe<Scalars['Float']['output']>;
};

/** Morpho Blue market state rewards */
export type MarketStateReward = AssetReference & {
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
  /**
   * Borrow rewards APR.
   * @deprecated GraphQL API retirement
   */
  borrowApr?: Maybe<Scalars['Float']['output']>;
  /**
   * Supply rewards APR.
   * @deprecated GraphQL API retirement
   */
  supplyApr?: Maybe<Scalars['Float']['output']>;
};

/** Market transaction */
export type MarketTransaction = ChainReference & {
  /** @deprecated GraphQL API retirement */
  blockNumber: Scalars['BigInt']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  data: MarketTransactionData;
  /** @deprecated GraphQL API retirement */
  logIndex: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  market: Market;
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  txHash: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  txIndex: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  type: MarketTransactionType;
  /** @deprecated GraphQL API retirement */
  user: User;
};

/** Market supply-collateral or withdraw-collateral data */
export type MarketTransactionCollateralTransferData = {
  /** @deprecated GraphQL API retirement */
  assets: Scalars['BigInt']['output'];
};

/** Cursor anchor for exact market transaction pagination. */
export type MarketTransactionCursorInput = {
  /** Log index of the cursor anchor. */
  logIndex: Scalars['Int']['input'];
  /** Transaction hash of the cursor anchor. */
  txHash: Scalars['HexString']['input'];
};

export type MarketTransactionData = MarketTransactionCollateralTransferData | MarketTransactionLiquidationData | MarketTransactionTransferData;

/** Filtering options for market transactions. AND is used across filters, while OR is used across values within the same filter. */
export type MarketTransactionFilters = {
  /** Filter by asset address. Matches either the market loan token or collateral token. */
  assetAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to the market asset amount, in underlying token units. */
  assets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to the market asset amount, in underlying token units. */
  assets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to the bad debt asset amount. Applies exclusively to liquidation transactions. */
  badDebtAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to the bad debt asset amount. Applies exclusively to liquidation transactions. */
  badDebtAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Cursor anchor for exact market transaction pagination. */
  cursor?: InputMaybe<MarketTransactionCursorInput>;
  /** Filter by transaction hash */
  hash?: InputMaybe<Scalars['String']['input']>;
  /** Filter by liquidator address. Applies exclusively to liquidation transactions. */
  liquidatorAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by market unique key */
  marketUniqueKey_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to the repaid asset amount. Applies exclusively to liquidation transactions. */
  repaidAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to the repaid asset amount. Applies exclusively to liquidation transactions. */
  repaidAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to the seized asset amount. Applies exclusively to liquidation transactions. */
  seizedAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to the seized asset amount. Applies exclusively to liquidation transactions. */
  seizedAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to the market share amount. Applies to supply, withdraw, borrow, and repay transactions. */
  shares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to the market share amount. Applies to supply, withdraw, borrow, and repay transactions. */
  shares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to the timestamp */
  timestamp_gte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by lower than or equal to the timestamp */
  timestamp_lte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by market transaction type */
  type_in?: InputMaybe<Array<MarketTransactionType>>;
  /** Filter by user address. Case insensitive. */
  userAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
};

/** Market liquidation data */
export type MarketTransactionLiquidationData = {
  /** @deprecated GraphQL API retirement */
  badDebtAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  badDebtShares: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  liquidator: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  repaidAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  repaidShares: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  seizedAssets: Scalars['BigInt']['output'];
};

export type MarketTransactionOrderBy =
  | 'Assets'
  | 'BadDebtAssets'
  | 'BadDebtShares'
  | 'RepaidAssets'
  | 'RepaidShares'
  | 'SeizedAssets'
  | 'Shares'
  | 'Timestamp';

/** Market supply, withdraw, borrow, or repay data */
export type MarketTransactionTransferData = {
  /** @deprecated GraphQL API retirement */
  assets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  shares: Scalars['BigInt']['output'];
};

export type MarketTransactionType =
  | 'Borrow'
  | 'Liquidation'
  | 'Repay'
  | 'Supply'
  | 'SupplyCollateral'
  | 'Withdraw'
  | 'WithdrawCollateral';

/** Market V1 cap data */
export type MarketV1CapData = ActiveAdapterData & {
  /**
   * The adapter. Null if the adapter is not recognized.
   * @deprecated GraphQL API retirement
   */
  adapter?: Maybe<VaultV2Adapter>;
  /** @deprecated GraphQL API retirement */
  adapterAddress: Scalars['Address']['output'];
  /**
   * The market to which this cap is associated. Null if the market is not recognized.
   * @deprecated GraphQL API retirement
   */
  market?: Maybe<Market>;
  /** @deprecated GraphQL API retirement */
  marketParams: MarketParams;
};

/** Liquidity data for a MorphoMarketV1 adapter */
export type MarketV1LiquidityData = {
  /**
   * The Morpho Blue market identified by this liquidity data. Null if the market is not recognized.
   * @deprecated GraphQL API retirement
   */
  market?: Maybe<Market>;
};

export type MarketWarning = {
  /** @deprecated GraphQL API retirement */
  level: WarningLevel;
  /** @deprecated GraphQL API retirement */
  metadata?: Maybe<MarketWarningMetadata>;
  /** @deprecated GraphQL API retirement */
  type: Scalars['String']['output'];
};

export type MarketWarningMetadata = BadDebtRealizedMarketWarningMetadata | BadDebtUnrealizedMarketWarningMetadata | CustomMetadata | IncorrectOracleConfigurationMarketWarningMetadata | OraclePriceDerivationMarketWarningMetadata | OracleUnusableMarketWarningMetadata | UnrecognizedCollateralAssetMarketWarningMetadata | UnrecognizedLoanAssetMarketWarningMetadata;

export type MetaMorphoAdapter = ChainReference & VaultV2Adapter & {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /**
   * The assets managed by the adapter (includes virtually accrued interest).
   * @deprecated GraphQL API retirement
   */
  assets: Scalars['BigInt']['output'];
  /**
   * The USD value of assets managed by the adapter (includes virtually accrued interest).
   * @deprecated GraphQL API retirement
   */
  assetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /**
   * Block number at which the adapter was added to the vault. If the adapter was removed and re-added, this reflects the most recent addition.
   * @deprecated GraphQL API retirement
   */
  creationBlockNumber: Scalars['BigInt']['output'];
  /**
   * Timestamp at which the adapter was added to the vault. If the adapter was removed and re-added, this reflects the most recent addition.
   * @deprecated GraphQL API retirement
   */
  creationTimestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  factory: VaultV2AdapterFactory;
  /**
   * The current active force deallocate penalty for this adapter. Returns 0 if unset.
   * @deprecated GraphQL API retirement
   */
  forceDeallocatePenalty: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /** @deprecated GraphQL API retirement */
  metaMorpho: Vault;
  /** @deprecated GraphQL API retirement */
  position?: Maybe<VaultPosition>;
  /** @deprecated GraphQL API retirement */
  type: VaultV2AdapterType;
  /** @deprecated GraphQL API retirement */
  vault: VaultV2;
};

export type MetaMorphoAdapterFactory = ChainReference & VaultV2AdapterFactory & {
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
};

/** Liquidity data for a MetaMorpho (Vault V1) adapter */
export type MetaMorphoLiquidityData = {
  /**
   * The MetaMorpho vault associated with this adapter. Null if the vault is not recognized.
   * @deprecated GraphQL API retirement
   */
  metaMorpho?: Maybe<Vault>;
};

export type Metadata = AragonAddressMetadata | SafeAddressMetadata;

/** Morpho Blue deployment */
export type MorphoBlue = ChainReference & {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /**
   * State history
   * @deprecated GraphQL API retirement
   */
  historicalState?: Maybe<MorphoBlueStateHistory>;
  /**
   * Current state
   * @deprecated GraphQL API retirement
   */
  state?: Maybe<MorphoBlueState>;
};

/** Filtering options for morpho blue deployments. */
export type MorphoBlueFilters = {
  /** Filter by deployment address. Case insensitive. */
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
};

export type MorphoBlueOrderBy =
  | 'Address';

/** Morpho Blue global state */
export type MorphoBlueState = {
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /**
   * Number of markets in the protocol
   * @deprecated GraphQL API retirement
   */
  marketCount: Scalars['Int']['output'];
  /**
   * Last update timestamp.
   * @deprecated GraphQL API retirement
   */
  timestamp: Scalars['BigInt']['output'];
  /**
   * Amount borrowed in all markets, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  totalBorrowUsd: Scalars['Float']['output'];
  /**
   * Amount of collateral in all markets, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  totalCollateralUsd: Scalars['Float']['output'];
  /**
   * Amount deposited in all markets, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  totalDepositUsd: Scalars['Float']['output'];
  /**
   * Amount supplied in all markets, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  totalSupplyUsd: Scalars['Float']['output'];
  /**
   * TVL (collateral + supply - borrows), in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  tvlUsd: Scalars['Float']['output'];
  /**
   * Number of unique users that have interacted with the protocol
   * @deprecated GraphQL API retirement
   */
  userCount: Scalars['Int']['output'];
  /**
   * Number of meta morpho vaults in the protocol
   * @deprecated GraphQL API retirement
   */
  vaultCount: Scalars['Int']['output'];
};

/** Morpho Blue state history */
export type MorphoBlueStateHistory = {
  /**
   * Number of markets in the protocol
   * @deprecated GraphQL API retirement
   */
  marketCount: Array<IntDataPoint>;
  /**
   * Amount borrowed in all markets, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  totalBorrowUsd: Array<FloatDataPoint>;
  /**
   * Amount of collateral in all markets, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  totalCollateralUsd: Array<FloatDataPoint>;
  /**
   * Amount deposited in all markets, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  totalDepositUsd: Array<FloatDataPoint>;
  /**
   * Amount supplied in all markets, in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  totalSupplyUsd: Array<FloatDataPoint>;
  /**
   * TVL (collateral + supply - borrows), in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  tvlUsd: Array<FloatDataPoint>;
  /**
   * Number of unique users that have interacted with the protocol
   * @deprecated GraphQL API retirement
   */
  userCount: Array<IntDataPoint>;
  /**
   * Number of meta morpho vaults in the protocol
   * @deprecated GraphQL API retirement
   */
  vaultCount: Array<IntDataPoint>;
};


/** Morpho Blue state history */
export type MorphoBlueStateHistoryMarketCountArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Morpho Blue state history */
export type MorphoBlueStateHistoryTotalBorrowUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Morpho Blue state history */
export type MorphoBlueStateHistoryTotalCollateralUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Morpho Blue state history */
export type MorphoBlueStateHistoryTotalDepositUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Morpho Blue state history */
export type MorphoBlueStateHistoryTotalSupplyUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Morpho Blue state history */
export type MorphoBlueStateHistoryTvlUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Morpho Blue state history */
export type MorphoBlueStateHistoryUserCountArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Morpho Blue state history */
export type MorphoBlueStateHistoryVaultCountArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

/** Morpho chainlink oracle data */
export type MorphoChainlinkOracleData = {
  /** @deprecated GraphQL API retirement */
  baseFeedOne?: Maybe<OracleFeed>;
  /** @deprecated GraphQL API retirement */
  baseFeedTwo?: Maybe<OracleFeed>;
  /** @deprecated GraphQL API retirement */
  baseOracleVault?: Maybe<OracleVault>;
  /** @deprecated GraphQL API retirement */
  quoteFeedOne?: Maybe<OracleFeed>;
  /** @deprecated GraphQL API retirement */
  quoteFeedTwo?: Maybe<OracleFeed>;
  /** @deprecated GraphQL API retirement */
  scaleFactor: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  vaultConversionSample: Scalars['BigInt']['output'];
};

/** Morpho chainlink oracle v2 data */
export type MorphoChainlinkOracleV2Data = {
  /** @deprecated GraphQL API retirement */
  baseFeedOne?: Maybe<OracleFeed>;
  /** @deprecated GraphQL API retirement */
  baseFeedTwo?: Maybe<OracleFeed>;
  /** @deprecated GraphQL API retirement */
  baseOracleVault?: Maybe<OracleVault>;
  /** @deprecated GraphQL API retirement */
  quoteFeedOne?: Maybe<OracleFeed>;
  /** @deprecated GraphQL API retirement */
  quoteFeedTwo?: Maybe<OracleFeed>;
  /** @deprecated GraphQL API retirement */
  quoteOracleVault?: Maybe<OracleVault>;
};

export type MorphoMarketV1Adapter = ChainReference & VaultV2Adapter & {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /**
   * The assets managed by the adapter (includes virtually accrued interest).
   * @deprecated GraphQL API retirement
   */
  assets: Scalars['BigInt']['output'];
  /**
   * The USD value of assets managed by the adapter (includes virtually accrued interest).
   * @deprecated GraphQL API retirement
   */
  assetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /**
   * Block number at which the adapter was added to the vault. If the adapter was removed and re-added, this reflects the most recent addition.
   * @deprecated GraphQL API retirement
   */
  creationBlockNumber: Scalars['BigInt']['output'];
  /**
   * Timestamp at which the adapter was added to the vault. If the adapter was removed and re-added, this reflects the most recent addition.
   * @deprecated GraphQL API retirement
   */
  creationTimestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  factory: VaultV2AdapterFactory;
  /**
   * The current active force deallocate penalty for this adapter. Returns 0 if unset.
   * @deprecated GraphQL API retirement
   */
  forceDeallocatePenalty: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /** @deprecated GraphQL API retirement */
  positions: PaginatedMarketPositions;
  /** @deprecated GraphQL API retirement */
  type: VaultV2AdapterType;
  /** @deprecated GraphQL API retirement */
  vault: VaultV2;
};


export type MorphoMarketV1AdapterPositionsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};

export type MorphoVaultV2Adapter = ChainReference & VaultV2Adapter & {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /**
   * The assets managed by the adapter (includes virtually accrued interest).
   * @deprecated GraphQL API retirement
   */
  assets: Scalars['BigInt']['output'];
  /**
   * The USD value of assets managed by the adapter (includes virtually accrued interest).
   * @deprecated GraphQL API retirement
   */
  assetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /**
   * Block number at which the adapter was added to the vault. If the adapter was removed and re-added, this reflects the most recent addition.
   * @deprecated GraphQL API retirement
   */
  creationBlockNumber: Scalars['BigInt']['output'];
  /**
   * Timestamp at which the adapter was added to the vault. If the adapter was removed and re-added, this reflects the most recent addition.
   * @deprecated GraphQL API retirement
   */
  creationTimestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  factory: VaultV2AdapterFactory;
  /**
   * The current active force deallocate penalty for this adapter. Returns 0 if unset.
   * @deprecated GraphQL API retirement
   */
  forceDeallocatePenalty: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /**
   * The inner VaultV2 that this adapter wraps.
   * @deprecated GraphQL API retirement
   */
  innerVault: VaultV2;
  /** @deprecated GraphQL API retirement */
  type: VaultV2AdapterType;
  /** @deprecated GraphQL API retirement */
  vault: VaultV2;
};

export type MultipleMarketV1AdaptersVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  adapters: Array<VaultV2MarketAdapterReference>;
};

export type MultipleVaultAdaptersVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  adapters: Array<VaultV2VaultAdapterReference>;
};

export type NotWhitelistedVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  history: Array<VaultV2ListingMetadataHistoryChange>;
};

export type NotWhitelistedVaultWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  history: Array<VaultListingMetadataHistoryChange>;
};

/** Oracle */
export type Oracle = ChainReference & {
  /**
   * Oracle contract address
   * @deprecated GraphQL API retirement
   */
  address: Scalars['Address']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  creationEvent?: Maybe<ChainlinkOracleV2Event>;
  /** @deprecated GraphQL API retirement */
  data?: Maybe<OracleData>;
  /** @deprecated GraphQL API retirement */
  markets: Array<Market>;
  /**
   * Oracle type
   * @deprecated GraphQL API retirement
   */
  type: OracleType;
};

export type OracleData = MorphoChainlinkOracleData | MorphoChainlinkOracleV2Data;

/** Oracle Feed */
export type OracleFeed = ChainReference & {
  /**
   * Feed contract address
   * @deprecated GraphQL API retirement
   */
  address: Scalars['Address']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
};

export type OracleFeedsFilters = {
  /** Filter by oracle feed address. Case insensitive. */
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
};

export type OraclePriceDerivationMarketWarningMetadata = {
  /**
   * Ratio between on-chain and expected prices.
   * @deprecated GraphQL API retirement
   */
  deviationFactor: Scalars['Float']['output'];
  /**
   * Expected oracle price derived from USD reference prices.
   * @deprecated GraphQL API retirement
   */
  expectedPrice: Scalars['BigInt']['output'];
  /**
   * Current on-chain oracle price, serialized as a bigint.
   * @deprecated GraphQL API retirement
   */
  onChainPrice: Scalars['BigInt']['output'];
  /**
   * Oracle derivation warning subtype.
   * @deprecated GraphQL API retirement
   */
  type: Scalars['String']['output'];
};

export type OraclePriceDerivationVaultMarketExposure = {
  /** @deprecated GraphQL API retirement */
  chainId: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  exposureAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  marketId: Scalars['MarketId']['output'];
};

export type OraclePriceDerivationVaultV2MarketExposure = {
  /** @deprecated GraphQL API retirement */
  chainId: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  exposureAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  marketId: Scalars['MarketId']['output'];
};

export type OraclePriceDerivationVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  markets: Array<OraclePriceDerivationVaultV2MarketExposure>;
  /** @deprecated GraphQL API retirement */
  totalAssets: Scalars['BigInt']['output'];
};

export type OraclePriceDerivationVaultWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  markets: Array<OraclePriceDerivationVaultMarketExposure>;
  /** @deprecated GraphQL API retirement */
  totalAssets: Scalars['BigInt']['output'];
};

export type OracleType =
  | 'ChainlinkOracle'
  | 'ChainlinkOracleV2'
  | 'CustomOracle'
  | 'Unknown';

export type OracleUnusableMarketWarningMetadata = {
  /**
   * Oracle unusable warning subtype ("reverted" or "zero_price").
   * @deprecated GraphQL API retirement
   */
  type: Scalars['String']['output'];
};

export type OracleUnusableVaultMarketExposure = {
  /** @deprecated GraphQL API retirement */
  chainId: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  exposureAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  marketId: Scalars['MarketId']['output'];
};

export type OracleUnusableVaultV2MarketExposure = {
  /** @deprecated GraphQL API retirement */
  chainId: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  exposureAssets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  marketId: Scalars['MarketId']['output'];
};

export type OracleUnusableVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  markets: Array<OracleUnusableVaultV2MarketExposure>;
  /** @deprecated GraphQL API retirement */
  totalAssets: Scalars['BigInt']['output'];
};

export type OracleUnusableVaultWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  markets: Array<OracleUnusableVaultMarketExposure>;
  /** @deprecated GraphQL API retirement */
  totalAssets: Scalars['BigInt']['output'];
};

/** Oracle Vault */
export type OracleVault = ChainReference & {
  /**
   * Vault contract address
   * @deprecated GraphQL API retirement
   */
  address: Scalars['Address']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  historicalPrice?: Maybe<Array<BigIntDataPoint>>;
  /** @deprecated GraphQL API retirement */
  price?: Maybe<BigIntDataPoint>;
};

export type OracleVaultsFilters = {
  /** Filter by oracle vault address. Case insensitive. */
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
};

export type OraclesFilters = {
  /** Filter by oracle contract address. Case insensitive. */
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
};

export type OrderDirection =
  | 'Asc'
  | 'Desc';

/** Event data for ownership-related operations */
export type OwnershipEventData = {
  /** @deprecated GraphQL API retirement */
  owner: Scalars['Address']['output'];
};

export type PageInfo = {
  /**
   * Number of items as scoped by pagination.
   * @deprecated GraphQL API retirement
   */
  count: Scalars['Int']['output'];
  /**
   * Total number of items
   * @deprecated GraphQL API retirement
   */
  countTotal: Scalars['Int']['output'];
  /**
   * Number of items requested.
   * @deprecated GraphQL API retirement
   */
  limit: Scalars['Int']['output'];
  /**
   * Number of items skipped.
   * @deprecated GraphQL API retirement
   */
  skip: Scalars['Int']['output'];
};

export type PaginatedAddressMetadata = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<AddressMetadata>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedAssets = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<Asset>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedCurators = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<Curator>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedMarketPositions = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<MarketPosition>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedMarketTransactions = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<MarketTransaction>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedMarkets = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<Market>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedMetaMorphoAdapterFactories = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<MetaMorphoAdapterFactory>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedMetaMorphoFactories = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultFactory>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedMetaMorphoPositions = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultPosition>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedMetaMorphos = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<Vault>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedMorphoBlue = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<MorphoBlue>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedOracleFeeds = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<OracleFeed>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedOracleVaults = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<OracleVault>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedOracles = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<Oracle>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedPreLiquidations = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<PreLiquidationModel>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedPublicAllocator = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<PublicAllocator>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedPublicAllocatorReallocates = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<PublicAllocatorReallocate>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultAdminEvent = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultAdminEvent>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultPendingConfig = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultPendingConfig>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultReallocates = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultReallocate>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV1Transactions = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV1Transaction>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<VaultV1TransactionsPageInfo>;
};

export type PaginatedVaultV2Adapters = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2Adapter>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV2AllocationTransactions = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2AllocationTransaction>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV2Caps = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2Caps>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV2Factories = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2Factory>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV2HistoricalCaps = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2HistoricalCaps>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV2PendingConfig = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2PendingConfig>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV2Positions = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2Position>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV2Transactions = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2Transaction>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

export type PaginatedVaultV2s = {
  /** @deprecated GraphQL API retirement */
  items?: Maybe<Array<VaultV2>>;
  /** @deprecated GraphQL API retirement */
  pageInfo?: Maybe<PageInfo>;
};

/** Pre-liquidation contract deployed for a market */
export type PreLiquidationModel = {
  /**
   * Pre-liquidation contract address
   * @deprecated GraphQL API retirement
   */
  address: Scalars['Address']['output'];
  /**
   * Pre-liquidation close factor parameter 1
   * @deprecated GraphQL API retirement
   */
  preLCF1: Scalars['BigInt']['output'];
  /**
   * Pre-liquidation close factor parameter 2
   * @deprecated GraphQL API retirement
   */
  preLCF2: Scalars['BigInt']['output'];
  /**
   * Pre-liquidation incentive factor parameter 1
   * @deprecated GraphQL API retirement
   */
  preLIF1: Scalars['BigInt']['output'];
  /**
   * Pre-liquidation incentive factor parameter 2
   * @deprecated GraphQL API retirement
   */
  preLIF2: Scalars['BigInt']['output'];
  /**
   * Oracle used for pre-liquidation price
   * @deprecated GraphQL API retirement
   */
  preLiquidationOracle: Scalars['Address']['output'];
  /**
   * Pre-liquidation LTV threshold
   * @deprecated GraphQL API retirement
   */
  preLltv: Scalars['BigInt']['output'];
};

/** Public allocator */
export type PublicAllocator = {
  /** @deprecated GraphQL API retirement */
  morphoBlue: MorphoBlue;
};

/** Public allocator configuration */
export type PublicAllocatorConfig = {
  /**
   * Fee charged per reallocation (in chain native asset)
   * @deprecated GraphQL API retirement
   */
  fee: Scalars['BigInt']['output'];
  /**
   * Markets with flow-cap configurations
   * @deprecated GraphQL API retirement
   */
  flowCaps: Array<PublicAllocatorFlowCaps>;
};

/** Filtering options for public allocators. */
export type PublicAllocatorFilters = {
  /** Filter by address. Case insensitive. */
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
};

/** Public allocator flow caps */
export type PublicAllocatorFlowCaps = {
  /** @deprecated GraphQL API retirement */
  market: Market;
};

export type PublicAllocatorOrderBy =
  | 'Address';

/** Public allocator reallocate */
export type PublicAllocatorReallocate = {
  /** @deprecated GraphQL API retirement */
  assets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  blockNumber: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  hash: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  logIndex: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  market: Market;
  /** @deprecated GraphQL API retirement */
  publicAllocator: PublicAllocator;
  /** @deprecated GraphQL API retirement */
  sender: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  type: PublicAllocatorReallocateType;
  /** @deprecated GraphQL API retirement */
  vault: Vault;
};

export type PublicAllocatorReallocateOrderBy =
  | 'Assets'
  | 'Timestamp';

export type PublicAllocatorReallocateType =
  | 'Deposit'
  | 'Withdraw';

/** Public allocator shared liquidity */
export type PublicAllocatorSharedLiquidity = {
  /** @deprecated GraphQL API retirement */
  assets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  publicAllocator: PublicAllocator;
  /** @deprecated GraphQL API retirement */
  supplyMarket: Market;
  /** @deprecated GraphQL API retirement */
  vault: Vault;
  /** @deprecated GraphQL API retirement */
  withdrawMarket: Market;
};

/** Filtering options for public allocator reallocates. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type PublicallocatorReallocateFilters = {
  /** Filter by greater than or equal to given amount of market assets, in underlying token units */
  assets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of market assets, in underlying token units */
  assets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Filter by market selector (chainId + marketId pairs) */
  marketSelector_in?: InputMaybe<Array<MarketSelectorInput>>;
  /** Filter by market unique key */
  marketUniqueKey_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to given timestamp */
  timestamp_gte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by lower than or equal to given timestamp */
  timestamp_lte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by reallocate type */
  type_in?: InputMaybe<Array<PublicAllocatorReallocateType>>;
  /** Filter by Vault V1 vault address */
  vaultAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by vault selector (chainId + vaultAddress pairs) */
  vaultSelector_in?: InputMaybe<Array<VaultSelectorInput>>;
};

export type Query = {
  /** @deprecated GraphQL API retirement */
  assetByAddress: Asset;
  /** @deprecated GraphQL API retirement */
  assets: PaginatedAssets;
  /** @deprecated GraphQL API retirement */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  chains: Array<Chain>;
  /** @deprecated GraphQL API retirement */
  curator: Curator;
  /** @deprecated GraphQL API retirement */
  curators: PaginatedCurators;
  /** @deprecated GraphQL API retirement */
  marketById: Market;
  /** @deprecated GraphQL API retirement */
  marketCollateralAtRisk: MarketCollateralAtRisk;
  /** @deprecated GraphQL API retirement */
  marketPosition: MarketPosition;
  /** @deprecated GraphQL API retirement */
  marketPositions: PaginatedMarketPositions;
  /** @deprecated GraphQL API retirement */
  marketTransactions: PaginatedMarketTransactions;
  /** @deprecated GraphQL API retirement */
  markets: PaginatedMarkets;
  /** @deprecated GraphQL API retirement */
  morphoBlueByAddress: MorphoBlue;
  /** @deprecated GraphQL API retirement */
  morphoBlues: PaginatedMorphoBlue;
  /** @deprecated GraphQL API retirement */
  oracleByAddress: Oracle;
  /** @deprecated Deprecated due to low usage. */
  oracleFeedByAddress: OracleFeed;
  /** @deprecated Deprecated due to low usage. */
  oracleFeeds: PaginatedOracleFeeds;
  /** @deprecated Deprecated due to low usage. */
  oracleVaultByAddress: OracleVault;
  /** @deprecated Deprecated due to low usage. */
  oracleVaults: PaginatedOracleVaults;
  /** @deprecated GraphQL API retirement */
  oracles: PaginatedOracles;
  /** @deprecated Deprecated due to low usage. */
  publicAllocator: PublicAllocator;
  /** @deprecated Vaults V1 public allocator data is being removed from the API. */
  publicAllocatorReallocates: PaginatedPublicAllocatorReallocates;
  /** @deprecated Deprecated due to low usage. */
  publicAllocators: PaginatedPublicAllocator;
  /** @deprecated GraphQL API retirement */
  userByAddress: User;
  /** @deprecated GraphQL API retirement */
  vaultByAddress: Vault;
  /** @deprecated Deprecated due to low usage. */
  vaultFactories: PaginatedMetaMorphoFactories;
  /** @deprecated Deprecated due to low usage. */
  vaultFactoryByAddress: VaultFactory;
  /** @deprecated GraphQL API retirement */
  vaultPosition: VaultPosition;
  /** @deprecated GraphQL API retirement */
  vaultPositions: PaginatedMetaMorphoPositions;
  /** @deprecated GraphQL API retirement */
  vaultReallocates: PaginatedVaultReallocates;
  /** @deprecated GraphQL API retirement */
  vaultV1Transactions: PaginatedVaultV1Transactions;
  /** @deprecated GraphQL API retirement */
  vaultV2AllocationTransactions: PaginatedVaultV2AllocationTransactions;
  /** @deprecated GraphQL API retirement */
  vaultV2ByAddress: VaultV2;
  /** @deprecated Deprecated due to low usage. */
  vaultV2Factories: PaginatedVaultV2Factories;
  /** @deprecated Deprecated due to low usage. */
  vaultV2MetaMorphoAdapterFactories: PaginatedMetaMorphoAdapterFactories;
  /** @deprecated GraphQL API retirement */
  vaultV2PositionByAddress: VaultV2Position;
  /** @deprecated GraphQL API retirement */
  vaultV2s: PaginatedVaultV2s;
  /** @deprecated GraphQL API retirement */
  vaultV2transactions: PaginatedVaultV2Transactions;
  /** @deprecated GraphQL API retirement */
  vaults: PaginatedMetaMorphos;
};


export type QueryAssetByAddressArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryAssetsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<AssetOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<AssetsFilters>;
};


export type QueryChainArgs = {
  id: Scalars['Int']['input'];
};


export type QueryCuratorArgs = {
  id: Scalars['String']['input'];
};


export type QueryCuratorsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<CuratorFilters>;
};


export type QueryMarketByIdArgs = {
  chainId: Scalars['Int']['input'];
  marketId: Scalars['String']['input'];
};


export type QueryMarketCollateralAtRiskArgs = {
  chainId?: InputMaybe<Scalars['Int']['input']>;
  numberOfPoints?: InputMaybe<Scalars['Int']['input']>;
  uniqueKey: Scalars['String']['input'];
};


export type QueryMarketPositionArgs = {
  chainId?: InputMaybe<Scalars['Int']['input']>;
  marketUniqueKey: Scalars['String']['input'];
  userAddress: Scalars['String']['input'];
};


export type QueryMarketPositionsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<MarketPositionOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<MarketPositionFilters>;
};


export type QueryMarketTransactionsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<MarketTransactionOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<MarketTransactionFilters>;
};


export type QueryMarketsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<MarketOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<MarketFilters>;
};


export type QueryMorphoBlueByAddressArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryMorphoBluesArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<MorphoBlueOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<MorphoBlueFilters>;
};


export type QueryOracleByAddressArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryOracleFeedByAddressArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryOracleFeedsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<OracleFeedsFilters>;
};


export type QueryOracleVaultByAddressArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryOracleVaultsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<OracleVaultsFilters>;
};


export type QueryOraclesArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<OraclesFilters>;
};


export type QueryPublicAllocatorArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryPublicAllocatorReallocatesArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PublicAllocatorReallocateOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<PublicallocatorReallocateFilters>;
};


export type QueryPublicAllocatorsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<PublicAllocatorOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<PublicAllocatorFilters>;
};


export type QueryUserByAddressArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryVaultByAddressArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryVaultFactoryByAddressArgs = {
  address: Scalars['String']['input'];
  chainId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryVaultPositionArgs = {
  chainId?: InputMaybe<Scalars['Int']['input']>;
  userAddress: Scalars['String']['input'];
  vaultAddress: Scalars['String']['input'];
};


export type QueryVaultPositionsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<VaultPositionOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<VaultPositionFilters>;
};


export type QueryVaultReallocatesArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<VaultReallocateOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<VaultReallocateFilters>;
};


export type QueryVaultV1TransactionsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<VaultV1TransactionOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  where?: InputMaybe<VaultV1TransactionFilters>;
};


export type QueryVaultV2AllocationTransactionsArgs = {
  chainId: Scalars['Int']['input'];
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<VaultV2AllocationEventOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  vaultAddress: Scalars['String']['input'];
  where?: InputMaybe<VaultV2AllocationTransactionFilters>;
};


export type QueryVaultV2ByAddressArgs = {
  address: Scalars['String']['input'];
  chainId: Scalars['Int']['input'];
};


export type QueryVaultV2PositionByAddressArgs = {
  chainId: Scalars['Int']['input'];
  userAddress: Scalars['String']['input'];
  vaultAddress: Scalars['String']['input'];
};


export type QueryVaultV2sArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<VaultV2OrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<VaultV2sFilters>;
};


export type QueryVaultV2transactionsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<VaultV2TransactionOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<VaultV2TransactionFilters>;
};


export type QueryVaultsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<VaultOrderBy>;
  orderDirection?: InputMaybe<OrderDirection>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<VaultFilters>;
};

/** ReallocateSupply event data */
export type ReallocateSupplyEventData = {
  /** @deprecated GraphQL API retirement */
  market: Market;
};

/** ReallocateWithdraw event data */
export type ReallocateWithdrawEventData = {
  /** @deprecated GraphQL API retirement */
  market: Market;
};

/** Event data for revokeCap operation */
export type RevokeCapEventData = {
  /** @deprecated GraphQL API retirement */
  market: Market;
};

/** Event data for revokePendingMarketRemoval operation */
export type RevokePendingMarketRemovalEventData = {
  /** @deprecated GraphQL API retirement */
  market: Market;
};

/** Safe address metadata */
export type SafeAddressMetadata = {
  /** @deprecated GraphQL API retirement */
  owners: Array<Scalars['String']['output']>;
  /** @deprecated GraphQL API retirement */
  threshold: Scalars['Int']['output'];
};

/** SetCurator event data */
export type SetCuratorEventData = {
  /** @deprecated GraphQL API retirement */
  curatorAddress: Scalars['Address']['output'];
};

/** SetFee event data */
export type SetFeeEventData = {
  /** @deprecated GraphQL API retirement */
  fee: Scalars['BigInt']['output'];
};

/** SetFeeRecipient event data */
export type SetFeeRecipientEventData = {
  /** @deprecated GraphQL API retirement */
  feeRecipient: Scalars['Address']['output'];
};

/** SetGuardian event data */
export type SetGuardianEventData = {
  /** @deprecated GraphQL API retirement */
  guardian: Scalars['Address']['output'];
};

/** SetIsAllocator event data */
export type SetIsAllocatorEventData = {
  /** @deprecated GraphQL API retirement */
  allocator: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  isAllocator: Scalars['Boolean']['output'];
};

/** SetSkimRecipient event data */
export type SetSkimRecipientEventData = {
  /** @deprecated GraphQL API retirement */
  skimRecipient: Scalars['Address']['output'];
};

/** SetSupplyQueue event data */
export type SetSupplyQueueEventData = {
  /** @deprecated GraphQL API retirement */
  supplyQueue: Array<Market>;
};

/** SetWithdrawQueue event data */
export type SetWithdrawQueueEventData = {
  /** @deprecated GraphQL API retirement */
  withdrawQueue: Array<Market>;
};

export type ShortTimelockVaultWarningMetadata = {
  /** @deprecated GraphQL API retirement */
  timelock: Scalars['BigInt']['output'];
};

/** Skim event data */
export type SkimEventData = AssetReference & {
  /** @deprecated GraphQL API retirement */
  amount: Scalars['BigInt']['output'];
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
};

/** Event data for timelock-related operation */
export type TimelockEventData = {
  /** @deprecated GraphQL API retirement */
  timelock: Scalars['BigInt']['output'];
};

export type TimelockFailedCheckVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  currentTimelock: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  functionName: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  requiredTimelock: Scalars['BigInt']['output'];
};

export type TimelockVaultV2WarningMetadata = {
  /** @deprecated GraphQL API retirement */
  failedChecks: Array<TimelockFailedCheckVaultV2WarningMetadata>;
};

export type TimeseriesInterval =
  | 'ALL'
  | 'DAY'
  | 'FIFTEEN_MINUTES'
  | 'FIVE_MINUTES'
  | 'HALF_HOUR'
  | 'HOUR'
  | 'MINUTE'
  | 'MONTH'
  | 'QUARTER'
  | 'WEEK'
  | 'YEAR';

export type TimeseriesOptions = {
  /** End timestamp (in seconds, inclusive) of the timeseries. If not provided, the latest available data point will be used */
  endTimestamp?: InputMaybe<Scalars['Int']['input']>;
  /** The timestamp interval to space and group points. Defaults to around 50 points between startTimestamp and endTimestamp. Historical lookups are limited to 5000 timestamps per series and 50000 across the whole request, where an aggregate over several positions or caps counts its timestamps once per position or cap. Vault V2 cap allocationUsd counts its timestamps a second time for price lookups. A series may also include one latest realtime point beyond the per-series limit. Requests over these limits may be rejected with BAD_USER_INPUT. */
  interval?: InputMaybe<TimeseriesInterval>;
  /** Start timestamp (in seconds, inclusive). If not provided, the earliest available data point will be used */
  startTimestamp?: InputMaybe<Scalars['Int']['input']>;
};

export type UnrecognizedAssetVaultWarningMetadata = AssetReference & {
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
};

export type UnrecognizedCollateralAssetMarketWarningMetadata = AssetReference & {
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
};

export type UnrecognizedDepositAssetVaultWarningMetadata = AssetReference & {
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
};

export type UnrecognizedLoanAssetMarketWarningMetadata = AssetReference & {
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
};

/** User */
export type User = ChainReference & {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  historicalState: UserHistory;
  /** @deprecated GraphQL API retirement */
  marketPositions: Array<MarketPosition>;
  /** @deprecated GraphQL API retirement */
  state: UserState;
  /** @deprecated GraphQL API retirement */
  vaultPositions: Array<VaultPosition>;
  /** @deprecated GraphQL API retirement */
  vaultV2Positions: Array<VaultV2Position>;
};

/** User state history */
export type UserHistory = {
  /**
   * Total borrow assets of all the user's market positions, in USD.
   * @deprecated GraphQL API retirement
   */
  marketsBorrowAssetsUsd: Array<FloatDataPoint>;
  /**
   * Total collateral of all the user's market positions, in USD.
   * @deprecated GraphQL API retirement
   */
  marketsCollateralUsd: Array<FloatDataPoint>;
  /**
   * Total margin of all the user's market positions, in USD.
   * @deprecated GraphQL API retirement
   */
  marketsMarginUsd: Array<FloatDataPoint>;
  /**
   * Total supply assets of all the user's market positions, in USD.
   * @deprecated GraphQL API retirement
   */
  marketsSupplyAssetsUsd: Array<FloatDataPoint>;
  /**
   * Total value of all the user's VaultV2 positions, in USD.
   * @deprecated GraphQL API retirement
   */
  vaultV2sAssetsUsd: Array<FloatDataPoint>;
  /**
   * Total value of all the user's vault positions, in USD.
   * @deprecated GraphQL API retirement
   */
  vaultsAssetsUsd: Array<FloatDataPoint>;
};


/** User state history */
export type UserHistoryMarketsBorrowAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** User state history */
export type UserHistoryMarketsCollateralUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** User state history */
export type UserHistoryMarketsMarginUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** User state history */
export type UserHistoryMarketsSupplyAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** User state history */
export type UserHistoryVaultV2sAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** User state history */
export type UserHistoryVaultsAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

/** User state */
export type UserState = {
  /**
   * Total value of all the user's VaultV2 positions, in USD.
   * @deprecated GraphQL API retirement
   */
  vaultV2sAssetsUsd: Scalars['Float']['output'];
};

/** MetaMorpho Vaults */
export type Vault = AssetReference & ChainReference & {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /**
   * Vault admin events on the vault
   * @deprecated GraphQL API retirement
   */
  adminEvents?: Maybe<PaginatedVaultAdminEvent>;
  /**
   * Vault allocators
   * @deprecated GraphQL API retirement
   */
  allocators: Array<VaultAllocator>;
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  creationBlockNumber: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  creationTimestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  creatorAddress?: Maybe<Scalars['Address']['output']>;
  /**
   * The vault's factory.
   * @deprecated GraphQL API retirement
   */
  factory: VaultFactory;
  /**
   * The historical state of the vault.
   * @deprecated GraphQL API retirement
   */
  historicalState: VaultHistory;
  /** @deprecated GraphQL API retirement */
  liquidity?: Maybe<VaultLiquidity>;
  /**
   * A vault V1 is listed as soon as it is promoted OR is listed as an underlying vault of a vault v2 (via a MorphoVaultV1Adapter).
   * @deprecated GraphQL API retirement
   */
  listed: Scalars['Boolean']['output'];
  /**
   * Curated listing history for this vault: the chronological sequence of `Added` and `Removed` transitions from morpho-blue-api-metadata. Empty if the vault was never listed.
   * @deprecated GraphQL API retirement
   */
  listingHistory: Array<VaultListingHistoryEvent>;
  /** @deprecated GraphQL API retirement */
  metadata?: Maybe<VaultMetadata>;
  /**
   * The vault's displayed name.
   * @deprecated GraphQL API retirement
   */
  name: Scalars['String']['output'];
  /**
   * Public allocator configuration
   * @deprecated Vaults V1 public allocator data is being removed from the API.
   */
  publicAllocatorConfig?: Maybe<PublicAllocatorConfig>;
  /**
   * The current state of the vault.
   * @deprecated GraphQL API retirement
   */
  state?: Maybe<VaultState>;
  /** @deprecated GraphQL API retirement */
  symbol: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  warnings: Array<VaultWarning>;
};


/** MetaMorpho Vaults */
export type VaultAdminEventsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<VaultAdminEventsFilters>;
};

/** Meta Morpho vault event data */
export type VaultAdminEvent = {
  /** @deprecated GraphQL API retirement */
  data?: Maybe<VaultAdminEventData>;
  /** @deprecated GraphQL API retirement */
  hash: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  type: Scalars['String']['output'];
};

export type VaultAdminEventData = CapEventData | OwnershipEventData | ReallocateSupplyEventData | ReallocateWithdrawEventData | RevokeCapEventData | RevokePendingMarketRemovalEventData | SetCuratorEventData | SetFeeEventData | SetFeeRecipientEventData | SetGuardianEventData | SetIsAllocatorEventData | SetSkimRecipientEventData | SetSupplyQueueEventData | SetWithdrawQueueEventData | SkimEventData | TimelockEventData;

/** Filtering options for vault admin events. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type VaultAdminEventsFilters = {
  /** Filter by event type */
  type_in?: InputMaybe<Array<Scalars['String']['input']>>;
};

/** MetaMorpho vault allocation */
export type VaultAllocation = {
  /**
   * Block information
   * @deprecated GraphQL API retirement
   */
  block?: Maybe<Block>;
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /** @deprecated GraphQL API retirement */
  market: Market;
  /**
   * Amount of asset supplied on market, in market underlying token units
   * @deprecated GraphQL API retirement
   */
  supplyAssets: Scalars['BigInt']['output'];
  /**
   * Amount of asset supplied on market, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  supplyAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Maximum amount of asset that can be supplied on market by the vault, in market underlying token units
   * @deprecated GraphQL API retirement
   */
  supplyCap: Scalars['BigInt']['output'];
  /**
   * Maximum amount of asset that can be supplied on market by the vault, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  supplyCapUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Supply queue index
   * @deprecated GraphQL API retirement
   */
  supplyQueueIndex?: Maybe<Scalars['Int']['output']>;
};

/** MetaMorpho vault allocation history */
export type VaultAllocationHistory = {
  /** @deprecated GraphQL API retirement */
  market: Market;
  /**
   * Amount of asset supplied on market, in market underlying token units
   * @deprecated GraphQL API retirement
   */
  supplyAssets: Array<BigIntDataPoint>;
  /**
   * Amount of asset supplied on market, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  supplyAssetsUsd: Array<FloatDataPoint>;
  /**
   * Maximum amount of asset that can be supplied on market by the vault, in market underlying token units
   * @deprecated GraphQL API retirement
   */
  supplyCap: Array<BigIntDataPoint>;
  /**
   * Maximum amount of asset that can be supplied on market by the vault, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  supplyCapUsd: Array<FloatDataPoint>;
};


/** MetaMorpho vault allocation history */
export type VaultAllocationHistorySupplyAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** MetaMorpho vault allocation history */
export type VaultAllocationHistorySupplyAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** MetaMorpho vault allocation history */
export type VaultAllocationHistorySupplyCapArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** MetaMorpho vault allocation history */
export type VaultAllocationHistorySupplyCapUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

/** Vault allocator */
export type VaultAllocator = {
  /**
   * Additional information about the address.
   * @deprecated GraphQL API retirement
   */
  metadata?: Maybe<PaginatedAddressMetadata>;
};


/** Vault allocator */
export type VaultAllocatorMetadataArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};

/** MetaMorpho Vault Factories */
export type VaultFactory = ChainReference & {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
};

export type VaultFilters = {
  /** Filter by MetaMorpho vault address */
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter out by MetaMorpho vault address */
  address_not_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to given APY. */
  apy_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given APY. */
  apy_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by asset contract address */
  assetAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by asset symbol */
  assetSymbol_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by asset tags. */
  assetTags_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Deprecated. Country-specific blacklist semantics are no longer stored in the legacy public schema; this only applies the global metadata blacklist. */
  countryCode?: InputMaybe<Scalars['String']['input']>;
  /** Filter by MetaMorpho creator address */
  creatorAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by MetaMorpho current curator address */
  curatorAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by MetaMorphoFactory address */
  factoryAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by featured status. A vault V1 is featured via internal, manual review. */
  featured?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by greater than or equal to given fee rate. */
  fee_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given fee rate. */
  fee_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by listed status. A vault V1 is listed as soon as it is promoted OR is listed as an underlying vault of a vault v2 (via a MorphoVaultV1Adapter). */
  listed?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by markets in which the vault has positions. */
  marketUniqueKey_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to given net APY. */
  netApy_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given net APY. */
  netApy_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by MetaMorpho owner address */
  ownerAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  search?: InputMaybe<Scalars['String']['input']>;
  /** Filter by MetaMorpho vault symbol */
  symbol_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to given amount of total assets, in USD. */
  totalAssetsUsd_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given amount of total assets, in USD. */
  totalAssetsUsd_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given amount of total assets, in underlying token units. */
  totalAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of total assets, in underlying token units. */
  totalAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given amount of shares total supply. */
  totalSupply_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of shares total supply. */
  totalSupply_lte?: InputMaybe<Scalars['BigInt']['input']>;
};

/** Meta-Morpho vault history */
export type VaultHistory = {
  /**
   * All Time Vault APY excluding rewards, before deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  allTimeApy: Array<FloatDataPoint>;
  /**
   * All Time Vault APY including rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  allTimeNetApy: Array<FloatDataPoint>;
  /**
   * Vault allocation on Morpho Blue markets.
   * @deprecated GraphQL API retirement
   */
  allocation: Array<VaultAllocationHistory>;
  /**
   * Vault APY excluding rewards, before deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  apy: Array<FloatDataPoint>;
  /**
   * Daily Vault APY excluding rewards, before deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  dailyApy: Array<FloatDataPoint>;
  /**
   * Daily Vault APY including rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  dailyNetApy: Array<FloatDataPoint>;
  /**
   * Vault performance fee.
   * @deprecated GraphQL API retirement
   */
  fee: Array<FloatDataPoint>;
  /**
   * Monthly Vault APY excluding rewards, before deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  monthlyApy: Array<FloatDataPoint>;
  /**
   * Monthly Vault APY including rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  monthlyNetApy: Array<FloatDataPoint>;
  /**
   * Vault APY including rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  netApy: Array<FloatDataPoint>;
  /**
   * Vault APY excluding rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  netApyWithoutRewards: Array<FloatDataPoint>;
  /**
   * Quarterly Vault APY excluding rewards, before deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  quarterlyApy: Array<FloatDataPoint>;
  /**
   * Quarterly Vault APY including rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  quarterlyNetApy: Array<FloatDataPoint>;
  /**
   * Value of shares quoted in assets
   * @deprecated GraphQL API retirement
   */
  sharePriceNumber: Array<FloatDataPoint>;
  /**
   * Value of WAD shares in USD
   * @deprecated GraphQL API retirement
   */
  sharePriceUsd: Array<FloatDataPoint>;
  /**
   * Total value of vault holdings, in underlying token units.
   * @deprecated GraphQL API retirement
   */
  totalAssets: Array<BigIntDataPoint>;
  /**
   * Total value of vault holdings, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  totalAssetsUsd: Array<FloatDataPoint>;
  /**
   * Vault shares total supply.
   * @deprecated GraphQL API retirement
   */
  totalSupply: Array<BigIntDataPoint>;
  /**
   * Weekly Vault APY excluding rewards, before deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  weeklyApy: Array<FloatDataPoint>;
  /**
   * Weekly Vault APY including rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  weeklyNetApy: Array<FloatDataPoint>;
  /**
   * Yearly Vault APY excluding rewards, before deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  yearlyApy: Array<FloatDataPoint>;
  /**
   * Yearly Vault APY including rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  yearlyNetApy: Array<FloatDataPoint>;
};


/** Meta-Morpho vault history */
export type VaultHistoryAllTimeApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryAllTimeNetApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryDailyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryDailyNetApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryFeeArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryMonthlyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryMonthlyNetApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryNetApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryNetApyWithoutRewardsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryQuarterlyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryQuarterlyNetApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistorySharePriceNumberArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistorySharePriceUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryTotalAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryTotalAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryTotalSupplyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryWeeklyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryWeeklyNetApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryYearlyApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Meta-Morpho vault history */
export type VaultHistoryYearlyNetApyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

/** Vault Liquidity */
export type VaultLiquidity = {
  /**
   * Vault withdrawable liquidity in underlying.
   * @deprecated GraphQL API retirement
   */
  underlying: Scalars['BigInt']['output'];
  /**
   * Vault withdrawable liquidity in USD.
   * @deprecated GraphQL API retirement
   */
  usd: Scalars['Float']['output'];
};

/** Action type for a vault listing transition: `Added` when the vault was added to the curated listing, `Removed` when it was delisted. */
export type VaultListingAction =
  | 'Added'
  | 'Removed';

/** A single transition in the curated listing history of a vault (sourced from morpho-blue-api-metadata). */
export type VaultListingHistoryEvent = {
  /** @deprecated GraphQL API retirement */
  action: VaultListingAction;
  /**
   * Unix timestamp (seconds) of the action.
   * @deprecated GraphQL API retirement
   */
  timestamp: Scalars['Float']['output'];
};

export type VaultListingMetadataHistoryChange = {
  /** @deprecated GraphQL API retirement */
  action: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['Float']['output'];
};

/** Vault metadata */
export type VaultMetadata = {
  /** @deprecated GraphQL API retirement */
  description: Scalars['String']['output'];
};

export type VaultOrderBy =
  | 'Address'
  | 'Apy'
  | 'AvgApy'
  | 'AvgNetApy'
  | 'Curator'
  | 'DailyApy'
  | 'DailyNetApy'
  | 'Fee'
  | 'Name'
  | 'NetApy'
  | 'TotalAssets'
  | 'TotalAssetsUsd'
  | 'TotalSupply';

/** MetaMorpho vault pending config */
export type VaultPendingConfig = {
  /** @deprecated GraphQL API retirement */
  decodedData: VaultPendingConfigDecodedData;
};

export type VaultPendingConfigDecodedData = VaultRemoveMarketPendingData | VaultSetCapPendingData | VaultSetGuardianPendingData | VaultSetTimelockPendingData;

/** MetaMorpho vault position */
export type VaultPosition = {
  /** @deprecated GraphQL API retirement */
  historicalState?: Maybe<VaultPositionHistory>;
  /**
   * Current state
   * @deprecated GraphQL API retirement
   */
  state?: Maybe<VaultPositionState>;
  /** @deprecated GraphQL API retirement */
  user: User;
  /** @deprecated GraphQL API retirement */
  vault: Vault;
};

/** Filtering options for vault positions. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type VaultPositionFilters = {
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  search?: InputMaybe<Scalars['String']['input']>;
  /** Filter by greater than or equal to given amount of vault shares. */
  shares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of vault shares. */
  shares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by user address */
  userAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by MetaMorpho vault address */
  vaultAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  vaultListed?: InputMaybe<Scalars['Boolean']['input']>;
};

/** Vault position state history */
export type VaultPositionHistory = {
  /**
   * Assets history, in underlying token.
   * @deprecated GraphQL API retirement
   */
  assets?: Maybe<Array<BigIntDataPoint>>;
  /**
   * Assets history, in USD.
   * @deprecated GraphQL API retirement
   */
  assetsUsd?: Maybe<Array<FloatDataPoint>>;
  /**
   * Vault shares history.
   * @deprecated GraphQL API retirement
   */
  shares?: Maybe<Array<BigIntDataPoint>>;
};


/** Vault position state history */
export type VaultPositionHistoryAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault position state history */
export type VaultPositionHistoryAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault position state history */
export type VaultPositionHistorySharesArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

export type VaultPositionOrderBy =
  | 'Shares';

/** Vault position state */
export type VaultPositionState = {
  /**
   * The latest supply assets indexed for this position.
   * @deprecated GraphQL API retirement
   */
  assets?: Maybe<Scalars['BigInt']['output']>;
  /**
   * The latest supply assets indexed for this position, in USD.
   * @deprecated GraphQL API retirement
   */
  assetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The latest supply shares indexed for this position.
   * @deprecated GraphQL API retirement
   */
  shares: Scalars['BigInt']['output'];
};

/** Vault reallocate */
export type VaultReallocate = {
  /** @deprecated GraphQL API retirement */
  assets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  blockNumber: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  caller: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  hash: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  logIndex: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  market: Market;
  /** @deprecated GraphQL API retirement */
  shares: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  type: VaultReallocateType;
  /** @deprecated GraphQL API retirement */
  vault: Vault;
};

/** Filtering options for vault reallocates. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type VaultReallocateFilters = {
  /** Filter by greater than or equal to given amount of market assets, in underlying token units */
  assets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of market assets, in underlying token units */
  assets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Filter by market unique key */
  marketUniqueKey_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to given amount of market shares */
  shares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of market shares */
  shares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given timestamp */
  timestamp_gte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by lower than or equal to given timestamp */
  timestamp_lte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by reallocate type */
  type_in?: InputMaybe<Array<VaultReallocateType>>;
  /** Filter by vault address */
  vaultAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type VaultReallocateOrderBy =
  | 'Assets'
  | 'Shares'
  | 'Timestamp';

export type VaultReallocateType =
  | 'ReallocateSupply'
  | 'ReallocateWithdraw';

/** Vault pending market removal */
export type VaultRemoveMarketPendingData = {
  /** @deprecated GraphQL API retirement */
  caller: Account;
  /** @deprecated GraphQL API retirement */
  market?: Maybe<Market>;
};

/** Selector for a vault by chain ID and address */
export type VaultSelectorInput = {
  /** Chain ID */
  chainId: Scalars['Int']['input'];
  /** Vault address */
  vaultAddress: Scalars['String']['input'];
};

/** Vault pending cap */
export type VaultSetCapPendingData = {
  /** @deprecated GraphQL API retirement */
  market?: Maybe<Market>;
};

/** Vault pending guardian */
export type VaultSetGuardianPendingData = {
  /**
   * Pending guardian
   * @deprecated GraphQL API retirement
   */
  guardian: Account;
};

/** Vault pending timelock */
export type VaultSetTimelockPendingData = {
  /**
   * Pending timelock duration
   * @deprecated GraphQL API retirement
   */
  timelock: Scalars['BigInt']['output'];
};

/** MetaMorpho vault state */
export type VaultState = {
  /**
   * Vault state rewards including forwarded rewards when the new Vault V1 rewards clients are enabled.
   * @deprecated GraphQL API retirement
   */
  allRewards: Array<VaultStateReward>;
  /**
   * Vault allocation on Morpho Blue markets.
   * @deprecated GraphQL API retirement
   */
  allocation: Array<VaultAllocation>;
  /**
   * Vault APY excluding rewards, before deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  apy: Scalars['Float']['output'];
  /**
   * Average vault APY including rewards, after deducting the performance fee. Supports parameterized lookback periods (default: 6h).
   * @deprecated GraphQL API retirement
   */
  avgNetApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Realized average net APY of the vault after performance fee, excluding rewards. Derived from share price evolution over a predefined lookback period.
   * @deprecated GraphQL API retirement
   */
  avgNetApyExcludingRewards?: Maybe<Scalars['Float']['output']>;
  /**
   * Block information
   * @deprecated GraphQL API retirement
   */
  block: Block;
  /**
   * Vault curator address.
   * @deprecated GraphQL API retirement
   */
  curator: Scalars['Address']['output'];
  /**
   * Additional information about the curator address.
   * @deprecated GraphQL API retirement
   */
  curatorMetadata?: Maybe<PaginatedAddressMetadata>;
  /**
   * Curators operating on this vault
   * @deprecated GraphQL API retirement
   */
  curators: Array<Curator>;
  /**
   * Vault performance fee.
   * @deprecated GraphQL API retirement
   */
  fee: Scalars['Float']['output'];
  /**
   * Fee recipient address.
   * @deprecated GraphQL API retirement
   */
  feeRecipient: Scalars['Address']['output'];
  /**
   * Guardian address.
   * @deprecated GraphQL API retirement
   */
  guardian: Scalars['Address']['output'];
  /**
   * Additional information about the guardian address.
   * @deprecated GraphQL API retirement
   */
  guardianMetadata?: Maybe<PaginatedAddressMetadata>;
  /**
   * Vault APY including rewards and underlying yield, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  netApy: Scalars['Float']['output'];
  /**
   * Instantaneous vault APY excluding rewards, after deducting the performance fee.
   * @deprecated GraphQL API retirement
   */
  netApyExcludingRewards: Scalars['Float']['output'];
  /**
   * Owner address.
   * @deprecated GraphQL API retirement
   */
  owner: Scalars['Address']['output'];
  /**
   * Additional information about the owner address.
   * @deprecated GraphQL API retirement
   */
  ownerMetadata?: Maybe<PaginatedAddressMetadata>;
  /**
   * Pending config
   * @deprecated GraphQL API retirement
   */
  pendingConfigs: PaginatedVaultPendingConfig;
  /**
   * Value of shares quoted in assets
   * @deprecated GraphQL API retirement
   */
  sharePriceNumber?: Maybe<Scalars['Float']['output']>;
  /**
   * Timelock in seconds.
   * @deprecated GraphQL API retirement
   */
  timelock: Scalars['BigInt']['output'];
  /**
   * Last update timestamp.
   * @deprecated GraphQL API retirement
   */
  timestamp: Scalars['BigInt']['output'];
  /**
   * Total value of vault holdings, in underlying token units.
   * @deprecated GraphQL API retirement
   */
  totalAssets: Scalars['BigInt']['output'];
  /**
   * Total value of vault holdings, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  totalAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Vault shares total supply.
   * @deprecated GraphQL API retirement
   */
  totalSupply: Scalars['BigInt']['output'];
};


/** MetaMorpho vault state */
export type VaultStateAvgNetApyArgs = {
  lookback?: InputMaybe<VaultV1LookbackPeriod>;
};


/** MetaMorpho vault state */
export type VaultStateAvgNetApyExcludingRewardsArgs = {
  lookback?: InputMaybe<VaultV1LookbackPeriod>;
};


/** MetaMorpho vault state */
export type VaultStateCuratorMetadataArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};


/** MetaMorpho vault state */
export type VaultStateGuardianMetadataArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};


/** MetaMorpho vault state */
export type VaultStateOwnerMetadataArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};


/** MetaMorpho vault state */
export type VaultStatePendingConfigsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  functionName_in?: InputMaybe<Array<VaultTimelockedFunctionName>>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};

/** MetaMorpho vault state rewards */
export type VaultStateReward = AssetReference & {
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
  /**
   * Rewards APR.
   * @deprecated GraphQL API retirement
   */
  supplyApr?: Maybe<Scalars['Float']['output']>;
};

export type VaultTimelockedFunctionName =
  | 'RemoveMarket'
  | 'SetCap'
  | 'SetGuardian'
  | 'SetTimelock';

/** Vault V1 deposit data */
export type VaultV1DepositData = {
  /** @deprecated GraphQL API retirement */
  onBehalf: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  sender: Scalars['String']['output'];
};

/** Predefined lookback periods for V1 vault APY calculations. Using these periods ensures better query performance through timestamp normalization and caching. */
export type VaultV1LookbackPeriod =
  /** Since vault inception (all-time) */
  | 'INCEPTION'
  /** 90 days (~3 months) lookback period */
  | 'NINETY_DAYS'
  /** 1 day (24 hours) lookback period */
  | 'ONE_DAY'
  /** 1 hour lookback period */
  | 'ONE_HOUR'
  /** 1 year (365 days) lookback period */
  | 'ONE_YEAR'
  /** 7 days (1 week) lookback period */
  | 'SEVEN_DAYS'
  /** 6 hours lookback period (default) */
  | 'SIX_HOURS'
  /** 30 days (~1 month) lookback period */
  | 'THIRTY_DAYS';

/** Vault V1 transaction */
export type VaultV1Transaction = ChainReference & {
  /**
   * Underlying assets amount. For transfers this is an approximation derived from the hour bucket share price or the latest current-hour state, and may be null when no valuation state is available.
   * @deprecated GraphQL API retirement
   */
  assets?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated GraphQL API retirement */
  blockNumber: Scalars['BigInt']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  data: VaultV1TransactionData;
  /** @deprecated GraphQL API retirement */
  logIndex: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  shares: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  txHash: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  type: VaultV1TransactionType;
  /** @deprecated GraphQL API retirement */
  vault: Vault;
};

/** Cursor anchor for Vault V1 transactions. */
export type VaultV1TransactionCursor = {
  /**
   * Log index of the cursor anchor.
   * @deprecated GraphQL API retirement
   */
  logIndex: Scalars['Int']['output'];
  /**
   * Transaction hash of the cursor anchor.
   * @deprecated GraphQL API retirement
   */
  txHash: Scalars['HexString']['output'];
};

/** Cursor anchor for Vault V1 transactions. */
export type VaultV1TransactionCursorInput = {
  /** Log index of the cursor anchor. */
  logIndex: Scalars['Int']['input'];
  /** Transaction hash of the cursor anchor. */
  txHash: Scalars['HexString']['input'];
};

export type VaultV1TransactionData = VaultV1DepositData | VaultV1TransferData | VaultV1WithdrawData;

/** Filtering options for Vault V1 transactions. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type VaultV1TransactionFilters = {
  /** Filter by greater than or equal to given amount of market assets, in underlying token units */
  assets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of market assets, in underlying token units */
  assets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Cursor anchor for exact Vault V1 transaction pagination. */
  cursor?: InputMaybe<VaultV1TransactionCursorInput>;
  /** Filter by transaction hash */
  hash?: InputMaybe<Scalars['HexString']['input']>;
  /** Filter by greater than or equal to given amount of vault shares */
  shares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of vault shares */
  shares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given timestamp */
  timestamp_gte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by lower than or equal to given timestamp */
  timestamp_lte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by transaction type */
  type_in?: InputMaybe<Array<VaultV1TransactionType>>;
  /** Filter by user address. Case insensitive. */
  userAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by Morpho Vault V1 address */
  vaultAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type VaultV1TransactionOrderBy =
  | 'Shares'
  | 'Time';

export type VaultV1TransactionType =
  | 'Deposit'
  | 'Transfer'
  | 'Withdraw';

/** Page info for Vault V1 transactions cursor pagination. */
export type VaultV1TransactionsPageInfo = {
  /**
   * Number of items returned in this page (== items.length).
   * @deprecated GraphQL API retirement
   */
  count: Scalars['Int']['output'];
  /**
   * Cursor anchor of the last item in this page. Pass to `where.cursor` to fetch the next page when `hasNextPage` is true. Null only when this page is empty.
   * @deprecated GraphQL API retirement
   */
  endCursor?: Maybe<VaultV1TransactionCursor>;
  /**
   * Whether more items exist after this page.
   * @deprecated GraphQL API retirement
   */
  hasNextPage: Scalars['Boolean']['output'];
};

/** Vault V1 transfer data */
export type VaultV1TransferData = {
  /** @deprecated GraphQL API retirement */
  from: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  to: Scalars['String']['output'];
};

/** Vault V1 withdraw data */
export type VaultV1WithdrawData = {
  /** @deprecated GraphQL API retirement */
  onBehalf: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  receiver: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  sender: Scalars['String']['output'];
};

export type VaultV2 = AssetReference & ChainReference & {
  /** @deprecated GraphQL API retirement */
  adapters: PaginatedVaultV2Adapters;
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  allocators: Array<VaultV2Allocator>;
  /**
   * Current APY of the vault (before fees), derived from liquidity adapter rates.
   * @deprecated GraphQL API retirement
   */
  apy?: Maybe<Scalars['Float']['output']>;
  /**
   * The asset.
   * @deprecated GraphQL API retirement
   */
  asset: Asset;
  /**
   * Realized average net APY of the vault (after fees, with rewards), calculated from share price evolution over a predefined lookback period. Rewards are averaged from hourly historical APR snapshots over the same exact lookback period. Available periods: 1h, 6h (default), 1d, 7d, 30d, 90d, 1y, or 'inception' for all-time net APY.
   * @deprecated GraphQL API retirement
   */
  avgNetApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Realized average net APY of the vault after all fees (performance + management), excluding rewards. Derived from share price evolution over a predefined lookback period.
   * @deprecated GraphQL API retirement
   */
  avgNetApyExcludingRewards?: Maybe<Scalars['Float']['output']>;
  /** @deprecated GraphQL API retirement */
  caps: PaginatedVaultV2Caps;
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  creationBlockNumber: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  creationTimestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  curator: Account;
  /**
   * Curators operating on this vault
   * @deprecated GraphQL API retirement
   */
  curators: PaginatedCurators;
  /** @deprecated GraphQL API retirement */
  factory: VaultV2Factory;
  /**
   * The free force-deallocatable liquidity (sum of direct liquidity from non-liquidity adapters with zero penalty).
   * @deprecated GraphQL API retirement
   */
  forceDeallocatableLiquidity: Scalars['BigInt']['output'];
  /**
   * The USD value of free force-deallocatable liquidity.
   * @deprecated GraphQL API retirement
   */
  forceDeallocatableLiquidityUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Current gate addresses for vault V2 operations.
   * @deprecated GraphQL API retirement
   */
  gatesConfig?: Maybe<VaultV2GatesConfig>;
  /**
   * Historical state data of the vault
   * @deprecated GraphQL API retirement
   */
  historicalState: VaultV2History;
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /**
   * The assets deposited to the vault that are not generating interest.
   * @deprecated GraphQL API retirement
   */
  idleAssets: Scalars['BigInt']['output'];
  /**
   * The USD value of assets deposited to the vault that are not generating interest.
   * @deprecated GraphQL API retirement
   */
  idleAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The liquidity available from the liquidity adapter + idle assets.
   * @deprecated GraphQL API retirement
   */
  liquidity: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  liquidityAdapter?: Maybe<VaultV2Adapter>;
  /**
   * Decoded liquidity data associated with the vault's liquidity adapter.
   * @deprecated GraphQL API retirement
   */
  liquidityData?: Maybe<VaultV2LiquidityData>;
  /**
   * The USD value of liquidity available from the liquidity adapter + idle assets.
   * @deprecated GraphQL API retirement
   */
  liquidityUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * A VaultV2 is listed if the curator is listed and the vault passes our sanity checks.
   * @deprecated GraphQL API retirement
   */
  listed: Scalars['Boolean']['output'];
  /**
   * Curated listing history for this vault: the chronological sequence of `Added` and `Removed` transitions from morpho-blue-api-metadata. Empty if the vault was never listed.
   * @deprecated GraphQL API retirement
   */
  listingHistory: Array<VaultListingHistoryEvent>;
  /**
   * Annual management fee rate (unitless fraction, e.g., 0.025 for 2.5%)
   * @deprecated GraphQL API retirement
   */
  managementFee: Scalars['Float']['output'];
  /**
   * Management fee configuration with abdication and pending state.
   * @deprecated GraphQL API retirement
   */
  managementFeeConfig: VaultV2SelectorValueConfig;
  /** @deprecated GraphQL API retirement */
  managementFeeRecipient: Scalars['Address']['output'];
  /**
   * Current management fee recipient address.
   * @deprecated GraphQL API retirement
   */
  managementFeeRecipientConfig: VaultV2SelectorAddressConfig;
  /**
   * Max APY
   * @deprecated GraphQL API retirement
   */
  maxApy: Scalars['Float']['output'];
  /**
   * Max rate per second
   * @deprecated GraphQL API retirement
   */
  maxRate: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  metadata?: Maybe<VaultV2Metadata>;
  /** @deprecated GraphQL API retirement */
  name: Scalars['String']['output'];
  /**
   * Current net APY of the vault (after fees, including rewards), derived from liquidity adapter rates.
   * @deprecated GraphQL API retirement
   */
  netApy?: Maybe<Scalars['Float']['output']>;
  /**
   * Instantaneous net APY of the vault after all fees (performance + management), excluding rewards.
   * @deprecated GraphQL API retirement
   */
  netApyExcludingRewards?: Maybe<Scalars['Float']['output']>;
  /** @deprecated GraphQL API retirement */
  owner: Account;
  /** @deprecated GraphQL API retirement */
  pendingConfigs: PaginatedVaultV2PendingConfig;
  /** @deprecated GraphQL API retirement */
  performanceFee: Scalars['Float']['output'];
  /**
   * Performance fee configuration with abdication and pending state.
   * @deprecated GraphQL API retirement
   */
  performanceFeeConfig: VaultV2SelectorValueConfig;
  /** @deprecated GraphQL API retirement */
  performanceFeeRecipient: Scalars['Address']['output'];
  /**
   * Current performance fee recipient address.
   * @deprecated GraphQL API retirement
   */
  performanceFeeRecipientConfig: VaultV2SelectorAddressConfig;
  /** @deprecated GraphQL API retirement */
  positions: PaginatedVaultV2Positions;
  /**
   * Rewards aggregated from all underlying adapters + vault specific campaigns. Each underlying rewards are weighted by the adapter's asset allocation.
   * @deprecated GraphQL API retirement
   */
  rewards: Array<VaultStateReward>;
  /** @deprecated GraphQL API retirement */
  sentinels: Array<VaultV2Sentinel>;
  /**
   * Value of shares quoted in assets
   * @deprecated GraphQL API retirement
   */
  sharePrice: Scalars['Float']['output'];
  /** @deprecated GraphQL API retirement */
  symbol: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  timelocks: Array<VaultV2Timelock>;
  /**
   * Total assets deposited to the vault. At the moment, interest is not virtually accrued
   * @deprecated GraphQL API retirement
   */
  totalAssets?: Maybe<Scalars['BigInt']['output']>;
  /**
   * Total assets deposited to the vault. At the moment, interest is not virtually accrued
   * @deprecated GraphQL API retirement
   */
  totalAssetsUsd?: Maybe<Scalars['Float']['output']>;
  /** @deprecated GraphQL API retirement */
  totalSupply: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  warnings: Array<VaultV2Warning>;
};


export type VaultV2AdaptersArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};


export type VaultV2AvgNetApyArgs = {
  lookback?: InputMaybe<VaultV2LookbackPeriod>;
};


export type VaultV2AvgNetApyExcludingRewardsArgs = {
  lookback?: InputMaybe<VaultV2LookbackPeriod>;
};


export type VaultV2CapsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};


export type VaultV2CuratorsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};


export type VaultV2PendingConfigsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  functionName_in?: InputMaybe<Array<VaultV2TimelockedFunctionName>>;
  skip?: InputMaybe<Scalars['Int']['input']>;
};


export type VaultV2PositionsArgs = {
  first?: InputMaybe<Scalars['Int']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  where?: InputMaybe<VaultV2PositionFilters>;
};


export type VaultV2WarningsArgs = {
  where?: InputMaybe<VaultV2WarningsFilters>;
};

export type VaultV2AbdicatePendingData = {
  /**
   * Function name
   * @deprecated GraphQL API retirement
   */
  functionName: Scalars['String']['output'];
  /**
   * Function selector
   * @deprecated GraphQL API retirement
   */
  selector: Scalars['HexString']['output'];
};

export type VaultV2Adapter = {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /**
   * The assets managed by the adapter (includes virtually accrued interest).
   * @deprecated GraphQL API retirement
   */
  assets: Scalars['BigInt']['output'];
  /**
   * The USD value of assets managed by the adapter (includes virtually accrued interest).
   * @deprecated GraphQL API retirement
   */
  assetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /**
   * Block number at which the adapter was added to the vault. If the adapter was removed and re-added, this reflects the most recent addition.
   * @deprecated GraphQL API retirement
   */
  creationBlockNumber: Scalars['BigInt']['output'];
  /**
   * Timestamp at which the adapter was added to the vault. If the adapter was removed and re-added, this reflects the most recent addition.
   * @deprecated GraphQL API retirement
   */
  creationTimestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  factory: VaultV2AdapterFactory;
  /**
   * The current active force deallocate penalty for this adapter. Returns 0 if unset.
   * @deprecated GraphQL API retirement
   */
  forceDeallocatePenalty: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  id: Scalars['ID']['output'];
  /** @deprecated GraphQL API retirement */
  type: VaultV2AdapterType;
  /** @deprecated GraphQL API retirement */
  vault: VaultV2;
};

export type VaultV2AdapterFactory = {
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
};

export type VaultV2AdapterPendingData = ActiveAdapterData & {
  /**
   * The adapter. Null if the adapter is not recognized.
   * @deprecated GraphQL API retirement
   */
  adapter?: Maybe<VaultV2Adapter>;
  /** @deprecated GraphQL API retirement */
  adapterAddress: Scalars['Address']['output'];
};

export type VaultV2AdapterType =
  | 'MetaMorpho'
  | 'MorphoMarketV1'
  | 'MorphoVaultV2';

export type VaultV2AllocationEventOrderBy =
  | 'Assets'
  | 'Timestamp';

/** Allocate or Deallocate event emitted by a vault V2 adapter. */
export type VaultV2AllocationEventType =
  | 'Allocate'
  | 'Deallocate';

/** Vault V2 allocation event emitted when the vault allocates assets to (Allocate) or withdraws assets from (Deallocate) one of its adapters. */
export type VaultV2AllocationTransaction = ChainReference & {
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  vault: VaultV2;
};

/** Filters for a vault V2's allocation transactions. AND across filters, OR within a single filter. */
export type VaultV2AllocationTransactionFilters = {
  /** Filter by adapter address. Case insensitive. */
  adapter_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by assets amount greater than or equal to. */
  assets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by assets amount less than or equal to. */
  assets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by sender address. Case insensitive. */
  sender_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by timestamp greater than or equal to. */
  timestamp_gte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by timestamp less than or equal to. */
  timestamp_lte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by allocation event type (Allocate / Deallocate). */
  type_in?: InputMaybe<Array<VaultV2AllocationEventType>>;
};

/** Vault V2 allocator */
export type VaultV2Allocator = {
  /**
   * Allocator account.
   * @deprecated GraphQL API retirement
   */
  allocator: Account;
  /**
   * Allocator since block number
   * @deprecated GraphQL API retirement
   */
  blockNumber: Scalars['BigInt']['output'];
  /**
   * Allocator since timestamp
   * @deprecated GraphQL API retirement
   */
  timestamp: Scalars['BigInt']['output'];
};

export type VaultV2CapConfig = {
  /** @deprecated GraphQL API retirement */
  data?: Maybe<VaultV2CapData>;
  /** @deprecated GraphQL API retirement */
  id: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  idData: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  type: VaultV2CapType;
};

export type VaultV2CapData = AdapterCapData | CollateralCapData | MarketV1CapData;

export type VaultV2CapType =
  | 'Adapter'
  | 'Collateral'
  | 'MarketV1'
  | 'Unknown';

/** Vault V2 caps */
export type VaultV2Caps = {
  /** @deprecated GraphQL API retirement */
  absoluteCap: Scalars['BigInt']['output'];
  /**
   * Assets allocation of the Cap. Note that the allocation is not always up to date, because interest and losses are accounted only when (de)allocating in the corresponding adapters.
   * @deprecated GraphQL API retirement
   */
  allocation: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  data?: Maybe<VaultV2CapData>;
  /** @deprecated GraphQL API retirement */
  id: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  idData: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  relativeCap: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  type: VaultV2CapType;
};

/** Vault V2 deposit data */
export type VaultV2DepositData = {
  /** @deprecated GraphQL API retirement */
  assets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  onBehalf: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  sender: Scalars['String']['output'];
};

export type VaultV2Factory = ChainReference & {
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
};

/** Full gate configuration for vault V2 operations */
export type VaultV2GatesConfig = {
  /** @deprecated GraphQL API retirement */
  receiveAssetsGate: VaultV2SelectorAddressConfig;
  /** @deprecated GraphQL API retirement */
  receiveSharesGate: VaultV2SelectorAddressConfig;
  /** @deprecated GraphQL API retirement */
  sendAssetsGate: VaultV2SelectorAddressConfig;
  /** @deprecated GraphQL API retirement */
  sendSharesGate: VaultV2SelectorAddressConfig;
};

/** Vault V2 historical allocation data per cap */
export type VaultV2HistoricalCaps = {
  /**
   * Absolute cap limit for this cap, in vault asset units
   * @deprecated GraphQL API retirement
   */
  absoluteCap: Array<BigIntDataPoint>;
  /**
   * Allocated assets in this cap, in vault asset units
   * @deprecated GraphQL API retirement
   */
  allocation: Array<BigIntDataPoint>;
  /**
   * Allocated assets in USD for display purpose
   * @deprecated GraphQL API retirement
   */
  allocationUsd: Array<FloatDataPoint>;
  /**
   * The cap this allocation refers to
   * @deprecated GraphQL API retirement
   */
  cap?: Maybe<VaultV2Caps>;
  /**
   * Relative allocation (allocation / totalAssets)
   * @deprecated GraphQL API retirement
   */
  relativeAllocation: Array<FloatDataPoint>;
  /**
   * Relative cap limit for this cap, in vault asset units
   * @deprecated GraphQL API retirement
   */
  relativeCap: Array<BigIntDataPoint>;
};

/** Vault V2 history */
export type VaultV2History = {
  /**
   * Average APY computed from share price evolution over a lookback period (1-24 hours). Returns annualized compound rate.
   * @deprecated GraphQL API retirement
   */
  avgApy: Array<FloatDataPoint>;
  /**
   * Average Net APY computed from share price evolution over a lookback period (1-24 hours). Returns annualized compound rate. Includes rewards and deductedfees.
   * @deprecated GraphQL API retirement
   */
  avgNetApy: Array<FloatDataPoint>;
  /**
   * Historical allocation data grouped by caps. Returns allocation timeseries for requested caps within the requested timerange.
   * @deprecated GraphQL API retirement
   */
  caps: PaginatedVaultV2HistoricalCaps;
  /**
   * The assets deposited to the vault that are not generating interest.
   * @deprecated GraphQL API retirement
   */
  idleAssets: Array<BigIntDataPoint>;
  /**
   * Idle assets in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  idleAssetsUsd: Array<FloatDataPoint>;
  /**
   * Real assets in the vault (excluding virtual accrual).
   * @deprecated GraphQL API retirement
   */
  realAssets: Array<BigIntDataPoint>;
  /**
   * Real assets in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  realAssetsUsd: Array<FloatDataPoint>;
  /**
   * Value of shares quoted in assets
   * @deprecated GraphQL API retirement
   */
  sharePrice: Array<FloatDataPoint>;
  /**
   * Total value of vault holdings, in underlying token units.
   * @deprecated GraphQL API retirement
   */
  totalAssets: Array<BigIntDataPoint>;
  /**
   * Total value of vault holdings, in USD for display purpose.
   * @deprecated GraphQL API retirement
   */
  totalAssetsUsd: Array<FloatDataPoint>;
  /**
   * Vault shares total supply.
   * @deprecated GraphQL API retirement
   */
  totalSupply: Array<BigIntDataPoint>;
};


/** Vault V2 history */
export type VaultV2HistoryAvgApyArgs = {
  lookbackHours?: InputMaybe<Scalars['Int']['input']>;
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryAvgNetApyArgs = {
  lookbackHours?: InputMaybe<Scalars['Int']['input']>;
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryCapsArgs = {
  capType_in?: InputMaybe<Array<VaultV2CapType>>;
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryIdleAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryIdleAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryRealAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryRealAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistorySharePriceArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryTotalAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryTotalAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 history */
export type VaultV2HistoryTotalSupplyArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

export type VaultV2IncreaseCapPendingData = {
  /** @deprecated GraphQL API retirement */
  config: VaultV2CapConfig;
};

export type VaultV2LiquidityData = MarketV1LiquidityData | MetaMorphoLiquidityData;

export type VaultV2ListingMetadataHistoryChange = {
  /** @deprecated GraphQL API retirement */
  action: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['Float']['output'];
};

/** Predefined lookback periods for vault APY calculations. Using these periods ensures better query performance through timestamp normalization and caching. */
export type VaultV2LookbackPeriod =
  /** Since vault inception (all-time) */
  | 'INCEPTION'
  /** 90 days (~3 months) lookback period */
  | 'NINETY_DAYS'
  /** 1 day (24 hours) lookback period */
  | 'ONE_DAY'
  /** 1 hour lookback period */
  | 'ONE_HOUR'
  /** 1 year (365 days) lookback period */
  | 'ONE_YEAR'
  /** 7 days (1 week) lookback period */
  | 'SEVEN_DAYS'
  /** 6 hours lookback period (default) */
  | 'SIX_HOURS'
  /** 30 days (~1 month) lookback period */
  | 'THIRTY_DAYS';

export type VaultV2MarketAdapterReference = {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
};

/** Vault V2 metadata */
export type VaultV2Metadata = {
  /** @deprecated GraphQL API retirement */
  description?: Maybe<Scalars['String']['output']>;
  /** @deprecated GraphQL API retirement */
  image?: Maybe<Scalars['String']['output']>;
};

export type VaultV2OrderBy =
  | 'Address'
  | 'Apy'
  | 'IdleAssets'
  | 'IdleAssetsUsd'
  | 'Liquidity'
  | 'LiquidityUsd'
  | 'NetApy'
  | 'RealAssets'
  | 'RealAssetsUsd'
  | 'TotalAssets'
  | 'TotalAssetsUsd'
  | 'TotalSupply';

export type VaultV2PendingConfig = {
  /** @deprecated GraphQL API retirement */
  decodedData: VaultV2PendingConfigDecodedData;
  /** @deprecated GraphQL API retirement */
  functionName: VaultV2TimelockedFunctionName;
  /**
   * Transaction hash that submitted the pending action
   * @deprecated GraphQL API retirement
   */
  txHash: Scalars['HexString']['output'];
  /**
   * Timestamp at which the pending config can be applied
   * @deprecated GraphQL API retirement
   */
  validAt: Scalars['BigInt']['output'];
};

export type VaultV2PendingConfigDecodedData = VaultV2AbdicatePendingData | VaultV2AdapterPendingData | VaultV2IncreaseCapPendingData | VaultV2SetAdapterRegistryPendingData | VaultV2SetForceDeallocatePenaltyPendingData | VaultV2SetIsAllocatorPendingData | VaultV2SetManagementFeePendingData | VaultV2SetManagementFeeRecipientPendingData | VaultV2SetPerformanceFeePendingData | VaultV2SetPerformanceFeeRecipientPendingData | VaultV2SetReceiveAssetsGatePendingData | VaultV2SetReceiveSharesGatePendingData | VaultV2SetSendAssetsGatePendingData | VaultV2SetSendSharesGatePendingData | VaultV2TimelockPendingData;

export type VaultV2Position = ChainReference & {
  /**
   * Value of vault shares held, in underlying token units.
   * @deprecated GraphQL API retirement
   */
  assets: Scalars['BigInt']['output'];
  /**
   * Value of vault shares held, in USD.
   * @deprecated GraphQL API retirement
   */
  assetsUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /**
   * Timeseries history for each of this position's stats.
   * @deprecated GraphQL API retirement
   */
  history: VaultV2PositionHistory;
  /**
   * Profit & Loss of the position (due to interest and bad debt) since its inception, in loan assets.
   * @deprecated GraphQL API retirement
   */
  pnl?: Maybe<Scalars['BigInt']['output']>;
  /**
   * Profit & Loss of the position since its inception, quoted in USD using the asset's latest price.
   * @deprecated GraphQL API retirement
   */
  pnlUsd?: Maybe<Scalars['Float']['output']>;
  /**
   * Time-Weighted Average Return of the position since its inception (non-annualized).
   * @deprecated GraphQL API retirement
   */
  roe?: Maybe<Scalars['Float']['output']>;
  /**
   * Amount of vault shares
   * @deprecated GraphQL API retirement
   */
  shares: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  user: User;
  /** @deprecated GraphQL API retirement */
  vault: VaultV2;
};

/** Filtering options for Vault V2 positions. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type VaultV2PositionFilters = {
  /** Filter by greater than or equal to given amount of vault shares. */
  shares_gte?: InputMaybe<Scalars['BigInt']['input']>;
};

/** Vault V2 position history */
export type VaultV2PositionHistory = {
  /**
   * Assets history, in underlying token.
   * @deprecated GraphQL API retirement
   */
  assets?: Maybe<Array<BigIntDataPoint>>;
  /**
   * Assets history, in USD.
   * @deprecated GraphQL API retirement
   */
  assetsUsd?: Maybe<Array<FloatDataPoint>>;
  /**
   * Vault shares history.
   * @deprecated GraphQL API retirement
   */
  shares?: Maybe<Array<BigIntDataPoint>>;
};


/** Vault V2 position history */
export type VaultV2PositionHistoryAssetsArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 position history */
export type VaultV2PositionHistoryAssetsUsdArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};


/** Vault V2 position history */
export type VaultV2PositionHistorySharesArgs = {
  options?: InputMaybe<TimeseriesOptions>;
};

/** Current address for an address-based vault selector */
export type VaultV2SelectorAddressConfig = {
  /** @deprecated GraphQL API retirement */
  address?: Maybe<Scalars['Address']['output']>;
};

/** Configuration for a value-based vault selector, including abdication and pending state */
export type VaultV2SelectorValueConfig = {
  /** @deprecated GraphQL API retirement */
  abdicated: Scalars['Boolean']['output'];
  /** @deprecated GraphQL API retirement */
  pendingAbdicationExecutableAt?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated GraphQL API retirement */
  pendingExecutableAt?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated GraphQL API retirement */
  pendingValue?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated GraphQL API retirement */
  value?: Maybe<Scalars['BigInt']['output']>;
};

/** Vault V2 sentinel */
export type VaultV2Sentinel = {
  /**
   * Sentinel since block number
   * @deprecated GraphQL API retirement
   */
  blockNumber: Scalars['BigInt']['output'];
  /**
   * Sentinel account.
   * @deprecated GraphQL API retirement
   */
  sentinel: Account;
  /**
   * Sentinel since timestamp
   * @deprecated GraphQL API retirement
   */
  timestamp: Scalars['BigInt']['output'];
};

export type VaultV2SetAdapterRegistryPendingData = {
  /**
   * Pending adapter registry
   * @deprecated GraphQL API retirement
   */
  adapterRegistry: Scalars['Address']['output'];
};

export type VaultV2SetForceDeallocatePenaltyPendingData = ActiveAdapterData & {
  /**
   * The adapter. Null if the adapter is not recognized.
   * @deprecated GraphQL API retirement
   */
  adapter?: Maybe<VaultV2Adapter>;
  /** @deprecated GraphQL API retirement */
  adapterAddress: Scalars['Address']['output'];
};

export type VaultV2SetIsAllocatorPendingData = {
  /**
   * Allocator account.
   * @deprecated GraphQL API retirement
   */
  account: Account;
};

export type VaultV2SetManagementFeePendingData = {
  /**
   * Pending management fee
   * @deprecated GraphQL API retirement
   */
  managementFee: Scalars['BigInt']['output'];
};

export type VaultV2SetManagementFeeRecipientPendingData = {
  /**
   * Management fee recipient
   * @deprecated GraphQL API retirement
   */
  managementFeeRecipient: Scalars['Address']['output'];
};

export type VaultV2SetPerformanceFeePendingData = {
  /**
   * Pending performance fee
   * @deprecated GraphQL API retirement
   */
  performanceFee: Scalars['BigInt']['output'];
};

export type VaultV2SetPerformanceFeeRecipientPendingData = {
  /**
   * Pending performance fee recipient
   * @deprecated GraphQL API retirement
   */
  performanceFeeRecipient: Scalars['Address']['output'];
};

export type VaultV2SetReceiveAssetsGatePendingData = {
  /**
   * Pending receive assets gate
   * @deprecated GraphQL API retirement
   */
  receiveAssetsGate: Scalars['Address']['output'];
};

export type VaultV2SetReceiveSharesGatePendingData = {
  /**
   * Pending receive shares gate
   * @deprecated GraphQL API retirement
   */
  receiveSharesGate: Scalars['Address']['output'];
};

export type VaultV2SetSendAssetsGatePendingData = {
  /**
   * Pending send assets gate
   * @deprecated GraphQL API retirement
   */
  sendAssetsGate: Scalars['Address']['output'];
};

export type VaultV2SetSendSharesGatePendingData = {
  /**
   * Pending send shares gate
   * @deprecated GraphQL API retirement
   */
  sendSharesGate: Scalars['Address']['output'];
};

/** Vault V2 allocator */
export type VaultV2Timelock = {
  /**
   * The timestamp the function was abdicated at, null if not abdicated
   * @deprecated GraphQL API retirement
   */
  abdicatedAt?: Maybe<Scalars['BigInt']['output']>;
  /**
   * Last updated at block number
   * @deprecated GraphQL API retirement
   */
  blockNumber: Scalars['BigInt']['output'];
  /**
   * Duration of the timelock
   * @deprecated GraphQL API retirement
   */
  duration: Scalars['BigInt']['output'];
  /**
   * Targeted function
   * @deprecated GraphQL API retirement
   */
  functionName: Scalars['String']['output'];
  /**
   * Targeted selector
   * @deprecated GraphQL API retirement
   */
  selector: Scalars['HexString']['output'];
  /**
   * Last updated at timestamp
   * @deprecated GraphQL API retirement
   */
  timestamp: Scalars['BigInt']['output'];
};

export type VaultV2TimelockPendingData = {
  /**
   * Function name
   * @deprecated GraphQL API retirement
   */
  functionName: Scalars['String']['output'];
  /**
   * Function selector
   * @deprecated GraphQL API retirement
   */
  selector: Scalars['HexString']['output'];
  /**
   * Pending timelock duration
   * @deprecated GraphQL API retirement
   */
  timelock: Scalars['BigInt']['output'];
};

export type VaultV2TimelockedFunctionName =
  | 'Abdicate'
  | 'AddAdapter'
  | 'DecreaseTimelock'
  | 'IncreaseAbsoluteCap'
  | 'IncreaseRelativeCap'
  | 'IncreaseTimelock'
  | 'RemoveAdapter'
  | 'SetAdapterRegistry'
  | 'SetForceDeallocatePenalty'
  | 'SetIsAllocator'
  | 'SetManagementFee'
  | 'SetManagementFeeRecipient'
  | 'SetPerformanceFee'
  | 'SetPerformanceFeeRecipient'
  | 'SetReceiveAssetsGate'
  | 'SetReceiveSharesGate'
  | 'SetSendAssetsGate'
  | 'SetSendSharesGate';

/** Vault V2 transaction */
export type VaultV2Transaction = ChainReference & {
  /**
   * Underlying assets amount. For transfers this is an approximation derived from the hour bucket share price or the latest current-hour state, and may be null when no valuation state is available.
   * @deprecated GraphQL API retirement
   */
  assets?: Maybe<Scalars['BigInt']['output']>;
  /** @deprecated GraphQL API retirement */
  blockNumber: Scalars['BigInt']['output'];
  /**
   * The chain on which the entity is deployed.
   * @deprecated GraphQL API retirement
   */
  chain: Chain;
  /** @deprecated GraphQL API retirement */
  data: VaultV2TransactionData;
  /** @deprecated GraphQL API retirement */
  logIndex: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  shares: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  timestamp: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  txHash: Scalars['HexString']['output'];
  /** @deprecated GraphQL API retirement */
  txIndex: Scalars['Int']['output'];
  /** @deprecated GraphQL API retirement */
  type: VaultV2TransactionType;
  /** @deprecated GraphQL API retirement */
  vault: VaultV2;
};

/** Cursor anchor for Vault V2 transactions. */
export type VaultV2TransactionCursorInput = {
  /** Log index of the cursor anchor. */
  logIndex: Scalars['Int']['input'];
  /** Transaction hash of the cursor anchor. */
  txHash: Scalars['HexString']['input'];
};

export type VaultV2TransactionData = VaultV2DepositData | VaultV2TransferData | VaultV2WithdrawData;

/** Filtering options for transactions. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type VaultV2TransactionFilters = {
  /** Filter by greater than or equal to given amount of market assets, in underlying token units */
  assets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of market assets, in underlying token units */
  assets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Cursor anchor for exact Vault V2 transaction pagination. */
  cursor?: InputMaybe<VaultV2TransactionCursorInput>;
  /** Filter by transaction hash */
  hash?: InputMaybe<Scalars['String']['input']>;
  /** Filter by greater than or equal to given amount of MetaMorpho vault shares */
  shares_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of MetaMorpho vault shares */
  shares_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given timestamp */
  timestamp_gte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by lower than or equal to given timestamp */
  timestamp_lte?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by transaction type */
  type_in?: InputMaybe<Array<VaultV2TransactionType>>;
  /** Filter by user address. Case insensitive. */
  userAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by MetaMorpho vault address */
  vaultAddress_in?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type VaultV2TransactionOrderBy =
  | 'Shares'
  | 'Time';

export type VaultV2TransactionType =
  | 'Deposit'
  | 'Transfer'
  | 'Withdraw';

/** Vault V2 transfer data */
export type VaultV2TransferData = {
  /** @deprecated GraphQL API retirement */
  from: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  to: Scalars['String']['output'];
};

/** Type of VaultV2 */
export type VaultV2Type =
  | 'FeeWrapper'
  | 'MorphoVault';

export type VaultV2VaultAdapterReference = {
  /** @deprecated GraphQL API retirement */
  address: Scalars['Address']['output'];
  /** @deprecated GraphQL API retirement */
  targetAddress: Scalars['Address']['output'];
};

export type VaultV2Warning = {
  /** @deprecated GraphQL API retirement */
  level: VaultV2WarningLevel;
  /** @deprecated GraphQL API retirement */
  metadata?: Maybe<VaultV2WarningMetadata>;
  /** @deprecated GraphQL API retirement */
  type: Scalars['String']['output'];
};

/** Warning level for Vault V2 warnings. GREEN indicates passing checks, YELLOW indicates caution, RED indicates danger. */
export type VaultV2WarningLevel =
  | 'GREEN'
  | 'RED'
  | 'YELLOW';

export type VaultV2WarningMetadata = BadDebtUnrealizedVaultV2WarningMetadata | CustomMetadata | LowLiquidityVaultV2WarningMetadata | MultipleMarketV1AdaptersVaultV2WarningMetadata | MultipleVaultAdaptersVaultV2WarningMetadata | NotWhitelistedVaultV2WarningMetadata | OraclePriceDerivationVaultV2WarningMetadata | OracleUnusableVaultV2WarningMetadata | TimelockVaultV2WarningMetadata | UnrecognizedAssetVaultWarningMetadata;

/** Filtering options for vault V2 warnings. AND operator is used for multiple filters, while OR operator is used for multiple values in the same filter. */
export type VaultV2WarningsFilters = {
  /** Filter by warning level */
  level_in?: InputMaybe<Array<VaultV2WarningLevel>>;
  /** Filter by warning type */
  type_in?: InputMaybe<Array<Scalars['String']['input']>>;
};

/** Vault V2 withdraw data */
export type VaultV2WithdrawData = {
  /** @deprecated GraphQL API retirement */
  assets: Scalars['BigInt']['output'];
  /** @deprecated GraphQL API retirement */
  onBehalf: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  receiver: Scalars['String']['output'];
  /** @deprecated GraphQL API retirement */
  sender: Scalars['String']['output'];
};

export type VaultV2sFilters = {
  /** Filter by vault v2 address */
  address_in?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by greater than or equal to given APY. */
  apy_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given APY. */
  apy_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by underlying asset address */
  assetAddress_in?: InputMaybe<Array<Scalars['Address']['input']>>;
  /** Filter by chain id */
  chainId_in?: InputMaybe<Array<Scalars['Int']['input']>>;
  /** Filter by creation timestamp >= value (seconds) */
  creationTimestamp_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by creation timestamp <= value (seconds) */
  creationTimestamp_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by curator address */
  curatorAddress_in?: InputMaybe<Array<Scalars['Address']['input']>>;
  /** Filter by greater than or equal to given amount of idle assets, in USD. */
  idleAssetsUsd_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given amount of idle assets, in USD. */
  idleAssetsUsd_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given amount of idle assets, in underlying token units. */
  idleAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of idle assets, in underlying token units. */
  idleAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given amount of liquidity, in USD. */
  liquidityUsd_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given amount of liquidity, in USD. */
  liquidityUsd_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given amount of liquidity, in underlying token units. */
  liquidity_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of liquidity, in underlying token units. */
  liquidity_lte?: InputMaybe<Scalars['BigInt']['input']>;
  listed?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by management fee abdication */
  managementFeeAbdicated?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by management fee >= value (rate per second, WAD-scaled) */
  managementFee_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by management fee <= value (rate per second, WAD-scaled) */
  managementFee_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by max rate >= value (rate per second) */
  maxRate_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by max rate <= value (rate per second) */
  maxRate_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given net APY. */
  netApy_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given net APY. */
  netApy_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by vault owner address */
  ownerAddress_in?: InputMaybe<Array<Scalars['Address']['input']>>;
  /** Filter by performance fee abdication */
  performanceFeeAbdicated?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by performance fee >= value (WAD-scaled) */
  performanceFee_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by performance fee <= value (WAD-scaled) */
  performanceFee_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given amount of real assets, in USD. */
  realAssetsUsd_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given amount of real assets, in USD. */
  realAssetsUsd_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given amount of real assets, in underlying token units. */
  realAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of real assets, in underlying token units. */
  realAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given amount of total assets, in USD. */
  totalAssetsUsd_gte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by lower than or equal to given amount of total assets, in USD. */
  totalAssetsUsd_lte?: InputMaybe<Scalars['Float']['input']>;
  /** Filter by greater than or equal to given amount of total assets, in underlying token units. */
  totalAssets_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of total assets, in underlying token units. */
  totalAssets_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by greater than or equal to given amount of total supply. */
  totalSupply_gte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by lower than or equal to given amount of total supply. */
  totalSupply_lte?: InputMaybe<Scalars['BigInt']['input']>;
  /** Filter by vault type */
  type_in?: InputMaybe<Array<VaultV2Type>>;
};

export type VaultWarning = {
  /** @deprecated GraphQL API retirement */
  level: WarningLevel;
  /** @deprecated GraphQL API retirement */
  metadata?: Maybe<VaultWarningMetadata>;
  /** @deprecated GraphQL API retirement */
  type: Scalars['String']['output'];
};

export type VaultWarningMetadata = CustomMetadata | InvalidNameVaultWarningMetadata | InvalidSymbolVaultWarningMetadata | LowLiquidityVaultWarningMetadata | NotWhitelistedVaultWarningMetadata | OraclePriceDerivationVaultWarningMetadata | OracleUnusableVaultWarningMetadata | ShortTimelockVaultWarningMetadata | UnrecognizedDepositAssetVaultWarningMetadata;

export type WarningLevel =
  | 'RED'
  | 'YELLOW';
