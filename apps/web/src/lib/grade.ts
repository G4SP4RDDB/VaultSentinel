// Labels and colour classes of letters and qualities. No Node import (also used in the browser).
import type { Letter, Quality } from '@morphowatcher/core/types.ts';

/** Colour family of a letter: vault letters (A to E) and external stability grades (A+ to F). */
export function gradeFamily(g: string | null): string {
  const c = g?.trim().charAt(0).toLowerCase() ?? '';
  return ['a', 'b', 'c', 'd', 'e', 'f'].includes(c) ? c : 'na';
}

export const letterText = (l: Letter | null): string => l ?? 'Ungraded';

export const QUALITY_WORD: Record<Quality, string> = { high: 'High', middle: 'Middle', low: 'Low', ungraded: 'Ungraded' };
export const QUALITY_LABEL: Record<Quality, string> = {
  high: 'High quality markets', middle: 'Middle quality markets', low: 'Low quality markets', ungraded: 'Ungraded',
};
/** Reading order on the site: the risk first. */
export const QUALITY_ORDER: Quality[] = ['low', 'middle', 'ungraded', 'high'];
