/** Independent of the panel's read history, including its eviction order. */
export const MAX_NOTIFIED_IDS = 2000;

export function markAsNotified(
  currentIds: readonly string[],
  sentIds: readonly string[]
): string[] {
  return [...new Set([...currentIds, ...sentIds])].slice(-MAX_NOTIFIED_IDS);
}
