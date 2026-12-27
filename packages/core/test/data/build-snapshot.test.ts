// End-to-end pipeline on real recorded responses (test/fixtures/pipeline.json), fully offline:
// the fixtures are loaded into a temporary disk cache and the HttpClient runs in offline mode.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HttpClient } from '../../src/sources/http.js';
import { buildSnapshot } from '../../src/normalize/build-snapshot.js';
import type { FixtureFile } from '../../src/cli/record-fixtures.js';

const fixture = JSON.parse(
  fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../fixtures/pipeline.json'), 'utf8'),
) as FixtureFile;

function setup(opts: { dropGql: boolean; pharosKey?: boolean }) {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-cache-'));
  const historyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-hist-'));
  const volumeHistoryDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw-vol-'));
  // A fake key: report cards are only requested with a key (served here from the recorded cache).
  const http = new HttpClient(cacheDir, { offline: true, secretHeaders: opts.pharosKey ? { 'api.pharos.watch': { 'x-api-key': 'fake-test-key' } } : {} });
  for (const r of fixture.responses) {
    if (opts.dropGql && r.url.endsWith('/graphql')) continue;
    const file = http.cacheFile(r.url, r.method, r.body ?? undefined);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ url: r.url, method: r.method, status: r.status, fetchedAt: Date.parse(fixture.recordedAt), data: r.data }));
  }
  if (fixture.pharosContracts) fs.writeFileSync(path.join(cacheDir, 'pharos-contracts.json'), JSON.stringify(fixture.pharosContracts));
  return { http, cacheDir, historyDir, volumeHistoryDir };
}

describe('buildSnapshot on recorded live responses', () => {
  it('builds a complete snapshot when every source answers', async () => {
    const { http, cacheDir, historyDir, volumeHistoryDir } = setup({ dropGql: false });
    const { snapshot, report } = await buildSnapshot({ http, cacheDir, historyDir, volumeHistoryDir, now: new Date(fixture.recordedAt) });
    expect(snapshot.vaults.map((v) => v.key).sort()).toEqual([...fixture.vaults].sort());
    const src = Object.fromEntries(snapshot.sources.map((s) => [s.id, s.status]));
    expect(src['morpho-rest']).toBe('ok');
    expect(src['morpho-gql']).toBe('ok');
    for (const v of snapshot.vaults) {
      const sum = v.allocations.reduce((s, a) => s + a.share, 0);
      expect(sum).toBeGreaterThan(0.97);
      expect(sum).toBeLessThan(1.03);
      expect(v.tvlUsd).toBeGreaterThan(0);
      expect(v.warnings).not.toBeNull();
      expect(v.apy.avg30d).not.toBeNull();
    }
    for (const m of Object.values(snapshot.markets)) {
      expect(m.supplyUsd).not.toBeNull();
      if (m.collateral) {
        expect(m.oracle.price).toBeGreaterThan(0);
        expect(m.positionsCoverage).toBeGreaterThan(0.98);
        expect(m.oracle.type).not.toBeNull();
      }
    }
    // Price history backfilled from GraphQL then completed from REST, one point per day.
    for (const a of Object.values(snapshot.assets)) {
      expect(a.priceHistory.length).toBeGreaterThan(300);
      const days = a.priceHistory.map((p) => p.t);
      expect(new Set(days).size).toBe(days.length);
      expect(days.every((t) => t % 86400 === 0)).toBe(true);
    }
    expect(fs.readdirSync(historyDir).length).toBe(Object.keys(snapshot.assets).length);
    expect(report.nullUsdAllocations).toBe(0);
    // Volumes: every collateral (stablecoins included) gets one; non-collateral assets none.
    const collKeys = new Set(Object.values(snapshot.markets).map((m) => m.collateral).filter(Boolean));
    for (const a of Object.values(snapshot.assets)) {
      if (!collKeys.has(a.key)) expect(a.volume).toBeNull();
      else {
        expect(a.volume!.status).toBe('ok');
        expect(a.volume!.usd24h).toBeGreaterThan(0);
        expect(a.collateralTotalUsd).toBeGreaterThan(0);
      }
    }
    expect(snapshot.sources.find((s) => s.id === 'coingecko')!.status).toBe('ok');
    expect(snapshot.sources.find((s) => s.id === 'pharos')!.status).toBe('ok');
    expect(fs.readdirSync(volumeHistoryDir).length).toBeGreaterThan(0);
    // Data date = oldest state-type response used (here: all recorded at the same instant).
    expect(snapshot.dataAsOf).toBe(new Date(Date.parse(fixture.recordedAt)).toISOString());
    // Without a key: no report cards, no breakdown, the run goes on and says why.
    const stables = Object.values(snapshot.assets).filter((a) => a.pharos);
    expect(stables.length).toBeGreaterThan(0);
    for (const a of stables) expect(a.pharos!.breakdown).toBeNull();
    expect(snapshot.sources.find((s) => s.id === 'pharos')!.note).toMatch(/breakdowns: not fetched \(no API key\)/);
  });

  it('with a Pharos key, stablecoins carry a breakdown from the same publication that lands on their score', async () => {
    const { http, cacheDir, historyDir, volumeHistoryDir } = setup({ dropGql: false, pharosKey: true });
    const { snapshot } = await buildSnapshot({ http, cacheDir, historyDir, volumeHistoryDir, now: new Date(fixture.recordedAt) });
    const rated = Object.values(snapshot.assets).filter((a) => a.pharos?.ratingStatus === 'rated');
    expect(rated.length).toBeGreaterThan(0);
    for (const a of rated) {
      const b = a.pharos!.breakdown!;
      expect(b).not.toBeNull();
      const wm = [...b.pillars, ...b.pillarsPricedUnknown].reduce((x, p) => x + p.weight * p.score, 0);
      expect(wm).toBeCloseTo(b.weightedMean, 1);
      expect(Math.round(Math.min(b.preCapScore, ...b.caps.map((c) => c.limit)))).toBe(a.pharos!.score);
    }
    expect(snapshot.sources.find((s) => s.id === 'pharos')!.note).toMatch(/breakdowns: \d+ report cards/);
    // A grade from another publication keeps the grade and drops the breakdown.
    const { http: h2, cacheDir: c2, historyDir: hd2, volumeHistoryDir: v2 } = setup({ dropGql: false, pharosKey: true });
    const rc = fixture.responses.find((r) => r.url.includes('/api/report-cards/'))!;
    const data = JSON.parse(JSON.stringify(rc.data)) as { cards: { id: string; score: number | null }[] };
    const target = rated[0]!.pharos!.id;
    for (const c of data.cards) if (c.id === target) c.score = (c.score ?? 0) + 1;
    fs.writeFileSync(h2.cacheFile(rc.url, rc.method), JSON.stringify({ url: rc.url, method: rc.method, status: 200, fetchedAt: Date.parse(fixture.recordedAt), data }));
    const { snapshot: s2 } = await buildSnapshot({ http: h2, cacheDir: c2, historyDir: hd2, volumeHistoryDir: v2, now: new Date(fixture.recordedAt) });
    const moved = Object.values(s2.assets).filter((a) => a.pharos?.id === target);
    for (const a of moved) {
      expect(a.pharos!.grade).toBe(rated[0]!.pharos!.grade);
      expect(a.pharos!.breakdown).toBeNull();
    }
    expect(s2.sources.find((s) => s.id === 'pharos')!.note).toMatch(/other publication/);
  });

  it('dataAsOf is the oldest state-type fetchedAt, not generatedAt', async () => {
    const { http, cacheDir, historyDir, volumeHistoryDir } = setup({ dropGql: false });
    // Age one vault-state response by 5 hours: dataAsOf must follow it; generatedAt must not.
    const st = fixture.responses.find((r) => /\/vaults-v1\/[^/]+\/state$/.test(r.url))!;
    const file = http.cacheFile(st.url, st.method);
    const e = JSON.parse(fs.readFileSync(file, 'utf8'));
    const old = Date.parse(fixture.recordedAt) - 5 * 3600_000;
    fs.writeFileSync(file, JSON.stringify({ ...e, fetchedAt: old }));
    const later = new Date(Date.parse(fixture.recordedAt) + 3600_000);
    const { snapshot } = await buildSnapshot({ http, cacheDir, historyDir, volumeHistoryDir, now: later });
    expect(snapshot.generatedAt).toBe(later.toISOString());
    expect(snapshot.dataAsOf).toBe(new Date(old).toISOString());
  });

  it('GraphQL down does not fail the fetch: source unavailable, supplement fields null', async () => {
    const { http, cacheDir, historyDir, volumeHistoryDir } = setup({ dropGql: true });
    const { snapshot } = await buildSnapshot({ http, cacheDir, historyDir, volumeHistoryDir, now: new Date(fixture.recordedAt) });
    const gql = snapshot.sources.find((s) => s.id === 'morpho-gql')!;
    expect(gql.status).toBe('unavailable');
    expect(gql.note).toBeTruthy();
    expect(snapshot.sources.find((s) => s.id === 'morpho-rest')!.status).toBe('ok');
    expect(snapshot.vaults.length).toBe(fixture.vaults.length);
    for (const v of snapshot.vaults) {
      expect(v.warnings).toBeNull();
      expect(v.apy.rewards).toBeNull();
      expect(v.tvlUsd).toBeGreaterThan(0); // REST data intact
      expect(v.apy.avg30d).not.toBeNull();
    }
    for (const m of Object.values(snapshot.markets)) {
      if (m.collateral) {
        expect(m.warnings).toBeNull();
        expect(m.oracle.type).toBeNull();
      }
    }
    // No backfill: only today's REST point; the files stay flagged for a later backfill.
    for (const a of Object.values(snapshot.assets)) expect(a.priceHistory.length).toBe(1);
    const f = JSON.parse(fs.readFileSync(path.join(historyDir, fs.readdirSync(historyDir)[0]!), 'utf8'));
    expect(f.backfilledAt).toBeNull();
  });
});
