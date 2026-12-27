// Règles élémentaires, sans import Node (utilisées aussi par le site) : ordre des qualités, lettre, profondeur de marché.
import type { Config } from '../config.js';
import type { Letter, Quality, Shares } from '../types.js';

export const QUALITIES: Quality[] = ['high', 'middle', 'low', 'ungraded'];
export const LETTERS: Letter[] = ['A', 'B', 'C', 'D', 'E'];

/** Un `low` mesuré l'emporte ; sinon `ungraded` dès qu'une qualité manque ; sinon la pire. */
export function combine(...qs: Quality[]): Quality {
  for (const q of ['low', 'ungraded', 'middle'] as const) if (qs.includes(q)) return q;
  return 'high';
}

export function worstLetter(...ls: Letter[]): Letter {
  return LETTERS[Math.max(...ls.map((l) => LETTERS.indexOf(l)))]!;
}

/** Table de lettres sur la partie notée des parts, ramenée à 100 % ; null au-delà de la limite d'ungraded. Comparaisons strictes. */
export function shareLetter(cfg: Config, s: Shares): Letter | null {
  const L = cfg.shares;
  const r = (x: number) => Math.round(x * 10 ** L.decimals.value) / 10 ** L.decimals.value;
  const graded = s.high + s.middle + s.low;
  if (s.ungraded > L.maxUngraded.value || !(graded > 0)) return null;
  const low = r(s.low / graded), middle = r(s.middle / graded);
  if (low > L.lowForE.value) return 'E';
  if (low > L.lowForD.value) return 'D';
  if (low > L.lowForC.value || middle > L.middleForC.value) return 'C';
  if (middle > L.middleForB.value) return 'B';
  return 'A';
}

/** Moyenne pondérée des axes. Collatéral ou oracle absent : null. Curateur absent : poids répartis sur les deux autres. */
export function overallScore(cfg: Config, a: { collateral: number | null; curator: number | null; oracle: number | null }): number | null {
  if (a.collateral === null || a.oracle === null) return null;
  const W = cfg.axes;
  const parts: [number, number][] = [[a.collateral, W.collateral.weight.value], [a.oracle, W.oracle.weight.value]];
  if (a.curator !== null) parts.push([a.curator, W.curator.weight.value]);
  const total = parts.reduce((t, [, w]) => t + w, 0);
  const f = 10 ** cfg.letters.decimals.value;
  return Math.round((parts.reduce((t, [x, w]) => t + x * w, 0) / total) * f) / f;
}

export function scoreLetter(cfg: Config, score: number): Letter {
  for (const l of ['A', 'B', 'C', 'D'] as const) if (score >= cfg.letters[l].value) return l;
  return 'E';
}

/**
 * Lettre finale : celle du score, jamais meilleure que celle du collatéral ou de l'oracle, puis une lettre de moins si le
 * score du curateur est faible (seuil inclus). E reste E ; axe curateur ungraded : aucun effet.
 * null (Ungraded) si le collatéral ou l'oracle manque, ou si trop de parts sont ungraded.
 * `loweredByCurator` : vrai seulement si cette dernière règle a changé la lettre.
 */
export function finalLetter(cfg: Config, a: { overall: number | null; collateral: Letter | null; oracle: Letter | null; curator: number | null; shares: Shares }): { letter: Letter | null; loweredByCurator: boolean } {
  const { overall, collateral, oracle, curator, shares } = a;
  if (overall === null || collateral === null || oracle === null || shares.ungraded > cfg.shares.maxUngraded.value) return { letter: null, loweredByCurator: false };
  const limited = worstLetter(scoreLetter(cfg, overall), collateral, oracle);
  const loweredByCurator = curator !== null && curator <= cfg.curator.weakMax.value && limited !== 'E';
  return { letter: loweredByCurator ? LETTERS[LETTERS.indexOf(limited) + 1]! : limited, loweredByCurator };
}

/**
 * Profondeur de marché d'un actif non stable (0-100) = poids volume × part volume + poids ratio × part dépôt / volume.
 * Part volume = 100 × clamp(log10(volume / plancher) / log10(plafond / plancher), 0, 1).
 * Part ratio = 100 × 0,5^((R / ratioHalfDays)^exposant), R = dépôt total / volume 24 h, en jours de volume.
 */
export function marketDepth(cfg: Config, volumeUsd: number, ratio: number): { depth: number; volumePart: number; ratioPart: number } {
  const D = cfg.asset.depth;
  const span = Math.log10(D.volumeCeilingUsd.value / D.volumeFloorUsd.value);
  const volumePart = volumeUsd > 0 ? 100 * Math.min(1, Math.max(0, Math.log10(volumeUsd / D.volumeFloorUsd.value) / span)) : 0;
  const ratioPart = Number.isFinite(ratio) ? 100 * 0.5 ** ((Math.max(0, ratio) / D.ratioHalfDays.value) ** D.ratioExponent.value) : 0;
  const wv = D.volumeWeight.value, wr = D.ratioWeight.value;
  return { depth: (wv * volumePart + wr * ratioPart) / (wv + wr), volumePart, ratioPart };
}
