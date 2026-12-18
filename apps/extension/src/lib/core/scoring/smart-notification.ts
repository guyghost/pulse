import type { Mission } from '../types/mission';
import { getMissionScore } from './mission-grade';

/**
 * Configuration for smart notification filtering.
 * Allows users to define precise criteria beyond a global score threshold.
 */
export interface SmartNotificationCriteria {
  /** Minimum score threshold (0-100). Default: 70 */
  scoreThreshold: number;
  /** Required stacks — mission must include at least one. Empty = no filter */
  requiredStacks: string[];
  /** Minimum TJM — mission must have tjm >= this value. 0 = no filter */
  minTJM: number;
  /** Maximum results per notification batch */
  maxResults: number;
}

export interface SmartNotificationPreview {
  totalMissions: number;
  excludedCount: number;
  matchingCount: number;
  notifyCount: number;
  limitedCount: number;
}

export const DEFAULT_SMART_CRITERIA: SmartNotificationCriteria = {
  scoreThreshold: 70,
  requiredStacks: [],
  minTJM: 0,
  maxResults: 5,
};

/**
 * Canonical mission score — same source as the feed ranking/grade.
 */
const bestScore = (mission: Mission): number | null => getMissionScore(mission);

/**
 * Filters missions using smart notification criteria.
 * Combines score threshold with stack and TJM requirements.
 *
 * Pure function — no I/O, no async, no side effects.
 *
 * @param missions - All missions from the scan
 * @param excludedIds - IDs already seen or notified
 * @param criteria - Smart notification criteria
 * @returns Sorted missions (highest score first) matching all criteria
 */
export const filterSmartNotifications = (
  missions: Mission[],
  excludedIds: string[],
  criteria: SmartNotificationCriteria
): Mission[] => {
  const excludedSet = new Set(excludedIds);
  const requiredStacksLower = criteria.requiredStacks.filter(Boolean).map((s) => s.toLowerCase());

  return missions
    .filter((mission) => {
      if (excludedSet.has(mission.id)) {
        return false;
      }

      const score = bestScore(mission);
      if (score === null || score < criteria.scoreThreshold) {
        return false;
      }

      // Stack filter: mission must contain at least one required stack
      if (requiredStacksLower.length > 0) {
        const missionStacksLower = new Set(
          mission.stack.filter(Boolean).map((s) => s.toLowerCase())
        );
        const hasMatch = requiredStacksLower.some((req) => missionStacksLower.has(req));
        if (!hasMatch) {
          return false;
        }
      }

      // TJM filter
      if (criteria.minTJM > 0) {
        if (mission.tjm === null || mission.tjm < criteria.minTJM) {
          return false;
        }
      }

      return true;
    })
    .sort((a, b) => (bestScore(b) ?? 0) - (bestScore(a) ?? 0))
    .slice(0, criteria.maxResults);
};

export const summarizeSmartNotificationPreview = (
  missions: Mission[],
  seenIds: string[],
  criteria: SmartNotificationCriteria,
  notifiedIds: string[] = []
): SmartNotificationPreview => {
  const excludedIds = [...seenIds, ...notifiedIds];
  const allMatches = filterSmartNotifications(missions, excludedIds, {
    ...criteria,
    maxResults: Number.MAX_SAFE_INTEGER,
  });
  const excludedSet = new Set(excludedIds);
  const notifyCount = Math.min(allMatches.length, Math.max(0, criteria.maxResults));

  return {
    totalMissions: missions.length,
    excludedCount: missions.filter((mission) => excludedSet.has(mission.id)).length,
    matchingCount: allMatches.length,
    notifyCount,
    limitedCount: Math.max(0, allMatches.length - notifyCount),
  };
};
