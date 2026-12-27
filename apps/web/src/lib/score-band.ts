// Fixed score bands of the coloured meter (collateral page, vault exposure table).
// The thresholds follow the letter grades: 75 = B+, 50 = C-. Colours in global.css (--band-*),
// checked with the dataviz validator in both themes; the number is always written next to the colour.

export const BANDS = ['high', 'mid', 'low', 'none'] as const;
export type Band = (typeof BANDS)[number];

export const BAND_MIN = { high: 75, mid: 50 } as const;

export const BAND_LABEL: Record<Band, string> = {
  high: '75–100',
  mid: '50–74',
  low: '0–49',
  none: 'Not rated',
};

export function bandOf(score: number | null | undefined): Band {
  if (score === null || score === undefined || !Number.isFinite(score)) return 'none';
  // Banded on the whole number that is displayed, so that "75" is never shown in the 50–74 colour.
  const r = Math.round(score);
  if (r >= BAND_MIN.high) return 'high';
  if (r >= BAND_MIN.mid) return 'mid';
  return 'low';
}
