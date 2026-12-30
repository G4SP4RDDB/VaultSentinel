// pnpm score : data/snapshot.json + data/incidents.json + data/suspensions.json + data/exits.json -> data/scores.json
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { scoreSnapshot } from '../scoring/index.js';
import { invariantErrors } from '../scoring/invariant.js';
import { LETTERS } from '../scoring/quality.js';
import { exitWarnings, loadExits } from '../sources/exits.js';
import { loadSuspensions, suspensionWarnings } from '../sources/suspensions.js';
import type { ExitEntry, Incident, Snapshot, Suspension } from '../types.js';

export const DATA_DIR = fileURLToPath(new URL('../../../../data/', import.meta.url));

/** Les quatre fichiers sont requis : sans registre, un actif défaillant ou suspendu passerait inaperçu. */
export function loadInputs(): { snap: Snapshot; incidents: Incident[]; suspensions: Suspension[]; exits: ExitEntry[] } {
  const snapPath = `${DATA_DIR}snapshot.json`;
  if (!existsSync(snapPath)) throw new Error(`${snapPath} introuvable : lancer d'abord « pnpm run fetch »`);
  const snap = JSON.parse(readFileSync(snapPath, 'utf8')) as Snapshot;
  const incPath = `${DATA_DIR}incidents.json`;
  if (!existsSync(incPath)) throw new Error(`${incPath} introuvable : le registre d'incidents est requis (même vide : [])`);
  const incidents = JSON.parse(readFileSync(incPath, 'utf8')) as Incident[];
  const suspensions = loadSuspensions();
  if (suspensions === null) throw new Error(`${DATA_DIR}suspensions.json introuvable : le registre des suspensions est requis (même vide : [])`);
  for (const w of suspensionWarnings(suspensions, snap)) console.warn(`suspensions : ${w}`);
  const exits = loadExits();
  if (exits === null) throw new Error(`${DATA_DIR}exits.json introuvable : le registre des sorties est requis (même vide : [])`);
  for (const w of exitWarnings(exits, snap, config.market.exits.recheckDays.value)) console.warn(`sorties : ${w}`);
  return { snap, incidents, suspensions, exits };
}

function main() {
  const { snap, incidents, suspensions, exits } = loadInputs();
  const out = scoreSnapshot(snap, incidents, suspensions, exits, config);
  const errs = invariantErrors(config, out);
  if (errs.length > 0) {
    console.error(`${errs.length} incohérence(s) dans les notes :\n${errs.slice(0, 20).join('\n')}`);
    process.exit(1);
  }
  writeFileSync(`${DATA_DIR}scores.json`, JSON.stringify(out, null, 1));
  console.log(`${out.vaults.length} vaults notés (config ${out.configVersion}, snapshot ${out.generatedAt})`);
  console.log([...LETTERS, null].map((l) => `${l ?? 'Ungraded'}: ${out.vaults.filter((v) => v.letter === l).length}`).join('  '));
  const markets = Object.values(out.markets);
  console.log(`${markets.length} marchés notés`);
  console.log([...LETTERS, null].map((l) => `${l ?? 'Ungraded'}: ${markets.filter((m) => m.letter === l).length}`).join('  '));
  console.log(`-> ${DATA_DIR}scores.json`);
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) main();
