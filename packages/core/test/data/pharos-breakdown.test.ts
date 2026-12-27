// Real Pharos report cards (5 cards selected from GET /api/report-cards/v9, values untouched).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ReportCard, reduceReportCard, type ReportCardT } from '../../src/sources/pharos.js';

const raw = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../fixtures/pharos-report-cards.json'), 'utf8')) as {
  asOfSec: number;
  methodology: { version: string };
  cards: unknown[];
};
const cards = new Map(raw.cards.map((c) => ReportCard.parse(c)).map((c) => [c.id, c]));
const asOf = new Date(raw.asOfSec * 1000).toISOString();
const reduce = (id: string) => reduceReportCard(cards.get(id)!, asOf, raw.methodology.version);
const clone = (id: string) => JSON.parse(JSON.stringify(cards.get(id))) as ReportCardT;

describe('Pharos report card breakdown', () => {
  it('USDe: 70.33 weighted mean lands on the published 56, every step checked', () => {
    const { breakdown: b, problem } = reduce('usde-ethena');
    expect(problem).toBeNull();
    expect(b).not.toBeNull();
    const wm = b!.pillars.reduce((x, p) => x + p.weight * p.score, 0);
    expect(wm).toBeCloseTo(70.33, 2);
    expect(b!.weightedMean).toBeCloseTo(wm, 2);
    expect(b!.pillars.map((p) => [p.pillar, p.weight])).toEqual([
      ['backing', 0.4],
      ['control', 0.25],
      ['exit', 0.35],
    ]);
    expect(b!.qualityScore).toBeLessThanOrEqual(b!.weightedMean);
    expect(b!.baseScore).toBeCloseTo(b!.qualityScore * b!.pegMultiplier, 2);
    expect(b!.deploymentAdjustedScore).toBeCloseTo(b!.baseScore - b!.deploymentPoints, 2);
    expect(b!.preCapScore).toBeCloseTo(b!.deploymentAdjustedScore + b!.adjustments.reduce((x, a) => x + a.points, 0), 2);
    expect(Math.round(Math.min(b!.preCapScore, ...b!.caps.map((c) => c.limit)))).toBe(56);
    expect(b!.finalScore).toBe(56);
    expect(b!.methodology).toBe(raw.methodology.version);
    expect(JSON.stringify(b).length).toBeLessThan(3000); // compact, not the raw card
  });
  it('apyUSD: a real 0 (binding parent cap) is kept as 0, not as missing', () => {
    const { breakdown: b, problem } = reduce('apyusd-apyx');
    expect(problem).toBeNull();
    expect(b!.finalScore).toBe(0);
    expect(b!.bindingCap).toMatchObject({ kind: 'parent', limit: 0 });
    expect(b!.preCapScore).toBeGreaterThan(40);
  });
  it('USD3: a pillar without evidence priced at a fixed score enters the weighted mean', () => {
    const { breakdown: b, problem } = reduce('usd3-3jane');
    expect(problem).toBeNull();
    expect(b!.pillarsPricedUnknown).toEqual([expect.objectContaining({ pillar: 'exit', weight: 0.35, score: 50 })]);
    const wm = [...b!.pillars, ...b!.pillarsPricedUnknown].reduce((x, p) => x + p.weight * p.score, 0);
    expect(wm).toBeCloseTo(b!.weightedMean, 2);
  });
  it('sUSDat parent usdat: a non-binding cap equal to the rounded score still reconciles', () => {
    expect(reduce('usdat-saturn').problem).toBeNull();
  });
  it('not rated (reUSD): no breakdown, no problem', () => {
    expect(reduce('reusd-re-protocol')).toEqual({ breakdown: null, problem: null });
    expect(cards.get('reusd-re-protocol')!.nrReasons!.length).toBeGreaterThan(0);
  });
  it('a card whose steps do not land on its score gets no breakdown and a reason', () => {
    const c = clone('usde-ethena');
    c.score = 60;
    expect(reduceReportCard(c, asOf, 'x').breakdown).toBeNull();
    const d = clone('usde-ethena');
    d.scoreTrace!.stages.preCapScore = d.scoreTrace!.stages.preCapScore! + 5;
    const r = reduceReportCard(d, asOf, 'x');
    expect(r.breakdown).toBeNull();
    expect(r.problem).toMatch(/adjustments|final/);
  });
});
