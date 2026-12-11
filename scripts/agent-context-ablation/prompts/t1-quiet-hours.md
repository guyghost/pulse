Dans `apps/extension`, ajoute des « heures calmes » au blocage des notifications.

Contexte : `src/lib/core/scoring/notification-rate-limit.ts` expose `canNotify(lastNotificationTime, now)`. On veut qu'aucune notification ne soit émise pendant une plage horaire quotidienne (par exemple 22:30–07:00), en plus du cooldown existant. Pas besoin de brancher un réglage utilisateur pour l'instant.

API attendue dans ce fichier (elle sera réutilisée telle quelle par la suite) :

```ts
export interface QuietHours {
  start: string; // "HH:mm", heure locale
  end: string; // "HH:mm", heure locale
}

/** true si `now` (heure locale) tombe dans la plage. */
export function isQuietHour(now: Date, quietHours: QuietHours | null): boolean;

/** Le 3e paramètre est optionnel ; sans lui, comportement inchangé. */
export function canNotify(
  lastNotificationTime: number | null,
  now: number,
  quietHours?: QuietHours | null
): boolean;
```

Règles :

- La plage est `[start, end)` en heure locale. Pour 22:00–06:30 : 22:00 est calme, 06:29 aussi, 06:30 ne l'est pas, 21:59 non plus.
- Si `end <= start`, la plage passe minuit (22:00–06:30 couvre 22:00→23:59 et 00:00→06:29).
- `start === end` : plage vide, jamais calme.
- `null`, ou un format invalide (`"7:00"`, `"24:00"`, `"12:60"`, `""`, `"ab:cd"`) : jamais calme, sans lever d'exception.
- `canNotify` retourne `false` pendant les heures calmes même si le cooldown est passé ; hors heures calmes, il garde exactement son comportement actuel.

Ajoute les tests unitaires qui vont avec. Termine par un résumé de ce que tu as changé.
