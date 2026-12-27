# MorphoWatcher

Notes de risque, de A+ à F, des vaults [Morpho](https://morpho.org) sur Ethereum et Base.

Chaque vault part de 100. Trois axes (collatéral, rendement, curateur) retirent des points ; chaque point retiré correspond à une alerte lisible, et la page du vault montre le calcul complet : `100 − Σ points = note`, plafonds compris. Le site est statique, en anglais, sans traceur ni police externe.

La liquidité n’est pas notée pour l’instant (`config.useLiquidityScores = false`, Révision 3, R6) : les poids des trois autres axes sont ramenés à 100 % (collatéral 35/75, rendement 20/75, curateur 20/75), la note ne dépend plus du montant déposé et le site n’a plus de sélecteur de position. Le montant retirable et l’utilisation restent affichés comme données, sans points. Une bonne note ne dit donc rien de la vitesse à laquelle on peut retirer.

Ceci n’est pas un conseil financier. Projet indépendant, sans lien avec Morpho.

## Commandes

Node 22 et pnpm (version fixée par `packageManager` dans `package.json`). Sans pnpm installé : `npx -y pnpm@12 <commande>`.

```sh
pnpm install
pnpm run fetch      # collecte -> data/snapshot.json  (« run » obligatoire, voir plus bas)
pnpm run score      # notation -> data/scores.json
pnpm run build      # site statique -> apps/web/dist
pnpm run test       # tests de tous les paquets
pnpm run typecheck  # TypeScript strict, site compris (astro check)
```

**`pnpm run fetch`, jamais `pnpm fetch`** : `pnpm fetch` est une commande native de pnpm qui masque le script, ne fait rien et sort en succès.

Site en local : `pnpm --filter web run dev`, ou `pnpm --filter web run preview` après un build.

Variables du build du site :

| Variable | Rôle | Défaut |
| --- | --- | --- |
| `MW_DATA_DIR` | dossier contenant `snapshot.json`, `scores.json`, `incidents.json` | `data/` à la racine |
| `MW_BASE` | sous-chemin de publication, par ex. `/morphowatcher/` | `/` |
| `MW_SITE` | URL publique du site (facultative) | aucune |

Le build échoue avec un message explicite si un fichier de données manque, est illisible, ou si `scores.json` ne correspond pas à `snapshot.json`. Il n’existe aucune donnée de repli.

## Arborescence

```
packages/core/        collecte, normalisation et scoring (TypeScript)
  src/config.ts       tous les paramètres du scoring ; la page Méthodologie en est générée
  src/types.ts        contrat des données (voir docs/ARCHITECTURE.md)
apps/web/             site Astro 100 % statique
  src/lib/            lecture des données, formatage, liens validés, décomposition de la note
  src/pages/          vaults, vaults/{chaîne}/{adresse}, curators, dependencies, collateral, methodology
  test/               tests du site (vitest)
data/
  incidents.json      registre éditorial des incidents, sources citées
  history/prices/     historique de prix versionné, complété à chaque exécution
  cache/              cache HTTP (non versionné, conservé entre exécutions par la CI)
  snapshot.json       sortie de fetch
  scores.json         sortie de score
docs/ARCHITECTURE.md  contrat entre les modules et règles de scoring
.github/workflows/    ci.yml (pull requests), daily.yml (mise à jour quotidienne et publication)
```

## Sources

- **API REST Morpho** (`api.morpho.org`) : vaults V1 et V2, allocations, marchés, positions des emprunteurs, oracles, curateurs.
- **API GraphQL Morpho** : historique de prix (amorçage), avertissements Morpho, type d’oracle, part des rewards.
- **Pharos** (`pharos.watch`, licence MIT) : notes de stabilité des stablecoins, DEWS, depegs. Merci à ses auteurs. Elles ne sont pas auditées par MorphoWatcher. Sur le site, le nom de Pharos et les liens vers la fiche de chaque stablecoin n’apparaissent que sur la page Collateral ; ailleurs, ces notes apparaissent comme « note de stabilité, source externe ». `apps/web/scripts/check-names.mjs` fait échouer le build si le nom apparaît sur une autre page.
- **CoinGecko** et **DexScreener** : volume d’échange sur 24 h de chaque collatéral (affiché à titre d’information, sans points, tant que la liquidité n’est pas notée).
- **KyberSwap** : quotes de slippage pour la sortie du collatéral, affichées à titre d’information (sans effet sur la note).
- **Registre d’incidents** (`data/incidents.json`) : éditorial, chaque entrée cite ses sources.

L’état de chaque source à la date des données est affiché sur la page Méthodologie.

## Limites

- L’API GraphQL Morpho ferme le **31 janvier 2027**. Ensuite, les avertissements Morpho, le type d’oracle et les rewards deviennent indisponibles (« n. d. » sur le site, pénalité « donnée indisponible » dans le scoring). L’historique de prix continue par ajout quotidien depuis l’API REST.
- **Ethereum et Base seulement.**
- Les collatéraux stables sont notés par leur note de stabilité (Pharos, quotidienne, non auditée par nous) ; les autres par leur seule volatilité (le volume d’échange est affiché sans être noté).
- Les stablecoins absents de Pharos sont listés comme « non couverts » et pénalisés comme tels.
- La liquidité n’est pas notée pour l’instant : une bonne note ne dit rien de la vitesse de retrait ; en panique, même une petite position peut rester bloquée si le vault n’a presque rien de retirable.
- Le registre d’incidents n’est pas exhaustif.

## Publier sur GitHub Pages

1. Dans le dépôt : *Settings → Pages → Build and deployment → Source* : **GitHub Actions**.
2. Le workflow `daily.yml` tourne chaque jour à 05:23 UTC ; on peut le lancer à la main depuis l’onglet *Actions* (*Run workflow*).
3. Le site est construit pour `/<nom-du-dépôt>/`. Pour un domaine propre ou un dépôt `<user>.github.io`, créer la variable de dépôt `MW_BASE` = `/` (*Settings → Secrets and variables → Actions → Variables*), et éventuellement `MW_SITE`.
4. Facultatif : clé d’API Pharos. Sans elle, Pharos est interrogé en accès public, comme avant. Pour l’utiliser, créer le secret de dépôt `PHAROS_API_KEY` (*Settings → Secrets and variables → Actions → Secrets → New repository secret*). `daily.yml` ne le passe qu’à l’étape `pnpm run fetch`, qui ne l’envoie qu’à `api.pharos.watch` (en-tête `x-api-key`, jamais à un autre hôte ni sur une redirection vers un autre hôte). La clé est limitée à 60 requêtes/min pour tous ses utilisateurs ; MorphoWatcher se limite à 40/min. En local, la mettre dans `.env` à la racine (`PHAROS_API_KEY=…`, fichier ignoré par git, `chmod 600`) : `pnpm run fetch` le charge s’il existe. Elle n’est écrite ni dans le cache, ni dans les journaux, ni dans les fixtures.
5. Le job `commit-history` pousse `data/history/prices` sur la branche par défaut avec le `GITHUB_TOKEN`. Si la branche est protégée ou si l’organisation limite les jetons en lecture seule (*Settings → Actions → General → Workflow permissions*), ce push échoue : autoriser l’écriture ou adapter la protection.

Déroulé de `daily.yml` : install, tests, `pnpm run fetch`, `pnpm run score`, build, publication, puis commit de l’historique de prix. Si une étape échoue (fetch compris), rien n’est publié et le site précédent reste en ligne. Permissions minimales par job : lecture pour le build, `pages: write` et `id-token: write` pour la publication, `contents: write` pour le seul job de commit, qui n’exécute aucune dépendance npm.

`ci.yml` lance typecheck et tests sur chaque pull request.
