// Grade letters: rank and color family. No Node import (also used in the browser).

/** Rank of a letter on the scale (0 = best). */
export function gradeRank(grades: string[], g: string): number {
  const i = grades.indexOf(g);
  return i === -1 ? grades.length : i;
}

/** Color family of a letter: a, b, c, d, f. */
export function gradeFamily(g: string | null): string {
  if (!g) return 'na';
  const c = g.trim().charAt(0).toLowerCase();
  return ['a', 'b', 'c', 'd', 'f'].includes(c) ? c : 'na';
}
