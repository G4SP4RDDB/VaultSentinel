// pnpm calibrate : note le snapshot réel et écrit docs/CALIBRATION.md (aussi affiché en console).
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, type Config } from '../config.js';
import { AXES, scoreSnapshot } from '../scoring/index.js';
import { collateralLiquidityScore } from '../scoring/collateral.js';
import { median, num, pct, usd } from '../scoring/math.js';
import type { Axis, ScoreOutput, Snapshot, VaultData, VaultScore } from '../types.js';
import { checkInvariant, loadInputs } from './score.js';

const DOCS = fileURLToPath(new URL('../../../../docs/', import.meta.url));

/** USDC natif, identifié par adresse et chaîne (jamais par symbole). */
const USDC: Record<number, string> = {
  1: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
  8453: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
};
const SENSITIVITY_STEP = 0.05;

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const ruleOf = (id: string) => id.split(':')[0]!;

function gradeOrder(cfg: Config): string[] { return [...cfg.grades.boundaries.map((b) => b.grade), cfg.grades.lowest]; }

const ax = (v: VaultScore, a: Axis) => (v.axes[a] ? num(v.axes[a]!.score, 0) : '–');
const letterGap = (cfg: Config, from: string, to: string) => gradeOrder(cfg).indexOf(from) - gradeOrder(cfg).indexOf(to); // > 0 : hausse

/** Raison d'un changement de note entre deux runs : écarts d'axes pondérés et plafonds apparus ou disparus. */
function reason(before: VaultScore, after: VaultScore): string {
  const parts: string[] = [];
  const capsB = new Set(before.caps.map((c) => c.id.split(':')[0]));
  const capsA = new Set(after.caps.map((c) => c.id.split(':')[0]));
  const bindB = before.alerts.find((a) => a.axis === 'cap' && a.finalPoints > 0);
  const bindA = after.alerts.find((a) => a.axis === 'cap' && a.finalPoints > 0);
  for (const c of capsB) if (!capsA.has(c)) parts.push(`plafond ${c} disparu${bindB && bindB.id.startsWith(c!) ? ` (retirait ${num(bindB.finalPoints, 1)} pt)` : ''}`);
  for (const c of capsA) if (!capsB.has(c)) parts.push(`plafond ${c} apparu`);
  if (bindB && bindA && bindB.id === bindA.id && Math.abs(bindB.finalPoints - bindA.finalPoints) > 0.5) parts.push(`plafond ${bindA.id.split(':')[0]} : ${num(bindB.finalPoints, 1)} → ${num(bindA.finalPoints, 1)} pt retirés`);
  const contrib = (x: VaultScore, a: Axis) => (x.axes[a] ? x.axes[a]!.score * x.axes[a]!.weight : 0);
  const deltas = AXES.map((a) => ({ a, d: contrib(after, a) - contrib(before, a), from: before.axes[a]?.score ?? null, to: after.axes[a]?.score ?? null }))
    .filter((x) => Math.abs(x.d) >= 0.5).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const sc = (s: number | null) => (s === null ? 'coupé' : num(s, 0));
  for (const x of deltas) parts.push(`${config.axes[x.a].label} ${sc(x.from)} → ${sc(x.to)} (${x.d > 0 ? '+' : '−'}${num(Math.abs(x.d), 1)} pt de note)`);
  return parts.join(' ; ') || 'écarts diffus';
}

export function calibrate(snap: Snapshot, out: ScoreOutput, rerun: (cfg: Config) => ScoreOutput, before: ScoreOutput | null = null): string {
  const L: string[] = [];
  const byKey = new Map<string, VaultData>(snap.vaults.map((v) => [v.key, v]));
  const tvl = (v: VaultScore) => byKey.get(v.key)?.tvlUsd ?? 0;
  const totalTvl = out.vaults.reduce((a, v) => a + tvl(v), 0);

  L.push('# Calibration MorphoWatcher', '');
  L.push(`Généré par \`pnpm calibrate\` à partir de \`data/snapshot.json\` (snapshot du ${snap.generatedAt}, config ${out.configVersion}). Ne pas éditer à la main.`, '');
  L.push(`${out.vaults.length} vaults, ${usd(totalTvl)} de TVL, ${Object.keys(snap.markets).length} marchés, ${snap.curators.length} curateurs.`, '');
  const errs = checkInvariant(out, snap);
  L.push(`Invariant d’explicabilité (100 − Σ points = note, à 0,01 près${config.useLiquidityScores ? `, pour chacun des ${config.liquidity.presetsUsd.values.length} montants publiés, recalculés comme sur le site` : ''}) : ${errs.length === 0 ? 'vérifié pour tous les vaults' : `**${errs.length} écarts**`}.`, '');
  if (!config.useLiquidityScores) L.push(`Scores de liquidité coupés (Révision 3, R6) : pas d’axe liquidité, poids effectifs ${AXES.filter((a) => out.vaults[0]?.axes[a]).map((a) => `${config.axes[a].label} ${pct(out.vaults[0]!.axes[a]!.weight, 1)}`).join(', ')} ; pas de positions ; collatéral non stable noté sur la volatilité seule.`, '');
  L.push('Sources :', '');
  for (const s of snap.sources) L.push(`- ${s.id} : ${s.status}${s.note ? ` (${esc(s.note)})` : ''}`);
  L.push('');

  // 1. Distribution
  L.push('## Distribution des notes', '');
  L.push('| Lettre | Vaults | Part | TVL | Part de la TVL |', '|---|---:|---:|---:|---:|');
  for (const g of gradeOrder(config)) {
    const vs = out.vaults.filter((v) => v.grade === g);
    const t = vs.reduce((a, v) => a + tvl(v), 0);
    L.push(`| ${g} | ${vs.length} | ${pct(vs.length / Math.max(1, out.vaults.length))} | ${usd(t)} | ${pct(totalTvl > 0 ? t / totalTvl : 0)} |`);
  }
  L.push('');
  L.push('| Axe | Moyenne | Médiane | Min | Max |', '|---|---:|---:|---:|---:|');
  for (const a of AXES) {
    const xs = out.vaults.map((v) => v.axes[a]?.score).filter((x): x is number => x !== undefined);
    if (xs.length === 0) { L.push(`| ${config.axes[a].label} | coupé | – | – | – |`); continue; }
    L.push(`| ${config.axes[a].label} | ${num(xs.reduce((p, c) => p + c, 0) / xs.length, 1)} | ${num(median(xs), 1)} | ${num(Math.min(...xs), 1)} | ${num(Math.max(...xs), 1)} |`);
  }
  const scores = out.vaults.map((v) => v.score);
  L.push(`| **Note finale** | ${num(scores.reduce((p, c) => p + c, 0) / scores.length, 1)} | ${num(median(scores), 1)} | ${num(Math.min(...scores), 1)} | ${num(Math.max(...scores), 1)} |`, '');

  // 1 bis. Selon le montant déposé
  const presets = out.vaults.some((v) => v.positions.length > 0) ? config.liquidity.presetsUsd.values : [];
  if (presets.length > 0) {
  L.push('## Distribution selon le montant déposé', '');
  L.push(`La note publiée est celle d’un dépôt de ${usd(config.liquidity.referenceUsd.value)}.`, '');
  L.push(`| Lettre | ${presets.map((p) => usd(p)).join(' | ')} |`, `|---|${presets.map(() => '---:').join('|')}|`);
  for (const g of gradeOrder(config)) L.push(`| ${g} | ${presets.map((_, i) => out.vaults.filter((v) => v.positions[i]?.grade === g).length).join(' | ')} |`);
  L.push(`| Liquidité médiane | ${presets.map((_, i) => num(median(out.vaults.map((v) => v.positions[i]!.liquidityScore)), 1)).join(' | ')} |`);
  L.push(`| Dépôt > TVL | ${presets.map((p) => out.vaults.filter((v) => (byKey.get(v.key)?.tvlUsd ?? Infinity) < p).length).join(' | ')} |`, '');
  }

  // 2. Plus gros vaults USDC
  L.push('## Les 15 plus gros vaults USDC (V1 et V2, Ethereum et Base)', '');
  const usdc = out.vaults.filter((v) => {
    const d = byKey.get(v.key);
    return d && USDC[d.chainId] && d.asset === `${d.chainId}:${USDC[d.chainId]}`;
  }).sort((a, b) => tvl(b) - tvl(a)).slice(0, 15);
  L.push(`| Vault | V | Chaîne | TVL | Note | Lettre | Collat. | Liq. | Rdt | Cur. | Plafonds |${presets.map((p) => ` ${usd(p)} |`).join('')}`, `|---|---|---:|---:|---:|---|---:|---:|---:|---:|---|${presets.map(() => '---|').join('')}`);
  for (const v of usdc) {
    const d = byKey.get(v.key)!;
    const binding = v.alerts.find((a) => a.axis === 'cap' && a.finalPoints > 0);
    const caps = v.caps.map((c) => `${c.max}${binding?.id === c.id ? ' (actif)' : ''}`).join(', ') || '–';
    L.push(`| ${esc(d.name)} | ${d.version} | ${d.chainId} | ${usd(tvl(v))} | ${num(v.score, 1)} | ${v.grade} | ${ax(v, 'collateral')} | ${ax(v, 'liquidity')} | ${ax(v, 'yield')} | ${ax(v, 'curator')} | ${caps} |${v.positions.map((p) => ` ${num(p.score, 1)} ${p.grade} |`).join('')}`);
  }
  L.push('');
  for (const v of usdc) {
    const d = byKey.get(v.key)!;
    L.push(`**${esc(d.name)}** (${v.key}, ${v.grade}, ${num(v.score, 1)}) : 3 principales alertes`, '');
    for (const a of v.alerts.slice(0, 3)) L.push(`- −${num(a.finalPoints, 2)} pt : ${esc(a.message)}`);
    L.push('');
  }

  // 2 bis. Avant / après
  if (before) {
    const bBy = new Map(before.vaults.map((v) => [v.key, v]));
    L.push('## Avant / après', '');
    L.push(`Avant : \`scores.json\` du snapshot ${before.generatedAt} (config ${before.configVersion}). Après : ce document (snapshot ${out.generatedAt}, config ${out.configVersion}).${before.generatedAt !== out.generatedAt ? ' **Snapshots différents : une partie des écarts vient des données.**' : ''}`, '');
    L.push('| Lettre | Avant : vaults (TVL) | Après : vaults (TVL) |', '|---|---:|---:|');
    const tvlOf = (vs: VaultScore[]) => usd(vs.reduce((x, v) => x + tvl(v), 0));
    for (const g of gradeOrder(config)) {
      const b = before.vaults.filter((v) => v.grade === g);
      const a = out.vaults.filter((v) => v.grade === g);
      L.push(`| ${g} | ${b.length} (${tvlOf(b)}) | ${a.length} (${tvlOf(a)}) |`);
    }
    L.push('');
    L.push('| Vault | V | Chaîne | TVL | Avant | Après | Raison |', '|---|---|---:|---:|---|---|---|');
    for (const v of usdc) {
      const d = byKey.get(v.key)!;
      const b = bBy.get(v.key);
      L.push(`| ${esc(d.name)} | ${d.version} | ${d.chainId} | ${usd(tvl(v))} | ${b ? `${num(b.score, 1)} ${b.grade}` : 'absent'} | ${num(v.score, 1)} ${v.grade} | ${b ? esc(reason(b, v)) : '–'} |`);
    }
    L.push('');
    for (const [title, dir] of [['Vaults qui montent de deux lettres ou plus', 1], ['Vaults qui baissent de deux lettres ou plus', -1]] as const) {
      const moved = out.vaults.filter((v) => { const b = bBy.get(v.key); return b && dir * letterGap(config, b.grade, v.grade) >= 2; }).sort((a, b) => tvl(b) - tvl(a));
      L.push(`### ${title} (${moved.length})`, '');
      if (moved.length === 0) { L.push('Aucun.', ''); continue; }
      L.push('| Vault | Chaîne | TVL | Avant | Après | Raison |', '|---|---:|---:|---|---|---|');
      for (const v of moved) {
        const b = bBy.get(v.key)!;
        L.push(`| ${esc(byKey.get(v.key)?.name ?? v.key)} | ${byKey.get(v.key)?.chainId ?? ''} | ${usd(tvl(v))} | ${num(b.score, 1)} ${b.grade} | ${num(v.score, 1)} ${v.grade} | ${esc(reason(b, v))} |`);
      }
      L.push('');
    }
    // RockawayX USDC Yield : plafond F (strUSD noté F par Pharos), conservé puisque Pharos reste dans le calcul.
    const rx = out.vaults.filter((v) => /rockawayx usdc yield/i.test(byKey.get(v.key)?.name ?? ''));
    for (const v of rx) {
      const b = bBy.get(v.key);
      const capsTxt = (x: VaultScore) => x.caps.map((c) => `${c.max} (${c.message})`).join(' ; ') || 'aucun';
      L.push(`**${esc(byKey.get(v.key)!.name)}** (${v.key}) : avant ${b ? `${num(b.score, 1)} ${b.grade}, plafonds : ${esc(capsTxt(b))}` : 'absent'} ; après ${num(v.score, 1)} ${v.grade}, plafonds : ${esc(capsTxt(v))}. ${config.usePharos ? 'Pharos reste dans le calcul (usePharos = true) : le plafond « actif défaillant » dû à la note F de strUSD est conservé.' : 'Pharos est hors du calcul : le plafond dû à la seule note F de strUSD disparaît.'}`, '');
    }
  }

  // 3. Sensibilité aux poids
  L.push('## Sensibilité aux poids des axes', '');
  L.push(`Chaque poids est augmenté puis diminué de ${num(SENSITIVITY_STEP, 2)} ; les poids sont renormalisés pour sommer à 1.`, '');
  L.push('| Axe | Poids | Variation | Écart moyen de note | Écart max | Lettres changées |', '|---|---:|---:|---:|---:|---:|');
  const base = new Map(out.vaults.map((v) => [v.key, v]));
  for (const a of AXES) {
    if (!out.vaults[0]?.axes[a]) continue; // axe coupé
    for (const sgn of [1, -1]) {
      const cfg = structuredClone(config) as Config;
      cfg.axes[a as Axis].weight.value = Math.max(0, cfg.axes[a as Axis].weight.value + sgn * SENSITIVITY_STEP);
      const o = rerun(cfg);
      let sumAbs = 0, maxAbs = 0, changed = 0;
      for (const v of o.vaults) {
        const b = base.get(v.key)!;
        const dlt = Math.abs(v.score - b.score);
        sumAbs += dlt; maxAbs = Math.max(maxAbs, dlt);
        if (v.grade !== b.grade) changed++;
      }
      L.push(`| ${config.axes[a].label} | ${num(config.axes[a].weight.value, 2)} | ${sgn > 0 ? '+' : '−'}${num(SENSITIVITY_STEP, 2)} | ${num(sumAbs / o.vaults.length, 2)} | ${num(maxAbs, 2)} | ${changed} |`);
    }
  }
  L.push('');

  // 3 quinquies. Collatéraux : non stables (liquidité + volatilité) et stables (note de stabilité)
  {
    const N = config.collateral.nonStable;
    type Row = { sym: string; chain: number; stable: boolean; grade: string; total: number | null; vol: string; volUsd: number | null; ratio: number | null; liq: number | null; volat: number | null; annual: number | null; score: number | null; supply: number; notRated: string | null };
    const rows = new Map<string, Row>();
    for (const v of out.vaults) for (const m of v.markets) {
      if (!m.collateralScore) continue;
      const md = snap.markets[m.market];
      const a = md?.collateral ? snap.assets[md.collateral] : undefined;
      if (!md || !a) continue;
      const supply = md.supplyUsd ?? 0;
      const prev = rows.get(a.key);
      if (prev && prev.supply >= supply) continue;
      const vs = a.volume;
      const volTxt = !vs ? 'absent du snapshot' : vs.status === 'none' ? 'aucun' : vs.usd24h === null ? vs.status : `${usd(vs.usd24h)}${vs.status !== 'ok' ? ` (${vs.status})` : ''}${vs.source === 'dexscreener' ? ' (DEX)' : ''}`;
      const grade = a.isStablecoin ? (a.pharos ? `${a.pharos.grade ?? 'non noté'}${a.pharos.dewsBand ? ` / ${a.pharos.dewsBand}` : ''}` : 'non couvert') : '';
      rows.set(a.key, { sym: a.symbol, chain: a.chainId, stable: a.isStablecoin, grade, total: a.collateralTotalUsd ?? null, vol: volTxt, ratio: m.collateralScore.ratio, liq: m.collateralScore.liquidity, volat: m.collateralScore.volatility, annual: m.collateralScore.annualVol, score: m.collateralScore.score, supply, volUsd: vs?.usd24h ?? null,
        notRated: m.alerts.find((x) => x.id.startsWith('collateral.collateral-not-rated'))?.message.replace(/^[^:]*: /, '').replace(/ → .*$/, '') ?? null });
    }
    const f = (x: number | null, d = 0) => (x === null ? '–' : num(x, d));
    const ratioTxt = (r: number | null) => (r === null ? '–' : num(r, r >= 10 ? 0 : 2));
    const nonStable = [...rows.values()].filter((r) => !r.stable).sort((x, y) => (y.total ?? 0) - (x.total ?? 0));
    const stable = [...rows.values()].filter((r) => r.stable).sort((x, y) => (y.total ?? 0) - (x.total ?? 0));
    if (config.useCollateralLiquidity) {
      L.push('## Collatéraux non stables : volume et dépôt / volume (R8)', '');
      L.push(`Note = ${num(N.volumeWeight.value * 100, 0)} % part volume + ${num(N.ratioWeight.value * 100, 0)} % part dépôt / volume. Part volume = 100 × log10(volume 24 h / ${usd(N.volumeFloorUsd.value)}) / log10(${usd(N.volumeCeilingUsd.value)} / ${usd(N.volumeFloorUsd.value)}), bornée 0-100. Part dépôt / volume = 100 × 0,5^((R / ${num(N.ratioHalfDays.value, 0)})^${num(N.ratioCurveExponent.value, 1)}), R = collatéral total / volume 24 h. Pénalité de marché = ${num(N.maxPenalty.value, 0)} × (1 − note / 100). Volatilité : donnée seulement. PT Pendle et volume non fiable : « Not rated », 0 point.`, '');
      const totalVal = nonStable.reduce((a, r) => a + (r.total ?? 0), 0);
      const rated = nonStable.filter((r) => r.score !== null);
      const nr = nonStable.filter((r) => r.score === null);
      const val = (xs: Row[]) => usd(xs.reduce((a, r) => a + (r.total ?? 0), 0));
      L.push(`${nonStable.length} collatéraux non stables, ${usd(totalVal)} déposés : ${rated.length} notés (${val(rated)}), ${nr.length} « Not rated » (${val(nr)}).`, '');
      L.push('| Actif | Chaîne | Collatéral total | Volume 24 h | R (jours) | Part volume | Part dépôt / volume | Note | Volatilité annualisée (info) |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
      for (const r of nonStable) {
        const parts = r.score !== null && r.volUsd !== null && r.ratio !== null ? collateralLiquidityScore(config, r.volUsd, r.ratio) : null;
        L.push(`| ${esc(r.sym)} | ${r.chain} | ${r.total === null ? '–' : usd(r.total)} | ${r.vol} | ${ratioTxt(r.ratio)} | ${parts ? num(parts.volumePart, 0) : '–'} | ${parts ? num(parts.ratioPart, 0) : '–'} | ${r.score === null ? `Not rated (${esc(r.notRated ?? '?')})` : num(r.score, 0)} | ${r.annual === null ? '–' : pct(r.annual)} |`);
      }
      L.push('');
    } else {
    L.push('## Collatéraux non stables : liquidité et volatilité', '');
    L.push(`Note = ${num(N.liquidityWeight.value * 100, 0)} % liquidité + ${num(N.volatilityWeight.value * 100, 0)} % volatilité. Liquidité = 100 × 0,5^((R / ${num(N.liquidityHalfRatio.value, 1)})^${num(N.ratioExponent.value, 1)}), R = collatéral total / volume 24 h. Volatilité = 100 × 0,5^(V / ${num(N.volatilityHalf.value, 1)}), V = pire volatilité annualisée 90 / 365 jours du ratio contre l’actif prêté (ici, celle du plus gros marché utilisant l’actif).`, '');
    const totalVal = nonStable.reduce((a, r) => a + (r.total ?? 0), 0);
    const under20 = nonStable.filter((r) => r.liq !== null && r.liq < 20).reduce((a, r) => a + (r.total ?? 0), 0);
    L.push(`${nonStable.length} collatéraux non stables, ${usd(totalVal)} déposés ; ${pct(totalVal > 0 ? under20 / totalVal : 0)} de cette valeur a une note de liquidité inférieure à 20/100.`, '');
    L.push('| Actif | Chaîne | Collatéral total | Volume 24 h | R | Liquidité | Volatilité annualisée | Volatilité | Note |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const r of nonStable) L.push(`| ${esc(r.sym)} | ${r.chain} | ${r.total === null ? '–' : usd(r.total)} | ${r.vol} | ${ratioTxt(r.ratio)} | ${f(r.liq)} | ${r.annual === null ? '–' : pct(r.annual)} | ${f(r.volat)} | ${f(r.score)} |`);
    L.push('');
    }
    L.push('## Collatéraux stables : note de stabilité (Pharos)', '');
    L.push('Note de stabilité seule ; volume, ratio et volatilité affichés pour information, sans points.', '');
    L.push('| Actif | Chaîne | Note / DEWS | Collatéral total | Volume 24 h | R (info) | Volatilité annualisée (info) |', '|---|---:|---|---:|---:|---:|---:|');
    for (const r of stable) L.push(`| ${esc(r.sym)} | ${r.chain} | ${esc(r.grade)} | ${r.total === null ? '–' : usd(r.total)} | ${r.vol} | ${ratioTxt(r.ratio)} | ${r.annual === null ? '–' : pct(r.annual)} |`);
    L.push('');

    // Actifs dont la note de volatilité seule peut tromper (R6) : prix quasi fixe (VNI mise à jour lentement,
    // jeton à échéance) et peu ou pas d'échanges.
    if (!config.useCollateralLiquidity) {
      const nav = nonStable.filter((r) => r.annual !== null && r.annual < 0.1 && (r.ratio === null || r.ratio > 10)).sort((x, y) => (y.total ?? 0) - (x.total ?? 0));
      L.push('### Collatéraux non stables dont la note de volatilité seule peut tromper', '');
      L.push('Volatilité annualisée inférieure à 10 % (note de volatilité ≥ 92) et volume nul, inconnu ou inférieur au dixième du collatéral déposé (R > 10). Typiquement des fonds tokenisés dont le prix est une valeur liquidative mise à jour lentement, ou des jetons à échéance (PT) : peu volatils par construction, difficiles à vendre. Sans score de liquidité, rien ne les pénalise.', '');
      if (nav.length === 0) L.push('Aucun.', '');
      else {
        L.push('| Actif | Chaîne | Collatéral total | Volume 24 h | R | Volatilité annualisée | Note (volatilité) |', '|---|---:|---:|---:|---:|---:|---:|');
        for (const r of nav) L.push(`| ${esc(r.sym)} | ${r.chain} | ${r.total === null ? '–' : usd(r.total)} | ${r.vol} | ${ratioTxt(r.ratio)} | ${pct(r.annual!)} | ${f(r.score)} |`);
        L.push('');
      }
    }

    if (config.useLiquidityScores) {
    // Sensibilité : exposant 0,5 / 1 × ratio de demi-note 1 / 3.
    const combos: { e: number; h: number }[] = [{ e: 0.5, h: 1 }, { e: 0.5, h: 3 }, { e: 1, h: 1 }, { e: 1, h: 3 }];
    const label = (c: { e: number; h: number }) => `exp ${num(c.e, 1)}, halfRatio ${c.h}`;
    const runs = combos.map((c) => {
      if (c.e === N.ratioExponent.value && c.h === N.liquidityHalfRatio.value) return out;
      const cfg = structuredClone(config) as Config;
      cfg.collateral.nonStable.ratioExponent.value = c.e;
      cfg.collateral.nonStable.liquidityHalfRatio.value = c.h;
      return rerun(cfg);
    });
    L.push('### Sensibilité de la liquidité : ratioExponent 0,5 / 1, halfRatio 1 / 3', '');
    L.push('Note de liquidité selon R (' + combos.map(label).join(' | ') + ') : ' + [0.05, 0.3, 1, 3, 5.7, 17, 36].map((R) => `R ${num(R, 2)} → ${combos.map((c) => num(100 * 0.5 ** ((R / c.h) ** c.e), 0)).join(' / ')}`).join(' ; ') + '.', '');
    L.push(`| Lettre | ${combos.map((c) => `${label(c)} : vaults (TVL)`).join(' | ')} |`, `|---|${combos.map(() => '---:').join('|')}|`);
    for (const g of gradeOrder(config)) L.push(`| ${g} | ${runs.map((o) => { const vs = o.vaults.filter((v) => v.grade === g); return `${vs.length} (${usd(vs.reduce((a, v) => a + tvl(v), 0))})`; }).join(' | ')} |`);
    L.push('');
    L.push(`| Vault | V | Chaîne | TVL | ${combos.map(label).join(' | ')} |`, `|---|---|---:|---:|${combos.map(() => '---').join('|')}|`);
    for (const v of usdc) {
      const d = byKey.get(v.key)!;
      L.push(`| ${esc(d.name)} | ${d.version} | ${d.chainId} | ${usd(tvl(v))} | ${runs.map((o) => { const x = o.vaults.find((y) => y.key === v.key)!; return `${num(x.score, 1)} ${x.grade}`; }).join(' | ')} |`);
    }
    L.push('');
    }
  }

  // 3 sexies. Plafonds R9 : collatéral « Not rated » et retraits suspendus
  {
    L.push('## Plafonds R9 : collatéral non noté et retraits suspendus', '');
    for (const [id, what] of [['cap.collateral-not-rated', 'Collatéral non stable « Not rated » (plafond B+)'], ['cap.withdrawals-suspended', 'Retraits suspendus (plafond C+)']] as const) {
      const capped = out.vaults.filter((v) => v.caps.some((c) => c.id === id)).sort((a, b) => tvl(b) - tvl(a));
      const below = out.vaults.filter((v) => !v.caps.some((c) => c.id === id) && v.alerts.some((a) => a.id === id && !a.message.includes('data unavailable')));
      L.push(`### ${what}`, '');
      L.push(`${capped.length} vaults au-dessus du seuil (${usd(capped.reduce((a, v) => a + tvl(v), 0))}), ${below.length} sous le seuil (alerte sans point).`, '');
      if (capped.length > 0) {
        L.push('| Vault | Chaîne | TVL | Note brute | Note | Points du plafond | Détail |', '|---|---:|---:|---:|---:|---:|---|');
        for (const v of capped) {
          const d = byKey.get(v.key)!;
          const a = v.alerts.find((x) => x.id === id)!;
          L.push(`| ${esc(d.name)} | ${d.chainId} | ${usd(tvl(v))} | ${num(v.rawScore, 1)} | ${num(v.score, 1)} ${v.grade} | ${num(a.finalPoints, 1)} | ${esc(a.message.slice(0, 160))} |`);
        }
        L.push('');
      }
    }
  }

  // 3 ter. Vaults majoritairement en idle
  {
    const idleV = out.vaults.filter((v) => (byKey.get(v.key)?.idleShare ?? 0) >= 0.5).sort((a, b) => tvl(b) - tvl(a));
    L.push('## Vaults à 50 % d’idle ou plus', '');
    L.push('Leur note de collatéral décrit le cash d’aujourd’hui, pas les marchés vers lesquels le curateur peut allouer.', '');
    if (idleV.length === 0) L.push('Aucun.', '');
    else {
      L.push('| Vault | V | Chaîne | TVL | Idle | Collat. | Note | Lettre |', '|---|---|---:|---:|---:|---:|---:|---|');
      for (const v of idleV) {
        const d = byKey.get(v.key)!;
        L.push(`| ${esc(d.name)} | ${d.version} | ${d.chainId} | ${usd(tvl(v))} | ${pct(d.idleShare)} | ${ax(v, 'collateral')} | ${num(v.score, 1)} | ${v.grade} |`);
      }
      L.push('');
    }
  }

  // 4. Plafonds
  L.push('## Plafonds : déclenchés et actifs', '');
  L.push('| Plafond | Vaults concernés | Plafond actif (retire des points) | Points retirés (moyenne quand actif) |', '|---|---:|---:|---:|');
  const capStats = new Map<string, { trig: number; bind: number; pts: number }>();
  for (const v of out.vaults) for (const c of v.caps) {
    const s = capStats.get(ruleOf(c.id)) ?? { trig: 0, bind: 0, pts: 0 };
    s.trig++;
    const al = v.alerts.find((a) => a.id === c.id);
    if (al && al.finalPoints > 0) { s.bind++; s.pts += al.finalPoints; }
    capStats.set(ruleOf(c.id), s);
  }
  for (const [id, s] of [...capStats].sort((x, y) => y[1].trig - x[1].trig)) L.push(`| ${id} | ${s.trig} | ${s.bind} | ${s.bind ? num(s.pts / s.bind, 1) : '–'} |`);
  if (capStats.size === 0) L.push('| aucun | 0 | 0 | – |');
  L.push('');
  const mcap = new Map<string, { trig: number; bind: number }>();
  const seen = new Set<string>();
  for (const v of out.vaults) for (const m of v.markets) for (const a of m.alerts) {
    if (!a.id.includes('.cap-')) continue;
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    const s = mcap.get(ruleOf(a.id)) ?? { trig: 0, bind: 0 };
    s.trig++; if (a.axisPoints > 0) s.bind++;
    mcap.set(ruleOf(a.id), s);
  }
  L.push('Plafonds de marché (marchés distincts) :', '');
  L.push('| Plafond | Marchés concernés | Actif |', '|---|---:|---:|');
  for (const [id, s] of mcap) L.push(`| ${id} | ${s.trig} | ${s.bind} |`);
  if (mcap.size === 0) L.push('| aucun | 0 | 0 |');
  L.push('');

  // 5. Fréquence des pénalités
  L.push('## Fréquence des règles', '');
  L.push('Pour repérer les pénalités qui frappent tout le monde ou personne. « Vaults touchés » : au moins une alerte de la règle retirant des points.', '');
  L.push('| Règle | Vaults touchés | Part | Points moyens retirés (vaults touchés) | Alertes « indisponible » |', '|---|---:|---:|---:|---:|');
  const rules = new Map<string, { hit: number; pts: number; unav: number }>();
  for (const v of out.vaults) {
    const perRule = new Map<string, { pts: number; unav: boolean }>();
    for (const a of v.alerts) {
      const r = ruleOf(a.id);
      const e = perRule.get(r) ?? { pts: 0, unav: false };
      e.pts += a.finalPoints; if (a.message.includes('data unavailable')) e.unav = true;
      perRule.set(r, e);
    }
    for (const [r, e] of perRule) {
      const s = rules.get(r) ?? { hit: 0, pts: 0, unav: 0 };
      if (e.pts > 0) { s.hit++; s.pts += e.pts; }
      if (e.unav) s.unav++;
      rules.set(r, s);
    }
  }
  for (const [r, s] of [...rules].sort((x, y) => y[1].hit - x[1].hit)) {
    L.push(`| ${r} | ${s.hit} | ${pct(s.hit / out.vaults.length)} | ${s.hit ? num(s.pts / s.hit, 2) : '–'} | ${s.unav} |`);
  }
  L.push('');

  // 6. Stablecoins non couverts
  L.push('## Stablecoins non couverts par Pharos', '');
  if (snap.uncoveredStablecoins.length === 0) L.push('Aucun.', '');
  else {
    L.push('| Actif | Clé | Exposition |', '|---|---|---:|');
    for (const u of [...snap.uncoveredStablecoins].sort((a, b) => b.exposureUsd - a.exposureUsd)) L.push(`| ${esc(u.symbol)} | ${u.key} | ${usd(u.exposureUsd)} |`);
    L.push('');
  }
  return L.join('\n');
}

function main() {
  const { snap, incidents, suspensions } = loadInputs();
  const out = scoreSnapshot(snap, incidents, config, suspensions);
  // Notes « avant » optionnelles (CALIBRATION_BEFORE=chemin vers un scores.json antérieur).
  const bp = process.env['CALIBRATION_BEFORE'];
  const before = bp && existsSync(bp) ? (JSON.parse(readFileSync(bp, 'utf8')) as ScoreOutput) : null;
  const md = calibrate(snap, out, (cfg) => scoreSnapshot(snap, incidents, cfg, suspensions), before);
  writeFileSync(`${DOCS}CALIBRATION.md`, `${md}\n`);
  console.log(md);
  console.log(`\n-> ${DOCS}CALIBRATION.md`);
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) main();
