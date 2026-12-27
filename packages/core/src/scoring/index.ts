// Notation pure : (Snapshot, Incident[], Suspension[], Config) -> ScoreOutput. Ni réseau, ni horloge.
//  - marché : trois vérifications, combinées en high, middle, low ou ungraded (market.ts) ;
//  - vault : axes collatéral, curateur et oracle, moyenne pondérée, lettre (vault.ts, curator.ts, quality.ts) ;
//  - rendement et liquidité n'ont aucun effet.
import type { Config } from '../config.js';
import type { Incident, Key, MarketRating, ScoreOutput, Snapshot, Suspension } from '../types.js';
import { makeCtx } from './context.js';
import { curatorFacts } from './curator.js';
import { rateMarket } from './market.js';
import { rateVault } from './vault.js';

export function scoreSnapshot(snap: Snapshot, incidents: Incident[], suspensions: Suspension[], cfg: Config): ScoreOutput {
  const ctx = makeCtx(snap, incidents, suspensions, cfg);
  const markets: Record<Key, MarketRating> = {};
  for (const m of Object.values(snap.markets)) if (m.collateral !== null) markets[m.key] = rateMarket(ctx, m);
  const curatorIds = [...new Set([...snap.curators.map((c) => c.id), ...snap.vaults.map((v) => v.curatorId)])].sort();
  return {
    generatedAt: snap.generatedAt, configVersion: cfg.version, markets,
    vaults: snap.vaults.map((v) => rateVault(ctx, v, markets)),
    curators: curatorIds.map((id) => curatorFacts(ctx, id)),
  };
}
