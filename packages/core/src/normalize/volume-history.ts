// Daily 24 h volume per asset, in data/history/volumes/{chainId}-{address}.json (versioned like prices).
// One point per UTC day (today's point replaced by a newer observation, past days never rewritten),
// so that an average can be computed later. Only `ok` values are stored.

import fs from 'node:fs';
import path from 'node:path';
import { dayStart } from './price-history.js';

export interface VolumePoint {
  t: number; // UTC day start, seconds
  v: number;
  src: 'coingecko' | 'dexscreener';
}
export interface VolumeFile {
  key: string;
  id: string | null;
  points: VolumePoint[];
}

const fileFor = (dir: string, key: string) => {
  const [c, a] = key.split(':');
  return path.join(dir, `${c}-${a}.json`);
};

export function readVolumeFile(dir: string, key: string): VolumeFile {
  try {
    const j = JSON.parse(fs.readFileSync(fileFor(dir, key), 'utf8')) as VolumeFile;
    if (Array.isArray(j.points)) return j;
  } catch {
    /* new */
  }
  return { key, id: null, points: [] };
}

export function appendVolume(f: VolumeFile, p: { t: number; v: number; src: VolumePoint['src'] }, id: string | null): VolumeFile {
  const d = dayStart(p.t);
  const points = f.points.filter((x) => x.t !== d);
  points.push({ t: d, v: p.v, src: p.src });
  points.sort((a, b) => a.t - b.t);
  return { key: f.key, id: id ?? f.id, points };
}

export function writeVolumeFile(dir: string, f: VolumeFile) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(fileFor(dir, f.key), JSON.stringify(f) + '\n');
}

/** Last stored value (for the `stale` fallback); `t` is the day start of that value. */
export function lastVolume(f: VolumeFile): { v: number; t: number; src: VolumePoint['src']; id: string | null } | null {
  const p = f.points[f.points.length - 1];
  return p ? { v: p.v, t: p.t, src: p.src, id: f.id } : null;
}
