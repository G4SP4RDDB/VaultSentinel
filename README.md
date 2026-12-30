# MorphoWatcher

Notes de risque, de A à E, des vaults [Morpho](https://morpho.org) sur Ethereum et Base, pour un particulier qui n’a pas le temps d’étudier chaque vault.

Chaque marché est de qualité haute, moyenne ou basse selon trois vérifications (actif en collatéral, perte en cas de krach, oracle), ou « Ungraded » si les données manquent. Chaque vault a trois axes sur 100 : qualité du collatéral (60 %), curateur (25 %), oracle (15 %). Leur moyenne donne la lettre, qui n’est jamais meilleure que celle du collatéral ou de l’oracle. Un curateur à 60 ou moins retire ensuite une lettre (E reste E ; curateur « Ungraded » : aucun effet). Au-delà de 20 % d’argent non noté, le vault n’a pas de lettre. Ces poids sont une proposition ; poids et seuils se règlent dans `packages/core/src/config.ts`.

Chaque marché a aussi sa propre lettre, la pire de quatre composantes : risque de bad debt (selon la LLTV, la pire baisse d’un jour et le coût de vente), qualité du collatéral, oracle, actif prêté. La note des vaults suit une méthode distincte et n’en dépend pas.

Le rendement et la liquidité n’ont aucun effet sur la note ; les retraits bloqués sont signalés à part. Le site est statique, en anglais, sans traceur ni police externe.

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
| `MW_DATA_DIR` | dossier contenant `snapshot.json`, `scores.json`, `incidents.json`, `suspensions.json`, `exits.json` | `data/` à la racine |
| `MW_BASE` | sous-chemin de publication, par ex. `/morphowatcher/` | `/` |
| `MW_SITE` | URL publique du site (facultative) | aucune |

Le build échoue avec un message explicite si un fichier de données manque, est illisible, ou si `scores.json` ne correspond pas à `snapshot.json`. Il n’existe aucune donnée de repli.

## Arborescence

```
packages/core/        collecte, normalisation et scoring (TypeScript)
  src/config.ts       tous les paramètres du scoring ; la page Méthodologie y lit ses chiffres
  src/types.ts        contrat des données (voir docs/ARCHITECTURE.md)
apps/web/             site Astro 100 % statique
  src/lib/            lecture des données, formatage, liens validés, logos, textes des fiches
  src/pages/          vaults, vaults/{chaîne}/{adresse}, markets, markets/{chaîne}/{marketId}, curators, dependencies, collateral, methodology, positions
  test/               tests du site (vitest)
data/
  incidents.json      registre éditorial des incidents, sources citées
  suspensions.json    registre des retraits suspendus, sources citées
  exits.json          registre des sorties hors du marché local (rachat, pont), sources citées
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
- **Pharos** (`pharos.watch`, licence MIT) : notes de stabilité des stablecoins, DEWS, depegs. Merci à ses auteurs. Elles ne sont pas auditées par MorphoWatcher. Sur le site, le nom de Pharos et les liens vers la fiche de chaque stablecoin n’apparaissent que sur les pages Collateral ; ailleurs, le site parle seulement de « note de stabilité ». `apps/web/scripts/check-names.mjs` fait échouer le build si le nom apparaît sur une autre page.
- **CoinGecko** et **DexScreener** : volume d’échange sur 24 h de chaque collatéral (entre dans la profondeur de marché des actifs non stables).
- **KyberSwap** : quotes de slippage pour la vente du collatéral, utilisées dans la note des marchés (coût de vente), pas dans celle des vaults.
- **Registres** (`data/incidents.json`, `data/suspensions.json`, `data/exits.json`) : tenus à la main, chaque entrée cite ses sources.

Une source indisponible à la date des données est signalée sur la page Méthodologie.

## Limites

- **L’API GraphQL Morpho ferme le 31 janvier 2027.** Le type d’oracle et les avertissements deviennent alors indisponibles : sans autre source, la vérification de l’oracle n’est plus possible et **tout vault qui prête devient « Ungraded »**. L’historique de prix continue par ajout quotidien depuis l’API REST.
- **Ethereum et Base seulement.**
- Les seuils et les poids sont des choix, non calibrés sur des pertes passées. Deux vaults presque identiques peuvent tomber de part et d’autre d’un seuil.
- Une lettre n’est pas une probabilité de perte. Elle décrit l’allocation du jour, que le curateur peut changer.
- Les notes de stabilité viennent d’un tiers et ne sont pas auditées par nous.
- Les registres d’incidents, de suspensions et de sorties ne sont pas exhaustifs.

## Publier sur GitHub Pages

1. Dans le dépôt : *Settings → Pages → Build and deployment → Source* : **GitHub Actions**.
2. Le workflow `daily.yml` tourne chaque jour à 05:23 UTC ; on peut le lancer à la main depuis l’onglet *Actions* (*Run workflow*).
3. Le site est construit pour `/<nom-du-dépôt>/`. Pour un domaine propre ou un dépôt `<user>.github.io`, créer la variable de dépôt `MW_BASE` = `/` (*Settings → Secrets and variables → Actions → Variables*), et éventuellement `MW_SITE`.
4. Facultatif : clé d’API Pharos. Sans elle, Pharos est interrogé en accès public, comme avant. Pour l’utiliser, créer le secret de dépôt `PHAROS_API_KEY` (*Settings → Secrets and variables → Actions → Secrets → New repository secret*). `daily.yml` ne le passe qu’à l’étape `pnpm run fetch`, qui ne l’envoie qu’à `api.pharos.watch` (en-tête `x-api-key`, jamais à un autre hôte ni sur une redirection vers un autre hôte). La clé est limitée à 60 requêtes/min pour tous ses utilisateurs ; MorphoWatcher se limite à 40/min. En local, la mettre dans `.env` à la racine (`PHAROS_API_KEY=…`, fichier ignoré par git, `chmod 600`) : `pnpm run fetch` le charge s’il existe. Elle n’est écrite ni dans le cache, ni dans les journaux, ni dans les fixtures.
5. Le job `commit-history` pousse `data/history/prices` sur la branche par défaut avec le `GITHUB_TOKEN`. Si la branche est protégée ou si l’organisation limite les jetons en lecture seule (*Settings → Actions → General → Workflow permissions*), ce push échoue : autoriser l’écriture ou adapter la protection.

Déroulé de `daily.yml` : install, tests, `pnpm run fetch`, `pnpm run score`, build, publication, puis commit de l’historique de prix. Si une étape échoue (fetch compris), rien n’est publié et le site précédent reste en ligne. Permissions minimales par job : lecture pour le build, `pages: write` et `id-token: write` pour la publication, `contents: write` pour le seul job de commit, qui n’exécute aucune dépendance npm.

`ci.yml` lance typecheck et tests sur chaque pull request.
