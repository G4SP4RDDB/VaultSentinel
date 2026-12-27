// Pharos (https://pharos.watch, MIT licence; data credited to Pharos).
// - Grades live from api.pharos.watch/api/safety-grades.
// - Daily datasets: scores-latest (DEWS, peg), top-stablecoins (price, peg currency), depeg-history.
// - Contracts per chain from the MIT repo: ONE tarball download (cached), from which we extract
//   shared/data/stablecoins/coins/*.json and the chain registry shared/types/chain-identity.ts,
//   used to check that Pharos chain names map to the EVM chain ids we track.
// - Report cards (score breakdown) from api.pharos.watch/api/report-cards/v9: only with an API key,
//   one ~10 MB call, reduced on arrival to a compact PharosBreakdown per asset of the snapshot.
// Matching is by (chainId, address) only, never by symbol.

import { gunzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { DepegEvent, PharosBreakdown, PharosInfo } from '../types.js';
import { HttpClient } from './http.js';
import { PHAROS_API, PHAROS_API_HOST, PHAROS_COINS_DIR_IN_REPO, PHAROS_REPO_TARBALL, PHAROS_SITE, TTL } from './config.js';
import { IssueLog, parseOne, parseRows } from './validate.js';

const GradeRow = z.object({
  id: z.string(),
  score: z.number().nullable(),
  grade: z.string().nullable(),
  ratingStatus: z.string().nullable(),
  listingClass: z.string().nullable().optional(),
});
const GradesResp = z.object({ asOfSec: z.number(), grades: z.array(z.unknown()) });
const ScoreRow = z.object({
  stablecoinId: z.string(),
  symbol: z.string().nullable(),
  safetyScore: z.number().nullable(),
  safetyGrade: z.string().nullable(),
  ratingStatus: z.string().nullable(),
  dewsScore: z.number().nullable(),
  dewsBand: z.string().nullable(),
  listingClass: z.string().nullable().optional(),
});
const TopRow = z.object({
  id: z.string(),
  symbol: z.string().nullable(),
  pegType: z.string().nullable(),
  price: z.number().nullable(),
  listingClass: z.string().nullable().optional(),
});
const DepegRow = z.object({
  id: z.string(),
  stablecoinId: z.string(),
  direction: z.string(),
  peakDeviationBps: z.number(),
  startedAtISO: z.string(),
  endedAtISO: z.string().nullable(),
});
const Dataset = z.object({ _meta: z.object({ asOfISO: z.string() }).passthrough(), rows: z.array(z.unknown()) });
export const CoinFile = z.object({
  id: z.string(),
  symbol: z.string(),
  contracts: z.array(z.object({ chain: z.string(), address: z.string() }).passthrough()).optional(),
});

// ---------- report cards (score breakdown) ----------
const Num = z.number().finite();
const Cap = z.looseObject({ binding: z.boolean(), kind: z.string(), limit: Num, reason: z.string() });
export const ReportCard = z.looseObject({
  id: z.string(),
  grade: z.string().nullable(),
  score: Num.nullable(),
  ratingStatus: z.string(),
  breakdowns: z.record(z.string(), z.looseObject({ aggregationWeight: Num, publishedScore: Num.nullable() })).nullable().optional(),
  caps: z.array(Cap).nullable().optional(),
  bindingCap: Cap.nullable().optional(),
  nrReasons: z.array(z.looseObject({ message: z.string() })).nullable().optional(),
  weakestPillar: z.looseObject({ pillar: z.string(), score: Num }).nullable().optional(),
  scoreTrace: z
    .looseObject({
      aggregation: z
        .looseObject({
          method: z.string(),
          headroom: Num,
          includedPillars: z.array(z.string()),
          effectiveScoringWeights: z.record(z.string(), Num),
          pricedUnknownPillars: z.array(z.looseObject({ pillar: z.string(), score: Num, cause: z.string().optional() })),
          weakestPillar: z.string(),
          weakestScore: Num,
          score: Num,
        })
        .nullable(),
      // All null on a card that is not rated.
      stages: z.looseObject({
        weightedPillarMean: Num.nullable(),
        aggregatedQualityScore: Num.nullable(),
        pegMultiplier: Num.nullable(),
        baseAssetScore: Num.nullable(),
        deploymentAdjustmentPoints: Num.nullable(),
        deploymentAdjustedScore: Num.nullable(),
        preCapScore: Num.nullable(),
        publishedScore: Num.nullable(),
      }),
      scoreAdjustments: z.array(z.looseObject({ label: z.string().optional(), kind: z.string(), appliedPoints: Num })).nullable().optional(),
    })
    .nullable()
    .optional(),
});
const ReportCardsResp = z.looseObject({
  asOfSec: Num,
  methodology: z.looseObject({ version: z.string() }).optional(),
  cards: z.array(z.unknown()),
});
export type ReportCardT = z.infer<typeof ReportCard>;

const TOL = 0.011;
const close = (a: number, b: number) => Math.abs(a - b) <= TOL;

/**
 * Reduces one report card to a PharosBreakdown and checks that the arithmetic lands on the
 * published score. Returns the reason instead when the card is not rated or does not reconcile.
 */
export function reduceReportCard(card: ReportCardT, asOf: string, methodology: string): { breakdown: PharosBreakdown | null; problem: string | null } {
  const t = card.scoreTrace;
  const a = t?.aggregation;
  if (card.ratingStatus !== 'rated' || card.score === null) return { breakdown: null, problem: null };
  if (!t || !a || !card.breakdowns) return { breakdown: null, problem: 'no score trace' };
  const s0 = t.stages;
  if (Object.values(s0).some((v) => v === null)) return { breakdown: null, problem: 'incomplete score trace' };
  const st = s0 as { [K in keyof typeof s0]: number };
  const problems: string[] = [];
  const pillars = a.includedPillars.map((p) => ({ pillar: p, weight: a.effectiveScoringWeights[p] ?? NaN, score: card.breakdowns?.[p]?.publishedScore ?? NaN }));
  const unknown = a.pricedUnknownPillars.map((u) => ({
    pillar: u.pillar,
    weight: a.effectiveScoringWeights[u.pillar] ?? NaN,
    score: u.score,
    reason: 'not enough evidence: priced at a fixed score',
  }));
  const wm = [...pillars, ...unknown].reduce((x, p) => x + p.weight * p.score, 0);
  if (!(Number.isFinite(wm) && close(wm, st.weightedPillarMean))) problems.push(`weighted mean ${wm.toFixed(4)} vs ${st.weightedPillarMean}`);
  if (!close(a.score, st.aggregatedQualityScore)) problems.push('headroom score differs between aggregation and stages');
  if (st.aggregatedQualityScore > st.weightedPillarMean + TOL) problems.push('headroom step raises the score');
  if (!close(st.aggregatedQualityScore * st.pegMultiplier, st.baseAssetScore)) problems.push(`peg step ${st.aggregatedQualityScore}×${st.pegMultiplier} vs ${st.baseAssetScore}`);
  if (!close(st.baseAssetScore - st.deploymentAdjustmentPoints, st.deploymentAdjustedScore)) problems.push('deployment step');
  const adjustments = (t.scoreAdjustments ?? []).map((x) => ({ label: x.label ?? x.kind, points: x.appliedPoints }));
  const adjSum = adjustments.reduce((x, y) => x + y.points, 0);
  if (!close(st.deploymentAdjustedScore + adjSum, st.preCapScore)) problems.push(`adjustments ${st.deploymentAdjustedScore}+${adjSum} vs ${st.preCapScore}`);
  const caps = (card.caps ?? []).map((c) => ({ kind: c.kind, limit: c.limit, reason: c.reason, binding: c.binding }));
  const expected = Math.round(Math.min(st.preCapScore, ...caps.map((c) => c.limit)));
  if (expected !== st.publishedScore) problems.push(`final round(min(${st.preCapScore}, caps)) = ${expected} vs published ${st.publishedScore}`);
  if (st.publishedScore !== card.score) problems.push(`published ${st.publishedScore} vs card score ${card.score}`);
  if (problems.length) return { breakdown: null, problem: problems.join('; ') };
  const bc = card.bindingCap ?? null;
  return {
    breakdown: {
      asOf,
      methodology,
      pillars,
      pillarsPricedUnknown: unknown,
      weightedMean: st.weightedPillarMean,
      headroom: { weakestPillar: a.weakestPillar, weakestScore: a.weakestScore, points: a.headroom, method: a.method },
      qualityScore: st.aggregatedQualityScore,
      pegMultiplier: st.pegMultiplier,
      baseScore: st.baseAssetScore,
      deploymentPoints: st.deploymentAdjustmentPoints,
      deploymentAdjustedScore: st.deploymentAdjustedScore,
      adjustments,
      preCapScore: st.preCapScore,
      caps,
      bindingCap: bc ? { kind: bc.kind, limit: bc.limit, reason: bc.reason } : null,
      finalScore: st.publishedScore,
      weakestPillar: card.weakestPillar ? { pillar: card.weakestPillar.pillar, score: card.weakestPillar.score } : null,
    },
    problem: null,
  };
}

export interface PharosContracts {
  /** "chainId:address" -> pharos id */
  byKey: Record<string, string>;
  /** Pharos chain key -> EVM chain id, read from the repo's chain registry. */
  chainIds: Record<string, number>;
  coins: number;
  repoFetchedAt: number;
}

export interface PharosData {
  status: 'ok' | 'partial' | 'unavailable';
  asOf: string;
  note: string | null;
  /** "chainId:address" -> PharosInfo */
  byKey: Map<string, PharosInfo>;
  /** Pharos chain naming check results, e.g. "ethereum=1 base=8453". */
  chainCheck: string;
}

// ---------- minimal tar reader (ustar + pax path headers) ----------
export function* readTar(buf: Buffer): Generator<{ name: string; data: Buffer }> {
  let off = 0;
  let paxPath: string | null = null;
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const str = (a: number, l: number) => h.subarray(a, a + l).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(str(124, 12).trim() || '0', 8);
    const type = String.fromCharCode(h[156] ?? 48);
    const prefix = str(345, 155);
    let name = prefix ? `${prefix}/${str(0, 100)}` : str(0, 100);
    const dataStart = off + 512;
    const data = buf.subarray(dataStart, dataStart + size);
    off = dataStart + Math.ceil(size / 512) * 512;
    if (type === 'x') {
      const m = /\d+ path=([^\n]*)\n/.exec(data.toString('utf8'));
      paxPath = m?.[1] ?? null;
      continue;
    }
    if (type === 'g') continue;
    if (paxPath) {
      name = paxPath;
      paxPath = null;
    }
    if (type === '0' || type === '\0') yield { name, data };
  }
}

/** Chain registry: `  key: { ... evmChainId: N ...` lines of shared/types/chain-identity.ts. */
export function parseChainRegistry(src: string): Record<string, number> {
  const out: Record<string, number> = {};
  const re = /^\s*"?([a-z0-9-]+)"?\s*:\s*\{[^\n]*?evmChainId:\s*(\d+)/gm;
  for (let m = re.exec(src); m; m = re.exec(src)) out[m[1]!] = Number(m[2]);
  return out;
}

export function buildContractIndex(
  coins: z.infer<typeof CoinFile>[],
  chainIds: Record<string, number>,
  trackedChains: readonly number[],
  log: IssueLog,
): Record<string, string> {
  const byKey: Record<string, string> = {};
  for (const c of coins) {
    for (const ct of c.contracts ?? []) {
      const cid = chainIds[ct.chain];
      if (cid === undefined || !trackedChains.includes(cid)) continue;
      if (!/^0x[0-9a-fA-F]{40}$/.test(ct.address)) {
        log.add(`coin ${c.id}: non-EVM address on ${ct.chain}`);
        continue;
      }
      const k = `${cid}:${ct.address.toLowerCase()}`;
      if (byKey[k] && byKey[k] !== c.id) log.add(`address ${k} claimed by ${byKey[k]} and ${c.id}; keeping the first`);
      else byKey[k] = c.id;
    }
  }
  return byKey;
}

export class Pharos {
  readonly log = new IssueLog('pharos');
  /** Pharos ids whose breakdown was dropped, with the reason (other publication, arithmetic mismatch). */
  breakdownProblems: string[] = [];
  constructor(private http: HttpClient, private cacheDir: string) {}

  /** Contracts index from the repo tarball; extracted result cached as JSON (the tarball itself is not kept). */
  async contracts(trackedChains: readonly number[]): Promise<PharosContracts> {
    const cacheFile = path.join(this.cacheDir, 'pharos-contracts.json');
    try {
      const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as PharosContracts;
      if (this.http.offline || Date.now() - c.repoFetchedAt < TTL.pharosRepo) return c;
    } catch {
      /* miss */
    }
    const tgz = await this.http.buffer(PHAROS_REPO_TARBALL, TTL.pharosRepo, { store: false });
    const tar = gunzipSync(tgz.data);
    const coins: z.infer<typeof CoinFile>[] = [];
    let registry = '';
    for (const e of readTar(tar)) {
      const rel = e.name.replace(/^[^/]+\//, ''); // strip "pharos-watch-main/"
      if (rel === 'shared/types/chain-identity.ts') registry = e.data.toString('utf8');
      else if (rel.startsWith(PHAROS_COINS_DIR_IN_REPO) && rel.endsWith('.json')) {
        try {
          const r = parseOne(CoinFile, JSON.parse(e.data.toString('utf8')), this.log, rel);
          if (r) coins.push(r);
        } catch {
          this.log.add(`unparsable ${rel}`);
        }
      }
    }
    if (coins.length === 0) throw new Error('no coin files found in the Pharos tarball');
    const chainIds = parseChainRegistry(registry);
    if (Object.keys(chainIds).length === 0) throw new Error('chain registry not found in the Pharos tarball');
    const out: PharosContracts = {
      byKey: buildContractIndex(coins, chainIds, trackedChains, this.log),
      chainIds,
      coins: coins.length,
      repoFetchedAt: Date.now(),
    };
    fs.mkdirSync(this.cacheDir, { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(out));
    return out;
  }

  private async dataset(name: string) {
    const url = `${PHAROS_SITE}/datasets/${name}/latest.json`;
    const r = await this.http.json(url, { ttlMs: TTL.pharos, kind: 'pharos' });
    return parseOne(Dataset, r.data, this.log, url);
  }

  async load(trackedChains: readonly number[], now: Date): Promise<PharosData> {
    const byKey = new Map<string, PharosInfo>();
    let contracts: PharosContracts;
    try {
      contracts = await this.contracts(trackedChains);
    } catch (e) {
      this.log.add(`contracts: ${(e as Error).message}`);
      return { status: 'unavailable', asOf: now.toISOString(), note: this.log.summary(), byKey, chainCheck: 'not checked' };
    }
    const chainCheck = trackedChains
      .map((cid) => `${Object.entries(contracts.chainIds).find(([, v]) => v === cid)?.[0] ?? '?'}=${cid}`)
      .join(' ');
    for (const cid of trackedChains) {
      if (!Object.values(contracts.chainIds).includes(cid)) this.log.add(`chain ${cid} absent from the Pharos chain registry`);
    }

    let partial = false;
    const grades = new Map<string, z.infer<typeof GradeRow>>();
    let gradesAsOf: string | null = null;
    try {
      const r = await this.http.json(`${PHAROS_API}/api/safety-grades`, { ttlMs: TTL.pharos, kind: 'pharos' });
      const g = parseOne(GradesResp, r.data, this.log, 'safety-grades');
      if (g) {
        gradesAsOf = new Date(g.asOfSec * 1000).toISOString();
        for (const row of parseRows(GradeRow, g.grades, this.log, 'safety-grades')) grades.set(row.id, row);
      } else partial = true;
    } catch (e) {
      this.log.add(`safety-grades: ${(e as Error).message.slice(0, 150)}`);
      partial = true;
    }
    // Report cards (breakdown): key required; any failure leaves breakdowns null and the run continues.
    const cards = new Map<string, ReportCardT>();
    let cardsAsOf: string | null = null;
    let methodology = 'unknown';
    let cardsNote: string;
    if (!this.http.hasSecretFor(PHAROS_API_HOST)) cardsNote = 'breakdowns: not fetched (no API key)';
    else {
      try {
        const r = await this.http.json(`${PHAROS_API}/api/report-cards/v9`, { ttlMs: TTL.pharos, kind: 'pharos', timeoutMs: 180_000 });
        const rc = parseOne(ReportCardsResp, r.data, this.log, 'report-cards');
        if (rc) {
          cardsAsOf = new Date(rc.asOfSec * 1000).toISOString();
          methodology = rc.methodology?.version ?? 'unknown';
          for (const c of parseRows(ReportCard, rc.cards, this.log, 'report-cards')) cards.set(c.id, c);
          cardsNote = `breakdowns: ${cards.size} report cards (methodology ${methodology}, as of ${cardsAsOf})`;
        } else cardsNote = 'breakdowns: unavailable (unexpected report-cards shape)';
      } catch (e) {
        cardsNote = `breakdowns: unavailable (${(e as Error).message.slice(0, 120)})`;
      }
    }
    this.breakdownProblems = [];
    const scores = new Map<string, z.infer<typeof ScoreRow>>();
    const tops = new Map<string, z.infer<typeof TopRow>>();
    const depegs = new Map<string, z.infer<typeof DepegRow>[]>();
    let datasetAsOf: string | null = null;
    for (const name of ['scores-latest', 'top-stablecoins', 'depeg-history'] as const) {
      try {
        const d = await this.dataset(name);
        if (!d) {
          partial = true;
          continue;
        }
        datasetAsOf ??= d._meta.asOfISO;
        if (name === 'scores-latest') for (const r of parseRows(ScoreRow, d.rows, this.log, name)) scores.set(r.stablecoinId, r);
        if (name === 'top-stablecoins') for (const r of parseRows(TopRow, d.rows, this.log, name)) tops.set(r.id, r);
        if (name === 'depeg-history')
          for (const r of parseRows(DepegRow, d.rows, this.log, name)) {
            const l = depegs.get(r.stablecoinId) ?? [];
            l.push(r);
            depegs.set(r.stablecoinId, l);
          }
      } catch (e) {
        this.log.add(`${name}: ${(e as Error).message.slice(0, 150)}`);
        partial = true;
      }
    }

    const asOf = gradesAsOf ?? datasetAsOf ?? now.toISOString();
    const since90 = now.getTime() - 90 * 86400_000;
    const toEvent = (d: z.infer<typeof DepegRow>): DepegEvent => ({
      id: d.id,
      direction: d.direction,
      peakBps: d.peakDeviationBps,
      startedAt: d.startedAtISO,
      endedAt: d.endedAtISO,
    });
    for (const [key, id] of Object.entries(contracts.byKey)) {
      const g = grades.get(id);
      const s = scores.get(id);
      const t = tops.get(id);
      const ev = depegs.get(id) ?? [];
      const rawGrade = g?.grade ?? s?.safetyGrade ?? null;
      const active = ev.filter((d) => d.endedAtISO === null).sort((a, b) => b.peakDeviationBps - a.peakDeviationBps)[0];
      const grade = rawGrade && rawGrade !== 'NR' ? rawGrade : null;
      const score = g?.score ?? s?.safetyScore ?? null;
      const card = cards.get(id);
      let breakdown: PharosBreakdown | null = null;
      if (card && cardsAsOf) {
        // Same publication: the card must carry the grade and score we show; otherwise keep the grade only.
        const cardGrade = card.grade && card.grade !== 'NR' ? card.grade : null;
        if (cardGrade !== grade || card.score !== score) this.breakdownProblems.push(`${id}: card ${card.grade}/${card.score} vs grade ${grade}/${score} (other publication)`);
        else {
          const red = reduceReportCard(card, cardsAsOf, methodology);
          breakdown = red.breakdown;
          if (red.problem) this.breakdownProblems.push(`${id}: ${red.problem}`);
        }
      }
      byKey.set(key, {
        id,
        symbol: t?.symbol ?? s?.symbol ?? id,
        grade,
        score,
        ratingStatus: g?.ratingStatus ?? s?.ratingStatus ?? 'unknown',
        pegCurrency: t?.pegType ? t.pegType.replace(/^pegged/, '') : null,
        listingClass: g?.listingClass ?? s?.listingClass ?? t?.listingClass ?? null,
        dewsScore: s?.dewsScore ?? null,
        dewsBand: s?.dewsBand ?? null,
        priceUsd: t?.price ?? null,
        activeDepeg: active ? toEvent(active) : null,
        depegs90d: ev.filter((d) => Date.parse(d.startedAtISO) >= since90).map(toEvent),
        asOf,
        url: `${PHAROS_SITE}/stablecoin/${id}`,
        nrReasons: (card?.nrReasons ?? []).map((x) => x.message),
        breakdown,
      });
    }
    return {
      status: partial ? 'partial' : 'ok',
      asOf,
      note: [
        `${contracts.coins} coins, ${Object.keys(contracts.byKey).length} contracts on tracked chains (${chainCheck}); data: Pharos (MIT)`,
        cardsNote + (this.breakdownProblems.length ? `; ${this.breakdownProblems.length} without breakdown: ${this.breakdownProblems.slice(0, 5).join(' / ')}` : ''),
        this.log.summary(4),
      ]
        .filter(Boolean)
        .join(' | '),
      byKey,
      chainCheck,
    };
  }
}
