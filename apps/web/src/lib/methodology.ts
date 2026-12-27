// Values of packages/core/src/config.ts, formatted for the Methodology page.
import type { Unit } from '@morphowatcher/core/config.ts';
import { fmtNum, fmtPct, fmtUsd } from './format.ts';

export function fmtUnit(v: number, unit: Unit): string {
  switch (unit) {
    case 'ratio': return fmtPct(v, Number.isInteger(Math.round(v * 1e6) / 1e4) ? 0 : 1);
    case 'usd': return v === 0 ? '$0' : fmtUsd(v);
    case 'days': return `${fmtNum(v, 1)} day${v === 1 ? '' : 's'}`;
    case 'multiple': return `${fmtNum(v, 2)}×`;
    case 'depth': case 'score': return `${fmtNum(v, 2)} / 100`;
    default: return fmtNum(v, 4);
  }
}

/**
 * Source status notes written by the data collection name the stability grade source;
 * the site never does.
 */
export function neutralSourceText(text: string): string {
  return text
    .replace(/\s*data:\s*pharos\s*\(MIT\)\s*;?/gi, ' ')
    .replace(/not covered by pharos/gi, 'not covered by the stability source')
    .replace(/pharos/gi, 'stability source')
    .trim();
}
