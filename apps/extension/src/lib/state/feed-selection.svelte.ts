import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import {
  canFollow,
  idsOf,
  initialPanelSelection,
  isFollowed,
  reducePanelSelection,
  type FocusZone,
  type MissionDisposition,
  type PanelSegment,
  type PanelSelectionEvent,
  type WhyControl,
} from '$lib/core/panel';
import type { Mission } from '$lib/core/types/mission';
import type { MissionTracking } from '$lib/core/types/tracking';

interface SelectionOptions {
  missions: () => readonly Mission[];
  segment: () => PanelSegment;
  trackingLoaded: () => boolean;
  tracking: (id: string) => MissionTracking | undefined;
  hidden: (id: string) => boolean;
  searchActive: () => boolean;
  clearSearch: () => void;
  openAnnouncement: (mission: Mission) => void;
  openSheet: (mission: Mission) => void;
  follow: (id: string) => void;
  toggleHidden: (id: string) => void;
  reveal: (focus: boolean) => void;
}

function focusZone(): FocusZone {
  const el = document.activeElement;
  if (el?.matches('.mission-list [role="listbox"]')) {
    return { kind: 'list' };
  }
  if (el?.matches('input, textarea, select, [contenteditable="true"]')) {
    return { kind: 'editable' };
  }
  const control = el?.getAttribute('data-why-control') as WhyControl | null;
  return control ? { kind: 'whyControl', control } : { kind: 'other' };
}

export function createFeedSelection(options: SelectionOptions) {
  const visibleIds = $derived(idsOf(options.missions()));
  let state = $state.raw(initialPanelSelection([], options.segment()));
  let previousIds: readonly string[] = [];

  // Only the active mission can receive a follow/dismiss effect.
  const disposition = $derived.by((): MissionDisposition | null => {
    const id = state.activeId;
    if (id === null) {
      return null;
    }
    const record = options.tracking(id);
    return {
      id,
      trackingStatus: record?.currentStatus ?? null,
      nextActionAt: record?.nextActionAt,
      hidden: options.hidden(id),
    };
  });
  const context = $derived({
    visibleIds,
    trackingLoaded: options.trackingLoaded(),
    dispositions: new SvelteMap(disposition ? [[disposition.id, disposition]] : []),
  });

  function dispatch(event: PanelSelectionEvent, focus = focusZone()) {
    const transition = reducePanelSelection(state, event, {
      ...context,
      focus,
      searchActive: options.searchActive(),
    });
    state = transition.state;
    for (const effect of transition.effects) {
      switch (effect.type) {
        case 'OPEN_ANNOUNCEMENT':
        case 'OPEN_DETAIL_SHEET': {
          const mission = options.missions().find((item) => item.id === effect.id);
          if (mission) {
            if (effect.type === 'OPEN_ANNOUNCEMENT') {
              options.openAnnouncement(mission);
            } else {
              options.openSheet(mission);
            }
          }
          break;
        }
        case 'FOLLOW':
          options.follow(effect.id);
          break;
        case 'DISMISS':
        case 'RESTORE':
          options.toggleHidden(effect.id);
          break;
        case 'CLEAR_SEARCH':
          options.clearSearch();
          break;
        case 'FOCUS_LIST':
        case 'SCROLL_INTO_VIEW':
          options.reveal(effect.type === 'FOCUS_LIST');
          break;
      }
    }
    return transition.effects.length > 0;
  }

  $effect.pre(() => {
    const ids = visibleIds;
    const segment = options.segment();
    untrack(() => {
      if (state.segment !== segment) {
        dispatch({ type: 'SEGMENT_CHANGE', segment });
      } else {
        dispatch({ type: 'LIST_CHANGED', previousIds });
      }
    });
    previousIds = ids;
  });

  function keydown(event: KeyboardEvent, action: PanelSelectionEvent) {
    const focus = focusZone();
    const navigation =
      action.type === 'KEY_MOVE' || action.type === 'KEY_SPACE' || action.type === 'KEY_ENTER';
    if (navigation && focus.kind !== 'list') {
      // Native buttons already dispatch a click for Enter and Space.
      if (focus.kind === 'whyControl' && event.repeat && action.type !== 'KEY_MOVE') {
        event.preventDefault();
      }
      return;
    }
    const handled = dispatch(action, focus);
    if ((action.type === 'KEY_ENTER' || action.type === 'KEY_SPACE') && !handled && !event.repeat) {
      options.reveal(false);
    }
    if (navigation || handled) {
      event.preventDefault();
    }
  }

  return {
    get state() {
      return state;
    },
    get canFollow() {
      return disposition !== null && canFollow(context, disposition.id);
    },
    get followed() {
      return disposition !== null && isFollowed(disposition);
    },
    get hidden() {
      return disposition?.hidden ?? false;
    },
    select: (id: string) => dispatch({ type: 'ROW_CLICK', id }),
    activate: (control: WhyControl) => dispatch({ type: 'WHY_CONTROL_ACTIVATE', control }),
    keydown,
  };
}

export type FeedSelection = ReturnType<typeof createFeedSelection>;
