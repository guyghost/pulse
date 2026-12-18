import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFeedStore } from '../../../src/lib/state/feed.svelte';
import {
  countMissionsForFilterDraft,
  createFeedPageState,
  isRemoteCompatibleInsight,
  needsTjmNegotiation,
} from '../../../src/lib/state/feed-page.svelte';
import type { Mission, MissionSource } from '../../../src/lib/core/types/mission';
import type { SavedFeedView } from '../../../src/lib/core/types/feed-view';
import type { FeedController } from '../../../src/lib/shell/facades/feed-controller.svelte';
import type { FeedFilterDraft } from '../../../src/models/feed-filter-sheet.model';

const feedDataMock = vi.hoisted(() => ({
  getMissionFeedback: vi.fn(async () => ({})),
  saveMissionFeedback: vi.fn(async () => {}),
  getSeenIds: vi.fn(),
  saveSeenIds: vi.fn(),
  getFavorites: vi.fn(),
  saveFavorites: vi.fn(),
  getHidden: vi.fn(),
  saveHidden: vi.fn(),
  getMissions: vi.fn(),
  getProfile: vi.fn(),
  resetNewMissionCount: vi.fn(),
  clearExtensionBadge: vi.fn(),
  getFeedSortBy: vi.fn(),
  setFeedSortBy: vi.fn(),
  getFeedSavedViews: vi.fn(),
  setFeedSavedViews: vi.fn(),
  consumeDeepLinkIntent: vi.fn(),
  subscribeToNotificationClicked: vi.fn(),
  syncFavoriteMission: vi.fn(),
}));
const toastMock = vi.hoisted(() => ({
  showToast: vi.fn(),
  showToastAction: vi.fn(),
}));

vi.mock('../../../src/lib/shell/facades/feed-data.facade', async () => {
  const favorites = await vi.importActual<
    typeof import('../../../src/lib/core/favorites/favorites')
  >('../../../src/lib/core/favorites/favorites');
  const seen = await vi.importActual<typeof import('../../../src/lib/core/seen/mark-seen')>(
    '../../../src/lib/core/seen/mark-seen'
  );

  return {
    ...feedDataMock,
    markAsSeen: seen.markAsSeen,
    toggleFavorite: favorites.toggleFavorite,
    toggleHidden: favorites.toggleHidden,
    filterHidden: favorites.filterHidden,
    filterFavoritesOnly: favorites.filterFavoritesOnly,
  };
});

vi.mock('../../../src/lib/shell/ui/panel-layout', () => ({
  getPanelSide: vi.fn(async () => 'right'),
}));

vi.mock('../../../src/lib/shell/ai/capabilities', () => ({
  isPromptApiAvailable: vi.fn(async () => 'no'),
}));

vi.mock('../../../src/lib/shell/utils/keyboard-shortcuts', () => ({
  FeedShortcuts: {
    REFRESH: { key: 'r' },
    TOGGLE_FAVORITES: { key: 'f' },
    TOGGLE_HIDDEN: { key: 'h' },
    FOCUS_SEARCH: { key: '/' },
    CLEAR_SEARCH: { key: 'Escape' },
    SHOW_HELP: { key: '?' },
  },
  registerShortcuts: vi.fn(() => vi.fn()),
}));

vi.mock('../../../src/lib/shell/notifications/toast-service', () => toastMock);

vi.mock('../../../src/lib/state/connection-singleton.svelte', () => ({
  getConnectionStore: vi.fn(() => ({ status: 'online' })),
}));

function makeMission(overrides: Partial<Mission> = {}): Mission {
  return {
    id: 'mission-1',
    title: 'Business Analyst',
    client: 'Client',
    description: 'Mission description',
    stack: ['Business analysis'],
    tjm: 700,
    location: 'Paris',
    remote: 'hybrid',
    duration: '6 mois',
    startDate: null,
    publishedAt: null,
    url: 'https://example.com/mission-1',
    source: 'hiway',
    scrapedAt: new Date('2026-05-27T12:00:00.000Z'),
    seniority: 'senior',
    scoreBreakdown: null,
    score: 80,
    semanticScore: null,
    semanticReason: null,
    ...overrides,
  };
}

function makeScoreBreakdown(overrides: Partial<NonNullable<Mission['scoreBreakdown']>> = {}) {
  return {
    criteria: {
      stack: 90,
      location: 70,
      tjm: 80,
      remote: 90,
      seniorityBonus: 0,
      startDateBonus: 0,
    },
    deterministic: 84,
    semantic: null,
    semanticReason: null,
    total: 84,
    grade: 'A' as const,
    ...overrides,
  };
}

function makeController(
  enabledConnectorIds = new Set<string>(),
  pendingMissions: Mission[] = []
): FeedController {
  return {
    get isScanning() {
      return false;
    },
    get ownedScan() {
      return null;
    },
    get scanCompleted() {
      return false;
    },
    get hasPendingMissions() {
      return pendingMissions.length > 0;
    },
    get pendingMissionCount() {
      return pendingMissions.length;
    },
    get pendingConnectorCount() {
      return 0;
    },
    get pendingMissions() {
      return [...pendingMissions];
    },
    get isApplyingPendingMissions() {
      return false;
    },
    get connectorStatuses() {
      return new Map();
    },
    get scanResultCounts() {
      return new Map([['hiway', 1]]);
    },
    get persistedStatuses() {
      return [];
    },
    get lastScanAt() {
      return null;
    },
    get lastScanMissionCount() {
      return 0;
    },
    get scanProgress() {
      return { current: 0, total: 0, percent: 0, connectorName: '' };
    },
    get healthSnapshots() {
      return new Map();
    },
    get parserHealthRecords() {
      return new Map();
    },
    get sourceStatuses() {
      return [];
    },
    get isCheckingSources() {
      return false;
    },
    get enabledConnectorIds() {
      return enabledConnectorIds;
    },
    startScan: vi.fn(async () => {}),
    stopScan: vi.fn(),
    handleScanComplete: vi.fn(async () => {}),
    applyPendingMissions: vi.fn(async () => {}),
    loadArrivalProjection: vi.fn(async (orderedIds: readonly string[]) => ({
      missions: orderedIds.map(
        (id) => pendingMissions.find((mission) => mission.id === id) ?? makeMission({ id })
      ),
      orderedUnseenIds: orderedIds.filter((id) =>
        pendingMissions.some((mission) => mission.id === id)
      ),
    })),
    smartLoad: vi.fn(async () => {}),
    checkSourceSessions: vi.fn(async () => {}),
    handleToggleConnector: vi.fn(async () => {}),
    refreshHealthSnapshots: vi.fn(async () => {}),
    recheckConnector: vi.fn(async () => {}),
    dispose: vi.fn(),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
function makeSavedView(id: string): SavedFeedView {
  return {
    id,
    name: id,
    createdAt: 1,
    updatedAt: 1,
    filters: {
      searchQuery: '',
      selectedStacks: [],
      selectedSource: null,
      selectedRemote: null,
      selectedCategory: null,
      selectedSeniority: null,
      selectedScoreBucket: null,
      decisionPreset: null,
      showNewOnly: false,
      showFavoritesOnly: false,
      showHidden: false,
      sortBy: 'score',
    },
  };
}
function persistedViewFixture(initial: SavedFeedView[] = []) {
  let persisted = [...initial];
  feedDataMock.getFeedSavedViews.mockImplementation(async () => [...persisted]);
  feedDataMock.setFeedSavedViews.mockImplementation(async (views: SavedFeedView[]) => {
    persisted = [...views];
  });
  return {
    get persisted() {
      return persisted;
    },
  };
}
describe('feed page state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    feedDataMock.getMissionFeedback.mockResolvedValue({});
    feedDataMock.saveMissionFeedback.mockResolvedValue(undefined);
    feedDataMock.getFeedSortBy.mockResolvedValue('score');
    feedDataMock.setFeedSortBy.mockResolvedValue(undefined);
    feedDataMock.saveSeenIds.mockResolvedValue(undefined);
    feedDataMock.getSeenIds.mockResolvedValue([]);
    feedDataMock.getFavorites.mockResolvedValue({});
    feedDataMock.saveFavorites.mockResolvedValue(undefined);
    feedDataMock.getHidden.mockResolvedValue({});
    feedDataMock.getProfile.mockResolvedValue(null);
    feedDataMock.resetNewMissionCount.mockResolvedValue(undefined);
    feedDataMock.clearExtensionBadge.mockResolvedValue(undefined);
    feedDataMock.getFeedSavedViews.mockResolvedValue([]);
    feedDataMock.setFeedSavedViews.mockResolvedValue(undefined);
    feedDataMock.consumeDeepLinkIntent.mockResolvedValue(null);
    feedDataMock.subscribeToNotificationClicked.mockReturnValue(() => {});
  });

  it('waits for tracking before showing any row or review count, even with cached missions', () => {
    const feed = createFeedStore();
    feed.setMissions([makeMission()]);
    const page = createFeedPageState(feed, makeController(), () => null);
    expect(page.segment).toBe('toReview');
    expect(page.trackingLoaded).toBe(false);
    expect(page.segmentMissions).toEqual([]);
    expect(page.toReviewCount).toBeNull();
    expect(page.resolveSurface('scroll-feed')).toEqual({ kind: 'loading' });
  });

  it('counts only pending reviews after search, excluding tracked and scheduled dossiers', () => {
    const feed = createFeedStore();
    feed.setMissions(
      ['fresh', 'planned', 'archived', 'other'].map((id) =>
        makeMission({ id, title: id === 'other' ? 'Svelte' : 'React' })
      )
    );
    const page = createFeedPageState(feed, makeController(), () => ({
      state: 'loaded',
      getTrackingForMission: (id) => ({
        currentStatus: id === 'archived' ? 'archived' : 'detected',
        nextActionAt: id === 'planned' ? '2026-12-24T00:00:00Z' : null,
      }),
    }));
    expect(page.trackingLoaded).toBe(true);
    expect(page.toReviewCount).toBe(2);
    feed.search('React');
    expect(page.toReviewCount).toBe(1);
    expect(page.segmentMissions.map(({ id }) => id)).toEqual(['fresh']);
    page.setSegment('all');
    expect(page.segmentMissions).toHaveLength(3);
    expect(page.toReviewCount).toBe(1);
    feed.load();
    expect(page.resolveSurface('scroll-feed').kind).toBe('list');
    expect(page.toReviewCount).toBe(1);
  });

  it('scopes suggestions to the current segment without blocking an all-reviewed feed', () => {
    const feed = createFeedStore();
    const followed = makeMission({ id: 'followed', score: 95 });
    feed.setMissions([followed, makeMission({ id: 'pending', score: 75 })]);
    const page = createFeedPageState(feed, makeController(), () => ({
      state: 'loaded',
      getTrackingForMission: (id) =>
        id === followed.id ? { currentStatus: 'selected', nextActionAt: null } : undefined,
    }));
    page.alertPreferences = { ...page.alertPreferences, scoreThreshold: 90 };
    expect(page.storyCounts).toEqual({ newCount: 1, highScoreCount: 0, visibleCount: 1 });
    page.setSegment('all');
    expect(page.storyCounts).toEqual({ newCount: 2, highScoreCount: 1, visibleCount: 2 });
    page.setSegment('toReview');
    feed.setMissions([followed]);
    expect(page.storyCounts).toEqual({ newCount: 0, highScoreCount: 0, visibleCount: 0 });
    expect(page.resolveSurface('open-platform')).toEqual({ kind: 'emptyAllReviewed' });
  });

  it('switches to Toutes when the h shortcut enables dismissed missions', () => {
    const feed = createFeedStore();
    feed.setMissions([makeMission()]);
    const page = createFeedPageState(feed, makeController(), () => ({
      state: 'loaded',
      getTrackingForMission: () => undefined,
    }));
    page.handleHide('mission-1');
    expect(page.segmentMissions).toEqual([]);
    page.toggleHiddenFilter();
    expect(page.showHidden).toBe(true);
    expect(page.segment).toBe('all');
    expect(page.segmentMissions).toHaveLength(1);
    expect(page.toReviewCount).toBe(0);
    page.setSegment('toReview');
    expect(page.segmentMissions).toEqual([]);
    expect(page.resolveSurface('scroll-feed').kind).toBe('emptyAllReviewed');
    page.dispose();
  });

  it('resolves cold load, first scan, blocking stories and a completed empty scan', () => {
    const feed = createFeedStore();
    const tracking = () => ({ state: 'loaded' as const, getTrackingForMission: () => undefined });
    const page = createFeedPageState(feed, makeController(), tracking);
    feed.load();
    expect(page.toReviewCount).toBeNull();
    expect(page.resolveSurface('start-scan').kind).toBe('loading');
    feed.setMissions([]);
    expect(page.toReviewCount).toBe(0);
    expect(page.resolveSurface('start-scan').kind).toBe('emptyFirstScan');
    for (const action of [
      'enable-sources',
      'open-platform',
      'retry-scan',
      'offline-noop',
    ] as const) {
      expect(page.resolveSurface(action).kind).toBe('operationalStory');
    }
    const scanned = createFeedPageState(feed, { ...makeController(), lastScanAt: 1000 }, tracking);
    expect(scanned.resolveSurface('adjust-profile').kind).toBe('emptyAll');
  });

  it.each(['search', 'criteria', 'favorites', 'alerts', 'new', 'wave'])(
    'classifies an empty %s scope as filtered even before the first scan',
    (filter) => {
      const feed = createFeedStore();
      feed.setMissions([]);
      const page = createFeedPageState(feed, makeController(), () => ({
        state: 'loaded',
        getTrackingForMission: () => undefined,
      }));
      switch (filter) {
        case 'search':
          feed.search('unmatched');
          break;
        case 'criteria':
          page.setSelectedSource('hiway');
          break;
        case 'favorites':
          page.toggleFavoritesFilter();
          break;
        case 'alerts':
          page.showAlertOnly = true;
          break;
        case 'new':
          page.toggleNewOnly();
          break;
        case 'wave':
          page.waveActive = true;
          break;
      }
      expect(page.resolveSurface('start-scan').kind).toBe('emptyFilters');
      page.clearAllFilters();
      expect(page.resolveSurface('start-scan').kind).toBe('emptyFirstScan');
      page.dispose();
    }
  );

  it('confirme un favori seulement après son accusé de persistance', async () => {
    let confirmPersistence: (() => void) | null = null;
    feedDataMock.saveFavorites.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          confirmPersistence = resolve;
        })
    );
    const page = createFeedPageState(createFeedStore(), makeController());

    const pending = page.handleToggleFavorite('mission-1');

    expect(page.favoritePendingIds.has('mission-1')).toBe(true);
    expect(page.favorites).not.toHaveProperty('mission-1');

    confirmPersistence?.();
    await pending;

    expect(page.favoritePendingIds.has('mission-1')).toBe(false);
    expect(page.favorites).toHaveProperty('mission-1');
  });

  it('stops restricting results when a search removes the entire wave', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController(), () => ({
      state: 'loaded',
      getTrackingForMission: () => undefined,
    }));
    feed.setMissions([
      makeMission({ id: 'fresh', title: 'Svelte', scrapedAt: new Date() }),
      makeMission({ id: 'older', title: 'Rust', scrapedAt: new Date(0) }),
    ]);
    page.lastVisitAt = new Date(Date.now() - 3_600_000);
    page.waveActive = true;
    expect(page.segmentMissions.map(({ id }) => id)).toEqual(['fresh']);

    feed.search('Rust');
    expect(page.briefing).toBeNull();
    expect(page.segmentMissions.map(({ id }) => id)).toEqual(['older']);
    expect(page.resolveSurface('scroll-feed')).toEqual({ kind: 'list' });
  });

  it('counts alerts and the wave once each alongside other panel filters', () => {
    const page = createFeedPageState(createFeedStore(), makeController());
    page.setSelectedSource('hiway');
    page.showAlertOnly = true;
    expect(page.panelFilterCount).toBe(2);
    page.waveActive = true;
    expect(page.panelFilterCount).toBe(3);
    page.showAlertOnly = false;
    expect(page.panelFilterCount).toBe(2);
    page.clearAllFilters();
    expect(page.panelFilterCount).toBe(0);
  });

  it('counts source, favorites and preset filters independently', () => {
    const page = createFeedPageState(createFeedStore(), makeController());
    expect(page.activeFilterCount).toBe(0);
    page.setSelectedSource('hiway');
    page.toggleFavoritesFilter();
    page.applyDecisionPreset('priority');
    expect(page.activeFilterCount).toBe(3);
    page.clearAllFilters();
    expect(page.activeFilterCount).toBe(0);
    expect(page.showFavoritesOnly).toBe(false);
    expect(page.filterActive).toBe(false);
  });

  it('treats favorites alone as an active filter and resets them without closing the sheet', () => {
    const feed = createFeedStore();
    feed.setMissions([makeMission({ id: 'other' })]);
    const page = createFeedPageState(feed, makeController(), () => ({
      state: 'loaded',
      getTrackingForMission: () => undefined,
    }));
    page.setShowFilters(true);
    page.toggleFavoritesFilter();
    expect(page.activeFilterCount).toBe(1);
    expect(page.filterActive).toBe(true);
    expect(page.filterSheetPreviewCount).toBe(0);

    page.editFilterSheet({ type: 'RESET_FILTERS' });
    expect(page.showFilters).toBe(true);
    expect(page.showFavoritesOnly).toBe(false);
    expect(page.activeFilterCount).toBe(0);
    expect(page.filterActive).toBe(false);
    expect(page.filterSheetPreviewCount).toBe(1);
  });

  it('keeps selected missions available for comparison across searches', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({ id: 'first', title: 'Svelte' }),
      makeMission({ id: 'second', title: 'Elixir' }),
    ]);
    page.toggleCompare('first');
    feed.search('Elixir');
    expect(page.visibleCount).toBe(1);
    page.toggleCompare('second');
    expect(page.comparisonMissions.map((mission) => mission.id)).toEqual(['first', 'second']);
  });

  it('counts source filter pills from the same missions shown by source filtering', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({ id: 'hiway-1', source: 'hiway' }),
      makeMission({ id: 'hiway-2', source: 'hiway' }),
      makeMission({ id: 'hiway-3', source: 'hiway' }),
      makeMission({ id: 'hiway-4', source: 'hiway' }),
      makeMission({ id: 'free-work-1', source: 'free-work' }),
    ]);

    page.setSelectedSource('hiway' satisfies MissionSource);

    expect(page.visibleCount).toBe(4);
    expect(page.sourceMissionCounts.get('hiway')).toBe(4);
  });

  it('builds score distribution and filters by score bucket', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({ id: 'strong-1', score: 92 }),
      makeMission({ id: 'strong-2', score: 80 }),
      makeMission({ id: 'good-1', score: 72 }),
      makeMission({ id: 'weak-1', score: 41 }),
    ]);

    expect(page.scoreDistribution.map((bucket) => [bucket.bucket, bucket.count])).toEqual([
      ['strong', 2],
      ['good', 1],
      ['weak', 1],
    ]);
    expect(page.dashboardSummary.highScoreCount).toBe(2);

    page.setSelectedScoreBucket('strong');

    expect(page.visibleCount).toBe(2);
    expect(page.displayMissions.map((mission) => mission.id)).toEqual(['strong-1', 'strong-2']);
  });

  it('keeps the focus banner active when search filters out the focused mission', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({ id: 'focused-1', title: 'Focused Svelte mission', score: 92 }),
      makeMission({ id: 'search-hit', title: 'Rust backend mission', stack: ['Rust'], score: 75 }),
    ]);

    page.applyFocusIntent({
      focusMissionIds: ['focused-1'],
      source: 'notification',
      triggeredAt: 1_700_000_000_000,
    });
    feed.search('rust');

    expect(page.displayMissions.map((mission) => mission.id)).toEqual(['focused-1']);
    expect(page.focusMissions.map((mission) => mission.id)).toEqual(['focused-1']);
    expect(page.segmentMissions.map((mission) => mission.id)).toEqual(['focused-1']);
    expect(page.resolveSurface('scroll-feed')).toEqual({ kind: 'list' });
  });

  it('shows followed and dismissed notification targets and restores the original filters', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController(), () => ({
      state: 'loaded',
      getTrackingForMission: (id) =>
        id === 'followed' ? { currentStatus: 'selected', nextActionAt: null } : undefined,
    }));
    feed.setMissions([
      makeMission({ id: 'followed', score: 35 }),
      makeMission({ id: 'dismissed', score: 55 }),
      makeMission({ id: 'other', title: 'Rust', scrapedAt: new Date() }),
    ]);
    page.handleHide('dismissed');
    feed.search('Rust');
    page.showAlertOnly = true;
    page.lastVisitAt = new Date(Date.now() - 3_600_000);
    page.waveActive = true;
    page.applyFocusIntent({
      focusMissionIds: ['followed', 'dismissed'],
      source: 'notification',
      triggeredAt: Date.now(),
    });
    expect(page.segment).toBe('toReview');
    expect(page.segmentMissions.map(({ id }) => id)).toEqual(['dismissed', 'followed']);
    expect(page.resolveSurface('scroll-feed')).toEqual({ kind: 'list' });

    page.dismissFocus();
    expect(page.segment).toBe('toReview');
    expect(page.showHidden).toBe(false);
    expect(page.searchQuery).toBe('Rust');
    expect(page.showAlertOnly).toBe(true);
    expect(page.waveActive).toBe(true);
    expect(page.segmentMissions.map(({ id }) => id)).toEqual(['other']);
    page.dispose();
  });

  it('filters the feed to unseen missions from the dashboard toggle', () => {
    vi.useFakeTimers();
    try {
      const feed = createFeedStore();
      const page = createFeedPageState(feed, makeController());
      feed.setMissions([
        makeMission({ id: 'seen-1', score: 88 }),
        makeMission({ id: 'new-1', score: 72 }),
        makeMission({ id: 'new-2', score: 40 }),
      ]);

      page.handleMissionSeen('seen-1');
      vi.advanceTimersByTime(120);

      expect(page.dashboardSummary.newCount).toBe(2);

      page.toggleNewOnly();

      expect(page.visibleCount).toBe(2);
      expect(page.displayMissions.map((mission) => mission.id)).toEqual(['new-1', 'new-2']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('records dwell on a notification target outside the frozen new queue', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    const first = makeMission({ id: 'first' });
    feed.setMissions([first]);
    page.toggleNewOnly();
    feed.setMissions([first, makeMission({ id: 'later' })]);
    page.applyFocusIntent({
      focusMissionIds: ['later'],
      source: 'digest',
      triggeredAt: Date.now(),
    });
    expect(page.stableQueueActive).toBe(true);
    expect(page.displayMissions.map((m) => m.id)).toEqual(['later']);
    page.handleMissionReadSignal('later', { type: 'started', at: 0, ratio: 0.5 });
    page.handleMissionReadSignal('later', { type: 'elapsed', at: 1500, ratio: 0.5 });
    page.dismissFocus();
    expect(page.displayMissions.map((m) => m.id)).toEqual(['first']);
    page.dispose();
    expect(feedDataMock.saveSeenIds).toHaveBeenCalledExactlyOnceWith(['later']);
  });

  it('keeps a read mission in the active stable new queue until the queue is reopened', async () => {
    vi.useFakeTimers();
    try {
      const feed = createFeedStore();
      const page = createFeedPageState(feed, makeController());
      feed.setMissions([
        makeMission({ id: 'new-1', score: 88 }),
        makeMission({ id: 'new-2', score: 72 }),
      ]);

      page.toggleNewOnly();
      expect(page.stableQueueActive).toBe(true);
      expect(page.displayMissions.map((mission) => mission.id)).toEqual(['new-1', 'new-2']);

      page.handleMissionReadSignal('new-1', { type: 'started', at: 0 });
      page.handleMissionReadSignal('new-1', { type: 'elapsed', at: 1500 });
      vi.advanceTimersByTime(120);
      await Promise.resolve();
      await Promise.resolve();

      expect(page.seenIds).toContain('new-1');
      expect(page.displayMissions.map((mission) => mission.id)).toEqual(['new-1', 'new-2']);

      page.toggleNewOnly();
      page.toggleNewOnly();

      expect(page.displayMissions.map((mission) => mission.id)).toEqual(['new-2']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens frozen arrival previews without changing normal feed membership', async () => {
    const feed = createFeedStore();
    const pending = [
      makeMission({ id: 'pending-1', score: 91 }),
      makeMission({ id: 'pending-2', score: 86 }),
      makeMission({ id: 'pending-3', score: 82 }),
      makeMission({ id: 'pending-4', score: 78 }),
    ];
    const page = createFeedPageState(feed, makeController(new Set(['hiway']), pending));
    feed.setMissions([makeMission({ id: 'current-1' })]);
    await page.bootstrapArrivalActor();
    page.receiveAlarmMissions(pending);

    expect(page.arrivalStackState.value).toBe('collapsed');
    page.openArrivalStack();

    expect(page.arrivalStackState.value).toBe('open');
    expect(page.arrivalPreviewMissions.map((mission) => mission.id)).toEqual([
      'pending-1',
      'pending-2',
      'pending-3',
    ]);
    expect(page.displayMissions.map((mission) => mission.id)).toEqual(['current-1']);
  });

  it('hides pending arrivals until the Feed projection is loaded-compatible', async () => {
    const feed = createFeedStore();
    const pending = [makeMission({ id: 'pending-1', score: 91 })];
    const page = createFeedPageState(feed, makeController(new Set(['hiway']), pending));
    feed.setMissions([makeMission({ id: 'current-1' })]);
    await page.bootstrapArrivalActor();
    page.receiveAlarmMissions(pending);

    expect(page.feedPresentation).toEqual({
      value: 'loaded',
      primaryAction: 'start',
      actionEnabled: true,
      arrivalCompatible: true,
    });
    expect(page.arrivalStackVisible).toBe(true);

    feed.setError('Scan interrompu');

    expect(page.feedPresentation).toEqual({
      value: 'error',
      primaryAction: 'retry',
      actionEnabled: true,
      arrivalCompatible: false,
    });
    expect(page.arrivalStackVisible).toBe(false);
  });

  it('applies one exact base-plus-arrivals replacement after Core validation', async () => {
    const feed = createFeedStore();
    const pending = [makeMission({ id: 'pending-1', score: 91 })];
    const controller = makeController(new Set(['hiway']), pending);
    feed.setMissions([makeMission({ id: 'current-1' })]);
    const page = createFeedPageState(feed, controller);
    await page.bootstrapArrivalActor();
    page.receiveAlarmMissions(pending);

    await page.refreshArrivals();

    expect(controller.loadArrivalProjection).toHaveBeenCalledTimes(1);
    expect(controller.loadArrivalProjection).toHaveBeenCalledWith(['current-1', 'pending-1']);
    expect(feed.missions.map((mission) => mission.id)).toEqual(['current-1', 'pending-1']);
    expect(page.arrivalStackState.value).toBe('empty');
  });

  it('rejects an incomplete canonical candidate without changing the Feed', async () => {
    const feed = createFeedStore();
    const pending = [makeMission({ id: 'pending-1', score: 91 })];
    const controller = makeController(new Set(['hiway']), pending);
    feed.setMissions([makeMission({ id: 'current-1' })]);
    vi.mocked(controller.loadArrivalProjection).mockResolvedValue({
      missions: [makeMission({ id: 'current-1' })],
      orderedUnseenIds: [],
    });
    const page = createFeedPageState(feed, controller);
    await page.bootstrapArrivalActor();
    page.receiveAlarmMissions(pending);

    await page.refreshArrivals();

    expect(feed.missions.map((mission) => mission.id)).toEqual(['current-1']);
    expect(page.arrivalStackState.value).toBe('refresh-error');
  });

  it('does not silently consume arrivals when preparation fails before the indivisible commit', async () => {
    const feed = createFeedStore();
    const pending = [makeMission({ id: 'pending-1', score: 91 })];
    const controller = makeController(new Set(['hiway']), pending);
    feed.setMissions([makeMission({ id: 'current-1' })]);
    vi.mocked(controller.loadArrivalProjection).mockRejectedValue(
      new Error('canonical catalogue unavailable')
    );
    const page = createFeedPageState(feed, controller);
    await page.bootstrapArrivalActor();
    page.receiveAlarmMissions(pending);

    await page.refreshArrivals();

    expect(feed.missions.map((mission) => mission.id)).toEqual(['current-1']);
    expect(page.arrivalStackState.value).toBe('refresh-error');
    expect(page.arrivalStackCount).toBe(1);
  });

  it('applies decision presets for business-oriented feed filtering', () => {
    vi.useFakeTimers();
    try {
      const feed = createFeedStore();
      const page = createFeedPageState(feed, makeController());
      feed.setMissions([
        makeMission({ id: 'priority-remote', score: 92, remote: 'full' }),
        makeMission({ id: 'priority-onsite', score: 88, remote: 'onsite' }),
        makeMission({ id: 'remote-good', score: 72, remote: 'hybrid' }),
        makeMission({ id: 'weak-onsite', score: 41, remote: 'onsite' }),
      ]);

      expect(page.decisionPresets.map((preset) => [preset.id, preset.count])).toEqual([
        ['priority', 2],
        ['remote-compatible', 2],
        ['tjm-negotiation', 0],
        ['new', 4],
      ]);

      page.applyDecisionPreset('priority');

      expect(page.decisionPreset).toBe('priority');
      expect(page.visibleCount).toBe(2);
      expect(page.displayMissions.map((mission) => mission.id)).toEqual([
        'priority-remote',
        'priority-onsite',
      ]);

      page.applyDecisionPreset('remote-compatible');

      expect(page.decisionPreset).toBe('remote-compatible');
      expect(page.visibleCount).toBe(2);
      expect(page.displayMissions.map((mission) => mission.id)).toEqual([
        'priority-remote',
        'remote-good',
      ]);

      page.handleMissionSeen('priority-remote');
      vi.advanceTimersByTime(120);
      page.applyDecisionPreset('new');

      expect(page.decisionPreset).toBe('new');
      expect(page.visibleCount).toBe(3);
      expect(page.displayMissions.map((mission) => mission.id)).toEqual([
        'priority-onsite',
        'remote-good',
        'weak-onsite',
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('saves, applies and deletes feed views', async () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({ id: 'remote-strong', remote: 'full', score: 91 }),
      makeMission({ id: 'hybrid-good', remote: 'hybrid', score: 72 }),
    ]);

    page.setSelectedRemote('full');
    page.setSelectedScoreBucket('strong');
    page.sortBy = 'date';
    await page.saveCurrentView('Remote prioritaire');

    expect(feedDataMock.setFeedSavedViews).toHaveBeenCalledWith([
      expect.objectContaining({
        name: 'Remote prioritaire',
        filters: expect.objectContaining({
          selectedRemote: 'full',
          selectedScoreBucket: 'strong',
          decisionPreset: null,
          sortBy: 'date',
        }),
      }),
    ]);
    expect(page.savedViews).toHaveLength(1);

    const savedId = page.savedViews[0].id;
    page.clearAllFilters();
    page.sortBy = 'score';
    expect(page.visibleCount).toBe(2);

    page.applySavedView(savedId);

    expect(page.selectedRemote).toBe('full');
    expect(page.selectedScoreBucket).toBe('strong');
    expect(page.sortBy).toBe('date');
    expect(page.visibleCount).toBe(1);
    expect(page.activeSavedViewId).toBe(savedId);

    await page.deleteSavedView(savedId);

    expect(page.savedViews).toEqual([]);
    expect(page.activeSavedViewId).toBeNull();

    expect(toastMock.showToastAction).toHaveBeenCalledWith(
      'Vue « Remote prioritaire » supprimée',
      'info',
      expect.objectContaining({ label: 'Annuler' }),
      5000
    );
    const undoAction = toastMock.showToastAction.mock.calls.at(-1)?.[2].onClick;
    expect(undoAction).toBeDefined();

    // Soft-delete contract: storage is not written while the window is open.
    const callsBeforeUndo = feedDataMock.setFeedSavedViews.mock.calls.length;
    undoAction?.();

    expect(page.savedViews).toHaveLength(1);
    expect(page.savedViews[0].id).toBe(savedId);
    expect(page.activeSavedViewId).toBe(savedId);
    // Undo reverts in-memory only; no new persistence call.
    expect(feedDataMock.setFeedSavedViews.mock.calls.length).toBe(callsBeforeUndo);
  });

  it('commits a deleted feed view to storage only when the undo window times out', async () => {
    vi.useFakeTimers();
    try {
      const feed = createFeedStore();
      const page = createFeedPageState(feed, makeController());
      feed.setMissions([makeMission({ id: 'm1', score: 80 })]);

      await page.saveCurrentView('Ma vue');
      const savedId = page.savedViews[0].id;

      const callsBeforeDelete = feedDataMock.setFeedSavedViews.mock.calls.length;
      page.deleteSavedView(savedId);

      // While the undo window is open, storage is NOT written.
      expect(feedDataMock.setFeedSavedViews.mock.calls.length).toBe(callsBeforeDelete);

      // Commit fires when the window times out (DEFAULT_UNDO_WINDOW_MS = 5000).
      await vi.advanceTimersByTimeAsync(5000);

      expect(feedDataMock.setFeedSavedViews).toHaveBeenLastCalledWith([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('summarizes score explanations for the current dashboard scope', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({
        id: 'strong-stack',
        scoreBreakdown: makeScoreBreakdown({
          criteria: {
            stack: 95,
            location: 80,
            tjm: 45,
            remote: 90,
            seniorityBonus: 0,
            startDateBonus: 0,
          },
          semantic: 88,
        }),
      }),
      makeMission({
        id: 'weak-remote',
        remote: 'onsite',
        scoreBreakdown: makeScoreBreakdown({
          criteria: {
            stack: 40,
            location: 80,
            tjm: 80,
            remote: 20,
            seniorityBonus: 0,
            startDateBonus: 0,
          },
          semantic: null,
        }),
      }),
    ]);

    expect(page.insightSummary).toEqual({
      strongStackCount: 1,
      weakTjmCount: 0,
      remoteMatchCount: 1,
      semanticAnalyzedCount: 1,
    });
  });

  it('ignores missing, cancelled, premature and below-threshold dwells in the default feed', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions(
      ['missing', 'cancelled', 'early', 'obscured'].map((id) => makeMission({ id }))
    );

    page.handleMissionReadSignal('cancelled', { type: 'started', at: 0 });
    page.handleMissionReadSignal('early', { type: 'started', at: 0 });
    page.handleMissionReadSignal('obscured', { type: 'started', at: 0, ratio: 0.8 });
    page.handleMissionReadSignal('cancelled', { type: 'cancelled', at: 900 });
    page.handleMissionReadSignal('early', { type: 'elapsed', at: 1499 });
    page.handleMissionReadSignal('missing', { type: 'elapsed', at: 1500 });
    page.handleMissionReadSignal('cancelled', { type: 'elapsed', at: 1500 });
    page.handleMissionReadSignal('obscured', { type: 'elapsed', at: 1500, ratio: 0.49 });

    page.dispose(); // Flush any pending seen writes.
    expect(page.seenIds).toEqual([]);
    expect(feedDataMock.saveSeenIds).not.toHaveBeenCalled();
  });

  it('persists default feed dwell only on completion and deduplicates explicit opens', () => {
    vi.useFakeTimers();
    try {
      const feed = createFeedStore();
      const page = createFeedPageState(feed, makeController());
      feed.setMissions([makeMission({ id: 'one' }), makeMission({ id: 'two' })]);
      expect(page.stableQueueActive).toBe(false);
      page.handleMissionReadSignal('one', { type: 'started', at: 0 });
      page.handleMissionReadSignal('one', { type: 'cancelled', at: 900 });
      vi.advanceTimersByTime(1600);
      expect(page.seenIds).toEqual([]);
      page.handleMissionReadSignal('two', { type: 'started', at: 1700 });
      page.handleMissionReadSignal('two', { type: 'elapsed', at: 3200 });
      vi.advanceTimersByTime(120);
      expect(page.seenIds).toEqual(['two']);
      page.handleMissionSeen('two');
      vi.advanceTimersByTime(120);
      expect(feedDataMock.saveSeenIds).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('batches visible mission seen writes into a single save', () => {
    vi.useFakeTimers();
    try {
      const feed = createFeedStore();
      const page = createFeedPageState(feed, makeController());
      const missions = Array.from({ length: 20 }, (_, index) =>
        makeMission({
          id: `mission-${index}`,
          url: `https://example.com/mission-${index}`,
        })
      );
      feed.setMissions(missions);

      for (const mission of missions) {
        page.handleMissionSeen(mission.id);
      }

      expect(feedDataMock.saveSeenIds).not.toHaveBeenCalled();

      vi.advanceTimersByTime(119);
      expect(feedDataMock.saveSeenIds).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);

      expect(page.seenIds).toHaveLength(20);
      expect(feedDataMock.saveSeenIds).toHaveBeenCalledTimes(1);
      expect(feedDataMock.saveSeenIds).toHaveBeenCalledWith(missions.map((mission) => mission.id));
    } finally {
      vi.useRealTimers();
    }
  });

  it('flags only missions below the profile TJM floor as needing negotiation', () => {
    expect(needsTjmNegotiation(makeMission({ tjm: 590 }), 600)).toBe(true);
    expect(needsTjmNegotiation(makeMission({ tjm: 600 }), 600)).toBe(false);
    expect(needsTjmNegotiation(makeMission({ tjm: 900 }), 600)).toBe(false);
    expect(needsTjmNegotiation(makeMission({ tjm: null }), 600)).toBe(false);
    expect(needsTjmNegotiation(makeMission({ tjm: 590 }), null)).toBe(false);
  });

  it('previews a filter draft count without mutating its inputs', () => {
    const missions = [
      makeMission({ id: 'priority-remote', score: 92, source: 'free-work', remote: 'full' }),
      makeMission({ id: 'priority-onsite', score: 88, source: 'free-work', remote: 'onsite' }),
      makeMission({ id: 'weak-remote', score: 55, source: 'hiway', remote: 'full' }),
    ];
    const draft: FeedFilterDraft = {
      decisionPreset: 'priority',
      selectedScoreBucket: null,
      selectedTjmMin: null,
      selectedSource: 'free-work',
      selectedRemote: 'full',
      selectedSeniority: null,
      selectedStacks: [],
    };

    expect(countMissionsForFilterDraft(missions, draft, [], 600)).toBe(1);
    expect(missions).toHaveLength(3);
    expect(draft.selectedStacks).toEqual([]);
  });

  it('keeps hidden missions in the session-triage scope so they count as qualified', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({ id: 'm1', score: 90 }),
      makeMission({ id: 'm2', score: 70 }),
      makeMission({ id: 'm3', score: 50 }),
    ]);

    page.handleHide('m2');

    // The hidden mission leaves the visible list…
    expect(page.displayMissions.map((m) => m.id)).not.toContain('m2');
    // …but stays in the triage scope, which counts it as processed instead of
    // silently shrinking the denominator.
    expect(page.triageMissions.map((m) => m.id).sort()).toEqual(['m1', 'm2', 'm3']);
  });

  it('keeps hidden missions out of the triage scope when they do not match the active filter', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({ id: 'react-1', score: 90, stack: ['React'] }),
      makeMission({ id: 'vue-hidden', score: 70, stack: ['Vue'] }),
      makeMission({ id: 'react-2', score: 60, stack: ['React'] }),
    ]);

    page.toggleStack('React');
    page.handleHide('vue-hidden');

    // The active stack filter drops vue-hidden from both the visible list and
    // the triage scope — an unfiltered re-admission would inflate the
    // denominator with a mission the user cannot see.
    expect(page.displayMissions.map((m) => m.id).sort()).toEqual(['react-1', 'react-2']);
    expect(page.triageMissions.map((m) => m.id).sort()).toEqual(['react-1', 'react-2']);
  });

  it('counts only explicit full or hybrid remote as remote-compatible insight', () => {
    expect(isRemoteCompatibleInsight(makeMission({ remote: 'full' }))).toBe(true);
    expect(isRemoteCompatibleInsight(makeMission({ remote: 'hybrid' }))).toBe(true);
    expect(isRemoteCompatibleInsight(makeMission({ remote: 'onsite' }))).toBe(false);
    expect(isRemoteCompatibleInsight(makeMission({ remote: null }))).toBe(false);
  });

  it('scopes dashboard new/high-score counts to the visible set when a preset is active', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    // 5 unseen missions: 2 high-score (>=80), 3 weak (<60).
    feed.setMissions([
      makeMission({ id: 'new-strong-1', score: 92 }),
      makeMission({ id: 'new-strong-2', score: 85 }),
      makeMission({ id: 'new-weak-1', score: 41 }),
      makeMission({ id: 'new-weak-2', score: 30 }),
      makeMission({ id: 'new-weak-3', score: 10 }),
    ]);

    // No filter active: counts match the full scope.
    expect(page.dashboardSummary.newCount).toBe(5);
    expect(page.dashboardSummary.highScoreCount).toBe(2);
    expect(page.dashboardSummary.visibleCount).toBe(5);

    // Activate the "Prioritaires" preset → only the 2 high-score missions remain visible.
    page.applyDecisionPreset('priority');
    expect(page.dashboardSummary.visibleCount).toBe(2);

    // FEED-01: the action queue must never advertise more than is visible.
    expect(page.dashboardSummary.newCount).toBeLessThanOrEqual(page.dashboardSummary.visibleCount);
    expect(page.dashboardSummary.highScoreCount).toBeLessThanOrEqual(
      page.dashboardSummary.visibleCount
    );
    // Visible set is exactly the 2 high-score, still-unseen missions.
    expect(page.dashboardSummary.newCount).toBe(2);
    expect(page.dashboardSummary.highScoreCount).toBe(2);
  });
  it('minimum B and C keep the A missions while the distribution remains exact', () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([
      makeMission({ id: 'a', score: 80 }),
      makeMission({ id: 'b', score: 60 }),
      makeMission({ id: 'c', score: 40 }),
      makeMission({ id: 'below', score: 39 }),
    ]);
    page.setSelectedScoreBucket('good');
    expect(page.displayMissions.map((row) => row.id)).toEqual(['a', 'b']);
    page.setSelectedScoreBucket('weak');
    expect(page.displayMissions.map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(page.scoreDistribution.map((bucket) => bucket.count)).toEqual([1, 1, 2]);
  });
  it('rejects empty names, quota overflow and persistence failure without losing saved views', async () => {
    const page = createFeedPageState(createFeedStore(), makeController());
    await expect(page.saveCurrentView('  ')).rejects.toThrow('nom');
    feedDataMock.setFeedSavedViews.mockRejectedValueOnce(new Error('quota'));
    await expect(page.saveCurrentView('Ma recherche')).rejects.toThrow('quota');
    expect(page.savedViews).toHaveLength(0);
    for (let index = 0; index < 12; index++) {
      await page.saveCurrentView(`Recherche ${index}`);
    }
    await expect(page.saveCurrentView('Treizième')).rejects.toThrow('12');
    expect(page.savedViews).toHaveLength(12);
  });
  it('saves minimum semantics and TJM, and applies legacy exact groups explicitly', async () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([makeMission({ id: 'a', score: 90 }), makeMission({ id: 'b', score: 65 })]);
    page.openFilterSheet();
    page.editFilterSheet({ type: 'SET_SCORE_BUCKET', bucket: 'good' });
    page.editFilterSheet({ type: 'SET_TJM_MIN', tjmMin: 650 });
    await page.saveCurrentView('Minimum B');
    const view = page.savedViews[0];
    expect(view.filters).toMatchObject({ scoreFilterMode: 'minimum', selectedTjmMin: 650 });
    page.clearAllFilters();
    page.applySavedView(view.id);
    expect(page.visibleCount).toBe(2);
    const legacy = { ...view, filters: { ...view.filters, scoreFilterMode: undefined } };
    page.savedViews[0] = legacy;
    page.applySavedView(legacy.id);
    expect(page.displayMissions.map((row) => row.id)).toEqual(['b']);
    page.openFilterSheet();
    page.editFilterSheet({ type: 'SET_REMOTE', remote: 'hybrid' });
    expect(page.visibleCount).toBe(1);
    page.editFilterSheet({ type: 'SET_SCORE_BUCKET', bucket: 'good' });
    expect(page.visibleCount).toBe(2);
  });
  it('serializes concurrent feedback writes and preserves the canonical score', async () => {
    const feed = createFeedStore();
    const page = createFeedPageState(feed, makeController());
    feed.setMissions([makeMission({ id: 'a', score: 90 }), makeMission({ id: 'b', score: 60 })]);
    await Promise.all([page.setFeedback('a', 'off-target'), page.setFeedback('b', 'relevant')]);
    page.sortBy = 'personalized';
    expect(page.displayMissions.map((row) => row.id)).toEqual(['b', 'a']);
    expect(feed.missions.map((row) => row.score)).toEqual([90, 60]);
    await page.setFeedback('a', null);
    expect(page.feedback).toEqual({ b: 'relevant' });
    feedDataMock.saveMissionFeedback.mockRejectedValueOnce(new Error('quota'));
    await page.setFeedback('b', 'off-target');
    expect(page.feedback.b).toBe('relevant');
  });
  it('restores only the failed deleted search and keeps sibling searches', async () => {
    vi.useFakeTimers();
    try {
      const page = createFeedPageState(createFeedStore(), makeController());
      await page.saveCurrentView('Première');
      await page.saveCurrentView('Deuxième');
      const id = page.savedViews[1].id;
      page.deleteSavedView(id);
      feedDataMock.setFeedSavedViews.mockRejectedValueOnce(new Error('quota'));
      await vi.advanceTimersByTimeAsync(5000);
      expect(page.savedViews.map((view) => view.name).sort()).toEqual(['Deuxième', 'Première']);
      expect(toastMock.showToast).toHaveBeenCalledWith(
        'Suppression impossible : recherche restaurée.',
        'error'
      );
    } finally {
      vi.useRealTimers();
    }
  });
  it('keeps an undoable search persisted when creating another search, then undo survives reload', async () => {
    vi.useFakeTimers();
    try {
      const disk = persistedViewFixture([makeSavedView('A')]);
      const page = createFeedPageState(createFeedStore(), makeController());
      await page.loadSavedViews();
      page.deleteSavedView('A');
      const undo = toastMock.showToastAction.mock.calls.at(-1)?.[2].onClick;
      await page.saveCurrentView('B');
      expect(disk.persisted.map((view) => view.name)).toEqual(['B', 'A']);
      expect(page.savedViews.map((view) => view.name)).toEqual(['B']);
      undo();
      expect(page.savedViews.map((view) => view.name)).toEqual(['B', 'A']);
      await vi.advanceTimersByTimeAsync(5000);
      const reloaded = createFeedPageState(createFeedStore(), makeController());
      await reloaded.loadSavedViews();
      expect(reloaded.savedViews.map((view) => view.name)).toEqual(['B', 'A']);
    } finally {
      vi.useRealTimers();
    }
  });
  it('closing during an undo window after creation preserves the temporarily removed search', async () => {
    vi.useFakeTimers();
    try {
      const disk = persistedViewFixture([makeSavedView('A')]);
      const page = createFeedPageState(createFeedStore(), makeController());
      await page.loadSavedViews();
      page.deleteSavedView('A');
      await page.saveCurrentView('B');
      page.dispose();
      await vi.advanceTimersByTimeAsync(5000);
      expect(disk.persisted.map((view) => view.name)).toEqual(['B', 'A']);
    } finally {
      vi.useRealTimers();
    }
  });
  it('a deletion during delayed creation stays hidden and commits after that creation', async () => {
    vi.useFakeTimers();
    try {
      const disk = persistedViewFixture([makeSavedView('A')]);
      const page = createFeedPageState(createFeedStore(), makeController());
      await page.loadSavedViews();
      const write = deferred<void>();
      const started = deferred<void>();
      const persist = feedDataMock.setFeedSavedViews.getMockImplementation()!;
      feedDataMock.setFeedSavedViews.mockImplementationOnce(async (views: SavedFeedView[]) => {
        started.resolve();
        await write.promise;
        await persist(views);
      });
      const creation = page.saveCurrentView('B');
      await started.promise;
      expect(feedDataMock.setFeedSavedViews).toHaveBeenCalledTimes(1);
      page.deleteSavedView('A');
      await vi.advanceTimersByTimeAsync(5000);
      expect(feedDataMock.setFeedSavedViews).toHaveBeenCalledTimes(1);
      write.resolve();
      await creation;
      await vi.advanceTimersByTimeAsync(0);
      expect(page.savedViews.map((view) => view.name)).toEqual(['B']);
      expect(disk.persisted.map((view) => view.name)).toEqual(['B']);
    } finally {
      vi.useRealTimers();
    }
  });
  it('commits one expired deletion while preserving another search still undoable during creation', async () => {
    vi.useFakeTimers();
    try {
      const disk = persistedViewFixture([makeSavedView('A'), makeSavedView('C')]);
      const page = createFeedPageState(createFeedStore(), makeController());
      await page.loadSavedViews();
      page.deleteSavedView('A');
      await vi.advanceTimersByTimeAsync(1000);
      page.deleteSavedView('C');
      const undoC = toastMock.showToastAction.mock.calls.at(-1)?.[2].onClick;
      await page.saveCurrentView('B');
      await vi.advanceTimersByTimeAsync(4000);
      expect(disk.persisted.map((view) => view.name)).toEqual(['B', 'C']);
      undoC();
      expect(page.savedViews.map((view) => view.name)).toEqual(['B', 'C']);
      await vi.advanceTimersByTimeAsync(1000);
      expect(disk.persisted.map((view) => view.name)).toEqual(['B', 'C']);
    } finally {
      vi.useRealTimers();
    }
  });
  it('a failed search load never writes an empty replacement, and retry preserves existing searches', async () => {
    feedDataMock.getFeedSavedViews.mockRejectedValue(new Error('read failed'));
    const page = createFeedPageState(createFeedStore(), makeController());
    await expect(page.loadSavedViews()).rejects.toThrow('read failed');
    await expect(page.saveCurrentView('B')).rejects.toThrow('read failed');
    expect(feedDataMock.setFeedSavedViews).not.toHaveBeenCalled();
    const disk = persistedViewFixture([makeSavedView('A')]);
    await page.saveCurrentView('B');
    expect(disk.persisted.map((view) => view.name)).toEqual(['B', 'A']);
  });
  it('delayed search loading completes before creation and cannot overwrite the new projection', async () => {
    const read = deferred<SavedFeedView[]>();
    feedDataMock.getFeedSavedViews.mockReturnValueOnce(read.promise);
    const page = createFeedPageState(createFeedStore(), makeController());
    const loading = page.loadSavedViews();
    const creation = page.saveCurrentView('B');
    await Promise.resolve();
    expect(feedDataMock.setFeedSavedViews).not.toHaveBeenCalled();
    read.resolve([makeSavedView('A')]);
    await Promise.all([loading, creation]);
    expect(
      feedDataMock.setFeedSavedViews.mock.calls[0][0].map((view: SavedFeedView) => view.name)
    ).toEqual(['B', 'A']);
    expect(page.savedViews.map((view) => view.name)).toEqual(['B', 'A']);
  });
  it('failed feedback loading never writes a replacement, and retry retains other missions', async () => {
    feedDataMock.getMissionFeedback.mockRejectedValue(new Error('read failed'));
    const page = createFeedPageState(createFeedStore(), makeController());
    await expect(page.loadFeedback()).rejects.toThrow('read failed');
    await page.setFeedback('new', 'relevant');
    expect(feedDataMock.saveMissionFeedback).not.toHaveBeenCalled();
    feedDataMock.getMissionFeedback.mockResolvedValue({ existing: 'off-target' });
    await page.setFeedback('new', 'relevant');
    expect(feedDataMock.saveMissionFeedback).toHaveBeenLastCalledWith({
      existing: 'off-target',
      new: 'relevant',
    });
  });
  it('delayed feedback loading completes before mutation and cannot overwrite that decision', async () => {
    const read = deferred<Record<string, 'relevant' | 'off-target'>>();
    feedDataMock.getMissionFeedback.mockReturnValueOnce(read.promise);
    const page = createFeedPageState(createFeedStore(), makeController());
    const loading = page.loadFeedback();
    const mutation = page.setFeedback('new', 'relevant');
    await Promise.resolve();
    expect(feedDataMock.saveMissionFeedback).not.toHaveBeenCalled();
    read.resolve({ existing: 'off-target' });
    await Promise.all([loading, mutation]);
    expect(page.feedback).toEqual({ existing: 'off-target', new: 'relevant' });
    expect(feedDataMock.saveMissionFeedback).toHaveBeenLastCalledWith({
      existing: 'off-target',
      new: 'relevant',
    });
  });
});
