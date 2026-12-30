// pnpm calibrate : note le snapshot réel et écrit docs/CALIBRATION.md (aussi affiché en console).
import { realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, type Config } from '../config.js';
import { scoreSnapshot } from '../scoring/index.js';
import { invariantErrors } from '../scoring/invariant.js';
import { num, pct, sum, usd } from '../scoring/math.js';
import { LETTERS, QUALITIES } from '../scoring/quality.js';
import type { ScoreOutput, Snapshot } from '../types.js';
import { loadInputs } from './score.js';

const DOCS = fileURLToPath(new URL('../../../../docs/', import.meta.url));
const TOP_VAULTS = 15;
const TOP_LOW = 15;

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

/** Autres poids comparés : collatéral, curateur, oracle. */
const OTHER_WEIGHTS = [[0.5, 0.3, 0.2], [0.7, 0.2, 0.1]] as const;

export function calibrate(snap: Snapshot, out: ScoreOutput, rescore: (cfg: Config) => ScoreOutput): string {
  const L: string[] = [];
  const data = new Map(snap.vaults.map((v) => [v.key, v]));
  const tvl = (k: string) => data.get(k)?.tvlUsd ?? 0;
  const sym = (k: string | null) => (k ? snap.assets[k]?.symbol ?? k : 'inactif');
  const pair = (k: string) => { const m = snap.markets[k]; return m ? `${sym(m.collateral)}/${sym(m.loan)}` : k; };
  const total = sum(out.vaults.map((v) => tvl(v.key)));

  L.push('# Calibration MorphoWatcher', '');
  L.push(`Généré par \`pnpm run calibrate\` (snapshot du ${snap.generatedAt}, config ${out.configVersion}). Ne pas éditer à la main.`, '');
  L.push(`${out.vaults.length} vaults, ${usd(total)} de TVL, ${Object.keys(out.markets).length} marchés évalués.`, '');
  const errs = invariantErrors(config, out);
  L.push(errs.length === 0 ? 'Cohérence des notes : vérifiée pour tous les vaults et marchés.' : `**${errs.length} incohérence(s)** : ${esc(errs.slice(0, 5).join(' ; '))}`, '');

  L.push('## Distribution des lettres', '', '| Lettre | Vaults | Part | TVL | Part de la TVL |', '|---|---:|---:|---:|---:|');
  for (const l of [...LETTERS, null]) {
    const vs = out.vaults.filter((v) => v.letter === l);
    const t = sum(vs.map((v) => tvl(v.key)));
    L.push(`| ${l ?? 'Ungraded'} | ${vs.length} | ${pct(vs.length / Math.max(1, out.vaults.length))} | ${usd(t)} | ${pct(total > 0 ? t / total : 0)} |`);
  }
  L.push('');

  const W = config.axes;
  const w3 = (c: Config['axes']) => [c.collateral, c.curator, c.oracle].map((a) => Math.round(a.weight.value * 100)).join('/');
  const lowered = out.vaults.filter((v) => v.loweredByCurator);
  // La règle du curateur retire exactement un cran : on le rend avant de comparer.
  const limited = out.vaults.filter((v) => v.letter !== null && LETTERS[LETTERS.indexOf(v.letter) - (v.loweredByCurator ? 1 : 0)] !== v.letterBeforeLimit);
  L.push(`Lettre abaissée par la règle « jamais meilleure que le collatéral ou l’oracle » : ${limited.length} vault(s).`, '');
  L.push(`Lettre abaissée d’un cran par un curateur faible (score de ${config.curator.weakMax.value} ou moins) : ${lowered.length} vault(s).`, '');
  L.push(`Poids proposés (collatéral/curateur/oracle) : ${w3(W)}. Lettres qui changeraient avec d’autres poids :`, '');
  for (const [a, b, c] of OTHER_WEIGHTS) {
    const cfg = structuredClone(config);
    cfg.axes.collateral.weight.value = a; cfg.axes.curator.weight.value = b; cfg.axes.oracle.weight.value = c;
    const alt = new Map(rescore(cfg).vaults.map((v) => [v.key, v.letter]));
    const moved = new Map<string, number>();
    for (const v of out.vaults) { const l = alt.get(v.key) ?? null; if (l !== v.letter) { const k = `${v.letter} → ${l}`; moved.set(k, (moved.get(k) ?? 0) + 1); } }
    L.push(`- ${w3(cfg.axes)} : ${sum([...moved.values()])}${moved.size ? ` (${[...moved].sort().map(([k, n]) => `${k} : ${n}`).join(', ')})` : ''}`);
  }
  L.push('');

  const ms = Object.values(out.markets);
  L.push('## Qualité des marchés', '', '| Vérification | High | Middle | Low | Ungraded |', '|---|---:|---:|---:|---:|');
  const line = (name: string, xs: { quality: string }[]) => L.push(`| ${name} | ${QUALITIES.map((q) => xs.filter((x) => x.quality === q).length).join(' | ')} |`);
  line('Actif', ms.map((m) => m.checks.asset));
  line('Perte en cas de krach', ms.map((m) => m.checks.crashLoss));
  line('Oracle', ms.map((m) => m.checks.oracle));
  line('**Marché (les trois)**', ms);
  L.push('');

  const s = (x: number | null) => (x === null ? '–' : num(x, 1));
  L.push(`## Les ${TOP_VAULTS} plus gros vaults`, '', '| Vault | TVL | Lettre | Global | Collatéral | Curateur | Oracle | High | Middle | Low | Ungraded | Retraits |', '|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|');
  for (const v of [...out.vaults].sort((a, b) => tvl(b.key) - tvl(a.key)).slice(0, TOP_VAULTS)) {
    const d = data.get(v.key)!;
    L.push(`| ${esc(d.name)} (${esc(sym(d.asset))}, ${d.chainId}) | ${usd(tvl(v.key))} | ${v.letter ?? 'Ungraded'} | ${s(v.overall)} | ${s(v.axes.collateral.score)} | ${s(v.axes.curator.score)} | ${s(v.axes.oracle.score)} | ${QUALITIES.map((q) => pct(v.shares[q])).join(' | ')} | ${{ open: 'ouverts', blocked: '**bloqués**', unknown: 'inconnu' }[v.withdrawals.status]} |`);
  }
  L.push('');

  // Montant : part du vault × TVL. Un vault V2 qui passe par un V1 suivi compte dans les deux.
  for (const q of ['low', 'ungraded'] as const) {
    const found = new Map<string, { usd: number; vaults: Set<string>; why: string }>();
    const add = (k: string, amount: number, vault: string, why: string) => {
      const e = found.get(k) ?? { usd: 0, vaults: new Set<string>(), why };
      e.usd += amount; e.vaults.add(vault); found.set(k, e);
    };
    for (const v of out.vaults) {
      for (const m of v.markets) {
        if (m.quality !== q) continue;
        const r = out.markets[m.market];
        const own = r ? [r.checks.asset, r.checks.crashLoss, r.checks.oracle].find((c) => c.quality === q) : undefined;
        add(pair(m.market), m.share * tvl(v.key), v.key, own?.reason ?? (r ? v.currency.reason : 'Marché absent des données.'));
      }
      if (q === 'ungraded' && v.unreadableShare > 0) add('Allocations illisibles', v.unreadableShare * tvl(v.key), v.key, 'Adapter non lisible.');
      if (v.currency.quality === q && v.idleShare > 0) add(`Fonds inactifs en ${sym(data.get(v.key)!.asset)}`, v.idleShare * tvl(v.key), v.key, v.currency.reason);
    }
    L.push(`## Ce qui met de l’argent en ${q} (les ${TOP_LOW} premiers sur ${found.size})`, '', '| Marché | Montant | Vaults | Raison |', '|---|---:|---:|---|');
    for (const [k, e] of [...found].sort((a, b) => b[1].usd - a[1].usd).slice(0, TOP_LOW)) L.push(`| ${esc(k)} | ${usd(e.usd)} | ${e.vaults.size} | ${esc(e.why)} |`);
    L.push('');
  }

  const blocked = out.vaults.filter((v) => v.withdrawals.status === 'blocked');
  L.push('## Retraits bloqués (sans effet sur la lettre)', '', `${blocked.length} vault(s) dont moins de ${pct(config.withdrawals.blockedBelow.value)} est retirable, soit ${usd(sum(blocked.map((v) => tvl(v.key))))} de TVL.`, '');
  L.push(`Parts globales, pondérées par la TVL : ${QUALITIES.map((q) => `${q} ${pct(total > 0 ? sum(out.vaults.map((v) => v.shares[q] * tvl(v.key))) / total : 0)}`).join(', ')}.`);
  return L.join('\n');
}

function main() {
  const { snap, incidents, suspensions, exits } = loadInputs();
  const md = calibrate(snap, scoreSnapshot(snap, incidents, suspensions, exits, config), (cfg) => scoreSnapshot(snap, incidents, suspensions, exits, cfg));
  writeFileSync(`${DOCS}CALIBRATION.md`, `${md}\n`);
  console.log(md);
  console.log(`\n-> ${DOCS}CALIBRATION.md`);
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) main();
