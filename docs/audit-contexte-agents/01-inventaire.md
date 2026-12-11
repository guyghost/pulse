# Audit du contexte agents — 1/3 : inventaire et classification

Référence : `main` au commit `1c9dd528`. Méthode : chaque texte destiné à un agent est
pesé (octets), rapproché du code qu'il décrit, puis chaque affirmation est classée :

- **Catégorie 1 — Reformule le code ou les types** : la source de vérité existe déjà
  (`package.json`, `manifest.json`, signatures TypeScript, arborescence). Supprimer.
- **Catégorie 2 — Applicable mécaniquement** : un lint, le compilateur, une API typée
  ou un test peut décider à sa place. Convertir, puis supprimer le texte.
- **Catégorie 3 — Jugement irréductible** : aucun check ne peut trancher. Candidat à
  conserver seulement s'il est concis.

Une affirmation que le code contredit n'est convertie en aucun cas : elle est signalée
comme fausse et supprimée.

## 1. Périmètre

- **Aucun skill ni règle Cursor dans le dépôt.** Pas de `.cursor/`, `.claude/`,
  `.agents/`, `.pi/`, `.cursorrules`, `CLAUDE.md`. Les skills visibles dans une session
  pi proviennent de `~/.pi/agent/skills` et `~/.agents/skills` : ils sont globaux, hors
  dépôt, et n'ont été ni audités ni modifiés.
- **Instructions chargées automatiquement** : `AGENTS.md` seulement (pi, Copilot coding
  agent). `.github/copilot-instructions.md` l'est pour GitHub Copilot.
- **Textes prescriptifs à la demande** : `apps/extension/src/models/*.model.md`
  (« gate Model » du flux Model → Review → Implement → Verify), référencés depuis les
  commentaires du code.
- **Hors périmètre** : `apps/landing/agent/instructions.md` (1 922) est le
  prompt système du Copilot de la landing, lu par le code serveur — un asset d'exécution,
  pas un texte de contexte.

## 2. Inventaire

### 2.1 Instructions et reformulations de règles

| Fichier                                               | Octets | Chargé                 | Destinataire     |
| ----------------------------------------------------- | -----: | ---------------------- | ---------------- |
| `AGENTS.md`                                           | 23 957 | prompt système         | tous les agents  |
| `.github/copilot-instructions.md`                     |  7 372 | prompt système Copilot | Copilot          |
| `.github/CONTRIBUTING.md` (§ Règles de développement) |  1 506 | à la demande           | humains + agents |
| `README.md` (§ Contributing, Architecture, State, UI) | 11 518 | à la demande           | humains + agents |
| `apps/landing/agent/instructions.md`                  |  1 922 | runtime                | asset produit    |

Poids par section de l'ancien `AGENTS.md` : Architecture 5 528 · Svelte 5 3 280 ·
Connecteurs 3 310 · Atomic Design 1 588 · Tailwind 1 535 · Ce qu'il ne faut jamais
faire 1 377 · Développement local 1 363 · Cursor Cloud 1 317 · Langues 759 · Stack 752 ·
Sémantique 630 · Conventions de test 509 · Monorepo 440 · Git 439 · TypeScript 346 ·
Projet 303. Les quinze interdits de « Ce qu'il ne faut JAMAIS faire » répètent chacun une
règle déjà présente plus haut.

### 2.2 Documents prescriptifs à la demande

| Ensemble                          | Fichiers |    Octets | Remarques                                                                               |
| --------------------------------- | -------: | --------: | --------------------------------------------------------------------------------------- |
| `apps/extension/src/models/*.md`  |       62 | 2 490 078 | 33 référencés par des commentaires de code, 4 lus par des scripts ou tests, 5 orphelins |
| `docs/specs/*.md`                 |        3 |    65 047 | specs living (feed, dashboard microfrontend)                                            |
| `docs/models/*.md`                |        4 |    90 703 | modèles freemium / preprod (+ 2 revues)                                                 |
| `packages/domain/src/models/*.md` |        5 |    41 586 | modèles Copilot du domaine                                                              |
| `apps/landing/src/models/*.md`    |        2 |    14 436 |                                                                                         |

Détail des 62 modèles de l'extension (refs code = fichiers non-Markdown citant le nom du
document ; tooling = scripts ou tests le lisant) :

| Fichier                                        |  Octets | Refs code | Lu par tooling | `.ts` voisin | Statut déclaré                 |
| ---------------------------------------------- | ------: | --------: | -------------: | -----------: | ------------------------------ |
| `release-readiness.model.md`                   | 318 600 |         1 |              1 |            0 | interdit (en attente de revue) |
| `sealed-candidate-transport-producer.model.md` | 236 915 |         0 |              0 |            0 | interdit (en attente de revue) |
| `background-scheduling.model.md`               | 208 991 |         3 |              0 |            1 | —                              |
| `mv3-packaged-harness.model.md`                | 169 093 |         0 |              0 |            0 | proposé                        |
| `packaged-tab-scenarios.model.md`              | 143 301 |         0 |              0 |            0 | interdit (en attente de revue) |
| `sealed-candidate-transport-consumer.model.md` | 127 958 |         0 |              0 |            0 | interdit (en attente de revue) |
| `local-data-reset.model.md`                    | 126 902 |         0 |              0 |            4 | —                              |
| `settings-persistence.model.md`                | 113 281 |         0 |              0 |            3 | implémenté                     |
| `dataset-write-capability.model.md`            |  87 745 |         0 |              0 |            0 | —                              |
| `modal-focus.model.md`                         |  83 377 |         0 |              0 |            0 | interdit (en attente de revue) |
| `db-migration.model.md`                        |  72 081 |         7 |              1 |            0 | interdit (en attente de revue) |
| `cv-experience-card-accessibility.model.md`    |  69 245 |         0 |              0 |            1 | interdit (en attente de revue) |
| `application-tracking.model.md`                |  63 201 |         0 |              0 |            3 | —                              |
| `scan-lifecycle.model.md`                      |  56 533 |         1 |              0 |            1 | —                              |
| `settings-release-compatibility.model.md`      |  52 047 |         0 |              0 |            0 | approuvé                       |
| `mission-arrival-queue.model.md`               |  50 157 |         0 |              0 |            0 | approuvé                       |
| `linkedin-import.model.md`                     |  43 999 |         2 |              0 |            0 | —                              |
| `dataset-startup.model.md`                     |  36 152 |         0 |              0 |            3 | —                              |
| `release-surface-alignment.model.md`           |  33 920 |         0 |              0 |            0 | —                              |
| `onboarding-source.model.md`                   |  25 499 |         0 |              0 |            3 | —                              |
| `feed-story.model.md`                          |  18 823 |         4 |              2 |            0 | —                              |
| `launch-performance.model.md`                  |  18 060 |         1 |              0 |            0 | —                              |
| `availability-sync.model.md`                   |  17 153 |         6 |              0 |            0 | —                              |
| `location-tables-derivation.model.md`          |  16 856 |         4 |              1 |            0 | —                              |
| `app-shell.model.md`                           |  16 783 |         0 |              0 |            0 | —                              |
| `form-assistant.model.md`                      |  16 754 |        12 |              1 |            0 | —                              |
| `surface-feature-flags.model.md`               |  14 599 |         9 |              4 |            0 | actif                          |
| `feed-filter-sheet.model.md`                   |  12 855 |         0 |              0 |            1 | —                              |
| `location-completion.model.md`                 |  12 519 |         1 |              0 |            0 | —                              |
| `keywords-unification.model.md`                |  11 871 |         3 |              0 |            0 | —                              |
| `navigation-motion.model.md`                   |  11 539 |         0 |              0 |            0 | —                              |
| `copilot-mv3-adapter.model.md`                 |  10 924 |         0 |              0 |            0 | —                              |
| `connector-build-config.model.md`              |  10 533 |         5 |              2 |            0 | —                              |
| `profile-state.model.md`                       |   9 511 |         6 |              2 |            0 | —                              |
| `cv-experience-sync.model.md`                  |   9 330 |         2 |              0 |            0 | —                              |
| `parsing-confidence.model.md`                  |   9 272 |         5 |              1 |            0 | —                              |
| `undo-window.model.md`                         |   8 749 |         3 |              0 |            0 | —                              |
| `premium-feature-flag.model.md`                |   8 408 |         3 |              0 |            0 | remplacé                       |
| `source-health-signals.model.md`               |   8 383 |         3 |              0 |            0 | proposé                        |
| `connector-health-workflow.model.md`           |   8 361 |         0 |              0 |            0 | proposé pour retrait           |
| `onboarding-workmode-location.model.md`        |   8 259 |         0 |              0 |            0 | —                              |
| `onboarding-flow.model.md`                     |   8 210 |         1 |              0 |            3 | —                              |
| `scan-runs-week.model.md`                      |   7 975 |         3 |              0 |            0 | —                              |
| `feed-bottom-dock.model.md`                    |   7 941 |         0 |              0 |            0 | —                              |
| `time-to-review.model.md`                      |   7 715 |         5 |              0 |            0 | —                              |
| `notification-deep-link.model.md`              |   7 582 |         4 |              0 |            0 | —                              |
| `qa-hardening.model.md`                        |   7 408 |         0 |              0 |            0 | —                              |
| `keyboard-shortcuts-help.model.md`             |   7 208 |         2 |              2 |            0 | —                              |
| `scan-completion-delight.model.md`             |   6 674 |         2 |              0 |            0 | —                              |
| `mission-dedup.model.md`                       |   6 623 |         0 |              0 |            0 | —                              |
| `mission-classification.model.md`              |   6 365 |         0 |              0 |            0 | —                              |
| `form-assistant.review.md`                     |   5 563 |         0 |              0 |            0 | —                              |
| `tjm-local-sample.model.md`                    |   5 496 |         0 |              0 |            0 | —                              |
| `tjm-analysis-period.model.md`                 |   5 209 |         3 |              1 |            0 | —                              |
| `mission-grade-presentation.model.md`          |   4 899 |         0 |              0 |            0 | —                              |
| `mission-card-swipe.model.md`                  |   3 445 |         2 |              0 |            0 | —                              |
| `tjm-market-overview.model.md`                 |   3 203 |         3 |              0 |            0 | —                              |
| `application-kanban.model.md`                  |   2 714 |         1 |              0 |            0 | —                              |
| `drawer-footer-actions.model.md`               |   2 595 |         1 |              0 |            0 | —                              |
| `onboarding-live-preview.model.md`             |   2 061 |         2 |              0 |            0 | —                              |
| `cv-experience-timeline.model.md`              |   1 925 |         1 |              0 |            0 | —                              |
| `mv3-packaged-harness.review.md`               |     728 |         0 |              0 |            0 | —                              |

### 2.3 Documents de référence (non prescriptifs)

| Ensemble                                                                                                                                                                  | Fichiers | Octets |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------: | -----: |
| `docs/adr/*.md`                                                                                                                                                           |        7 | 22 817 |
| `packages/design/DESIGN.md`, `apps/extension/DESIGN.md`                                                                                                                   |        2 | 35 201 |
| `packages/ui/README.md`, `docs/README.md`, index divers                                                                                                                   |        3 |  7 237 |
| Runbooks : `docs/CI-CD.md`, `docs/PRODUCTION.md`, `docs/preproduction-validation.md`, `docs/open-source-readiness.md`, `.github/workflows/README.md`                      |        5 | 42 863 |
| Conventions de tests : `apps/extension/tests/SKIPS.md`, `tests/health/README.md`                                                                                          |        2 |  7 476 |
| Juridique, produit, marketing : `PRODUCT.md`, `docs/privacy-policy.md`, `docs/store-listing.md`, `docs/cws-privacy-questionnaire.md`, `docs/go-to-market-missionpulse.md` |        5 | 49 176 |
| Méthode, audits et suivi : autres fichiers de `docs/` (`traduction-fr.md`, `operational-ux-audit.md`, `improvement-loop.md`…)                                             |        5 | 43 478 |
| Santé communautaire : `.github/CODE_OF_CONDUCT.md`, `SECURITY.md`, `PULL_REQUEST_TEMPLATE.md`                                                                             |        3 |  2 706 |

### 2.4 Archives (langue d'origine conservée, jamais chargées)

| Ensemble                                                                | Fichiers |  Octets |
| ----------------------------------------------------------------------- | -------: | ------: |
| `docs/plans/`, `docs/dao/`, `docs/history/`, `docs/design/`, `docs/qa/` |       54 | 567 550 |
| `reports/`, `.impeccable/critique/`                                     |       14 | 190 684 |

Total Markdown suivi : 181 fichiers, 3 717 313 octets, dont
2 490 078 dans les seuls modèles de l'extension.

## 3. Classification affirmation par affirmation

### 3.1 `AGENTS.md` (23 957 octets → 1 861)

| Section                | Affirmation                                                                   | Cat.  | Décision et mécanisme                                                                                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------- | :---: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projet                 | Extension MV3, scraping via sessions, feed scoré, Gemini Nano                 |   1   | Supprimée ; une phrase d'orientation non normative conservée                                                                                                                                                          |
| Monorepo               | Arborescence `apps/` + `packages/`                                            |   1   | Supprimée. Fausse : omet `apps/dashboard`, `packages/domain`, `packages/ui`                                                                                                                                           |
| Stack                  | Tableau des technologies et versions                                          |   1   | Supprimée. Dérive déjà : Vite `^6.x` (réel 8), Zod `^3.23` (réel 4)                                                                                                                                                   |
| Architecture           | Deux couches `core/` et `shell/` + arbre                                      |   1   | Supprimée : l'arbre est lisible dans `src/lib/`                                                                                                                                                                       |
| Architecture           | « Shell appelle Core. Core n'appelle JAMAIS Shell. »                          |   2   | ESLint `no-restricted-imports` sur `src/lib/core/**`. La règle existante était inopérante : `importNames: ['*']` ne visait que les `import * as`, un import nommé depuis `shell/` passait                             |
| Architecture           | Core : zéro `fetch`, `indexedDB`, `chrome.*`, `fs`                            |   2   | ESLint `no-restricted-globals` (fetch, indexedDB, chrome, localStorage, sessionStorage, crypto)                                                                                                                       |
| Architecture           | Core : zéro `async`/`Promise`                                                 |   2   | ESLint `no-restricted-syntax` (fonctions async, await) + `Promise` en global restreint                                                                                                                                |
| Architecture           | Core : zéro `Date.now()`, `Math.random()`, `crypto`, `console`                |   2   | ESLint `no-restricted-properties` et `no-restricted-syntax` (Date.now, performance.now, `new Date()`, Math.random, `console.*`)                                                                                       |
| Architecture           | Core : « testable sans mocks »                                                |   3   | Conservé en une ligne (Tests)                                                                                                                                                                                         |
| Architecture           | Shell : `shell/usecases/`                                                     |   1   | Supprimée. Fausse : le dossier n'existe pas                                                                                                                                                                           |
| Architecture           | « Les connecteurs injectent `new Date()` et les préfixes d'ID au parser »     |   —   | **Fausse** sur `idPrefix` : aucune signature de parser n'en prend. Supprimée ; l'injection de `now` est typée                                                                                                         |
| Architecture           | « Toute gestion d'erreur technique (try/catch, retry) est dans le Shell »     |   —   | **Fausse** : 19 `try` dans 15 fichiers du core (parsers, dédup, contrats). Supprimée, non convertie                                                                                                                   |
| Architecture           | Exemples d'imports autorisés/interdits                                        |   1   | Supprimée : le lint le dit                                                                                                                                                                                            |
| Contextes              | Service Worker et Side Panel                                                  |   1   | Supprimée : `manifest.json`                                                                                                                                                                                           |
| Messaging              | Liste `MessageType`                                                           |   1   | Supprimée : reformule `bridge.ts` (7 types cités, des dizaines réels)                                                                                                                                                 |
| Messaging              | « Le side panel n'appelle JAMAIS directement IndexedDB ou chrome.cookies »    |   2   | ESLint `no-restricted-globals` (`chrome`, `indexedDB`) sur `src/ui/**`, `src/lib/state/**`, `src/sidepanel/**`. Exception unique : `shell-boot.ts` appelle `chrome.runtime.sendMessage` avant le chargement du bundle |
| Messaging              | Schéma de flux de données                                                     |   1   | Supprimée                                                                                                                                                                                                             |
| Svelte 5               | Interdits : `export let`, `$:`, `$$props`, `$$restProps`, `$store`            |   2   | Compilateur : `compilerOptions.runes: true` (vite, vitest, `packages/ui`). Les 102 composants compilent                                                                                                               |
| Svelte 5               | Interdits : `on:click`, `<slot>`                                              |   2   | ESLint `no-restricted-syntax` (`SvelteDirective[kind="EventHandler"]`, `SvelteSlotElement`) — le compilateur ne fait que déprécier                                                                                    |
| Svelte 5               | Interdits : stores `writable`/`readable`/`derived`, `createEventDispatcher`   |   2   | ESLint `no-restricted-imports` (`svelte/store` existait, `createEventDispatcher` ajouté)                                                                                                                              |
| Svelte 5               | Exemples factory / classe, tableau des 7 modules d'état                       |   1   | Supprimés : 28 modules réels, exemples visibles dans les voisins                                                                                                                                                      |
| Tailwind               | « `design-tokens.css` reprend les tokens du `@theme` » + bloc de 15 tokens    |   —   | **Fausse** : `design-tokens.css` fait désormais `@import '@pulse/ui/app.css'` ; `theme.css` a 22 tokens. Supprimés                                                                                                    |
| Tailwind               | « Interdit : `tailwind.config.js`/`.ts` »                                     |   2   | Test `tests/unit/conventions/no-tailwind-config.test.ts`                                                                                                                                                              |
| Atomic Design          | Arbre atoms → pages                                                           |   1   | Supprimé : cite `FilterBar`, `MissionFeed`, `FeedLayout`, absents                                                                                                                                                     |
| Atomic Design          | « Un fichier = un composant : `MissionCard.svelte` »                          |   2   | Non converti délibérément (bénéfice nul pour le coût d'un check de nommage)                                                                                                                                           |
| Atomic Design          | « Pas de logique métier dans les composants »                                 |   3   | Conservé                                                                                                                                                                                                              |
| Atomic Design          | « Atoms/Molecules : pas de modules d'état »                                   |   —   | **Fausse** : `ConnectionIndicator` (atom) importe `$lib/state/connection.svelte` ; `MissionCard`, `LastScanInfo`, `ConnectorStatus`, `AlertBuilderCard` importent `$lib/state/clock.svelte`. Supprimée, non convertie |
| Atomic Design          | Table « Molecules n'appellent pas de services »                               |   —   | **Fausse** : 5 molecules importent `$lib/shell/*` (facades, modal-focus, raccourcis). Supprimée                                                                                                                       |
| Connecteurs            | Interface `PlatformConnector`                                                 |   1   | Supprimée : le fichier la définit                                                                                                                                                                                     |
| Connecteurs            | « Parser `parse{Platform}HTML(html, now, idPrefix)` »                         |   —   | **Fausse** : seul LeHibou suit la convention ; `parseGenericHTML` existe. Supprimée                                                                                                                                   |
| Connecteurs            | « Enregistrer dans `index.ts` »                                               |   2   | Déjà mécanique : `satisfies Record<ConnectorId, …>`. Texte supprimé                                                                                                                                                   |
| Connecteurs            | « `host_permissions` dans le manifest ET dans le CATALOG »                    |   2   | Déjà mécanique : `verify-manifest.ts` (source et `--post-build`) + tests. Texte supprimé                                                                                                                              |
| Connecteurs            | « Un test de parser dans `tests/unit/connectors/` »                           |   2   | Non converti (correspondance de nommage trop lâche : `free-work` → `freework.test.ts`). Supprimé                                                                                                                      |
| Connecteurs            | Connecteur cassé → `ConnectorError`, runner en `error`, les autres continuent |   1   | Supprimé : `Result`, types et tests existants                                                                                                                                                                         |
| Connecteurs            | « include l'emporte sur exclude ; env l'emporte sur fichier »                 |   2   | Déjà mécanique : 22 tests dans `resolve-connectors.test.ts`. Texte supprimé                                                                                                                                           |
| Connecteurs            | « Pointeur : `connector-build-config.model.md` »                              |   1   | Supprimé avec la section                                                                                                                                                                                              |
| Sémantique             | Cache, TTL 7 j, invalidation, `maxSemanticPerScan`, non-bloquant              |   1   | Supprimé : `semantic-cache.ts`, `semantic-scorer.ts`, tests                                                                                                                                                           |
| Sémantique / Jamais #9 | « Jamais d'appel IA sans cache »                                              |  2/3  | ESLint : imports du SDK (`ai`, `@ai-sdk/*`) confinés à `src/lib/shell/ai/**`. Le recours au cache reste un jugement, conservé en une demi-ligne                                                                       |
| Langues                | Code anglais, docs `.md` en français, copy UI en français, archives épargnées |   3   | Conservé. Non mécanisable à un taux de faux positifs acceptable : un détecteur grossier trouve ~173 lignes de commentaire françaises (dont des citations de copy UI)                                                  |
| TypeScript             | `strict: true`, pas de `any`                                                  |   2   | Déjà mécanique : `@pulse/tsconfig`, ESLint `no-explicit-any` en erreur                                                                                                                                                |
| TypeScript             | Types dans `core/types/`, un fichier par domaine ; Zod pour le LLM            |   1   | Supprimé                                                                                                                                                                                                              |
| Tests                  | « Core sans mocks, `now` injecté, fixtures dans `tests/fixtures/` »           |  3/1  | Une ligne conservée (sans mocks) ; le reste est lisible dans `tests/`                                                                                                                                                 |
| Dév. local             | Port 5176, URL du side panel, `Ctrl+Shift+D`                                  |   1   | Conservé en 3 lignes « Vérifier » : coût de découverte élevé, taille nulle                                                                                                                                            |
| Dév. local             | Format des logs bridge, arbre `src/dev/`                                      |   1   | Supprimé                                                                                                                                                                                                              |
| Dév. local             | « `src/dev/` jamais dans le build de production »                             |   2   | Déjà mécanique : signatures interdites vérifiées sur l'artefact MV3 (`tests/mv3/artifact.ts`). Texte supprimé                                                                                                         |
| Git                    | Conventional Commits avec scope                                               |   2   | Hook `commit-msg` (`scripts/check-commit-msg.mjs`) : 392/400 sujets historiques acceptés ; 8 rejetés (`clarify`, `polish`, phrases libres)                                                                            |
| Git                    | Trunk-based, branches courtes, PR obligatoire                                 |   3   | Conservé en une ligne                                                                                                                                                                                                 |
| Jamais #1–15           | Répétition des règles ci-dessus                                               | 1/2/3 | Supprimés, couverts ligne par ligne                                                                                                                                                                                   |
| Cursor Cloud           | Environnement Cursor Cloud, Docker absent, ports                              |   1   | Supprimé : ne décrit pas le dépôt ; invérifiable ici                                                                                                                                                                  |

Bilan : 49 affirmations — 18 catégorie 1, 17 catégorie 2 (5 déjà mécaniques, 10
converties par cet audit, 2 non converties délibérément), 4 catégorie 3, 3 mixtes,
7 fausses.

### 3.2 `.github/copilot-instructions.md` (7 372 octets → 590)

| Affirmation                                                                    | Cat.  | Décision                                                                                       |
| ------------------------------------------------------------------------------ | :---: | ---------------------------------------------------------------------------------------------- |
| Layout, commandes, un seul test, port 5176, Dev Panel                          |   1   | Supprimés ; l'essentiel vit dans « Vérifier » de `AGENTS.md`                                   |
| « Utiliser le serveur MCP Playwright pour la vérification visuelle »           |   3   | Conservé (spécifique Copilot)                                                                  |
| « Core pur » (liste)                                                           |   2   | Couvert par le lint                                                                            |
| « Gate de couverture 70/70/60/70 »                                             |   1   | Supprimé : `vitest.config.ts`                                                                  |
| « Model → Review → Implement → Verify, ne jamais passer du prompt au code »    |   3   | Ramené à une ligne dans `AGENTS.md` (« workflow à états multiples : modéliser d'abord »)       |
| « Modèles dans `src/models/*.model.md`, changements dans `openspec/changes/` » |   —   | **Faux** : `openspec/` n'existe pas. Supprimé                                                  |
| « Le LLM produit des signaux ; le modèle décide »                              |   3   | Conservé en une ligne                                                                          |
| « Le side panel n'appelle jamais … les autres API `chrome.*` »                 |   2   | Lint. **Fausse pour `shell-boot.ts`** (3 appels directs) : exception documentée dans la config |
| Svelte, connecteurs, hygiène des commits, langues                              | 1/2/3 | Doublons de `AGENTS.md` : remplacés par un pointeur                                            |

### 3.3 `README.md` et `CONTRIBUTING.md`

Les règles d'architecture étaient répétées une troisième et quatrième fois (bullets
« Contributing » du README, « Règles de développement » de `CONTRIBUTING.md`, ligne
« Règle fondamentale », tableau des 6 modules d'état). Catégorie 1 pour tout ce qui
reformule le lint ; remplacé par un pointeur vers `AGENTS.md`. Sont conservés dans
`CONTRIBUTING.md` les deux règles qui n'existent nulle part ailleurs (secrets, mise à
jour des tests).

### 3.4 Modèles `apps/extension/src/models/*.md` (2 490 078 octets)

Lecture intégrale impossible à coût raisonnable ; classification par classe, appuyée sur
le statut déclaré, les références et les fichiers `.ts` voisins :

| Classe                                                                                           | Exemples                                                                                                                                             |    Cat.    | Décision                                                                                            |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | :--------: | --------------------------------------------------------------------------------------------------- |
| Données de tooling : le document est lu, haché ou borné par un script ou un test                 | `release-readiness` (84 empreintes SHA-256), `db-migration`, `surface-feature-flags`, `location-tables-derivation`                                   | hors texte | Intact : ce sont des entrées de release, pas des instructions                                       |
| Tables d'états / événements / transitions dupliquant un `*.machine.ts` ou `*.contract.ts` voisin | `scan-lifecycle`, `application-tracking`, `settings-persistence`, `dataset-startup`, `onboarding-*`, `background-scheduling`                         |     1      | Redondance du code et de ses tests ; candidates à la suppression, pointeurs de commentaires compris |
| Spécifications de comportement non implémenté, statut « implémentation interdite »               | cluster release/transport (~1 Mo), `modal-focus`, `cv-experience-card-accessibility`                                                                 |     3      | Ni concises ni vérifiables ; hors fenêtre de contexte                                               |
| Remplacés ou proposés pour retrait                                                               | `premium-feature-flag` (« remplacé »), `connector-health-workflow` (« revue pour retrait »), `source-health-signals` (renvoie à `openspec/`, absent) |     1      | Supprimables                                                                                        |
| Orphelins (aucune référence ni du code, ni d'un doc, ni du tooling)                              | `copilot-mv3-adapter`, `form-assistant.review`, `mission-classification`, `mv3-packaged-harness.review`, `qa-hardening`                              |     1      | Supprimables                                                                                        |
| Invariants déjà testés                                                                           | `mission-dedup`, `undo-window`, `parsing-confidence`, `time-to-review`                                                                               |     2      | Le test fait foi ; le document peut suivre                                                          |

### 3.5 ADR et specs

| Document             | Constat                                                                                                                                              |                                                        Cat.                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | :-----------------------------------------------------------------------------------------------------------------: |
| ADR-001 FC&IS        | Décision + exemples de fichiers. « La frontière est appliquée par convention »                                                                       |                                    1 → 2 : appliquée par ESLint depuis cet audit                                    |
| ADR-002 XState       | Note « Remplacé — XState a été retiré du projet, les machines n'existent plus »                                                                      | **Fausse** : 20 fichiers de `src/` importent `xstate` (`scan-lifecycle.machine.ts`, `settings-release.machine.ts`…) |
| ADR-003 Connecteurs  | 5 plateformes (6 réelles) ; « le scanner séquence les appels » (pool de 3 en réalité) ; « lazy loading » contredit par ses propres imports statiques |                                                      1, dérive                                                      |
| ADR-004 Result       | « 5 types d'erreurs », helpers `map/flatMap/all/any` : exact mais incomplet (`unwrap`, `unwrapOptional`, `isOk`, `isErr` absents)                    |                                     1 : `result.ts` et `app-error.ts` font foi                                      |
| ADR-005 Stockage     | Cite `db-cache.ts` et `db-with-cache.ts`                                                                                                             |                                  **Fausse** : absents de `src/lib/shell/storage/`                                   |
| ADR-006 Frontière IA | 9 Ko d'invariants transactionnels (RPC, idempotence, rétention)                                                                                      |                                   1 : spécification du domaine, pas une décision                                    |
| `docs/specs/*`       | 65 Ko : parcours feed, micro-frontend dashboard                                                                                                      |                                                1/3, non testées ici                                                 |

Part irréductible d'une ADR : le paragraphe « Contexte » (le pourquoi). Tout le reste
reformule le code et a dérivé en moins de six mois.

## 4. Ce qui a été mécanisé

| Règle                                           | Avant                          | Maintenant                                                                   |
| ----------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------- |
| Core n'importe pas le shell                     | Règle ESLint inopérante        | `no-restricted-imports` sur `src/lib/core/**`, tous types d'import           |
| Core pur (I/O, async, horloge, hasard, console) | Prose                          | 3 règles ESLint sur `src/lib/core/**`                                        |
| Runes Svelte 5 uniquement                       | Prose + 1 règle sur les stores | `runes: true` au compilateur + 2 sélecteurs ESLint + `createEventDispatcher` |
| Side panel sans `chrome.*` ni IndexedDB         | Prose (fausse pour un fichier) | `no-restricted-globals` + exception nominative                               |
| SDK IA confiné à `shell/ai/`                    | Prose                          | `@typescript-eslint/no-restricted-imports`                                   |
| Pas de `tailwind.config.*`                      | Prose                          | Test unitaire sur tous les paquets du workspace                              |
| Sujet de commit Conventional Commits            | Prose                          | Hook `commit-msg`, sans dépendance                                           |

Vérifié sur l'état actuel : `pnpm lint` 0 erreur (2 avertissements préexistants),
`pnpm typecheck`, 4 572 tests extension, 134 dashboard, 12 `packages/ui`, build extension
et dashboard OK.

Non converti, et pourquoi : nommage des composants (bénéfice nul) ; test de parser par
connecteur (nommage trop lâche) ; langue des commentaires, des docs et de la copy
(heuristique à faux positifs) ; cinq affirmations fausses listées ci-dessus.
