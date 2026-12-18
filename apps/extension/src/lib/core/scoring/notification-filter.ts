import type { Mission } from '../types/mission';
import { getMissionScore } from './mission-grade';

/**
 * Returns the canonical mission score, identical to the one displayed/ranked in
 * the feed (`scoreBreakdown.total ?? semanticScore ?? score`). Notification
 * thresholds must apply to the same score the user sees — not to the semantic
 * component alone.
 * Pure function.
 */
const bestScore = (mission: Mission): number | null => getMissionScore(mission);

/**
 * Filters missions that should trigger a notification.
 *
 * A mission is notifiable if:
 * 1. It's not in the list of seen or previously notified IDs
 * 2. It has a score >= the threshold (semantic score preferred)
 *
 * Pure function: no I/O, no async, no side effects.
 *
 * @param missions - All missions from the scan
 * @param excludedIds - IDs already seen or notified
 * @param scoreThreshold - Minimum score to trigger notification (0-100)
 * @returns Missions sorted by best score (highest first) that meet notification criteria
 */
export const filterNotifiableMissions = (
  missions: Mission[],
  excludedIds: string[],
  scoreThreshold: number
): Mission[] => {
  const excludedSet = new Set(excludedIds);

  return missions
    .filter((mission) => {
      if (excludedSet.has(mission.id)) {
        return false;
      }

      // Must have a score (basic or semantic)
      const score = bestScore(mission);
      if (score === null) {
        return false;
      }

      // Score must meet threshold
      return score >= scoreThreshold;
    })
    .sort((a, b) => (bestScore(b) ?? 0) - (bestScore(a) ?? 0));
};
