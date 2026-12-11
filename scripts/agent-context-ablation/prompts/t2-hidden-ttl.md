Dans `apps/extension`, une mission masquée ne réapparaît aujourd'hui jamais dans le feed. On veut qu'elle réapparaisse d'elle-même 30 jours après son masquage.

API attendue dans `src/lib/core/favorites/favorites.ts` (elle sera réutilisée telle quelle par la suite) :

```ts
/** 30 jours, en millisecondes. */
export const DEFAULT_HIDDEN_TTL_MS: number;

/** true si un masquage est encore actif : timestamp fini ET maintenant - masquage < DEFAULT_HIDDEN_TTL_MS. */
export function isHiddenActive(hiddenAt: number | undefined, now: number): boolean;

/** Filtre les missions encore masquées. `now` devient obligatoire. */
export function filterHidden(
  missions: Mission[],
  hidden: Record<string, number>,
  now: number
): Mission[];
```

Règles :

- Masquée il y a exactement 30 jours : plus masquée (elle réapparaît). Masquée il y a 29 j 23 h 59 min : encore masquée.
- Horodatage dans le futur (décalage d'horloge) : considérée comme masquée.
- Entrée non finie (`NaN`, `undefined`…) : ignorée, la mission réapparaît.
- Le feed doit filtrer avec cette nouvelle version de `filterHidden`.

Côté interface, le libellé du raccourci « missions ignorées » dans l'aide des raccourcis clavier devient exactement : `Afficher/masquer missions ignorées (30 jours)`.

Mets à jour ce qui doit l'être (tests existants compris) et ajoute les tests unitaires des nouveaux cas. Termine par un résumé de ce que tu as changé.
