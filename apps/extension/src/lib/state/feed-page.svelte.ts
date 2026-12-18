/* eslint-disable svelte/prefer-svelte-reactivity --
  Perf: the plain Set/Map/Date instances in this module are either rebuilt from
  scratch inside $derived (fine-grained collection signals are pure overhead
  there) or used only imperatively with no reactive reader. The per-item signal
  cost of SvelteSet/SvelteMap/SvelteDate lands on every keystroke, filter
  toggle, and seen/favorite flow, so this module intentionally uses plain
  collections. */
/**
 * Feed Page State — Encapsulates all UI state for the FeedPage.
 *
 * Extracted from FeedPage.svelte to keep the component thin.
 * Manages: seen/favorites/hidden, sorting, filtering, search, keyboard shortcuts.
 *
 * Uses Svelte 5 runes for reactive state.
 */
import type { Mission, MissionSource, RemoteType } from '$lib/core/types/mission';
import type { MissionCategory } from '$lib/core/types/mission-classification';
import { missionCategoryLabel } from '$lib/core/classification/labels';
import { untrack } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import type { SeniorityLevel, UserProfile } from '$lib/core/types/profile';
import type {
  FeedDecisionPresetId,
  FeedScoreBucket,
  FeedSortBy,
  FeedViewFilters,
  SavedFeedView,
} from '$lib/core/types/feed-view';
import {
  countSegments,
  filterSegment,
  resolvePanelSurface,
  type PanelSegment,
} from '$lib/core/panel';
import type { FeedStoryActionId } from '$lib/core/feed/build-feed-story';
import { computeCatchUpBriefing } from '$lib/core/feed/catch-up-briefing';
import {
  DEFAULT_CONNECTED_ALERT_PREFERENCES,
  type ConnectedAlertPreferences,
} from '$lib/core/types/alert-preferences';
import type { MissionTracking } from '$lib/core/types/tracking';
import type { TrackingState } from './tracking.svelte';
import type { FeedSelection } from './feed-selection.svelte';
import type { FeedState } from './feed.svelte';
import type { FeedController } from '$lib/shell/facades/feed-controller.svelte';
import type { AiAvailability } from '$lib/shell/ai/capabilities';
import type { PanelSide } from '$lib/shell/ui/panel-layout';
import {
  getSeenIds,
  getMissions,
  saveSeenIds,
  getFavorites,
  saveFavorites,
  getHidden,
  saveHidden,
  getProfile,
  resetNewMissionCount,
  clearExtensionBadge,
  getFeedSortBy,
  getFeedSavedViews,
  setFeedSortBy,
  setFeedSavedViews,
  markAsSeen,
  toggleFavorite,
  toggleHidden,
  filterHidden,
  filterFavoritesOnly,
  consumeDeepLinkIntent,
  subscribeToNotificationClicked,
} from '$lib/shell/facades/feed-data.facade';
import { journalFirstViews } from '$lib/shell/storage/review-journal';
import { rankStacksByCount } from '$lib/core/filters/stack-ranking';
import { getMissionScore as getCanonicalMissionScore } from '$lib/core/scoring/mission-grade';
import { GRADE_A_SCORE_THRESHOLD, GRADE_B_SCORE_THRESHOLD } from '$lib/core/types/score';
import { getPanelSide } from '$lib/shell/ui/panel-layout';
import { isPromptApiAvailable } from '$lib/shell/ai/capabilities';
import { showToast, showToastAction } from '$lib/shell/notifications/toast-service';
import { createUndoController, type UndoController } from '$lib/shell/undo/undo-controller';
import {
  buildProfileImpactItems,
  buildProfileImpactSimulation,
  type ProfileImpactInput,
} from '$lib/core/profile/profile-impact';
import { registerShortcuts, FeedShortcuts } from '$lib/shell/utils/keyboard-shortcuts';
import { getConnectionStore } from '$lib/state/connection-singleton.svelte';
import { subscribeMessages } from '$lib/shell/messaging/bridge';
import { sortMissions } from '$lib/core/scoring/sort-missions';
import { rankMissions } from '$lib/core/scoring/rank-missions';
import type { DeepLinkIntent } from '$lib/core/deep-link/deep-link-intent';
import {
  selectFocusMissions,
  hasFocusMatch,
  formatFocusSince,
} from '$lib/core/deep-link/deep-link-intent';
import {
  createMissionArrivalQueueState,
  deriveFeedPresentation,
  getMissionArrivalStackView,
  isArrivalStackRenderable,
  type MissionArrivalQueueEffect,
  type MissionDwellSignal,
} from '$lib/core/feed/mission-arrival-queue';
import {
  initialDwellState,
  reduceDwell,
  SEEN_DWELL_MIN_RATIO,
  type DwellEvent,
} from '$lib/core/panel/panel-new';
import {
  createArrivalPreviewCacheState,
  transitionArrivalPreviewCache,
  type ArrivalPreviewCacheSource,
} from '$lib/core/feed/arrival-preview-cache';
import {
  createMissionArrivalActor,
  type MissionArrivalActorEvent,
} from '$lib/shell/arrival/mission-arrival-actor';
import {
  createFeedFilterSheetState,
  transitionFeedFilterSheet,
  type FeedFilterDraft,
  type FeedFilterSheetDismissReason,
  type FeedFilterSheetEvent,
} from '../../models/feed-filter-sheet.model';

import {
  matchesMinimumScore,
  sortByLocalFeedback,
  type MissionFeedback,
  type MissionFeedbackMap,
} from '$lib/core/feed/local-feedback';
import { getMissionFeedback, saveMissionFeedback } from '$lib/shell/facades/feed-data.facade';

export type SortBy = FeedSortBy;
export type ScoreBucket = FeedScoreBucket;
export type DecisionPresetId = FeedDecisionPresetId;

export interface ScoreBucketSummary {
  bucket: ScoreBucket;
  label: string;
  count: number;
  min: number;
  max: number | null;
}

export interface FeedDashboardSummary {
  newCount: number;
  highScoreCount: number;
  favoriteCount: number;
  visibleCount: number;
}

export interface FeedInsightSummary {
  strongStackCount: number;
  weakTjmCount: number;
  remoteMatchCount: number;
  semanticAnalyzedCount: number;
}

export interface FeedDecisionPreset {
  id: DecisionPresetId;
  label: string;
  description: string;
  count: number;
  active: boolean;
}

interface FeedAggregates {
  scoreDistribution: ScoreBucketSummary[];
  decisionPresets: FeedDecisionPreset[];
  dashboardSummary: FeedDashboardSummary;
  insightSummary: FeedInsightSummary;
  sourceMissionCounts: Map<string, number>;
}

function getMissionScore(mission: Mission): number {
  return getCanonicalMissionScore(mission) ?? 0;
}

function getScoreBucket(score: number): ScoreBucket {
  if (score >= GRADE_A_SCORE_THRESHOLD) {
    return 'strong';
  }
  if (score >= GRADE_B_SCORE_THRESHOLD) {
    return 'good';
  }
  return 'weak';
}

const SCORE_BUCKETS: Array<Omit<ScoreBucketSummary, 'count'>> = [
  { bucket: 'strong', label: 'Prioritaires', min: GRADE_A_SCORE_THRESHOLD, max: null },
  {
    bucket: 'good',
    label: 'À comparer',
    min: GRADE_B_SCORE_THRESHOLD,
    max: GRADE_A_SCORE_THRESHOLD - 1,
  },
  { bucket: 'weak', label: 'À qualifier', min: 0, max: GRADE_B_SCORE_THRESHOLD - 1 },
];

const MAX_SAVED_VIEWS = 12;
const SEEN_FLUSH_MS = 120;

function toDwellEvent(id: string, signal: MissionDwellSignal): DwellEvent {
  if (signal.type === 'cancelled') {
    return { type: 'ROW_LEFT_LIST', id };
  }
  return {
    type: signal.type === 'started' ? 'VISIBILITY' : 'DWELL_ELAPSED',
    id,
    at: signal.at,
    // Legacy signals only reported that the threshold was met.
    ratio: signal.ratio ?? SEEN_DWELL_MIN_RATIO,
  };
}

function toProfileImpactInput(profile: UserProfile | null): ProfileImpactInput {
  return {
    firstName: typeof profile?.firstName === 'string' ? profile.firstName : '',
    jobTitle: typeof profile?.jobTitle === 'string' ? profile.jobTitle : '',
    location: typeof profile?.location === 'string' ? profile.location : '',
    remote: profile?.remote ?? 'any',
    tjmMin: typeof profile?.tjmMin === 'number' ? profile.tjmMin : 0,
    tjmMax: typeof profile?.tjmMax === 'number' ? profile.tjmMax : null,
    keywords: Array.isArray(profile?.keywords) ? profile.keywords : [],
  };
}

export function needsTjmNegotiation(mission: Pick<Mission, 'tjm'>, profileTjmMin: number | null) {
  return (
    profileTjmMin !== null &&
    profileTjmMin > 0 &&
    mission.tjm !== null &&
    mission.tjm < profileTjmMin
  );
}

export function isRemoteCompatibleInsight(mission: Pick<Mission, 'remote'>): boolean {
  return mission.remote === 'full' || mission.remote === 'hybrid';
}

function matchesDecisionPreset(
  mission: Mission,
  preset: DecisionPresetId,
  seenSet: Set<string>,
  profileTjmMin: number | null
): boolean {
  if (preset === 'priority') {
    return getMissionScore(mission) >= GRADE_A_SCORE_THRESHOLD;
  }
  if (preset === 'remote-compatible') {
    return isRemoteCompatibleInsight(mission);
  }
  if (preset === 'tjm-negotiation') {
    return needsTjmNegotiation(mission, profileTjmMin);
  }
  return !seenSet.has(mission.id);
}

export function countMissionsForFilterDraft(
  missions: Mission[],
  draft: FeedFilterDraft,
  seenIds: string[],
  profileTjmMin: number | null
): number {
  const seenSet = new Set(seenIds);
  const selectedStacks = new Set(draft.selectedStacks);

  return missions.filter((mission) => {
    if (draft.selectedSource !== null && mission.source !== draft.selectedSource) {
      return false;
    }
    if (draft.selectedRemote !== null && mission.remote !== draft.selectedRemote) {
      return false;
    }
    if (
      draft.selectedCategory !== null &&
      mission.classification?.category !== draft.selectedCategory
    ) {
      return false;
    }
    if (draft.selectedSeniority !== null && mission.seniority !== draft.selectedSeniority) {
      return false;
    }
    if (selectedStacks.size > 0 && !mission.stack.some((stack) => selectedStacks.has(stack))) {
      return false;
    }
    if (
      draft.selectedScoreBucket !== null &&
      !(draft.scoreFilterMode === 'exact'
        ? getScoreBucket(getMissionScore(mission)) === draft.selectedScoreBucket
        : matchesMinimumScore(mission, draft.selectedScoreBucket))
    ) {
      return false;
    }
    if (
      draft.selectedTjmMin !== null &&
      (mission.tjm === null || mission.tjm < draft.selectedTjmMin)
    ) {
      return false;
    }
    if (
      draft.decisionPreset !== null &&
      !matchesDecisionPreset(mission, draft.decisionPreset, seenSet, profileTjmMin)
    ) {
      return false;
    }
    return true;
  }).length;
}

/**
 * Feed Page State — factory function returning a reactive state object.
 *
 * Exposes `$state` fields directly on the returned object so that
 * Svelte `bind:` directives work (they need a settable property).
 */
export function createFeedPageState(
  feedStore: {
    get state(): FeedState;
    get missions(): Mission[];
    get filteredMissions(): Mission[];
    get searchQuery(): string;
    get error(): string | null;
    load(): void;
    setMissions(missions: Mission[]): void;
    setError(msg: string): void;
    search(query: string): void;
    clearSearch(): void;
  },
  controller: FeedController,
  getTrackingStore: () => {
    readonly state: TrackingState;
    getTrackingForMission(
      id: string
    ): Pick<MissionTracking, 'currentStatus' | 'nextActionAt'> | undefined;
  } | null = () => null
) {
  // ============================================================
  // Mutable $state fields — accessible directly for bind:
  // ============================================================
  let feedback = $state<MissionFeedbackMap>({});
  let feedbackWriteQueue = Promise.resolve();
  let feedbackLoaded = false;
  let feedbackLoadPromise: Promise<void> | null = null;
  let savedViewsLoaded = false;
  let savedViewsLoadPromise: Promise<void> | null = null;
  let savedViewsWriteQueue = Promise.resolve();
  let savedViewCatalog: SavedFeedView[] = [];
  let scoreFilterMode = $state<'minimum' | 'exact'>('minimum');
  let sortBy = $state<SortBy>('score');

  // Restore persisted sortBy via facade
  getFeedSortBy().then((stored) => {
    sortBy = stored;
  });
  let showFavoritesOnly = $state(false);
  let showHidden = $state(false);
  let segment = $state<PanelSegment>('toReview');
  let alertPreferences = $state<ConnectedAlertPreferences>(DEFAULT_CONNECTED_ALERT_PREFERENCES);
  let showAlertOnly = $state(false);
  let lastVisitAt = $state<Date | null>(null);
  let waveActive = $state(false);
  let filterSheetState = $state(createFeedFilterSheetState());
  let selectedStacks = $state<string[]>([]);
  let selectedSource = $state<MissionSource | null>(null);
  let selectedRemote = $state<RemoteType | null>(null);
  let selectedCategory = $state<MissionCategory | null>(null);
  let selectedSeniority = $state<SeniorityLevel | null>(null);
  let selectedScoreBucket = $state<ScoreBucket | null>(null);
  let selectedTjmMin = $state<number | null>(null);
  let decisionPreset = $state<DecisionPresetId | null>(null);
  let showNewOnly = $state(false);
  let firstName = $state('');
  let profile = $state<UserProfile | null>(null);
  let profileLoaded = $state(false);
  let profileTjmMin = $state<number | null>(null);
  let panelSide = $state<PanelSide>('right');
  let aiStatus = $state<AiAvailability>('no');
  let showShortcutsHelp = $state(false);
  let comparisonMissionIds = $state<string[]>([]);
  let savedViews = $state<SavedFeedView[]>([]);
  let activeSavedViewId = $state<string | null>(null);
  const connection = getConnectionStore();
  let searchInputRef = $state<HTMLInputElement | null>(null);

  // Internal state (not directly bound)
  let seenIds = $state<string[]>([]);
  let favorites = $state<Record<string, number>>({});
  const favoritePendingIds = new SvelteSet<string>();
  let hidden = $state<Record<string, number>>({});
  let pendingSeenIds = new Set<string>();
  let defaultDwellState = initialDwellState;
  let seenFlushTimer: ReturnType<typeof setTimeout> | null = null;
  let arrivalQueueState = $state(createMissionArrivalQueueState());
  let arrivalObservedEffects: MissionArrivalQueueEffect[] = [];
  const arrivalActor = createMissionArrivalActor({
    readFeed: () => feedStore.missions,
    replaceFeedSync: (nextMissions) => feedStore.setMissions([...nextMissions]),
    loadProjection: (orderedIds) => controller.loadArrivalProjection(orderedIds),
    persistSeen: async (missionId) => {
      const nextSeenIds = markAsSeen(Array.from(seenIds), [missionId]);
      await saveSeenIds(nextSeenIds);
      seenIds = nextSeenIds;
      // Time to review: the arrival stack counts as a user review.
      journalFirstViews([missionId], feedStore.missions).catch(() => {});
    },
    onStateChanged: (nextState) => {
      arrivalQueueState = nextState;
    },
    onEffect: (effect) => {
      arrivalObservedEffects = [...arrivalObservedEffects, effect];
    },
  });
  let arrivalPreviewCacheState = $state.raw(
    createArrivalPreviewCacheState(controller.pendingMissions)
  );
  const arrivalPreviewCatalog = $derived(arrivalPreviewCacheState.byId);

  // ============================================================
  // Focus lens — driven by the notification deep-link intent.
  // See src/models/notification-deep-link.model.md (Focus machine).
  // focusMode is the ONLY driver of displayMissions override; the LLM never
  // decides a transition here — the intent is consumed atomically once on
  // mount and dismissed explicitly by the user (or implicitly on empty).
  // ============================================================
  let focusMode = $state<'idle' | 'focused' | 'dismissed'>('idle');
  let focusIntent = $state<DeepLinkIntent | null>(null);

  // Undo windows (soft-delete). Persistence is deferred to commit only.
  // See src/models/undo-window.model.md for the authoritative state model.
  const hideUndo: UndoController<Record<string, number>> = createUndoController({
    kind: 'hide',
    onCommit: (_id, _snapshot, { stillPending }) => {
      // Persist every hidden mission EXCEPT those whose undo window is still open —
      // committing must not finalize a sibling hide the user can still undo.
      const pendingIds = new Set(stillPending.map((p) => p.targetId));
      const persist: Record<string, number> = {};
      for (const [hid, ts] of Object.entries(hidden)) {
        if (!pendingIds.has(hid)) {
          persist[hid] = ts;
        }
      }
      saveHidden(persist).catch(() => {});
    },
    onRestore: (id, snapshot) => {
      // Restore ONLY the target entry. Rolling back the whole snapshot would
      // clobber a sibling hide whose undo window is still open (the snapshot was
      // captured before that sibling was hidden). Merge: set the target's
      // presence to its pre-action state, leave every other entry untouched.
      const next = { ...hidden };
      if (id in snapshot) {
        next[id] = snapshot[id];
      } else {
        delete next[id];
      }
      hidden = next;
    },
    toastMessage: (id, snapshot) => (id in snapshot ? 'Mission restaurée' : 'Mission masquée'),
  });

  const pendingViewDeletes = new SvelteSet<string>();
  const viewDeleteUndo: UndoController<{
    views: SavedFeedView[];
    activeId: string | null;
    name: string;
  }> = createUndoController({
    kind: 'delete-view',
    onCommit: (id, snapshot) => {
      void queueSavedViewsWrite(async () => {
        // The catalogue includes every undoable deletion until its own commit.
        const next = savedViewCatalog.filter((view) => view.id !== id);
        try {
          await setFeedSavedViews(next);
          savedViewCatalog = next;
        } catch {
          if (activeSavedViewId === null) {
            activeSavedViewId = snapshot.activeId;
          }
          showToast('Suppression impossible : recherche restaurée.', 'error');
        } finally {
          pendingViewDeletes.delete(id);
          projectSavedViews();
        }
      });
    },
    onRestore: (id, snapshot) => {
      pendingViewDeletes.delete(id);
      projectSavedViews();
      if (activeSavedViewId === null) {
        activeSavedViewId = snapshot.activeId;
      }
    },
    toastMessage: (_id, snapshot) => `Vue « ${snapshot.name} » supprimée`,
  });

  // ============================================================
  // Derived — from feed store
  // ============================================================
  const missions = $derived(feedStore.filteredMissions);
  // Raw (unfiltered) missions for the focus lens: the deep-link intent points
  // at specific mission IDs that must be selectable even when a search query
  // or source filter is active, otherwise STALE_GUARD would auto-dismiss the
  // lens for missions that are merely filtered out of view.
  const allMissions = $derived(feedStore.missions);
  const isLoading = $derived(feedStore.state === 'loading');
  const error = $derived(feedStore.error);
  const searchQuery = $derived(feedStore.searchQuery);
  const totalMissions = $derived(allMissions.length);

  // ============================================================
  // Derived — UI computations
  // ============================================================
  const seenSet = $derived(new Set(Array.isArray(seenIds) ? Array.from(seenIds) : []));

  const favoriteCount = $derived(Object.keys(favorites).length);
  const hiddenCount = $derived(Object.keys(hidden).length);
  const isOffline = $derived(connection.status === 'offline');
  const profileImpactItems = $derived(buildProfileImpactItems(toProfileImpactInput(profile)));
  const profileImpactSimulation = $derived(buildProfileImpactSimulation(profileImpactItems));
  const missingProfileItems = $derived(
    profileImpactItems.filter((item) => !item.complete).map((item) => item.label)
  );
  const profileNeedsCompletion = $derived(missingProfileItems.length > 0);

  const activeFilterCount = $derived(
    [
      selectedSource,
      selectedRemote,
      selectedCategory,
      selectedSeniority,
      selectedScoreBucket,
      selectedTjmMin,
      decisionPreset,
    ].filter((value) => value !== null).length +
      selectedStacks.length +
      Number(showNewOnly) +
      Number(showFavoritesOnly) +
      Number(showAlertOnly) +
      Number(waveActive)
  );
  const filterActive = $derived(searchQuery.trim().length > 0 || activeFilterCount > 0);
  const showFilters = $derived(filterSheetState.value === 'open');
  const filterSheetDraft = $derived(
    filterSheetState.value === 'open' ? filterSheetState.filters : null
  );

  const stackCounts = $derived.by(() => {
    // Null-prototype dictionary: stack names are scraped from external pages
    // (untrusted), so a plain {} would let keys like "__proto__" / "constructor"
    // collide with inherited members. Object.create(null) has no prototype, so
    // every key is a plain own property.
    const counts: Record<string, number> = Object.create(null);
    for (const m of missions) {
      for (const s of m.stack) {
        counts[s] = (counts[s] ?? 0) + 1;
      }
    }
    return counts;
  });

  const availableStacks = $derived(rankStacksByCount(stackCounts));

  // Shared scope pipeline, factored into helpers so the visible list and the
  // session-triage list are computed over the SAME filters. The triage variant
  // only differs by keeping hidden missions in scope (`includeHidden`), so an
  // active search/source/stack filter cannot re-admit unrelated hidden missions
  // from the full catalogue.
  function applyBaseFilters(input: Mission[], includeHidden: boolean): Mission[] {
    let result = input;
    if (controller.enabledConnectorIds.size > 0) {
      result = result.filter((m) => controller.enabledConnectorIds.has(m.source));
    }
    if (showFavoritesOnly) {
      result = filterFavoritesOnly(result, favorites);
    }
    if (!includeHidden && !showHidden) {
      result = filterHidden(result, hidden);
    }
    return result;
  }

  function applyDecisionFilters(input: Mission[]): Mission[] {
    let result = input;

    if (
      selectedRemote !== null ||
      selectedCategory !== null ||
      selectedStacks.length > 0 ||
      selectedSeniority !== null
    ) {
      const stacksSet = selectedStacks.length > 0 ? new Set(selectedStacks) : null;
      result = result.filter((m) => {
        if (selectedRemote !== null && m.remote !== selectedRemote) {
          return false;
        }
        if (selectedCategory !== null && m.classification?.category !== selectedCategory) {
          return false;
        }
        if (selectedSeniority !== null && m.seniority !== selectedSeniority) {
          return false;
        }
        if (stacksSet && !m.stack.some((s) => stacksSet.has(s))) {
          return false;
        }
        return true;
      });
    }
    if (selectedScoreBucket !== null) {
      const minimum = selectedScoreBucket;
      result = result.filter((m) =>
        scoreFilterMode === 'exact'
          ? getScoreBucket(getMissionScore(m)) === selectedScoreBucket
          : matchesMinimumScore(m, minimum)
      );
    }
    const tjmFloor = selectedTjmMin;
    if (tjmFloor !== null) {
      result = result.filter((m) => m.tjm !== null && m.tjm >= tjmFloor);
    }
    if (decisionPreset !== null && decisionPreset !== 'new') {
      const activePreset = decisionPreset;
      result = result.filter((m) => matchesDecisionPreset(m, activePreset, seenSet, profileTjmMin));
    }

    return result;
  }

  function applyNewQueueScope(input: Mission[]): Mission[] {
    if (!newQueueRequested) {
      return input;
    }
    if (stableQueueIds) {
      return input.filter((mission) => stableQueueIds.has(mission.id));
    }
    return input.filter((mission) => !seenSet.has(mission.id));
  }

  const focusMissions = $derived(
    focusMode === 'focused' && focusIntent ? selectFocusMissions(allMissions, focusIntent) : []
  );
  const focusActive = $derived(focusMissions.length > 0);

  function resolveScopedList(input: Mission[]): Mission[] {
    // Focus lens (F1, F2): when focused, the feed shows ONLY the missions from
    // the consumed deep-link intent, regardless of seen/new/source filters.
    if (focusActive) {
      return sortCurrentMissions(focusMissions);
    }

    const scopedMissions =
      selectedSource === null ? input : input.filter((m) => m.source === selectedSource);
    return sortCurrentMissions(scopedMissions);
  }

  const baseFilteredMissions = $derived(applyBaseFilters(missions ?? [], false));
  const decisionFilteredMissions = $derived(applyDecisionFilters(baseFilteredMissions));

  const newQueueRequested = $derived(showNewOnly || decisionPreset === 'new');
  const stableQueueActive = $derived(arrivalQueueState.queue.value === 'stable-queue');
  const stableQueueIds = $derived(
    arrivalQueueState.queue.value === 'stable-queue'
      ? new Set(arrivalQueueState.queue.queueIds)
      : null
  );

  function sortCurrentMissions(input: Mission[]): Mission[] {
    // if/else instead of a ternary: calls in ternary branches are annotated
    // /* @__PURE__ */ by esbuild at a position Rollup can't interpret, which
    // emits a warning on every build.
    if (sortBy === 'personalized') {
      return sortByLocalFeedback(input, feedback);
    }
    if (sortBy === 'score') {
      return rankMissions(input, new Date());
    }
    return sortMissions(input, sortBy);
  }

  const newQueueCandidateMissions = $derived.by(() => {
    const scoped =
      selectedSource === null
        ? decisionFilteredMissions
        : decisionFilteredMissions.filter((mission) => mission.source === selectedSource);
    return sortCurrentMissions(scoped.filter((mission) => !seenSet.has(mission.id)));
  });

  const sourceCountBaseMissions = $derived(applyNewQueueScope(decisionFilteredMissions));

  const dashboardScopeMissions = $derived.by(() => {
    let result = baseFilteredMissions;
    if (selectedSource !== null) {
      result = result.filter((m) => m.source === selectedSource);
    }
    if (
      selectedRemote !== null ||
      selectedCategory !== null ||
      selectedStacks.length > 0 ||
      selectedSeniority !== null
    ) {
      const stacksSet = selectedStacks.length > 0 ? new Set(selectedStacks) : null;
      result = result.filter((m) => {
        if (selectedRemote !== null && m.remote !== selectedRemote) {
          return false;
        }
        if (selectedCategory !== null && m.classification?.category !== selectedCategory) {
          return false;
        }
        if (selectedSeniority !== null && m.seniority !== selectedSeniority) {
          return false;
        }
        if (stacksSet && !m.stack.some((s) => stacksSet.has(s))) {
          return false;
        }
        return true;
      });
    }
    return result;
  });

  const feedAggregates = $derived.by<FeedAggregates>(() => {
    const counts = new Map<ScoreBucket, number>(
      SCORE_BUCKETS.map((bucket) => [bucket.bucket, 0] as const)
    );
    const sourceMissionCounts = new Map<string, number>();
    let highScoreCount = 0;
    let newCount = 0;
    let priorityPresetCount = 0;
    let remoteCompatiblePresetCount = 0;
    let tjmNegotiationPresetCount = 0;
    let newPresetCount = 0;
    let strongStackCount = 0;
    let weakTjmCount = 0;
    let remoteMatchCount = 0;
    let semanticAnalyzedCount = 0;

    for (const mission of sourceCountBaseMissions) {
      sourceMissionCounts.set(mission.source, (sourceMissionCounts.get(mission.source) ?? 0) + 1);
    }

    // Facets (score distribution, preset chip counts, insights) are computed
    // over the broad dashboard scope so users always see how many missions
    // sit in each bucket/preset regardless of the active filter.
    for (const mission of dashboardScopeMissions) {
      const score = getMissionScore(mission);
      const bucket = getScoreBucket(score);
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1);

      if (score >= GRADE_A_SCORE_THRESHOLD) {
        priorityPresetCount += 1;
      }
      if (!seenSet.has(mission.id)) {
        newPresetCount += 1;
      }
      if (isRemoteCompatibleInsight(mission)) {
        remoteCompatiblePresetCount += 1;
        remoteMatchCount += 1;
      }
      if (needsTjmNegotiation(mission, profileTjmMin)) {
        tjmNegotiationPresetCount += 1;
        weakTjmCount += 1;
      }
      if ((mission.scoreBreakdown?.criteria.stack ?? 0) >= 80) {
        strongStackCount += 1;
      }
      if (
        mission.scoreBreakdown
          ? mission.scoreBreakdown.semantic !== null
          : mission.semanticScore !== null
      ) {
        semanticAnalyzedCount += 1;
      }
    }

    // Action-queue counts are scoped to the FILTERED/visible set so the
    // dashboard never advertises more new/high-score missions than are
    // actually visible (respects score bucket, decision preset, new-only and
    // source filters). displayMissions is the same set visibleCount derives from.
    for (const mission of displayMissions) {
      if (getMissionScore(mission) >= GRADE_A_SCORE_THRESHOLD) {
        highScoreCount += 1;
      }
      if (!seenSet.has(mission.id)) {
        newCount += 1;
      }
    }

    return {
      scoreDistribution: SCORE_BUCKETS.map((bucket) => ({
        ...bucket,
        count: counts.get(bucket.bucket) ?? 0,
      })),
      decisionPresets: [
        {
          id: 'priority',
          label: 'Prioritaires',
          description: 'Note A',
          count: priorityPresetCount,
          active: decisionPreset === 'priority',
        },
        {
          id: 'remote-compatible',
          label: 'Télétravail et hybride',
          description: 'Full remote ou hybride',
          count: remoteCompatiblePresetCount,
          active: decisionPreset === 'remote-compatible',
        },
        {
          id: 'tjm-negotiation',
          label: 'TJM à négocier',
          description: 'Sous le TJM cible',
          count: tjmNegotiationPresetCount,
          active: decisionPreset === 'tjm-negotiation',
        },
        {
          id: 'new',
          label: 'Nouvelles seulement',
          description: 'Jamais vues',
          count: newPresetCount,
          active: decisionPreset === 'new',
        },
      ],
      dashboardSummary: {
        newCount,
        highScoreCount,
        favoriteCount,
        visibleCount,
      },
      insightSummary: {
        strongStackCount,
        weakTjmCount,
        remoteMatchCount,
        semanticAnalyzedCount,
      },
      sourceMissionCounts,
    };
  });

  const scoreDistribution = $derived(feedAggregates.scoreDistribution);
  const decisionPresets = $derived.by(() => feedAggregates.decisionPresets);
  const dashboardSummary = $derived(feedAggregates.dashboardSummary);
  const insightSummary = $derived(feedAggregates.insightSummary);

  const canSaveCurrentView = $derived(filterActive || sortBy !== 'score' || showHidden);

  const savedViewLimitReached = $derived(
    savedViews.length + pendingViewDeletes.size >= MAX_SAVED_VIEWS
  );

  const sourceMissionCounts = $derived(feedAggregates.sourceMissionCounts);

  const displayMissions = $derived(resolveScopedList(sourceCountBaseMissions));

  const matchesAlert = $derived.by(() => {
    const { enabled, scoreThreshold, minDailyRate, requiredStacks } = alertPreferences;
    if (!enabled) {
      return () => false;
    }
    const stacks = new Set(
      requiredStacks.map((stack) => stack.toLowerCase().trim()).filter(Boolean)
    );
    return (mission: Mission) =>
      getMissionScore(mission) >= scoreThreshold &&
      (minDailyRate <= 0 || (mission.tjm ?? 0) >= minDailyRate) &&
      (!stacks.size || mission.stack.some((stack) => stacks.has(stack.toLowerCase())));
  });
  const alertMissions = $derived(displayMissions.filter(matchesAlert));
  const missionsBeforeWave = $derived(showAlertOnly ? alertMissions : displayMissions);
  const briefing = $derived(computeCatchUpBriefing(missionsBeforeWave, lastVisitAt, new Date()));
  const trackingLoaded = $derived(getTrackingStore()?.state === 'loaded');
  const coldLoading = $derived((isLoading || controller.isScanning) && totalMissions === 0);

  // Keep the original mission objects for the list and adapt only the triage fields.
  const scopedMissions = $derived.by(() => {
    const waveIds =
      waveActive && briefing?.waveMissionIds.length ? new Set(briefing.waveMissionIds) : null;
    const scope = waveIds
      ? missionsBeforeWave.filter(({ id }) => waveIds.has(id))
      : missionsBeforeWave;
    const tracking = getTrackingStore();
    return scope.map((mission) => {
      const record = tracking?.getTrackingForMission(mission.id);
      return {
        mission,
        id: mission.id,
        trackingStatus: record?.currentStatus ?? null,
        nextActionAt: record?.nextActionAt,
        hidden: mission.id in hidden,
      };
    });
  });
  const counts = $derived(countSegments(scopedMissions, { showHidden }));
  const segmentMissions = $derived.by(() => {
    // F1: the sorted notification targets bypass alerts, the wave and triage.
    if (focusActive) {
      return displayMissions;
    }
    if (!trackingLoaded || coldLoading) {
      return [];
    }
    return filterSegment(scopedMissions, segment, { showHidden }).map(({ mission }) => mission);
  });

  const storyCounts = $derived.by(() => {
    const scope = trackingLoaded ? segmentMissions : displayMissions;
    let newCount = 0;
    let highScoreCount = 0;
    for (const mission of scope) {
      if (!seenSet.has(mission.id)) {
        newCount++;
      }
      if (matchesAlert(mission)) {
        highScoreCount++;
      }
    }
    return { newCount, highScoreCount, visibleCount: scope.length };
  });

  function resolveSurface(action: FeedStoryActionId) {
    if (focusActive) {
      return { kind: 'list' } as const;
    }
    return resolvePanelSurface({
      loading: coldLoading,
      trackingLoaded,
      // An empty review segment can still have cached missions in « Toutes ».
      blockingStory:
        visibleCount === 0 &&
        (action === 'retry-scan' ||
          action === 'enable-sources' ||
          action === 'open-platform' ||
          action === 'offline-noop'),
      hasCompletedScan: controller.lastScanAt !== null,
      segment,
      counts,
      filtersActive: filterActive,
      activeFilterCount,
    });
  }

  // Session triage scope (DAO #212): exactly the displayed scope (search,
  // connector, decision and source filters, focus lens) but with hidden missions
  // kept in so they count as qualified (core/feed/session-triage.ts) instead of
  // shrinking the denominator. Hidden missions outside the active filters stay
  // out, so the gauge never contradicts the visible count.
  const triageBaseMissions = $derived(applyBaseFilters(missions ?? [], true));
  const triageDecisionFilteredMissions = $derived(applyDecisionFilters(triageBaseMissions));
  const triageSourceCountBaseMissions = $derived(
    applyNewQueueScope(triageDecisionFilteredMissions)
  );
  const triageMissions = $derived(resolveScopedList(triageSourceCountBaseMissions));

  const feedPresentation = $derived(
    deriveFeedPresentation({
      feedState: feedStore.state,
      ownedScan: controller.ownedScan,
      networkOnline: connection.status !== 'offline',
    })
  );
  const arrivalStackView = $derived(getMissionArrivalStackView(arrivalQueueState));
  const arrivalPreviewMissions = $derived.by(() => {
    const missionCatalog = new Map(
      [...allMissions, ...controller.pendingMissions, ...Object.values(arrivalPreviewCatalog)].map(
        (mission) => [mission.id, mission] as const
      )
    );
    return arrivalStackView.previewIds
      .map((id) => missionCatalog.get(id))
      .filter((mission): mission is Mission => mission !== undefined);
  });
  const arrivalStackVisible = $derived(
    isArrivalStackRenderable({ ...arrivalQueueState, presentation: feedPresentation })
  );

  const focusSinceLabel = $derived(
    focusIntent ? formatFocusSince(focusIntent.triggeredAt, Date.now()) : ''
  );

  const comparisonMissions = $derived.by(() => {
    if (comparisonMissionIds.length < 2) {
      return [];
    }
    const idSet = new Set(comparisonMissionIds);
    return allMissions.filter((m) => idSet.has(m.id));
  });

  const visibleCount = $derived(displayMissions.length);
  const missionListResetKey = $derived(
    [
      segment,
      showAlertOnly,
      waveActive,
      searchQuery.trim(),
      sortBy,
      selectedSource ?? '',
      selectedRemote ?? '',
      selectedCategory ?? '',
      selectedSeniority ?? '',
      selectedScoreBucket ?? '',
      decisionPreset ?? '',
      showNewOnly ? 'new' : 'all',
      showFavoritesOnly ? 'favorites' : 'all-missions',
      showHidden ? 'hidden' : 'visible',
      selectedStacks.join('|'),
    ].join('::')
  );

  // ============================================================
  // Event handlers
  // ============================================================

  function dispatchArrival(event: MissionArrivalActorEvent): void {
    arrivalActor.dispatch(event);
  }

  function enterStableNewQueue(): void {
    defaultDwellState = initialDwellState;
    dispatchArrival({
      type: 'ENTER_NEW_QUEUE',
      orderedUnseenIds: newQueueCandidateMissions.map((mission) => mission.id),
    });
  }

  function exitStableNewQueue(): void {
    dispatchArrival({ type: 'EXIT_NEW_QUEUE' });
  }

  function handleMissionReadSignal(missionId: string, signal: MissionDwellSignal): void {
    // A notification can focus a row outside the frozen arrival queue. The
    // queue ignores signals for non-members, but the panel still shows them.
    if (!stableQueueIds?.has(missionId)) {
      const result = reduceDwell(defaultDwellState, toDwellEvent(missionId, signal), {
        mode: 'default',
        seenIds: seenSet,
      });
      defaultDwellState = result.state;
      for (const id of result.markSeen) {
        handleMissionSeen(id);
      }
      return;
    }
    if (signal.type === 'started') {
      dispatchArrival({ type: 'DWELL_STARTED', missionId, now: signal.at });
      return;
    }
    if (signal.type === 'cancelled') {
      dispatchArrival({ type: 'DWELL_CANCELLED', missionId });
      return;
    }
    dispatchArrival({ type: 'DWELL_ELAPSED', missionId, now: signal.at });
  }

  function rememberArrivalPreviews(
    pendingMissions: readonly Mission[],
    source: ArrivalPreviewCacheSource
  ): void {
    arrivalPreviewCacheState = transitionArrivalPreviewCache(arrivalPreviewCacheState, {
      type: 'PREVIEW_OBJECTS_OBSERVED',
      source,
      missions: pendingMissions,
    });
  }

  function receiveAlarmMissions(alarmMissions: readonly Mission[]): void {
    rememberArrivalPreviews(alarmMissions, 'alarm-ingress');
    arrivalActor.publishAlarm(alarmMissions);
  }

  function openArrivalStack(): void {
    rememberArrivalPreviews(controller.pendingMissions, 'facade-pending-snapshot');
    dispatchArrival({ type: 'OPEN_STACK' });
  }

  function closeArrivalStack(): void {
    dispatchArrival({ type: 'CLOSE_STACK' });
  }

  async function refreshArrivals(): Promise<MissionArrivalQueueEffect[]> {
    const effectOffset = arrivalObservedEffects.length;
    dispatchArrival(
      arrivalQueueState.stack.value === 'projection-error'
        ? { type: 'RETRY_REQUESTED' }
        : { type: 'APPLY_REQUESTED' }
    );
    await arrivalActor.whenIdle();
    const effects = arrivalObservedEffects.slice(effectOffset);
    arrivalPreviewCacheState = transitionArrivalPreviewCache(arrivalPreviewCacheState, {
      type: 'APPLY_CYCLE_SETTLED',
      hasRemainingPreviewMembership: getMissionArrivalStackView(arrivalQueueState).count > 0,
    });
    return effects;
  }

  async function bootstrapArrivalActor(): Promise<void> {
    rememberArrivalPreviews(controller.pendingMissions, 'facade-pending-snapshot');
    arrivalActor.synchronizePresentation({
      feedState: feedStore.state,
      ownedScan: controller.ownedScan,
      networkOnline: connection.status !== 'offline',
    });
    arrivalActor.synchronizeScope(new Set([...controller.enabledConnectorIds] as MissionSource[]));
    await arrivalActor.whenIdle();
  }

  function flushSeenIds(): void {
    if (pendingSeenIds.size === 0) {
      return;
    }

    const viewedIds = [...pendingSeenIds];
    const nextSeenIds = markAsSeen(Array.from(seenIds), viewedIds);
    pendingSeenIds = new Set();
    seenIds = nextSeenIds;
    saveSeenIds(nextSeenIds).catch(() => {});
    // Time to review : consultation utilisateur au moment du mark-seen feed.
    journalFirstViews(viewedIds, feedStore.missions).catch(() => {});
  }

  function scheduleSeenFlush(): void {
    if (seenFlushTimer) {
      return;
    }

    seenFlushTimer = setTimeout(() => {
      seenFlushTimer = null;
      flushSeenIds();
    }, SEEN_FLUSH_MS);
  }

  function handleMissionSeen(missionId: string): void {
    if (seenSet.has(missionId) || pendingSeenIds.has(missionId)) {
      return;
    }

    pendingSeenIds.add(missionId);
    scheduleSeenFlush();
  }

  async function handleToggleFavorite(id: string): Promise<void> {
    if (favoritePendingIds.has(id)) {
      return;
    }

    const previous = { ...favorites };
    const wasFavorite = id in previous;
    const updated = toggleFavorite(favorites, id, Date.now());
    favoritePendingIds.add(id);

    try {
      await saveFavorites(updated);
      favorites = updated;
      showToastAction(wasFavorite ? 'Favori retiré' : 'Mission ajoutée aux favoris', 'success', {
        label: 'Annuler',
        onClick: () => {
          void (async () => {
            favoritePendingIds.add(id);
            try {
              await saveFavorites(previous);
              favorites = previous;
            } catch {
              void showToast('Impossible d’annuler le changement de favori', 'error');
            } finally {
              favoritePendingIds.delete(id);
            }
          })();
        },
      });
    } catch {
      void showToast('Impossible de confirmer le favori', 'error');
    } finally {
      favoritePendingIds.delete(id);
    }
  }

  function handleHide(id: string): void {
    // Soft-delete: apply in-memory now, defer persistence to the undo-window commit.
    const previous = { ...hidden };
    hidden = toggleHidden(hidden, id, Date.now());
    hideUndo.request(id, previous);
  }

  function handleCopyLink(_id: string): void {
    // Copy handled in MissionInvestigationDrawer, callback for future analytics
  }

  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  const SEARCH_DEBOUNCE_MS = 300;

  function handleSearch(query: string): void {
    activeSavedViewId = null;
    // Clear immediately when emptying
    if (!query) {
      if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
      }
      searchDebounceTimer = null;
      feedStore.clearSearch();
      return;
    }
    // Debounce non-empty queries
    if (searchDebounceTimer) {
      clearTimeout(searchDebounceTimer);
    }
    searchDebounceTimer = setTimeout(() => {
      feedStore.search(query);
      searchDebounceTimer = null;
    }, SEARCH_DEBOUNCE_MS);
  }

  function toggleFavoritesFilter(): void {
    activeSavedViewId = null;
    showFavoritesOnly = !showFavoritesOnly;
  }

  function toggleHiddenFilter(): void {
    activeSavedViewId = null;
    showHidden = !showHidden;
    if (showHidden) {
      segment = 'all';
    }
  }

  function toggleStack(stack: string): void {
    activeSavedViewId = null;
    if (selectedStacks.includes(stack)) {
      selectedStacks = selectedStacks.filter((s) => s !== stack);
    } else {
      selectedStacks = [...selectedStacks, stack];
    }
  }

  function setSelectedSource(source: MissionSource | null): void {
    activeSavedViewId = null;
    selectedSource = source;
  }

  function setSelectedRemote(remote: RemoteType | null): void {
    activeSavedViewId = null;
    selectedRemote = remote;
  }

  function setSelectedCategory(category: MissionCategory | null): void {
    activeSavedViewId = null;
    selectedCategory = category;
  }

  function setSelectedSeniority(seniority: SeniorityLevel | null): void {
    activeSavedViewId = null;
    selectedSeniority = seniority;
  }

  function setSelectedScoreBucket(bucket: ScoreBucket | null): void {
    activeSavedViewId = null;
    scoreFilterMode = 'minimum';
    selectedScoreBucket = bucket;
  }

  function applyDecisionPreset(preset: DecisionPresetId): void {
    activeSavedViewId = null;
    decisionPreset = decisionPreset === preset ? null : preset;

    if (preset === 'priority') {
      selectedScoreBucket = null;
    }
    if (preset === 'remote-compatible') {
      selectedRemote = null;
    }
    if (preset === 'tjm-negotiation') {
      selectedTjmMin = null;
    }
    if (preset === 'new') {
      showNewOnly = false;
    }

    if (decisionPreset === 'new' || showNewOnly) {
      enterStableNewQueue();
    } else {
      exitStableNewQueue();
    }
  }

  function toggleNewOnly(): void {
    activeSavedViewId = null;
    showNewOnly = !showNewOnly;
    if (showNewOnly && decisionPreset === 'new') {
      decisionPreset = null;
    }
    if (showNewOnly || decisionPreset === 'new') {
      enterStableNewQueue();
    } else {
      exitStableNewQueue();
    }
  }

  function committedFilterDraft(): FeedFilterDraft {
    return {
      decisionPreset: decisionPreset ?? (showNewOnly ? 'new' : null),
      scoreFilterMode,
      selectedScoreBucket,
      selectedTjmMin,
      selectedSource,
      selectedRemote,
      selectedCategory,
      selectedSeniority,
      selectedStacks: [...selectedStacks],
    };
  }

  function applyFilterDraft(draft: FeedFilterDraft): void {
    activeSavedViewId = null;
    decisionPreset = draft.decisionPreset;
    scoreFilterMode = draft.scoreFilterMode ?? 'minimum';
    selectedScoreBucket = draft.selectedScoreBucket;
    selectedTjmMin = draft.selectedTjmMin;
    selectedSource = draft.selectedSource;
    selectedRemote = draft.selectedRemote;
    selectedCategory = draft.selectedCategory;
    selectedSeniority = draft.selectedSeniority;
    selectedStacks = [...draft.selectedStacks];
    showNewOnly = false;

    if (decisionPreset === 'new') {
      enterStableNewQueue();
    } else {
      exitStableNewQueue();
    }
  }

  function reduceFilterSheet(event: FeedFilterSheetEvent): void {
    const transition = transitionFeedFilterSheet(filterSheetState, event);
    filterSheetState = transition.state;
    if (transition.command.type === 'SYNC_FILTERS') {
      if (event.type === 'RESET_FILTERS') {
        showFavoritesOnly = false;
        showAlertOnly = false;
        waveActive = false;
      }
      applyFilterDraft(transition.command.filters);
    }
  }

  function openFilterSheet(): void {
    reduceFilterSheet({ type: 'OPEN', committed: committedFilterDraft() });
  }

  function editFilterSheet(
    event: Exclude<FeedFilterSheetEvent, { type: 'OPEN' | 'DISMISS' | 'DISPOSE' }>
  ): void {
    reduceFilterSheet(event);
  }

  function dismissFilterSheet(reason: FeedFilterSheetDismissReason): void {
    reduceFilterSheet({ type: 'DISMISS', reason });
  }

  function clearAllFilters(): void {
    if (searchDebounceTimer) {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
    }
    feedStore.clearSearch();
    activeSavedViewId = null;
    selectedStacks = [];
    selectedSource = null;
    selectedRemote = null;
    selectedCategory = null;
    selectedSeniority = null;
    selectedScoreBucket = null;
    selectedTjmMin = null;
    decisionPreset = null;
    showNewOnly = false;
    showFavoritesOnly = false;
    showAlertOnly = false;
    waveActive = false;
    dismissFilterSheet('button');
    exitStableNewQueue();
  }

  function revealCachedMissions(): void {
    if (segmentMissions.length > 0) {
      return;
    }
    if (filterActive) {
      clearAllFilters();
    }
    // Read the updated counts: clearing filters may have restored the review list.
    if (counts.toReview === 0 && counts.all > 0) {
      segment = 'all';
    }
  }

  function currentFilters(): FeedViewFilters {
    return {
      scoreFilterMode,
      selectedTjmMin,
      searchQuery,
      selectedStacks: [...selectedStacks],
      selectedSource,
      selectedRemote,
      selectedCategory,
      selectedSeniority,
      selectedScoreBucket,
      decisionPreset,
      showNewOnly,
      showFavoritesOnly,
      showHidden,
      sortBy,
    };
  }

  function defaultSavedViewName(filters: FeedViewFilters): string {
    if (filters.selectedScoreBucket === 'strong') {
      return 'Prioritaires';
    }
    if (filters.decisionPreset === 'priority') {
      return 'Prioritaires';
    }
    if (filters.decisionPreset === 'remote-compatible') {
      return 'Remote compatible';
    }
    if (filters.decisionPreset === 'tjm-negotiation') {
      return 'TJM à négocier';
    }
    if (filters.decisionPreset === 'new') {
      return 'Nouvelles missions';
    }
    if (filters.showNewOnly) {
      return 'Nouvelles missions';
    }
    if (filters.showFavoritesOnly) {
      return 'Favoris';
    }
    if (filters.selectedRemote === 'full') {
      return 'Full remote';
    }
    if (filters.selectedCategory !== null) {
      return missionCategoryLabel(filters.selectedCategory);
    }
    if (filters.selectedStacks.length > 0) {
      return filters.selectedStacks.slice(0, 2).join(' + ');
    }
    return 'Vue personnalisée';
  }

  function normalizeSavedViewName(name: string, filters: FeedViewFilters): string {
    const trimmed = name.trim();
    return (trimmed || defaultSavedViewName(filters)).slice(0, 48);
  }

  function projectSavedViews(): void {
    savedViews = savedViewCatalog.filter((view) => !pendingViewDeletes.has(view.id));
  }

  function ensureSavedViewsLoaded(): Promise<void> {
    if (savedViewsLoaded) {
      return Promise.resolve();
    }
    if (savedViewsLoadPromise) {
      return savedViewsLoadPromise;
    }
    savedViewsLoadPromise = getFeedSavedViews()
      .then((stored) => {
        savedViewCatalog = stored;
        savedViewsLoaded = true;
        projectSavedViews();
      })
      .finally(() => {
        savedViewsLoadPromise = null;
      });
    return savedViewsLoadPromise;
  }

  function ensureFeedbackLoaded(): Promise<void> {
    if (feedbackLoaded) {
      return Promise.resolve();
    }
    if (feedbackLoadPromise) {
      return feedbackLoadPromise;
    }
    feedbackLoadPromise = getMissionFeedback()
      .then((stored) => {
        feedback = stored;
        feedbackLoaded = true;
      })
      .finally(() => {
        feedbackLoadPromise = null;
      });
    return feedbackLoadPromise;
  }

  function queueSavedViewsWrite(operation: () => Promise<void>): Promise<void> {
    const result = savedViewsWriteQueue.then(async () => {
      await ensureSavedViewsLoaded();
      await operation();
    });
    savedViewsWriteQueue = result.catch(() => {});
    return result;
  }

  async function saveCurrentView(name = ''): Promise<void> {
    if (!name.trim()) {
      throw new Error('Donnez un nom à la recherche.');
    }
    const filters = currentFilters();
    let createdViewId: string | null = null;
    await queueSavedViewsWrite(async () => {
      if (savedViewCatalog.length >= MAX_SAVED_VIEWS) {
        throw new Error('Limite de 12 recherches atteinte.');
      }
      const now = Date.now();
      const view: SavedFeedView = {
        id: `feed-view-${now}-${crypto.randomUUID()}`,
        name: normalizeSavedViewName(name, filters),
        filters,
        createdAt: now,
        updatedAt: now,
      };
      const next = [view, ...savedViewCatalog];
      await setFeedSavedViews(next);
      savedViewCatalog = next;
      // A deletion may start while this write awaits: project its current state.
      projectSavedViews();
      createdViewId = view.id;
    });
    activeSavedViewId = createdViewId;
    if (showNewOnly || decisionPreset === 'new') {
      enterStableNewQueue();
    } else {
      exitStableNewQueue();
    }
  }

  function applySavedView(viewId: string): void {
    const view = savedViews.find((item) => item.id === viewId);
    if (!view) {
      return;
    }

    const filters = view.filters;
    selectedStacks = [...filters.selectedStacks];
    selectedSource = filters.selectedSource;
    selectedRemote = filters.selectedRemote;
    selectedCategory = filters.selectedCategory ?? null;
    selectedSeniority = filters.selectedSeniority;
    selectedScoreBucket = filters.selectedScoreBucket;
    scoreFilterMode = filters.scoreFilterMode ?? 'exact';
    selectedTjmMin = filters.selectedTjmMin ?? null;
    if (scoreFilterMode === 'exact' && selectedScoreBucket) {
      showToast(
        'Recherche historique : groupe de notes exact conservé. Choisissez une note minimale pour le modifier.',
        'info'
      );
    }
    decisionPreset = filters.decisionPreset ?? null;
    showNewOnly = filters.showNewOnly;
    showFavoritesOnly = filters.showFavoritesOnly;
    showHidden = filters.showHidden;
    if (showHidden) {
      segment = 'all';
    }
    sortBy = filters.sortBy;
    setFeedSortBy(filters.sortBy).catch(() => {});
    if (filters.searchQuery.trim()) {
      feedStore.search(filters.searchQuery);
    } else {
      feedStore.clearSearch();
    }
    activeSavedViewId = view.id;
  }

  function deleteSavedView(viewId: string): void {
    const deletedView = savedViews.find((item) => item.id === viewId);
    if (!deletedView) {
      return;
    }

    const previousViews = [...savedViews];
    const previousActiveSavedViewId = activeSavedViewId;
    const nextViews = savedViews.filter((item) => item.id !== viewId);
    // Soft-delete: apply in-memory now, defer persistence to the undo-window commit.
    savedViews = nextViews;
    if (activeSavedViewId === viewId) {
      activeSavedViewId = null;
    }
    pendingViewDeletes.add(viewId);
    viewDeleteUndo.request(viewId, {
      views: previousViews,
      activeId: previousActiveSavedViewId,
      name: deletedView.name,
    });
  }

  function toggleCompare(missionId: string): void {
    if (comparisonMissionIds.includes(missionId)) {
      comparisonMissionIds = comparisonMissionIds.filter((id) => id !== missionId);
    } else if (comparisonMissionIds.length < 3) {
      comparisonMissionIds = [...comparisonMissionIds, missionId];
    }
  }

  function clearComparison(): void {
    comparisonMissionIds = [];
  }

  // ============================================================
  // Focus lens — notification deep-link (see Focus machine in model).
  // applyFocusIntent enters 'focused' optimistically. The empty-match guard
  // (F3: empty match = noop) is deferred to the effect in setup(), which runs
  // once missions have loaded reactively — this avoids a race where the intent
  // is consumed before the async mission load completes.
  // dismissFocus: user-initiated exit → 'dismissed'. The intent is already
  // consumed atomically at the SW level, so we only clear local state.
  // ============================================================
  function applyFocusIntent(intent: DeepLinkIntent): void {
    focusIntent = intent;
    focusMode = 'focused';
  }

  function dismissFocus(): void {
    focusMode = 'dismissed';
    focusIntent = null;
  }

  // ============================================================
  // Setup — run effects on first call
  // ============================================================

  function setup(selection: FeedSelection, isActive: () => boolean): void {
    // Consume the deep-link focus intent once on mount (single-consume, I1).
    // The SW atomically reads+clears session storage, so only this first panel
    // open lands on the notified missions. A failure to consume is non-fatal:
    // the panel simply opens on the normal feed.
    $effect(() => {
      consumeDeepLinkIntent()
        .then((intent) => {
          if (intent) {
            applyFocusIntent(intent);
          }
        })
        .catch(() => {});
    });

    // Thread A: when a notification is clicked while the panel is already open,
    // chrome.sidePanel.open() is a no-op so the mount effect above does not
    // re-fire. The SW broadcasts NOTIFICATION_CLICKED so we re-consume here.
    // Safe with the session-storage mutex: if the mount effect already consumed
    // the intent, this consume returns null and is a no-op.
    $effect(() => {
      const unsubscribe = subscribeToNotificationClicked(() => {
        consumeDeepLinkIntent()
          .then((intent) => {
            if (intent) {
              applyFocusIntent(intent);
            }
          })
          .catch(() => {});
      });
      return unsubscribe;
    });

    // F3 (empty match = noop): once missions are loaded, if none match the
    // focus intent, auto-exit focus. Deferred so the intent survives the async
    // mission load that races with consumeDeepLinkIntent on mount.
    $effect(() => {
      if (
        focusMode === 'focused' &&
        focusIntent &&
        allMissions.length > 0 &&
        !hasFocusMatch(allMissions, focusIntent)
      ) {
        focusMode = 'idle';
        focusIntent = null;
      }
    });

    // A notification temporarily replaces the scope. Preserve its previous filters.
    $effect(() => {
      if (waveActive && !focusActive && !briefing?.waveMissionIds.length) {
        waveActive = false;
      }
    });

    // Load seen IDs
    $effect(() => {
      getSeenIds()
        .then((ids) => {
          seenIds = ids;
        })
        .catch(() => {});
    });

    $effect(() => {
      const pendingMissions = controller.pendingMissions;
      untrack(() => {
        rememberArrivalPreviews(pendingMissions, 'facade-pending-snapshot');
      });
    });

    $effect(() => {
      const facts = {
        feedState: feedStore.state,
        ownedScan: controller.ownedScan,
        networkOnline: connection.status !== 'offline',
      };
      untrack(() => {
        arrivalActor.synchronizePresentation(facts);
      });
    });

    $effect(() => {
      const enabledSources = new Set([...controller.enabledConnectorIds] as MissionSource[]);
      const orderedIds = feedStore.missions.map((mission) => mission.id);
      untrack(() => {
        void orderedIds;
        arrivalActor.synchronizeScope(enabledSources);
      });
    });

    $effect(() => {
      if (newQueueRequested && !stableQueueActive) {
        enterStableNewQueue();
      } else if (!newQueueRequested && stableQueueActive) {
        exitStableNewQueue();
      }
    });

    // Load favorites & hidden
    $effect(() => {
      getFavorites()
        .then((f) => {
          favorites = f;
        })
        .catch(() => {});
      getHidden()
        .then((h) => {
          hidden = h;
        })
        .catch(() => {});
    });

    $effect(() => {
      ensureFeedbackLoaded().catch(() =>
        showToast('Retours locaux indisponibles. Réessayez avant de les modifier.', 'error')
      );
      ensureSavedViewsLoaded().catch(() =>
        showToast(
          'Recherches enregistrées indisponibles. Réessayez avant de les modifier.',
          'error'
        )
      );
    });

    function applyProfile(nextProfile: UserProfile | null): void {
      const impactInput = toProfileImpactInput(nextProfile);
      firstName = impactInput.firstName;
      profileTjmMin = impactInput.tjmMin > 0 ? impactInput.tjmMin : null;
      profile = nextProfile;
      profileLoaded = true;
    }

    // Load profile-derived UI hints
    $effect(() => {
      getProfile()
        .then((p) => {
          applyProfile(p);
        })
        .catch(() => {
          applyProfile(null);
        });
    });

    // Load panel side
    $effect(() => {
      getPanelSide().then((side) => {
        panelSide = side;
      });
    });

    // Load AI status
    $effect(() => {
      isPromptApiAvailable()
        .then((status) => {
          aiStatus = status;
        })
        .catch(() => {});
    });

    // Reset badge on mount
    $effect(() => {
      clearExtensionBadge().catch(() => {});
      resetNewMissionCount().catch(() => {});
    });

    // Keyboard shortcuts
    $effect(() => {
      if (!isActive()) {
        return;
      }
      return registerShortcuts([
        {
          config: FeedShortcuts.REFRESH,
          handler: () => {
            const presentation = deriveFeedPresentation({
              feedState: feedStore.state,
              ownedScan: controller.ownedScan,
              networkOnline: connection.status !== 'offline',
            });
            if (!presentation.actionEnabled) {
              return;
            }
            if (presentation.primaryAction === 'cancel') {
              void controller.stopScan();
            } else if (
              presentation.primaryAction === 'start' ||
              presentation.primaryAction === 'retry'
            ) {
              void controller.startScan();
            }
          },
        },
        {
          config: FeedShortcuts.TOGGLE_FAVORITES,
          handler: () => {
            toggleFavoritesFilter();
          },
        },
        {
          config: FeedShortcuts.TOGGLE_HIDDEN,
          handler: () => {
            toggleHiddenFilter();
          },
        },
        {
          config: FeedShortcuts.FOCUS_SEARCH,
          handler: () => {
            searchInputRef?.focus();
          },
        },
        {
          config: FeedShortcuts.CLEAR_SEARCH,
          handler: (event) => selection.keydown(event, { type: 'KEY_ESCAPE' }),
        },
        {
          config: FeedShortcuts.PREVIOUS,
          handler: (event) => selection.keydown(event, { type: 'KEY_MOVE', move: 'up' }),
        },
        {
          config: FeedShortcuts.NEXT,
          handler: (event) => selection.keydown(event, { type: 'KEY_MOVE', move: 'down' }),
        },
        {
          config: FeedShortcuts.FIRST,
          handler: (event) => selection.keydown(event, { type: 'KEY_MOVE', move: 'home' }),
        },
        {
          config: FeedShortcuts.LAST,
          handler: (event) => selection.keydown(event, { type: 'KEY_MOVE', move: 'end' }),
        },
        {
          config: FeedShortcuts.ENTER,
          handler: (event) => selection.keydown(event, { type: 'KEY_ENTER', repeat: event.repeat }),
        },
        {
          config: FeedShortcuts.SPACE,
          handler: (event) => selection.keydown(event, { type: 'KEY_SPACE', repeat: event.repeat }),
        },
        {
          config: FeedShortcuts.FOLLOW,
          handler: (event) =>
            selection.keydown(event, { type: 'KEY_FOLLOW', repeat: event.repeat }),
        },
        {
          config: FeedShortcuts.DISMISS,
          handler: (event) =>
            selection.keydown(event, { type: 'KEY_DISMISS', repeat: event.repeat }),
        },
        {
          config: FeedShortcuts.SHOW_HELP,
          handler: () => {
            showShortcutsHelp = true;
          },
        },
      ]);
    });

    $effect(() => {
      const unsubscribe = subscribeMessages((message) => {
        if (message.type === 'PROFILE_UPDATED') {
          applyProfile(message.payload);
        }
        if (message.type === 'MISSIONS_UPDATED' && message.projection === 'cold-only') {
          receiveAlarmMissions(message.payload);
        }
      });

      return unsubscribe;
    });

    // Dev event handlers
    if (import.meta.env.DEV) {
      $effect(() => {
        function handleMissions(e: Event) {
          const devMissions = (e as CustomEvent).detail;
          feedStore.setMissions(devMissions);
        }
        function handleDevState(e: Event) {
          const devState = (e as CustomEvent).detail as string;
          if (devState === 'empty') {
            feedStore.setMissions([]);
          } else if (devState === 'loading') {
            feedStore.load();
          } else if (devState === 'error') {
            feedStore.setError('[Dev] Simulated error');
          } else if (devState === 'loaded') {
            void getMissions()
              .then((missions) => feedStore.setMissions(missions))
              .catch(() => feedStore.setError('[Dev] Unable to restore missions'));
          }
        }
        window.addEventListener('dev:missions', handleMissions);
        window.addEventListener('dev:feed-state', handleDevState);
        return () => {
          window.removeEventListener('dev:missions', handleMissions);
          window.removeEventListener('dev:feed-state', handleDevState);
        };
      });
    }

    // Cleanup controller on unmount
    $effect(() => {
      return () => controller.dispose();
    });

    // Dev logging
    if (import.meta.env.DEV) {
      $effect(() => {
        console.debug(
          '[FeedPage] state:',
          feedStore.state,
          'missions:',
          missions?.length ?? 0,
          'displayMissions:',
          displayMissions.length,
          'visibleCount:',
          visibleCount
        );
      });
    }
  }

  function dispose(): void {
    defaultDwellState = initialDwellState;
    if (searchDebounceTimer) {
      clearTimeout(searchDebounceTimer);
    }
    if (seenFlushTimer) {
      clearTimeout(seenFlushTimer);
      seenFlushTimer = null;
    }
    flushSeenIds();
    // Cancel pending undo windows without committing (safe-by-default, invariant I5).
    hideUndo.dispose();
    viewDeleteUndo.dispose();
    arrivalActor.dispose();
    arrivalPreviewCacheState = transitionArrivalPreviewCache(arrivalPreviewCacheState, {
      type: 'PREVIEW_CACHE_DISPOSED',
      reason: 'feed-unmounted',
    });
    reduceFilterSheet({ type: 'DISPOSE' });
  }

  // ============================================================
  // Return — all $state fields are directly accessible for bind:
  // ============================================================

  return {
    // Mutable state — bindable by Svelte
    get sortBy() {
      return sortBy;
    },
    set sortBy(v: SortBy) {
      activeSavedViewId = null;
      sortBy = v;
      setFeedSortBy(v).catch(() => showToast('Impossible d’enregistrer le tri.', 'error'));
    },

    get segment() {
      return segment;
    },
    setSegment(value: PanelSegment) {
      segment = value;
    },
    get trackingLoaded() {
      return trackingLoaded;
    },
    get segmentMissions() {
      return segmentMissions;
    },
    get storyCounts() {
      return storyCounts;
    },
    get toReviewCount() {
      return !trackingLoaded || coldLoading ? null : counts.toReview;
    },
    get alertPreferences() {
      return alertPreferences;
    },
    set alertPreferences(value: ConnectedAlertPreferences) {
      alertPreferences = value;
    },
    get alertMatchCount() {
      return alertMissions.length;
    },
    get showAlertOnly() {
      return showAlertOnly;
    },
    set showAlertOnly(value: boolean) {
      showAlertOnly = value;
    },
    set lastVisitAt(value: Date | null) {
      lastVisitAt = value;
    },
    get briefing() {
      return briefing;
    },
    get waveActive() {
      return waveActive;
    },
    set waveActive(value: boolean) {
      waveActive = value;
    },
    resolveSurface,
    get showFavoritesOnly() {
      return showFavoritesOnly;
    },
    get showHidden() {
      return showHidden;
    },
    get showFilters() {
      return showFilters;
    },
    get filterSheetDraft() {
      return filterSheetDraft;
    },
    get filterSheetPreviewCount() {
      return segmentMissions.length;
    },
    get selectedStacks() {
      return selectedStacks;
    },
    get selectedSource() {
      return selectedSource;
    },
    get selectedRemote() {
      return selectedRemote;
    },
    get selectedCategory() {
      return selectedCategory;
    },
    get selectedSeniority() {
      return selectedSeniority;
    },
    get selectedScoreBucket() {
      return selectedScoreBucket;
    },
    get decisionPreset() {
      return decisionPreset;
    },
    get showNewOnly() {
      return showNewOnly;
    },
    get savedViews() {
      return savedViews;
    },
    get activeSavedViewId() {
      return activeSavedViewId;
    },
    get firstName() {
      return firstName;
    },
    get profile() {
      return profile;
    },
    get profileLoaded() {
      return profileLoaded;
    },
    get profileCompletion() {
      return profileImpactSimulation.currentCompletion;
    },
    get missingProfileItems() {
      return missingProfileItems;
    },
    get profileNeedsCompletion() {
      return profileNeedsCompletion;
    },
    get profileTjmMin() {
      return profileTjmMin;
    },
    get panelSide() {
      return panelSide;
    },
    get aiStatus() {
      return aiStatus;
    },

    get showShortcutsHelp() {
      return showShortcutsHelp;
    },
    set showShortcutsHelp(v: boolean) {
      showShortcutsHelp = v;
    },

    get searchInputRef() {
      return searchInputRef;
    },
    set searchInputRef(v: HTMLInputElement | null) {
      searchInputRef = v;
    },

    // Internal state (read-only from template, mutated via handlers)
    get seenIds() {
      return seenIds;
    },
    get favorites() {
      return favorites;
    },
    get favoritePendingIds() {
      return favoritePendingIds;
    },
    get hidden() {
      return hidden;
    },

    // Derived — from feed store
    get missions() {
      return missions;
    },
    get isLoading() {
      return isLoading;
    },
    get error() {
      return error;
    },
    get searchQuery() {
      return searchQuery;
    },
    get totalMissions() {
      return totalMissions;
    },

    // Derived — UI
    get seenSet() {
      return seenSet;
    },
    get favoriteCount() {
      return favoriteCount;
    },
    get hiddenCount() {
      return hiddenCount;
    },
    get isOffline() {
      return isOffline;
    },
    get activeFilterCount() {
      return activeFilterCount;
    },
    get panelFilterCount() {
      return activeFilterCount;
    },
    get filterActive() {
      return filterActive;
    },
    get availableStacks() {
      return availableStacks;
    },
    get stackCounts() {
      return stackCounts;
    },
    get displayMissions() {
      return displayMissions;
    },
    get triageMissions() {
      return triageMissions;
    },
    get stableQueueActive() {
      return stableQueueActive;
    },
    get arrivalStackState() {
      return {
        value: arrivalStackView.state,
        message: arrivalStackView.errorMessage,
        drawerOpen: arrivalStackView.drawerOpen,
      };
    },
    get arrivalStackCount() {
      return arrivalStackView.count;
    },
    get arrivalStackVisible() {
      return arrivalStackVisible;
    },
    get feedPresentation() {
      return feedPresentation;
    },
    get arrivalPreviewMissions() {
      return arrivalPreviewMissions;
    },
    get visibleCount() {
      return visibleCount;
    },
    get missionListResetKey() {
      return missionListResetKey;
    },
    get sourceMissionCounts() {
      return sourceMissionCounts;
    },
    get scoreDistribution() {
      return scoreDistribution;
    },
    get decisionPresets() {
      return decisionPresets;
    },
    get dashboardSummary() {
      return dashboardSummary;
    },
    get insightSummary() {
      return insightSummary;
    },
    get canSaveCurrentView() {
      return canSaveCurrentView;
    },
    get savedViewLimitReached() {
      return savedViewLimitReached;
    },

    get comparisonMissionIds() {
      return comparisonMissionIds;
    },
    get comparisonMissions() {
      return comparisonMissions;
    },

    // Focus lens (notification deep-link)
    get focusMode() {
      return focusMode;
    },
    get focusActive() {
      return focusActive;
    },
    get focusMissions() {
      return focusMissions;
    },
    get focusSinceLabel() {
      return focusSinceLabel;
    },

    // Setters for non-bind cases
    setShowFilters(v: boolean) {
      if (v) {
        openFilterSheet();
      } else {
        dismissFilterSheet('button');
      }
    },

    get feedback() {
      return feedback;
    },
    async setFeedback(id: string, value: MissionFeedback | null): Promise<void> {
      feedbackWriteQueue = feedbackWriteQueue.then(async () => {
        try {
          await ensureFeedbackLoaded();
          const next = { ...feedback };
          if (value) {
            next[id] = value;
          } else {
            delete next[id];
          }
          await saveMissionFeedback(next);
          feedback = next;
        } catch {
          showToast('Impossible d’enregistrer le retour local.', 'error');
        }
      });
      await feedbackWriteQueue;
    },
    // Actions
    handleMissionSeen,
    handleMissionReadSignal,
    receiveAlarmMissions,
    openArrivalStack,
    closeArrivalStack,
    refreshArrivals,
    bootstrapArrivalActor,
    handleToggleFavorite,
    handleHide,
    handleCopyLink,
    handleSearch,
    toggleFavoritesFilter,
    toggleHiddenFilter,
    toggleStack,
    setSelectedSource,
    setSelectedRemote,
    setSelectedCategory,
    setSelectedSeniority,
    setSelectedScoreBucket,
    applyDecisionPreset,
    toggleNewOnly,
    openFilterSheet,
    editFilterSheet,
    dismissFilterSheet,
    loadSavedViews: ensureSavedViewsLoaded,
    loadFeedback: ensureFeedbackLoaded,
    saveCurrentView,
    applySavedView,
    deleteSavedView,
    toggleCompare,
    clearComparison,
    clearAllFilters,
    revealCachedMissions,
    applyFocusIntent,
    dismissFocus,

    // Lifecycle
    setup,
    dispose,
  };
}
