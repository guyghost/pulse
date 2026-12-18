/**
 * Selection statechart of the 0.2.6 mission list, including the two-step ↵.
 *
 * States
 *   browsing  — no selection, no block. The active row (keyboard cursor) may exist.
 *   explained — one row selected, « Pourquoi {note} ? » open under it.
 *   announced — same as explained, after the announcement was opened at least once.
 *
 * Pure reducer: (state, event, context) -> { state, effects }. No I/O.
 */

import type { MissionDisposition, MissionId, PanelSegment } from './panel-types';
import { isFollowed } from './panel-segments';

export type SelectionPhase = 'browsing' | 'explained' | 'announced';

/** Interactive controls of the why block, in Tab order. */
export type WhyControl = 'openAnnouncement' | 'follow' | 'dismiss' | 'viewSheet';

/**
 * Where the keyboard focus is when the key is pressed.
 * - list: the listbox (aria-activedescendant) or a row;
 * - whyControl: a button/link inside the block;
 * - editable: search or any text field (letter shortcuts disabled);
 * - modal: a dialog/sheet is open (filters, help, detail sheet);
 * - other: any other control of the panel (segments, toolbar…).
 */
export type FocusZone =
  | { readonly kind: 'list' }
  | { readonly kind: 'whyControl'; readonly control: WhyControl }
  | { readonly kind: 'editable' }
  | { readonly kind: 'modal' }
  | { readonly kind: 'other' };

export interface PanelSelectionState {
  readonly phase: SelectionPhase;
  readonly segment: PanelSegment;
  /** Keyboard cursor; null when the list is empty. */
  readonly activeId: MissionId | null;
  /** Selected row; non-null exactly when phase !== 'browsing'. */
  readonly selectedId: MissionId | null;
}

export type PanelSelectionEvent =
  | { readonly type: 'ROW_CLICK'; readonly id: MissionId }
  | { readonly type: 'ROW_ACTIVATE'; readonly id: MissionId } // programmatic (e.g. deep link)
  | { readonly type: 'KEY_ENTER'; readonly repeat?: boolean }
  | { readonly type: 'KEY_SPACE'; readonly repeat?: boolean }
  | { readonly type: 'KEY_ESCAPE' }
  | { readonly type: 'KEY_MOVE'; readonly move: 'up' | 'down' | 'home' | 'end' }
  | { readonly type: 'KEY_FOLLOW'; readonly repeat?: boolean }
  | { readonly type: 'KEY_DISMISS'; readonly repeat?: boolean }
  | {
      readonly type: 'WHY_CONTROL_ACTIVATE';
      readonly control: WhyControl;
      readonly repeat?: boolean;
    }
  | { readonly type: 'SEGMENT_CHANGE'; readonly segment: PanelSegment }
  | {
      readonly type: 'LIST_CHANGED';
      /** Ids displayed before the change, to keep the cursor position stable. */
      readonly previousIds: readonly MissionId[];
    };

export interface PanelSelectionContext {
  /** Ordered ids of the rows currently displayed (current segment + filters). */
  readonly visibleIds: readonly MissionId[];
  readonly focus: FocusZone;
  readonly searchActive: boolean;
  /**
   * Disposition of the displayed missions, used to guard « Suivre » and
   * « Écarter ». A missing entry is treated as not followed, not hidden.
   */
  readonly dispositions?: ReadonlyMap<MissionId, MissionDisposition>;
  /** Tracking records loaded. While false or errored, « Suivre » is disabled. */
  readonly trackingLoaded: boolean;
}

export type PanelEffect =
  | { readonly type: 'OPEN_ANNOUNCEMENT'; readonly id: MissionId }
  | { readonly type: 'OPEN_DETAIL_SHEET'; readonly id: MissionId }
  | { readonly type: 'FOLLOW'; readonly id: MissionId }
  | { readonly type: 'DISMISS'; readonly id: MissionId }
  /** « Écarter » on an already dismissed mission restores it (existing toggle). */
  | { readonly type: 'RESTORE'; readonly id: MissionId }
  | { readonly type: 'FOCUS_LIST'; readonly id: MissionId | null }
  | { readonly type: 'SCROLL_INTO_VIEW'; readonly id: MissionId }
  | { readonly type: 'CLEAR_SEARCH' };

export interface PanelTransition {
  readonly state: PanelSelectionState;
  readonly effects: readonly PanelEffect[];
}

export function initialPanelSelection(
  visibleIds: readonly MissionId[],
  segment: PanelSegment = 'toReview'
): PanelSelectionState {
  return { phase: 'browsing', segment, activeId: visibleIds[0] ?? null, selectedId: null };
}

export const isBlockOpen = (state: PanelSelectionState): boolean => state.phase !== 'browsing';

function unchanged(state: PanelSelectionState): PanelTransition {
  return { state, effects: [] };
}

function indexOf(ids: readonly MissionId[], id: MissionId | null): number {
  return id === null ? -1 : ids.indexOf(id);
}

function movedId(
  ids: readonly MissionId[],
  from: MissionId | null,
  move: 'up' | 'down' | 'home' | 'end'
): MissionId | null {
  if (ids.length === 0) {
    return null;
  }
  const index = indexOf(ids, from);
  switch (move) {
    case 'home':
      return ids[0];
    case 'end':
      return ids[ids.length - 1];
    case 'down':
      return index < 0 ? ids[0] : ids[Math.min(index + 1, ids.length - 1)];
    case 'up':
      return index < 0 ? ids[0] : ids[Math.max(index - 1, 0)];
  }
}

/**
 * When the displayed list changes (follow, dismiss, undo, filter, refresh),
 * keep the cursor on the same mission if still visible; otherwise move to the
 * row that took its place (same index), clamped to the end. A selection whose
 * mission left the list is closed.
 */
export function reconcileList(
  state: PanelSelectionState,
  previousIds: readonly MissionId[],
  nextIds: readonly MissionId[]
): PanelSelectionState {
  if (nextIds.length === 0) {
    return { ...state, phase: 'browsing', activeId: null, selectedId: null };
  }
  const fallback = (id: MissionId | null): MissionId => {
    if (id !== null && nextIds.includes(id)) {
      return id;
    }
    const previousIndex = indexOf(previousIds, id);
    const index = previousIndex < 0 ? 0 : Math.min(previousIndex, nextIds.length - 1);
    return nextIds[index];
  };
  const selectedStillVisible = state.selectedId !== null && nextIds.includes(state.selectedId);
  if (state.phase !== 'browsing' && !selectedStillVisible) {
    const activeId = fallback(state.selectedId);
    return { ...state, phase: 'browsing', selectedId: null, activeId };
  }
  return { ...state, activeId: fallback(state.activeId) };
}

function select(state: PanelSelectionState, id: MissionId): PanelSelectionState {
  return { ...state, phase: 'explained', selectedId: id, activeId: id };
}

function closeBlock(state: PanelSelectionState): PanelTransition {
  return {
    state: { ...state, phase: 'browsing', selectedId: null },
    effects: [{ type: 'FOCUS_LIST', id: state.activeId }],
  };
}

function activateControl(
  state: PanelSelectionState,
  control: WhyControl,
  id: MissionId,
  context: PanelSelectionContext
): PanelTransition {
  switch (control) {
    case 'openAnnouncement':
      return {
        state: { ...state, phase: 'announced' },
        effects: [{ type: 'OPEN_ANNOUNCEMENT', id }],
      };
    case 'follow':
      return { state, effects: followEffect(context, id) };
    case 'dismiss':
      return { state, effects: dismissEffect(context, id) };
    case 'viewSheet':
      return { state, effects: [{ type: 'OPEN_DETAIL_SHEET', id }] };
  }
}

function dispositionOf(
  context: Pick<PanelSelectionContext, 'dispositions'>,
  id: MissionId
): Pick<MissionDisposition, 'trackingStatus' | 'nextActionAt' | 'hidden'> {
  return (
    context.dispositions?.get(id) ?? { trackingStatus: null, nextActionAt: null, hidden: false }
  );
}

/** « Suivre » only when tracking is loaded and the mission is not followed yet. */
export function canFollow(
  context: Pick<PanelSelectionContext, 'trackingLoaded' | 'dispositions'>,
  id: MissionId
): boolean {
  return context.trackingLoaded && !isFollowed(dispositionOf(context, id));
}

function followEffect(context: PanelSelectionContext, id: MissionId): PanelEffect[] {
  return canFollow(context, id) ? [{ type: 'FOLLOW', id }] : [];
}

function dismissEffect(context: PanelSelectionContext, id: MissionId): PanelEffect[] {
  return [{ type: dispositionOf(context, id).hidden ? 'RESTORE' : 'DISMISS', id }];
}

/** Transition function. */
export function reducePanelSelection(
  state: PanelSelectionState,
  event: PanelSelectionEvent,
  context: PanelSelectionContext
): PanelTransition {
  const { focus, visibleIds } = context;

  // Stale state: if the cursor or the selection points to a mission that is no
  // longer displayed (refresh, filter or async mutation before LIST_CHANGED),
  // reconcile first so that no effect ever targets a hidden mission.
  const activeStale = state.activeId !== null && !visibleIds.includes(state.activeId);
  const selectedStale = state.selectedId !== null && !visibleIds.includes(state.selectedId);
  if ((activeStale || selectedStale) && event.type !== 'LIST_CHANGED') {
    state = reconcileList(state, [], visibleIds);
    if (state.selectedId === null && selectedStale && event.type !== 'SEGMENT_CHANGE') {
      // The block disappeared: only re-target, do not act on the new cursor.
      return { state, effects: [{ type: 'FOCUS_LIST', id: state.activeId }] };
    }
  }

  // A modal owns the keyboard; the panel does not react.
  if (focus.kind === 'modal' && event.type.startsWith('KEY_')) {
    return unchanged(state);
  }

  switch (event.type) {
    case 'ROW_CLICK':
    case 'ROW_ACTIVATE': {
      if (!visibleIds.includes(event.id)) {
        return unchanged(state);
      }
      // Clicking the selected row keeps it selected (Espace closes the block).
      return {
        state: select(state, event.id),
        effects: [{ type: 'SCROLL_INTO_VIEW', id: event.id }],
      };
    }

    case 'KEY_ENTER': {
      if (focus.kind === 'editable') {
        return unchanged(state);
      }
      if (focus.kind === 'whyControl') {
        if (state.selectedId === null || event.repeat) {
          return unchanged(state);
        }
        return activateControl(state, focus.control, state.selectedId, context);
      }
      if (focus.kind !== 'list' || state.activeId === null) {
        return unchanged(state);
      }
      if (!visibleIds.includes(state.activeId)) {
        return unchanged(state);
      }
      if (state.phase === 'browsing' || state.selectedId !== state.activeId) {
        // First ↵: select the active row and open « Pourquoi A ? ».
        return { state: select(state, state.activeId), effects: [] };
      }
      // Second ↵ (and further ones): open the announcement. Auto-repeat ignored.
      if (event.repeat) {
        return unchanged(state);
      }
      return {
        state: { ...state, phase: 'announced' },
        effects: [{ type: 'OPEN_ANNOUNCEMENT', id: state.selectedId }],
      };
    }

    case 'KEY_SPACE': {
      if (focus.kind === 'whyControl') {
        if (state.selectedId === null || event.repeat) {
          return unchanged(state);
        }
        return activateControl(state, focus.control, state.selectedId, context);
      }
      if (focus.kind !== 'list' || state.activeId === null || event.repeat) {
        return unchanged(state);
      }
      if (state.phase !== 'browsing' && state.selectedId === state.activeId) {
        return closeBlock(state);
      }
      return { state: select(state, state.activeId), effects: [] };
    }

    case 'KEY_MOVE': {
      if (focus.kind !== 'list') {
        return unchanged(state);
      }
      const nextId = movedId(visibleIds, state.activeId, event.move);
      if (nextId === null || nextId === state.activeId) {
        return unchanged(state);
      }
      if (state.phase === 'browsing') {
        return {
          state: { ...state, activeId: nextId },
          effects: [{ type: 'SCROLL_INTO_VIEW', id: nextId }],
        };
      }
      // With the block open, the selection and the block follow the cursor.
      return {
        state: select(state, nextId),
        effects: [{ type: 'SCROLL_INTO_VIEW', id: nextId }],
      };
    }

    case 'KEY_ESCAPE': {
      // Layers, by focus zone:
      // - modal (filter sheet, detail sheet, help): the modal closes itself;
      //   the panel never receives the key (handled before this switch).
      // - editable (search): clear the search if non-empty; the block stays.
      // - list / block control / other: close the block if open, else clear
      //   the search if non-empty, else nothing.
      if (focus.kind === 'editable' && context.searchActive) {
        return { state, effects: [{ type: 'CLEAR_SEARCH' }] };
      }
      if (isBlockOpen(state)) {
        return closeBlock(state);
      }
      if (context.searchActive) {
        return { state, effects: [{ type: 'CLEAR_SEARCH' }] };
      }
      return unchanged(state);
    }

    case 'KEY_FOLLOW':
    case 'KEY_DISMISS': {
      if (
        focus.kind === 'editable' ||
        event.repeat ||
        state.activeId === null ||
        !visibleIds.includes(state.activeId)
      ) {
        return unchanged(state);
      }
      return {
        state,
        effects:
          event.type === 'KEY_FOLLOW'
            ? followEffect(context, state.activeId)
            : dismissEffect(context, state.activeId),
      };
    }

    case 'WHY_CONTROL_ACTIVATE': {
      if (state.selectedId === null || event.repeat) {
        return unchanged(state);
      }
      return activateControl(state, event.control, state.selectedId, context);
    }

    case 'SEGMENT_CHANGE': {
      if (event.segment === state.segment) {
        return unchanged(state);
      }
      // Context carries the ids of the NEW segment. Selection is kept only if
      // the selected mission is still displayed, otherwise the block closes.
      const next: PanelSelectionState = { ...state, segment: event.segment };
      const selectedGone = next.selectedId !== null && !visibleIds.includes(next.selectedId);
      const activeId =
        next.activeId !== null && visibleIds.includes(next.activeId)
          ? next.activeId
          : (visibleIds[0] ?? null);
      return {
        state: selectedGone
          ? { ...next, phase: 'browsing', selectedId: null, activeId }
          : { ...next, activeId: next.selectedId ?? activeId },
        effects: [],
      };
    }

    case 'LIST_CHANGED': {
      const next = reconcileList(state, event.previousIds, visibleIds);
      // If the block closed because its mission left the list, the control that
      // had focus is gone: give focus back to the list (or to the empty-state
      // title when the list is empty, id null). Not while typing a search.
      const blockClosed = isBlockOpen(state) && !isBlockOpen(next);
      const typing = focus.kind === 'editable';
      return {
        state: next,
        effects: blockClosed && !typing ? [{ type: 'FOCUS_LIST', id: next.activeId }] : [],
      };
    }
  }
}
