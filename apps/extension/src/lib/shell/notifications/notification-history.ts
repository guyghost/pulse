import { markAsNotified } from '../../core/seen/mark-notified';
import { getNotifiedIds, saveNotifiedIds } from '../storage/notified-missions';
import { getSeenIds } from '../storage/seen-missions';

export interface NotificationHistory {
  excludedIds: string[];
  recordDelivery(ids: string[]): Promise<void>;
}

// A scan and the daily alarm can overlap in the same service worker. Serialize
// the read, Chrome delivery and write so neither can reuse a stale snapshot.
let pendingDelivery = Promise.resolve();

export function withNotificationHistory<T>(
  unavailable: T,
  deliver: (history: NotificationHistory) => Promise<T>
): Promise<T> {
  const run = pendingDelivery.then(async () => {
    const history = await Promise.all([getSeenIds(), getNotifiedIds()]).catch(() => null);
    if (!history || !history.every(Array.isArray)) {
      // Skip this attempt rather than re-alerting or overwriting unread history.
      return unavailable;
    }
    const [seen, notified] = history;
    return deliver({
      // Before 0.2.6 the seen list also contained delivered notifications.
      excludedIds: [...seen, ...notified],
      async recordDelivery(ids) {
        // Chrome already accepted the notification. Preserve its result and focus
        // intent even if local storage fails.
        await saveNotifiedIds(markAsNotified(notified, ids)).catch(() => {});
      },
    });
  });
  pendingDelivery = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}
