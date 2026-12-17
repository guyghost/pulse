/**
 * Segment semantics: « À examiner · N » and « Toutes ».
 *
 * Input lists are the missions already scoped by connectors, search, filters
 * and the favourites filter (the existing feed pipeline). Segments only add
 * the triage rule on top.
 */

import type { MissionDisposition, MissionId, PanelSegment } from './panel-types';

/**
 * A mission is "suivie" when it is a tracked dossier in the existing domain
 * (`isTrackedDossier`, pipeline-summary.ts): a tracking record exists and
 * either left the `detected` stage (« Suivre » moves it to `selected`) or is
 * still `detected` but has a valid scheduled next action. No record = not
 * followed. Archived / rejected dossiers remain followed: they are reviewed.
 */
export function isFollowed(
  mission: Pick<MissionDisposition, 'trackingStatus' | 'nextActionAt'>
): boolean {
  if (mission.trackingStatus === null) {
    return false;
  }
  if (mission.trackingStatus !== 'detected') {
    return true;
  }
  const next = mission.nextActionAt;
  return typeof next === 'string' && Number.isFinite(Date.parse(next));
}

export function isDismissed(mission: Pick<MissionDisposition, 'hidden'>): boolean {
  return mission.hidden;
}

/** « À examiner » = neither followed nor dismissed. Independent of seen/unseen. */
export function isToReview(mission: MissionDisposition): boolean {
  return !isFollowed(mission) && !isDismissed(mission);
}

export interface SegmentOptions {
  /**
   * Existing « Voir les ignorées » mode (shortcut h). When on, the scoped list
   * already contains hidden missions and « Toutes » shows them.
   */
  readonly showHidden: boolean;
}

/**
 * « Toutes » = every scoped mission, followed ones included. Dismissed
 * missions stay hidden unless « Voir les ignorées » is on, so the segment
 * never contradicts the existing hide behaviour.
 */
export function isInAllSegment(mission: MissionDisposition, options: SegmentOptions): boolean {
  return options.showHidden || !isDismissed(mission);
}

export function isInSegment(
  mission: MissionDisposition,
  segment: PanelSegment,
  options: SegmentOptions
): boolean {
  return segment === 'toReview' ? isToReview(mission) : isInAllSegment(mission, options);
}

export function filterSegment<T extends MissionDisposition>(
  missions: readonly T[],
  segment: PanelSegment,
  options: SegmentOptions
): T[] {
  return missions.filter((mission) => isInSegment(mission, segment, options));
}

export interface SegmentCounts {
  /** N in « À examiner · N ». */
  readonly toReview: number;
  readonly all: number;
}

export function countSegments(
  missions: readonly MissionDisposition[],
  options: SegmentOptions
): SegmentCounts {
  let toReview = 0;
  let all = 0;
  for (const mission of missions) {
    if (isToReview(mission)) {
      toReview += 1;
    }
    if (isInAllSegment(mission, options)) {
      all += 1;
    }
  }
  return { toReview, all };
}

/** Segment label. The count is hidden while loading (screen 05). */
export function segmentLabel(segment: PanelSegment, count: number | null): string {
  const name = segment === 'toReview' ? 'À examiner' : 'Toutes';
  if (segment === 'all' || count === null) {
    return name;
  }
  return `${name} · ${count}`;
}

export function idsOf(missions: readonly { id: MissionId }[]): MissionId[] {
  return missions.map((mission) => mission.id);
}
