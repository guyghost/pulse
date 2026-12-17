/**
 * « Nouveau » badge derivation — reuses the existing seen/unseen status
 * (`seenMissionIds` in chrome.storage.local, capped at MAX_SEEN_IDS).
 */

import type { MissionId } from './panel-types';

export const NEW_BADGE_LABEL = 'Nouveau';

/** « Nouveau » iff the mission has not been marked seen. */
export function isNewMission(id: MissionId, seenIds: ReadonlySet<MissionId>): boolean {
  return !seenIds.has(id);
}

/**
 * Events that can mark a mission as seen.
 *
 * 0.2.5 reality: the dwell rule (1.5 s visible at ≥ 60 %) only persists
 * "seen" inside the stable arrival queue (`stable-queue`); in the default
 * `all-feed` mode the dwell signal is ignored by the arrival queue machine,
 * and `handleMissionSeen` is not called by the UI. So in the default list,
 * « Nouveau » currently stays until something else marks the mission.
 *
 * 0.2.6 decision: the dense list marks a mission seen after the same dwell
 * threshold in BOTH modes, through the existing batched flush
 * (`handleMissionSeen` → `flushSeenIds`). This is a functional change of
 * lot 5, to be confirmed (see doc, open questions).
 */
export type SeenTrigger = 'dwell' | 'select' | 'openAnnouncement' | 'openSheet';

export function marksSeen(trigger: SeenTrigger): boolean {
  return trigger !== 'select';
}

/**
 * Known limit carried over from 0.2.5: `seenMissionIds` keeps the 2 000 most
 * recent ids, so an old mission can become « Nouveau » again.
 */
export const SEEN_IDS_LIMIT_NOTE =
  'seenMissionIds is capped at 2 000 ids; older missions may show « Nouveau » again.';
