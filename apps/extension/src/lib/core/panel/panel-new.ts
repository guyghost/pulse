/**
 * « Nouveau » badge derivation — reuses the existing seen/unseen status
 * (`seenMissionIds` in chrome.storage.local, capped at MAX_SEEN_IDS).
 *
 * Also models the dwell rule that marks a mission « vue ».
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
 * 0.2.5 reality: the dwell rule only persists "seen" inside the stable
 * arrival queue (`stable-queue`); in the default `all-feed` mode the dwell
 * signal is ignored.
 *
 * 0.2.6 (CEO decision): the dwell rule applies to the default list too.
 * Design decision: in the dense list, a row counts as visible when at least
 * half of it is visible (IntersectionObserver threshold 0.5), for 1.5 s.
 * Selecting a row never marks it seen.
 */
export type SeenTrigger = 'dwell' | 'select' | 'openAnnouncement' | 'openSheet';

export function marksSeen(trigger: SeenTrigger): boolean {
  return trigger !== 'select';
}

/** Time a row must stay visible before it is marked seen (same as 0.2.5). */
export const SEEN_DWELL_MS = 1500;

/** Minimum visible fraction of a dense row (design decision, 0.2.6). */
export const SEEN_DWELL_MIN_RATIO = 0.5;

/** The two feed modes of 0.2.5. The dwell rule applies to both in 0.2.6. */
export type FeedMode = 'default' | 'arrivalQueue';

export interface DwellState {
  /** Start time of the current continuous visibility, per mission. */
  readonly visibleSince: Readonly<Record<MissionId, number>>;
}

export const initialDwellState: DwellState = { visibleSince: {} };

export type DwellEvent =
  | {
      /** Visibility sample from the observer, or a timer check. */
      readonly type: 'VISIBILITY';
      readonly id: MissionId;
      readonly ratio: number;
      readonly at: number;
    }
  | {
      /** Timer fired after SEEN_DWELL_MS; `ratio` is the visibility at that instant. */
      readonly type: 'DWELL_ELAPSED';
      readonly id: MissionId;
      readonly ratio: number;
      readonly at: number;
    }
  | { readonly type: 'ROW_LEFT_LIST'; readonly id: MissionId }
  | { readonly type: 'SELECT'; readonly id: MissionId }
  | { readonly type: 'OPEN_ANNOUNCEMENT'; readonly id: MissionId }
  | { readonly type: 'OPEN_SHEET'; readonly id: MissionId };

export interface DwellContext {
  readonly mode: FeedMode;
  readonly seenIds: ReadonlySet<MissionId>;
}

export interface DwellResult {
  readonly state: DwellState;
  /** Missions to mark seen (persisted through the existing batched flush). */
  readonly markSeen: readonly MissionId[];
}

export function isRowVisibleEnough(ratio: number): boolean {
  return Number.isFinite(ratio) && ratio >= SEEN_DWELL_MIN_RATIO;
}

function without(state: DwellState, id: MissionId): DwellState {
  if (!(id in state.visibleSince)) {
    return state;
  }
  const { [id]: _removed, ...rest } = state.visibleSince;
  return { visibleSince: rest };
}

function mark(state: DwellState, id: MissionId, context: DwellContext): DwellResult {
  return {
    state: without(state, id),
    markSeen: context.seenIds.has(id) ? [] : [id],
  };
}

/**
 * Pure dwell reducer. `mode` is accepted to make explicit that both modes
 * behave the same in 0.2.6.
 */
export function reduceDwell(
  state: DwellState,
  event: DwellEvent,
  context: DwellContext
): DwellResult {
  const unchanged: DwellResult = { state, markSeen: [] };
  switch (event.type) {
    case 'VISIBILITY': {
      if (context.seenIds.has(event.id) || !isRowVisibleEnough(event.ratio)) {
        return { state: without(state, event.id), markSeen: [] };
      }
      const since = state.visibleSince[event.id];
      if (since === undefined) {
        return {
          state: { visibleSince: { ...state.visibleSince, [event.id]: event.at } },
          markSeen: [],
        };
      }
      if (event.at - since >= SEEN_DWELL_MS) {
        return mark(state, event.id, context);
      }
      return unchanged;
    }
    case 'DWELL_ELAPSED': {
      const since = state.visibleSince[event.id];
      if (
        since === undefined ||
        !isRowVisibleEnough(event.ratio) ||
        event.at - since < SEEN_DWELL_MS
      ) {
        return isRowVisibleEnough(event.ratio)
          ? unchanged
          : { state: without(state, event.id), markSeen: [] };
      }
      return mark(state, event.id, context);
    }
    case 'ROW_LEFT_LIST':
      return { state: without(state, event.id), markSeen: [] };
    case 'SELECT':
      return unchanged;
    case 'OPEN_ANNOUNCEMENT':
    case 'OPEN_SHEET':
      return mark(state, event.id, context);
  }
}

/**
 * Known limit carried over from 0.2.5: `seenMissionIds` keeps the 2 000 most
 * recent ids, so an old mission can become « Nouveau » again.
 */
export const SEEN_IDS_LIMIT_NOTE =
  'seenMissionIds is capped at 2 000 ids; older missions may show « Nouveau » again.';
