# Captures MissionPulse 0.2.6

Les onze fichiers prêts à utiliser sont dans [rc-0.2.6-final/store](./rc-0.2.6-final/store/) et [rc-0.2.6-final/site](./rc-0.2.6-final/site/). La composition copie ces mêmes PNG dans `apps/extension/store-assets/` et `apps/landing/static/captures/`. Les commandes historiques de composition des directions A et B restent disponibles pour la 0.2.5.

## Reproduire les captures

Depuis la racine du dépôt, avec les dépendances pnpm installées, Chrome for Testing de Playwright, Xvfb, xauth, xdotool, xwininfo, ffmpeg et Pillow. Le rendu de référence utilise Node 24, le fuseau Europe/Paris, Pillow 13 et la police Inter fournie dans `scripts/store-screenshots/fonts/`.

```bash
eval "$(fnm env)" && fnm use 24 && export COREPACK_HOME=/home/box/.cache/corepack
export TZ=Europe/Paris
pnpm store-screenshots:026
pnpm store-screenshots:final:026
```

La première commande pnpm reconstruit l’extension, vérifie les versions du paquet et des deux manifestes, puis capture le panneau latéral ouvert par Chrome à 1× et 2× dans deux écrans Xvfb isolés. Le port CDP par défaut est 9333. La seconde commande suffit pour recomposer à partir des bruts du dépôt. Les dates de la démo sont relatives au jour de la prise.

Cette commande reprend uniquement le Suivi 2× avec le build déjà vérifié, dans le même environnement Node.

```bash
STORE_SCREENSHOTS_SKIP_BUILD=1 STORE_SCREENSHOTS_DEVICE_SCALE=2 STORE_SCREENSHOTS_SCREENS=06-suivi \
  xvfb-run -a -s '-screen 0 1920x1200x24' pnpm store-screenshots
```

La copie pour la revue graphique nécessite un accès en écriture au dossier de destination.

```bash
cp -R docs/store-screenshots/0.2.6/rc-0.2.6-final /workspace/launch-design/captures-0.2.6/
```

## Origine et contrôles

- Les parseurs de régression des quatre plateformes fournissent les modèles de missions. Les libellés, identifiants locaux, tarifs, dates et compétences sont des données d’exemple. Le profil est enregistré par le service worker qui recalcule les notes. Deux filtres sont appliqués par l’interface, note minimale C et TJM minimal de 400 €/j.
- Les trois premières annonces sont non vues. Dans la seule cible CDP du panneau temporaire, le script saute l’observation des lignes de mission au seuil de 0,5. Le délai de lecture de 1,5 s ne démarre donc pas. Les pastilles sont celles du produit. Le script contrôle leur présence, la sélection, les actions et les neuf résultats. La préférence de police standard de Chrome est réglée à 13 px pour les vues Missions afin de faire tenir le texte du champ de recherche.
- Le Suivi utilise un autre profil jetable. Les cinq dossiers passent par `UPDATE_TRACKING` et les relances par `UPDATE_TRACKING_DETAILS`. Le script redonne aux transitions leurs dates d’exemple avec `RESTORE_TRACKING` afin que la candidature précède la relance. La locale fr-FR est imposée au contexte et au navigateur. La date a été vérifiée aussi dans le champ natif.
- Pour le résumé, le script vérifie la programmation à 9 h, avance une occurrence de l’alarme `daily-digest` et attend la livraison par Chrome. ffmpeg capture la nouvelle fenêtre X11 de 360 × 142 px dans `notification.png`. La composition place cette bulle intacte et la liste 1× sur le fond de bureau du cadrage. L’horloge de la scène reprend l’heure programmée. L’heure de la machine reste inchangée.

## Géométrie

Les répertoires `panel-1x/` et `panel-2x/` contiennent les prises brutes. Les quatre panneaux du site reprennent les images 2× de 840 × 1322 px. Le nom historique `01b-feed-scrolled` désigne désormais la liste en haut. La sauvegarde est coupée à 550 px CSS avant les diagnostics. Pour les deux moitiés du Suivi, CDP porte la hauteur à 4200 px CSS. Les limites des cartes sont mesurées dans le DOM et seules les deux plages utiles sont capturées. Le séparateur est ajouté dans les marges pour obtenir 840 × 1800 et 840 × 1806 px, sans redimensionner le contenu.

Les visuels Store font 1280 × 800 px. Le panneau de 420 × 661 px est posé en (90, 40) à 0,9×, soit 378 × 595 px. Les loupes utilisent les sources 2× avec un zoom de 1,18 par rapport au CSS. La mention « Données d'exemple » est placée en bas à gauche, hors de l’interface.

| Visuel                | Plage source à 1×, fin exclue                      | Origine de la loupe |
| --------------------- | -------------------------------------------------- | ------------------- |
| 01 Liste              | y de 100 à 428                                     | (240, 170)          |
| 02 Pourquoi           | y de 197 à 500                                     | (240, 244)          |
| 03 Nouveau et actions | y de 197 à 274 puis de 445 à 500, séparés de 14 px | (240, 259)          |
| 04 Résumé             | (460, 591) à (856, 756) dans la scène, zoom 1,2    | (236, 343)          |
| 05 Suivi              | y de 200 à 582 après défilement jusqu’aux relances | (240, 286)          |

Le visuel 04 reprend la partie de la scène située entre x = 380 et x = 1280 à 0,72× en (40, 112). La loupe est remontée pour dégager la notification d’origine. La loupe du Suivi inclut les boutons sous le champ de date.
