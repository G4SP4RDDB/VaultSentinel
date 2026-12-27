// pnpm score : data/snapshot.json + data/incidents.json -> data/scores.json
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { scoreSnapshot } from '../scoring/index.js';
import { loadSuspensions, suspensionWarnings } from '../sources/suspensions.js';
import { invariantErrors } from '../scoring/invariant.js';
import type { Incident, ScoreOutput, Snapshot, Suspension } from '../types.js';

export const DATA_DIR = fileURLToPath(new URL('../../../../data/', import.meta.url));

/**
 * Registre des suspensions (R9), lu et validé par le chargeur de l'agent données.
 * Fichier absent : null, et chaque vault porte une alerte « data unavailable ».
 */
export function loadSuspensionRegistry(snap: Snapshot): Suspension[] | null {
  const reg = loadSuspensions();
  if (reg === null) { console.warn('data/suspensions.json introuvable : registre des suspensions indisponible (alerte info dans chaque vault)'); return null; }
  for (const w of suspensionWarnings(reg, snap)) console.warn(`suspensions : ${w}`);
  return reg;
}

export function loadInputs(): { snap: Snapshot; incidents: Incident[]; suspensions: Suspension[] | null } {
  const snapPath = `${DATA_DIR}snapshot.json`;
  if (!existsSync(snapPath)) throw new Error(`${snapPath} introuvable : lancer d'abord « pnpm run fetch »`);
  const snap = JSON.parse(readFileSync(snapPath, 'utf8')) as Snapshot;
  const incPath = `${DATA_DIR}incidents.json`;
  if (!existsSync(incPath)) throw new Error(`${incPath} introuvable : le registre d'incidents est requis (même vide : [])`);
  const incidents = JSON.parse(readFileSync(incPath, 'utf8')) as Incident[];
  return { snap, incidents, suspensions: loadSuspensionRegistry(snap) };
}

export function checkInvariant(out: ScoreOutput, snap: Snapshot): string[] {
  return invariantErrors(config, out, snap);
}

function main() {
  const { snap, incidents, suspensions } = loadInputs();
  const out = scoreSnapshot(snap, incidents, config, suspensions);
  const errs = checkInvariant(out, snap);
  if (errs.length > 0) {
    console.error(`Invariant d'explicabilité violé pour ${errs.length} vault(s) :\n${errs.slice(0, 20).join('\n')}`);
    process.exit(1);
  }
  writeFileSync(`${DATA_DIR}scores.json`, JSON.stringify(out, null, 1));
  const dist = new Map<string, number>();
  for (const v of out.vaults) dist.set(v.grade, (dist.get(v.grade) ?? 0) + 1);
  const order = [...config.grades.boundaries.map((b) => b.grade), config.grades.lowest];
  console.log(`${out.vaults.length} vaults notés (config ${out.configVersion}, snapshot ${out.generatedAt})`);
  console.log(order.map((g) => `${g}: ${dist.get(g) ?? 0}`).join('  '));
  console.log(`-> ${DATA_DIR}scores.json`);
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) main();
