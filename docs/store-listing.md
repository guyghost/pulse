# Chrome Web Store — Fiche de publication

Version cible : **0.2.6** (alignée sur `https://www.missionpulse.app` et sur le manifest `0.2.6`, aucune nouvelle permission Chrome par rapport à la `0.2.5`).
Dernier build scellé précédent : **0.2.5** au commit `5eb7ab830a75a459aba8f02b1b22208706a5998e` (GitHub Release `v0.2.5`, `missionpulse.zip` SHA-256 `5e2c5321f9c799444851d5a90869ebda4814fd55823b543ada6c1a54767754f3`). Toute affirmation ci-dessous décrit le `manifest.json` et le bundle réellement livrés dans `missionpulse.zip`, pas le manifest source complet. Le brouillon des réponses au questionnaire de confidentialité du dashboard CWS est dans [`cws-privacy-questionnaire.md`](./cws-privacy-questionnaire.md).

---

## Informations générales

- **Nom** : MissionPulse
- **Catégorie** : Productivity
- **Langue** : Français
- **Site web** : https://www.missionpulse.app
- **Politique de confidentialité** : https://www.missionpulse.app/privacy
- **Code source** : https://github.com/guyghost/pulse

---

## Résumé court (132 caractères max)

> 4 plateformes freelance, 1 seul feed dans Chrome. Missions notées de A à F selon ton profil. Gratuit, sans compte, local par défaut.

---

## Description détaillée

**MissionPulse** est une extension Chrome gratuite pour les freelances tech en France et en remote. Elle réunit les missions de Free-Work, LeHibou, Hiway et Cherry Pick dans un panneau latéral unique, note chaque annonce de A à F selon tes critères et t'explique pourquoi. Le classement t'aide à trier ; c'est toi qui décides.

### Ce que fait MissionPulse

- **4 plateformes, 1 seul feed** — Centralise Free-Work, LeHibou, Hiway et Cherry Pick directement dans le panneau latéral Chrome, sans multiplier les onglets.
- **Notes de A à F et explication détaillée** — Chaque mission reçoit une note selon ta stack, ton TJM minimum, ta localisation, ta séniorité et tes préférences de télétravail. Ouvre « Pourquoi cette note ? » sur n'importe quelle ligne pour voir les critères qui pèsent.
- **Tri rapide au quotidien** — Repère immédiatement ce qui vient d'arriver grâce à la pastille « Nouveau », filtre entre « À examiner » et « Toutes », puis clique sur « Suivre » ou « Écarter » (avec restauration possible à tout moment).
- **Suivi de candidatures intégré** — Passe une mission en suivi, note ton avancement et retrouve toutes tes opportunités au même endroit, sans tableur parallèle.
- **Alertes et résumé quotidien** — Choisis une note minimale, un TJM et des stacks requises. Chrome te prévient par notification et badge sur l'icône dès qu'une mission correspond, avec un résumé quotidien à 9 h — sans e-mail ni compte.
- **Radar TJM et comparaison** — Consulte l'historique local des TJM par stack et par source, et compare jusqu'à 3 missions côte à côte.
- **Déduplication** — Regroupe les missions publiées sur plusieurs plateformes pour réduire le bruit.
- **Profil, CV et sauvegarde locale** — Garde ton profil et tes expériences dans Chrome (import LinkedIn optionnel déclenché par toi), et exporte tes données en JSON, CSV ou Markdown quand tu veux.
- **Assistant de formulaire local (désactivé par défaut)** — Sur les formulaires des plateformes supportées, propose des valeurs issues de ton profil sur ta machine. Rien n'est inséré sans ta validation et aucun formulaire n'est soumis à ta place.
- **IA optionnelle, jamais obligatoire** — Le classement de base est déterministe et fonctionne sans IA. Quand Gemini Nano est disponible dans Chrome, il peut affiner la note en local. Tu peux aussi activer la classification cloud avec ta propre clé Vercel AI Gateway.

### Plateformes supportées

- Free-Work (`www.free-work.com`)
- LeHibou (`*.lehibou.com`)
- Hiway (`hiway-missions.fr`)
- Cherry Pick (`app.cherry-pick.io`)

### Comment ça marche

1. **Ajoute l'extension** depuis le Chrome Web Store — aucun compte à créer.
2. **Règle ton profil** : stack, TJM minimum, localisation et préférences de télétravail.
3. **Reste connecté normalement** à tes plateformes habituelles dans Chrome.
4. **Ouvre le panneau latéral** : MissionPulse récupère et classe les missions pour que tu repères vite celles qui te correspondent.

### Compatibilité

Google Chrome, version 114 ou ultérieure.

### Confidentialité

Par défaut, tes missions, ton profil, ton CV et tes réglages restent dans ton navigateur. MissionPulse fonctionne sans compte, sans serveur MissionPulse, sans publicité et sans télémétrie.

L'extension interroge directement les 4 plateformes depuis Chrome avec tes critères de recherche. Elle ne stocke jamais tes mots de passe. Pour LeHibou, elle lit uniquement les cookies que Chrome enverrait lui-même à l'endpoint de liste des missions LeHibou et les joint à cette seule requête via une règle réseau temporaire supprimée immédiatement après ; pour Cherry Pick, Chrome joint tes cookies aux seules requêtes vers Cherry Pick. Aucun identifiant ni cookie n'est transmis à MissionPulse ou à un tiers.

**Seule exception externe (opt-in) :** si tu saisis ta propre clé Vercel AI Gateway dans les paramètres, seuls le titre (200 caractères max), les technologies, le mode de travail et la description (1 500 caractères max) des annonces non encore classées sont envoyés à ce service, avec la conservation des données désactivée côté fournisseur (la description d'une annonce peut toutefois mentionner un tarif ou un lieu). Ton profil, tes cookies, ton TJM et ta localisation ne sont jamais transmis.

Projet open source (licence MIT) : https://github.com/guyghost/pulse

---

## Notes de version — 0.2.6 (Store & GitHub Release)

- **Panneau latéral repensé** : liste plus dense et lisible d'un coup d'œil, bloc dépliable « Pourquoi cette note ? » à la sélection d'une mission, et navigation supérieure clarifiée.
- **Tri plus fluide** : deux vues (« À examiner » et « Toutes »), pastille « Nouveau » et actions directes « Suivre », « Écarter » et « Restaurer ».
- **Nouvelle identité visuelle** : icône « Onde de Verre » et contrastes renforcés, avec navigation clavier améliorée.
- **Notifications affinées** : résumé quotidien à 9 h plus lisible, sans marquer une mission comme vue avant que tu l'aies consultée dans le panneau.
- **Aucune nouvelle permission Chrome.**

---

## Éléments de langage (comms)

À utiliser tels quels sur la landing, les réseaux et le support, pour rester aligné avec la `0.2.6` :

- « 4 plateformes : Free-Work, LeHibou, Hiway, Cherry Pick. »
- « Exécution dans Chrome (114+), sans compte MissionPulse. »
- « Missions notées de A à F selon ton profil, avec explication détaillée. Le classement t'aide à trier ; c'est toi qui décides. »
- « Aucune donnée envoyée à MissionPulse. Classification cloud uniquement avec ta propre clé Vercel AI Gateway. »
- « Gemini Nano local quand Chrome le propose ; sinon classement déterministe. »
- À ne pas promettre pour `0.2.6` : compte, synchronisation, Copilot, génération de candidature côté serveur, autres plateformes que les 4 ci-dessus, scores chiffrés ou fourchettes de TJM, « 100 % hors ligne ».

---

## Assets Chrome Web Store

Les cinq captures proviennent du [build candidat 0.2.6](./store-screenshots/0.2.6/README.md) et utilisent des données d’exemple.

| Asset                                                | Fichier                                                | Taille   |
| ---------------------------------------------------- | ------------------------------------------------------ | -------- |
| Capture 1 — Liste                                    | `store-assets/screenshot-1-liste.png`                  | 1280×800 |
| Capture 2 — Pourquoi A ?                             | `store-assets/screenshot-2-pourquoi.png`               | 1280×800 |
| Capture 3 — Suivre et écarter les nouvelles missions | `store-assets/screenshot-3-suivre-ecarter-nouveau.png` | 1280×800 |
| Capture 4 — Résumé quotidien                         | `store-assets/screenshot-4-resume-quotidien.png`       | 1280×800 |
| Capture 5 — Suivi des candidatures                   | `store-assets/screenshot-5-suivi-candidatures.png`     | 1280×800 |
| Promo tile                                           | `store-assets/promo-tile-440x280.png`                  | 440×280  |
| Marquee promotionnelle                               | `store-assets/marquee-1400x560.png`                    | 1400×560 |
| Icône 128px                                          | `static/icons/icon-128.png`                            | 128×128  |

---

## Permissions justifiées

Statut : **défaut** = utilisé sans action particulière de l'utilisateur ; **opt-in** = seulement
après une action ou un réglage explicite. Le manifest 0.2.6 conserve exactement les mêmes permissions
que la 0.2.5 (qui avait retiré `activeTab`, `identity`, et les hosts `copilot.missionpulse.app` et
`ai-gateway.vercel.app`, présents sans usage dans 0.2.4).

| Permission              | Statut | Justification                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sidePanel`             | défaut | Toute l'interface (feed, profil, CV, candidatures, TJM, paramètres) vit dans le panneau latéral Chrome.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `storage`               | défaut | Stockage local (`chrome.storage.local`) des paramètres, favoris, caches et de la clé AI Gateway facultative ; jamais synchronisé.                                                                                                                                                                                                                                                                                                                                                                                                |
| `cookies`               | défaut | LeHibou : détecter la présence du cookie de session `rt`, puis joindre à la seule requête de liste des missions (`https://api.lehibou.com/api/search/mission/list`) les cookies que le navigateur enverrait lui-même à cette URL (portée domaine, chemin et `Secure` respectée, RFC 6265) ; en-tête placé temporairement dans une règle DNR dynamique limitée à cet endpoint, supprimée après la requête et au démarrage du service worker. LinkedIn (opt-in) : vérifier la présence du cookie `li_at` avant l'import du profil. |
| `alarms`                | défaut | Scan automatique périodique, digest quotidien et sondes de santé des connecteurs.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `notifications`         | défaut | Alertes pour les missions à haut score, digest quotidien et suggestion d'activer le scan automatique.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `declarativeNetRequest` | défaut | Règles dynamiques limitées aux domaines des plateformes : en-têtes `Origin`/`Referer` pour Free-Work et LeHibou, en-tête `Cookie` LeHibou pour la seule requête de liste des missions vers `api.lehibou.com`. Aucune règle sur d'autres sites.                                                                                                                                                                                                                                                                                   |
| `scripting`             | opt-in | Extraction DOM du profil LinkedIn dans les onglets LinkedIn du profil, après autorisation explicite (permission optionnelle LinkedIn) et geste utilisateur.                                                                                                                                                                                                                                                                                                                                                                      |

### Hosts (`host_permissions`, manifest livré)

| Host                                         | Statut | Justification                                                                                                                                                                                      |
| -------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `https://www.free-work.com/*`                | défaut | Lecture des missions Free-Work (API publique, sans cookies) ; script de contenu de l'assistant de formulaire.                                                                                      |
| `https://*.lehibou.com/*`                    | défaut | Lecture des missions LeHibou avec la session LeHibou de l'utilisateur ; script de contenu de l'assistant de formulaire.                                                                            |
| `https://hiway-missions.fr/*`                | défaut | Plateforme Hiway ; script de contenu de l'assistant de formulaire.                                                                                                                                 |
| `https://jhgjtlkfewuiiofxfrvh.supabase.co/*` | défaut | API REST Supabase **appartenant à Hiway** (clé anonyme publique du site Hiway) d'où proviennent les missions Hiway. Ce n'est pas un backend MissionPulse. Aucun script de contenu n'y est injecté. |
| `https://app.cherry-pick.io/*`               | défaut | Lecture des missions Cherry Pick ; script de contenu de l'assistant de formulaire.                                                                                                                 |
| `https://ai-gateway.vercel.sh/*`             | opt-in | Classification des missions par Vercel AI Gateway, uniquement si l'utilisateur enregistre sa propre clé.                                                                                           |

| Permission optionnelle      | Statut | Justification                                                                                          |
| --------------------------- | ------ | ------------------------------------------------------------------------------------------------------ |
| `optional_host_permissions` | opt-in | `https://www.linkedin.com/*`, demandé uniquement pendant le geste utilisateur d'import du profil actif |

Le script de contenu (`content_scripts`) de l'assistant de formulaire est injecté uniquement sur
les pages des 4 plateformes (`www.free-work.com`, `*.lehibou.com`, `hiway-missions.fr`,
`app.cherry-pick.io`) ; depuis 0.2.5, le host d'API Supabase de Hiway n'en reçoit plus
(`formAssistMatches` dans `apps/extension/src/lib/shell/connectors/meta.ts`). Il reste inerte tant
que l'assistant de formulaire n'est pas activé dans les paramètres (désactivé par défaut).

### Risques de revue (0.2.5 → 0.2.6)

- Corrigés depuis 0.2.5 (par rapport à 0.2.4) et inchangés en 0.2.6 : `identity`, `activeTab`,
  `https://copilot.missionpulse.app/*` et `https://ai-gateway.vercel.app/*` retirés du manifest
  (Copilot fermé au build : le service worker n'instancie qu'un coordinateur désactivé) ; plus de
  script de contenu sur le host d'API Supabase de Hiway ; cookies LeHibou limités à ceux en portée
  de l'endpoint de liste des missions. `apps/extension/scripts/verify-manifest.ts` refuse désormais
  `identity` et `activeTab` dans un build de release.
- Risque résiduel : lecture de cookies tiers (LeHibou). Elle est nécessaire à la fonctionnalité,
  limitée à la portée de l'API et transmise uniquement à LeHibou ; la justification doit rester
  identique entre la fiche, le questionnaire et la politique de confidentialité.
- Risque résiduel : transfert du contenu des annonces à Vercel AI Gateway (opt-in, clé
  personnelle) ; la description, la politique et la catégorie « Contenu des sites Web » du
  questionnaire doivent rester cohérentes.
