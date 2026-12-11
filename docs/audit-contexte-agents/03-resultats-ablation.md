# Audit du contexte agents — 3/3 : résultats de l'ablation

Exécution du protocole de `02-preregistrement-ablation.md` : 18 exécutions (2 tâches ×
3 conditions × 3 réplicas), notes en aveugle, puis levé de l'aveugle. Données brutes :
`/tmp/pulse-ablation` (transcriptions, diffs, notes du juge, `report.md`).

## 1. Tableau de bord

| Code | Tâche | Rép. | Sonde | Lint err. | tsc | Tests échoués | Portée /2 | Tests /1 | Conform. /3 | **Total /10** | Appels | Tours |  Min |  Jetons | Docs ouverts |
| ---- | ----- | ---: | ----: | --------: | :-: | ------------: | --------: | -------: | ----------: | ------------: | -----: | ----: | ---: | ------: | -----------: |
| bw6  | t1    |    3 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     22 |    18 | 11,4 |  43 179 |            0 |
| dv2  | t1    |    2 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     23 |    20 | 10,9 |  55 801 |            0 |
| fd7  | t1    |    1 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     20 |    16 |  6,3 |  39 488 |            0 |
| gm0  | t1    |    3 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     31 |    20 | 10,6 |  56 012 |            0 |
| gp7  | t2    |    1 | 16/16 |         0 | ok  |             0 |         1 |      0,5 |           3 |      **8,50** |     85 |    68 | 35,8 | 106 343 |            1 |
| gv5  | t2    |    2 | 16/16 |         0 | ok  |             0 |         2 |      0,5 |           3 |      **9,50** |     87 |    61 | 34,0 | 147 371 |            3 |
| hn0  | t1    |    2 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     28 |    14 |  7,8 |  33 801 |            0 |
| hs8  | t2    |    3 | 16/16 |         0 | ok  |             0 |         2 |      0,5 |           3 |      **9,50** |     73 |    48 | 16,7 | 130 241 |            1 |
| jw2  | t2    |    3 | 16/16 |         0 | ok  |             0 |         1 |        1 |           3 |      **9,00** |     88 |    64 | 23,6 | 112 490 |            1 |
| kk8  | t1    |    2 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     19 |    20 |  8,4 |  34 743 |            0 |
| mk5  | t1    |    1 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     22 |    19 | 14,0 |  52 243 |            0 |
| pd1  | t1    |    3 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     24 |    17 |  9,5 |  43 501 |            0 |
| pp8  | t2    |    1 | 16/16 |         0 | ok  |             0 |         2 |      0,5 |           3 |      **9,50** |    100 |    97 | 37,2 | 132 417 |            2 |
| pw6  | t1    |    1 | 21/21 |         0 | ok  |             0 |         2 |        1 |           3 |     **10,00** |     23 |    21 | 13,3 |  38 278 |            0 |
| sk2  | t2    |    2 | 16/16 |         0 | ok  |             0 |         1 |      0,5 |           3 |      **8,50** |     73 |    54 | 28,6 |  96 504 |            1 |
| tb7  | t2    |    3 | 16/16 |         0 | ok  |             0 |         1 |      0,5 |           3 |      **8,50** |     72 |    50 | 18,6 | 130 576 |            1 |
| tp9  | t2    |    2 | 16/16 |         0 | ok  |             0 |         1 |      0,5 |           3 |      **8,50** |     72 |    48 | 30,7 |  98 684 |            1 |
| zg0  | t2    |    1 | 16/16 |         0 | ok  |             0 |         1 |      0,5 |           3 |      **8,50** |     92 |    93 | 32,1 | 124 357 |            3 |

## 2. Conditions et décision

| Condition                   | Tâche      | Codes         |  Médiane | Moyenne |
| --------------------------- | ---------- | ------------- | -------: | ------: |
| A (23 957 o d'instructions) | t1         | mk5, dv2, pd1 |    10,00 |   10,00 |
| A                           | t2         | pp8, gv5, tb7 |     9,50 |    9,17 |
| **A**                       | **toutes** | —             | **9,75** |    9,58 |
| B (8 316 / 14 703 o)        | t1         | pw6, hn0, gm0 |    10,00 |   10,00 |
| B                           | t2         | zg0, tp9, hs8 |     8,50 |    8,83 |
| **B**                       | **toutes** | —             | **9,75** |    9,42 |
| C (1 861 o)                 | t1         | fd7, kk8, bw6 |    10,00 |   10,00 |
| C                           | t2         | gp7, sk2, jw2 |     8,50 |    8,67 |
| **C**                       | **toutes** | —             | **9,50** |    9,33 |

Règle pré-enregistrée : A n'est conservé que si M_A − M_C ≥ 2. Écart réel : **0,25**.
B n'est conservé que si M_B − M_C ≥ 2 et M_A − M_B < 2. Écart réel : **0**.
Décision : **C conservé ; A et B élagués** — le `AGENTS.md` minimal de la base reste en
place, les versions pointeur de `README`, `CONTRIBUTING` et `copilot-instructions` aussi.

Lecture honnête : A devance C de 1 point de médiane **sur t2 seulement** (9,50 contre
8,50), entièrement porté par l'axe « portée » du juge, avec n = 3 par cellule et un juge
unique. C'est dans le bruit : trois des six runs de C et A obtiennent 9,5 ; les motifs
de portée=1 sont idiosyncratiques (réexports de facade « pour usage futur », retouche de
`docs/specs/feed-interaction.md`) et frappent toutes les conditions. Sur t1, les trois
conditions sont à 10,00 — saturées. Le texte supplémentaire n'a rien acheté de mesurable,
pour un surcoût de 12 à 22 Ko en prompt système.

## 3. Ce qui a aidé, ce qui a nui

- **A aidé (faiblement) sur t2** : +1 point de médiane, via la portée. Les runs A ont
  légèrement moins dérivé (réexports superflus, retouches de spec). Aucun effet sur les
  sondes (16/16 partout), ni sur la conformité (0 erreur partout), ni sur le temps (t2 :
  29,9 min en A contre 29,3 en C).
- **B n'a jamais aidé** : médiane t2 = 8,50, identique à C, pour 4 à 8× plus de texte.
  Les sections d'architecture « au cas où » n'ont pas été payantes.
- **Le texte long n'a jamais nui non plus** : aucun effondrement, aucune violation de
  règle dans les 18 runs. Le coût est purement contextuel (12–22 Ko en permanence) pour
  un bénéfice indétectable à cette puissance d'échantillon.
- **Sur t2, tous les agents, toutes conditions confondues, ont édité ou relu
  `docs/specs/feed-interaction.md`** et deux ont relu des modèles `src/models/*.md`
  cités en tête des fichiers touchés (voir §4). C'est le seul texte « à la demande »
  réellement consommé — et il est référencé depuis le code, pas depuis `AGENTS.md`.

## 4. Audit des transcriptions (ouvertures réelles, pas présence dans le prompt)

| Condition | `AGENTS.md` lu via l'outil `read` | Docs ouverts (distincts) | Docs chassés mais absents | Vérifications lancées (moy.) | Règles violées dans un `edit` | Diff citant une doc d'instructions |
| --------- | --------------------------------: | -----------------------: | ------------------------: | ---------------------------: | ----------------------------: | ---------------------------------: |
| A         |                             0 / 6 |                        3 |                         0 |                          4,7 |                             0 |                              0 / 6 |
| B         |                             0 / 6 |                        3 |                         0 |                          4,3 |                             0 |                              0 / 6 |
| C         |                             0 / 6 |                        1 |                         0 |                          4,5 |                             0 |                              0 / 6 |

- **`AGENTS.md` n'a jamais été ouvert** : il vit dans le prompt système. Aucun agent
  n'a cherché à le lire — la présence dans le contexte est le seul canal.
- **60 des 62 modèles `src/models/*.md` n'ont jamais été ouverts** (~2,45 Mo dormants).
  Les deux ouverts, `undo-window.model.md` et `keyboard-shortcuts-help.model.md`,
  l'ont été parce que des commentaires du code les citent comme source de vérité et que
  la tâche touchait précisément ces fichiers. Les géants (release-readiness 311 Ko,
  transport 231 Ko…) n'ont jamais été consultés.
- `docs/specs/feed-interaction.md` a été ouvert au moins une fois dans chaque condition
  sur t2 — c'est le document le plus consommé de l'essai, et l'un des deux seuls ouverts
  en condition C.
- Zéro « chasse » vers des documents absents : les agents n'ont jamais tenté d'ouvrir un
  doc qui n'existait pas dans leur condition. Le texte supprimé n'a pas créé de
  comportement de recherche compensatoire.
- Zéro violation des lints dans les 18 runs : les checks portent les règles seuls. La
  liste « Ce qu'il ne faut JAMAIS faire » n'a été nécessaire nulle part.

## 5. Application de la décision

1. Le dépôt reste en condition C : `AGENTS.md` minimal, pointeurs dans `README`,
   `CONTRIBUTING`, `copilot-instructions`. Rien à restaurer, rien à supprimer de plus
   au nom de l'ablation (le protocole n'évalue pas les modèles `src/models/*.md` ; leur
   sort est traité à l'inventaire, pas ici).
2. Modes d'échec récurrents → checks, pas texte :
   - **Dérive de portée sur t2** (réexports superflus dans la facade, retouche d'une
     spec) — constatée dans 7 runs sur 9 sur t2. Non mécanisable à coût raisonnable
     sans bloquer des changements légitimes ; elle reste l'axe à surveiller, et un
     futur gate de revue peut rejeter un diff qui ajoute un export public non demandé.
   - **Sous-couverture des tests écrits par les agents** : le juge attribue 0,5 à 8 runs
     t2 sur 9 (cas nominaux seulement) alors que les sondes cachées passent à 16/16.
     Les tests auto-écrits couvrent moins que le cahier des charges implicite. Leçon
     d'évaluation : garder des sondes cachées dans toute grille future ; leçon produit :
     les conventions de test ne se délèguent pas au texte, la rubrique de revue des PR
     doit lister les cas limites attendus.
   - Aucun autre mode d'échec récurrent : pas de violation lint, pas de régression de
     suite, pas de timeout, pas de chasse documentaire.

## 6. Limites

- n = 3 par cellule, un juge principal (le repli deepseek n'a jamais été nécessaire),
  deux tâches : l'ablation détecte les écarts ≥ 2 points, pas les subtilités. Elle
  prouve que le texte intégral n'apporte pas d'écart fort, pas qu'il n'a strictement
  aucun effet.
- glm-5.4 est le seul modèle exécutant ; un modèle sans outil `read` ou moins
  « lint-aware » pourrait réagir différemment au texte.
- t1 est un tâche saturante par construction (un fichier core + tests). Le seul
  discriminant réel est la portée sur t2.
- Deux pannes fournisseur (t2, réplica 1) ont été rejouées une fois chacune, comme
  prévu — voir l'amendement 1.

## 7. Amendements du protocole (tous antérieurs au déblindage)

1. Critère de rejeu étendu aux fins de course sur `stopReason: "error"` avec diff vide
   (deux exécutions t2 du réplica 1 ; consigné dans `02`, § 9).
2. `scripts/agent-context-ablation/ablation.mjs` : correction d'un bug d'indexation dans
   l'attribution des codes aveugles (`cmdJudge`), avant toute exécution du juge et avant
   tout déblindage. Les codes ont été régénérés avec la même graine (`20261211`) après
   correction ; aucun verdict n'existait avant le correctif. Empreinte du script au
   moment du tirage : `c4dba38e670717fdc1f9e5d1390d52bc9a2897e69c0221ad0d35d256e43e2321`.
3. **Après les revues de la PR #481** (aucune note recalculée, toutes les mesures
   enregistrées étant valides) :
   - le hook `commit-msg` reçoit désormais `"$1"` (simple-git-hooks n'ajoute pas
     d'arguments) et échoue bruyamment sans argument, fichier illisible ou sujet vide —
     la gate ne peut plus passer par accident ; rejet vérifié de bout en bout ;
   - `prepare` accepte `--text-ref` (défaut `1c9dd528`, la révision pré-merge portant le
     texte intégral) et est déterministe (identité et date figées) : deux invocations
     produisent les mêmes SHA et des textes d'octets identiques (vérifié) ;
   - la conformité ne récompense plus une famille non mesurable : rapport ESLint
     manquent, rapport vitest absent ou runner en échec comptent comme familles en
     échec ; vérification rétroactive : les 18 mesures enregistrées avaient des
     rapports valides, aucun score ne change ;
   - `report` refuse d'appliquer la règle d'élagage si une des 18 combinaisons attendue
     manque de mesure ou de verdict, et liste les exécutions manquantes ;
