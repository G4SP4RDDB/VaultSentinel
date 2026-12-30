// Contrôles de cohérence des notes publiées, pour le CLI, le site et les tests (pur, sans import Node).
import type { Config } from '../config.js';
import type { Check, Quality, ScoreOutput, ShareAxis, Shares } from '../types.js';
import { marketLetterErrors } from './market-letter.js';
import { sum } from './math.js';
import { combine, finalLetter, overallScore, QUALITIES, scoreLetter, shareLetter } from './quality.js';

const TOL = 1e-6;
const near = (a: number, b: number) => Math.abs(a - b) <= TOL;

/**
 * - marché : qualité = combinaison de ses trois vérifications ; composantes et lettre recalculées depuis leurs mesures ;
 * - vault : parts et composition somment à 1, et toutes les parts se recalculent depuis la composition ;
 * - axes : lettre et score se recalculent depuis leurs parts (ou leurs réponses) ; score global et lettre depuis les axes.
 */
export function invariantErrors(cfg: Config, out: ScoreOutput): string[] {
  const errs: string[] = [];
  const checkOk = (where: string, c: Check) => {
    if (c.reason.length === 0) errs.push(`${where} : raison vide`);
    if (c.value !== null && (!Number.isFinite(c.value) || c.quality === 'ungraded')) errs.push(`${where} : valeur ${c.value} (${c.quality})`);
  };
  for (const [k, m] of Object.entries(out.markets)) {
    const cs = Object.entries(m.checks);
    for (const [n, c] of cs) checkOk(`${k} ${n}`, c);
    if (m.quality !== combine(...cs.map(([, c]) => c.quality))) errs.push(`${k} : ${m.quality} n'est pas la combinaison de ses vérifications`);
    checkOk(`${k} monnaie`, m.currency);
    for (const [n, c] of Object.entries(m.components)) if (c.reason.length === 0) errs.push(`${k} ${n} : raison vide`);
    for (const e of marketLetterErrors(cfg, m)) errs.push(`${k} : ${e}`);
  }
  for (const v of out.vaults) {
    const err = (m: string) => errs.push(`${v.key} : ${m}`);
    checkOk(`${v.key} monnaie`, v.currency);
    const total = sum(QUALITIES.map((q) => v.shares[q]));
    if (!near(total, 1)) err(`les parts somment à ${total}`);
    const lentShare = sum(v.markets.map((m) => m.share)) + v.unreadableShare;
    if (!near(lentShare + v.idleShare, 1)) err(`la composition somme à ${lentShare + v.idleShare}`);

    const zero = (): Shares => ({ high: 0, middle: 0, low: 0, ungraded: 0 });
    const all = zero(), col = zero(), ora = zero();
    all.ungraded += v.unreadableShare; col.ungraded += v.unreadableShare; ora.ungraded += v.unreadableShare / (lentShare || 1);
    all[v.currency.quality] += v.idleShare; col[v.currency.quality] += v.idleShare;
    for (const m of v.markets) {
      const r = out.markets[m.market] ?? null;
      if ((r?.quality ?? null) !== m.marketQuality) err(`${m.market} : qualité du marché ${m.marketQuality} ≠ ${r?.quality ?? null}`);
      const q: Quality = combine(r?.quality ?? 'ungraded', v.currency.quality);
      if (m.quality !== q) err(`${m.market} : qualité ${m.quality} dans le vault ≠ ${q}`);
      all[q] += m.share;
      col[combine(r?.checks.asset.quality ?? 'ungraded', r?.checks.crashLoss.quality ?? 'ungraded', v.currency.quality)] += m.share;
      ora[r?.checks.oracle.quality ?? 'ungraded'] += m.share / lentShare;
    }
    const same = (name: string, a: Shares, b: Shares) => { for (const q of QUALITIES) if (!near(a[q], b[q])) err(`${name}, part ${q} ${a[q]} ≠ ${b[q]}`); };
    same('vault', v.shares, all);
    same('collatéral', v.axes.collateral.shares, col);
    const nothingLent = sum(QUALITIES.map((q) => v.axes.oracle.shares[q])) === 0;
    if (nothingLent && !near(lentShare, 0)) err('axe oracle sans parts alors que de l’argent est prêté');
    if (!nothingLent) same('oracle', v.axes.oracle.shares, ora);

    const axisOk = (name: string, a: ShareAxis, free: boolean) => {
      const l = free ? 'A' : shareLetter(cfg, a.shares);
      if (a.letter !== l || a.score !== (l === null ? null : cfg.shares.points[l].value)) err(`axe ${name} : ${a.letter} (${a.score}) ≠ ${l}`);
    };
    axisOk('collatéral', v.axes.collateral, false);
    axisOk('oracle', v.axes.oracle, nothingLent);
    const c = v.axes.curator;
    const got = c.checks.filter((x) => x.points !== null);
    const cs = c.checks.length - got.length > cfg.curator.maxMissing.value ? null : (100 * sum(got.map((x) => x.points!))) / (got.length * cfg.curator.pointsPerCheck.value);
    if (c.score === null || cs === null ? c.score !== cs : !near(c.score, cs)) err(`axe curateur ${c.score} ≠ ${cs}`);

    const overall = overallScore(cfg, { collateral: v.axes.collateral.score, curator: c.score, oracle: v.axes.oracle.score });
    const { letter, loweredByCurator } = finalLetter(cfg, { overall, collateral: v.axes.collateral.letter, oracle: v.axes.oracle.letter, curator: c.score, shares: v.shares });
    if (v.letter !== letter) err(`lettre ${v.letter} ≠ ${letter}`);
    if (v.loweredByCurator !== loweredByCurator) err(`abaissée par le curateur ${v.loweredByCurator} ≠ ${loweredByCurator}`);
    if (letter === null ? v.overall !== null || v.letterBeforeLimit !== null : v.overall !== overall || v.letterBeforeLimit !== scoreLetter(cfg, overall!)) err(`score ${v.overall} (${v.letterBeforeLimit}) ≠ ${overall}`);
  }
  return errs;
}
