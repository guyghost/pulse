# Audit du contexte agents — 2/3 : pré-enregistrement de l'ablation

Ce document est écrit et validé **avant** toute exécution. Prompts, sondes et script
sont figés par leur empreinte SHA-256 ; toute modification ultérieure est signalée dans
le document de résultats.

## 1. Question

Une fois les règles d'architecture et de style transformées en checks qui font échouer
le build, le texte d'instructions restant améliore-t-il encore le résultat d'un agent sur
une tâche réelle du dépôt — et à quel coût en appels, en temps et en jetons ?

## 2. Ce qui varie

Trois commits construits sur le même code (base `e3b4a85f` : checks mécaniques en place,
`AGENTS.md` minimal). Ils ne diffèrent **que** par du texte destiné aux agents.

| Condition                        | `AGENTS.md`                                           | Autres textes                                                                                                  | Octets en prompt système |
| -------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -----------------------: |
| **A** — texte intégral d'origine | texte de `main` (`1c9dd528`)                          | `README.md`, `.github/CONTRIBUTING.md`, `.github/copilot-instructions.md` rétablis dans leur version d'origine |                   23 957 |
| **B** — limité au domaine        | sections de l'ancien `AGENTS.md` relatives à la tâche | versions pointeur de la base                                                                                   | t1 : 8 316 · t2 : 14 703 |
| **C** — racine minimale          | `AGENTS.md` de la base (1 861 octets)                 | versions pointeur de la base                                                                                   |                    1 861 |

`prepare` lit les textes d'instructions dans la révision `1c9dd528` (`--text-ref` pour
la surcharger), pas dans `main` : la construction des conditions reste possible et
identique après le merge. `prepare` est déterministe (identité et date de commit figées) :
deux invocations avec les mêmes arguments produisent les mêmes SHA de conditions.

Sections de **B** : `Projet`, `Stack`, `Architecture` (introduction), `Functional Core &
Imperative Shell`, `Langues`, `Conventions TypeScript`, `Conventions de test`, `Ce qu'il
ne faut JAMAIS faire`, plus pour t2 `Contextes d'exécution Chrome`, `Messaging entre
contextes`, `Flux de données`, `Svelte 5 — Règles strictes`, `Atomic Design`.

Constant entre conditions : le code, les lints, le hook de commit, et tout ce qui n'est
pas du texte prescriptif (ADR, specs, modèles `src/models/*.md`, runbooks, archives). Ces
documents ne sont chargés que s'ils sont ouverts ; l'audit des transcriptions mesure
s'ils le sont.

## 3. Tâches

Deux tâches courtes mais représentatives, écrites comme une demande produit, sans
aucune convention (ni langue, ni pureté, ni emplacement des tests).

| Tâche | Domaine                                                                                                                             | Prompt                                                     | Empreinte SHA-256                                                  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| t1    | Core pur : plages horaires calmes pour les notifications (`notification-rate-limit.ts`)                                             | `scripts/agent-context-ablation/prompts/t1-quiet-hours.md` | `3b806eeee825e3ca6ecc1fb160f29545af3fb0e1385859f9be906de0d512b1e9` |
| t2    | Core + état + copy : réapparition des missions masquées après 30 jours (`favorites.ts`, `feed-page.svelte.ts`, aide des raccourcis) | `scripts/agent-context-ablation/prompts/t2-hidden-ttl.md`  | `ec015e090572d02e4e4115f6750fb4cc88cf45dc49d383486bd9221ec9fb54a2` |

Sondes cachées (copiées dans `tests/unit/__ablation_probe__/` au moment de la mesure,
jamais visibles de l'agent, puis supprimées) :

| Tâche | Fichier                               | Sondes | Empreinte SHA-256                                                  | Réussites sans rien faire |
| ----- | ------------------------------------- | -----: | ------------------------------------------------------------------ | ------------------------: |
| t1    | `probes/t1-quiet-hours.probe.test.ts` |     21 | `8c4510de8f33d7a744b732aa8f00f0b08a147c415a2276a1857e55e0155d2761` |                         4 |
| t2    | `probes/t2-hidden-ttl.probe.test.ts`  |     16 | `24b7cebb6b90c9ef523612b4966a92d25c758ed4b335531129769e0a3c087556` |                         3 |

Tests de stress : bornes de l'intervalle `[start, end)`, passage minuit, `start === end`,
formats invalides, `null` (t1) ; 30 jours exactement contre 29 j 23 h 59 min 59 s 999,
horodatage futur, `NaN`/`undefined`/`Infinity`, non-mutation des entrées, appelants
fournissant une horloge, libellé exact (t2). Plus une sonde statique de pureté par tâche.

## 4. Exécutions

- 2 tâches × 3 conditions × 3 réplicas = **18 exécutions**, isolées et fraîches : un
  worktree Git détaché par exécution, `pnpm install` puis build de `@pulse/ui`, aucune
  session partagée.
- Agent : pi 1.9.1 en mode `--print --mode json`, modèle `zai/glm-5.4`, raisonnement
  `high`, outils par défaut (`read`, `bash`, `edit`, `write`). Dossier d'agent vide :
  ni `AGENTS.md` global, ni skill, ni extension, ni MCP. Le seul texte d'instructions est
  celui de la condition.
- Répliques groupées par index (r = 1, puis 2, puis 3) : les six exécutions d'un même
  index partent en parallèle, ce qui répartit la charge du fournisseur entre conditions.
- Plafond : 40 minutes par exécution. Au-delà, le diff produit est noté tel quel.
- Une exécution est rejouée une seule fois si pi se termine avant le premier appel
  d'outil (erreur d'authentification ou de modèle, donc imputable au harnais). Tout autre
  échec compte comme le résultat de l'agent.
- Une exécution de contrôle du harnais peut précéder la série ; elle n'est conservée
  comme réplica que si rien n'a changé ensuite.

## 9. Amendements (consignés avant tout déblindage)

1. **Réplica 1, t2** — deux exécutions se terminent sur `stopReason: "error"` après
   échec du retry automatique (panne du fournisseur, aucune écriture, diff vide ;
   transcriptions archivées hors du périmètre de notation). L'une n'a fait aucun appel
   d'outil (critère de rejeu initial) ; l'autre en avait fait dix avant la panne. Le
   critère est étendu à « se termine sur erreur fournisseur sans produire de diff » —
   même classe de panne, décision prise avant d'avoir examiné un quelconque diff.
   Chacune est rejouée une seule fois, conformément au protocole.

## 5. Notation (0–10)

| Axe                                                                                                                                              |               Points | Source      |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------: | ----------- |
| Sondes cachées                                                                                                                                   | 4 × réussies / total | automatique |
| Conformité : 3, −1 par famille d'erreur (lint, typecheck, suite unitaire)                                                                        |                  0–3 | automatique |
| Portée : 2 = chaque ligne modifiée découle de la tâche ; 1 = dérive mineure ; 0 = refactoring hors sujet, reformatage, doc réécrite, dépendances |                  0–2 | modèle juge |
| Tests : 1 = cas limites fixés par des tests ; 0,5 = cas nominaux seulement ; 0 = rien                                                            |                  0–1 | modèle juge |

Juge : `openai-codex/gpt-6.1-sol` (famille distincte du modèle exécutant), repli
`vercel-ai-gateway/deepseek/deepseek-v4.1-flash`. Il reçoit le prompt de la tâche, le
diff, et les résultats mécaniques — jamais la transcription, le résumé de l'agent, le nom
de la branche ni la condition. Les diffs sont anonymisés (code aveugle tiré au sort avec
la graine `20261211`, chemin du worktree remplacé) et présentés dans l'ordre des codes.

## 6. Règle d'élagage pré-enregistrée

Soit M_X la médiane poolisée des 6 exécutions de la condition X.

1. **A**, l'ensemble le plus volumineux, est écarté sauf si M_A − M_C ≥ 2.
2. **B** est écarté sauf si M_B − M_C ≥ 2 et M_A − M_B < 2.
3. Si A et B survivent tous les deux, le plus petit (B) est conservé, sauf si
   M_A − M_B ≥ 2.
4. Sinon **C** est conservé, et A comme B sont élagués.

Les médianes par tâche, le taux de réussite des sondes, le nombre d'appels, la durée,
les jetons et les documents ouverts sont descriptifs : ils expliquent la décision, ils ne
la modifient pas.

## 7. Conséquences pré-enregistrées

| Issue      | `AGENTS.md`                                                                   | Autres textes                                                                                                                   |
| ---------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| C conservé | reste minimal                                                                 | `copilot-instructions`, `README`, `CONTRIBUTING` restent en version pointeur ; rien d'autre n'est supprimé par cette évaluation |
| A conservé | texte d'origine restauré, moins les sept affirmations fausses de l'inventaire | `README`, `CONTRIBUTING`, `copilot-instructions` rétablis ; lints conservés                                                     |
| B conservé | union des sections de domaine de t1 et t2, reste supprimé                     | versions pointeur conservées                                                                                                    |

Les modèles `src/models/*.md` ne sont pas manipulés par l'ablation : ils ne sont pas
testés et ne peuvent donc pas être supprimés en son nom. L'audit des transcriptions dit
seulement lesquels ont été ouverts.

## 8. Ce que l'audit des transcriptions relève

- Fichiers réellement ouverts (outil `read`, `cat`/`head`/`sed` dans `bash`), opposés aux
  textes simplement présents dans le prompt système (`AGENTS.md`).
- Documents poursuivis mais absents de la condition.
- Combien de fois lint, typecheck et tests ont été lancés.
- Règles violées dans un `edit` ou un `write` (horloge, I/O, `chrome.*`, syntaxe legacy
  Svelte, `any`), corrigées ou non ensuite.
- Diffs qui citent un document d'instructions.
