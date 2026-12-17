/**
 * MissionPulse 0.2.6 — panel domain types (lot 0: model only).
 *
 * Pure core module: no I/O, no framework. See docs/0.2.6-modele.md.
 */

import type { ApplicationStatus } from '../types/tracking';
import type { Grade } from '../types/score';

export type MissionId = string;

/** The two segments decided by Guy (17 Dec. 2026). */
export type PanelSegment = 'toReview' | 'all';

/**
 * Triage disposition of a mission, derived from existing storage:
 * - `trackingStatus`: current tracking status, or null when never tracked;
 * - `hidden`: present in the `hiddenMissions` map ("Écarter").
 */
export interface MissionDisposition {
  readonly id: MissionId;
  readonly trackingStatus: ApplicationStatus | null;
  /**
   * Scheduled next action of the tracking record, if any. A `detected`
   * mission with a valid `nextActionAt` is a tracked dossier in 0.2.5
   * (`isTrackedDossier`), hence followed.
   */
  readonly nextActionAt?: string | null;
  readonly hidden: boolean;
}

/** Letter shown for a mission; null = not rated (never shown as F). */
export type PanelGrade = Grade | null;

/** A mission as the panel list sees it, after search/filters/connectors. */
export interface PanelMission extends MissionDisposition {
  readonly grade: PanelGrade;
  /** True when the id is in `seenMissionIds`. */
  readonly seen: boolean;
}

/** Where the favori / comparaison / copie actions live in 0.2.6. */
export type CardActionPlacement = 'detailSheet' | 'removed';

export type LegacyCardAction =
  | 'favorite'
  | 'compare'
  | 'copyLink'
  | 'copyPitch'
  | 'hide'
  | 'follow'
  | 'trackingTransitions'
  | 'relevanceFeedback'
  | 'openToApply'
  | 'expandDetails'
  | 'swipeFavorite'
  | 'swipeHide';
