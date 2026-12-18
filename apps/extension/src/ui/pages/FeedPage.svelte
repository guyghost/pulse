<script module lang="ts">
  // Re-export types from core for backward compatibility
  export type {
    FeedStory,
    FeedStoryActionId,
    FeedStoryInput,
    FeedStorySeverity,
  } from '$lib/core/feed/build-feed-story';
</script>

<script lang="ts">
  import { createFeedStore } from '$lib/state/feed.svelte';
  import {
    createFeedController,
    type SourceStatus,
  } from '$lib/shell/facades/feed-controller.svelte';
  import { createFeedSelection } from '$lib/state/feed-selection.svelte';
  import { createFeedPageState } from '$lib/state/feed-page.svelte';
  import { createReviewQueueState } from '$lib/state/review-queue.svelte';
  import {
    STATUS_LABELS,
    type ApplicationStatus,
    type MissionTracking,
  } from '$lib/core/types/tracking';
  import { executeApplicationIntent } from '$lib/shell/facades/application-intent';
  import { pullToRefresh } from '../actions/pull-to-refresh';
  import { onDestroy, tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import ScanProgress from '../organisms/ScanProgress.svelte';
  import ScanSummaryCard from '../organisms/ScanSummary.svelte';
  import ScanRunsPanel from '../organisms/ScanRunsPanel.svelte';
  import { createScanRunsStore } from '$lib/state/scan-runs.svelte';
  import {
    buildScanSummary,
    type ScanSummary as ScanSummaryData,
  } from '$lib/core/scan/scan-summary';
  import { buildFeedStory } from '$lib/core/feed/build-feed-story';
  import MissionInvestigationDrawer from '../organisms/MissionInvestigationDrawer.svelte';
  import { EMPTY_STATE_CONTENT, resolveSourceBanner } from '$lib/core/panel';
  import FeedSegments from '../molecules/FeedSegments.svelte';
  import FeedSkeleton from '../molecules/FeedSkeleton.svelte';
  import FeedToolbar from '../molecules/FeedToolbar.svelte';
  import LastScanInfo from '../molecules/LastScanInfo.svelte';
  import { Icon } from '@pulse/ui';
  import type { Mission, MissionSource } from '$lib/core/types/mission';
  import type { FeedTourStep } from '../molecules/FeedTourOverlay.svelte';
  import OperationalStoryCard from '../molecules/OperationalStoryCard.svelte';
  import FeedFilterSheet from '../organisms/FeedFilterSheet.svelte';
  import {
    getProfileBannerDismissed,
    setProfileBannerDismissed,
    setFeedTourSeen,
  } from '$lib/shell/facades/app-flags.facade';
  import {
    getKbdCheatsheetTipSeen,
    setKbdCheatsheetTipSeen,
  } from '$lib/shell/facades/app-flags.facade';
  import { getConnectorsMeta, openExternalUrl } from '$lib/shell/facades/feed-data.facade';
  import { deriveHealthStatus } from '$lib/core/health/derive-health-status';
  import { getLastTransitionTime } from '$lib/core/tracking';
  import { getAlertPreferences } from '$lib/shell/facades/alert-preferences.facade';
  import { showToast, showToastAction } from '$lib/shell/notifications/toast-service';
  import { subscribeMessages } from '$lib/shell/messaging/bridge';
  import { getScanSignalStats } from '$lib/shell/storage/scan-signal-stats';
  import type { DedupStats } from '$lib/core/connectors/source-health-signals';
  import CatchUpBriefingBanner from '../molecules/CatchUpBriefingBanner.svelte';
  import { getLastVisitAt, touchLastVisitAt } from '$lib/shell/storage/catch-up-visit';
  import { createPitchCopyController } from '$lib/state/pitch-copy.svelte';
  import { generateQuickPitch } from '$lib/core/pitch/quick-pitch';
  import SessionTriageGauge from '../atoms/SessionTriageGauge.svelte';
  import { computeSessionTriageProgress } from '$lib/core/feed/session-triage';

  const {
    onNavigateToOnboarding,
    onNavigateToProfile,
    active = true,
  }: {
    onNavigateToOnboarding?: () => void;
    onNavigateToProfile?: () => void;
    active?: boolean;
  } = $props();

  // ============================================================
  // Initialization
  // ============================================================
  type TrackingStore = ReturnType<typeof import('$lib/state/tracking.svelte').createTrackingStore>;
  let tracking = $state<TrackingStore | null>(null);
  const feed = createFeedStore();
  feed.load();
  const controller = createFeedController(feed);
  const page = createFeedPageState(feed, controller, () => tracking);
  const reviewQueue = createReviewQueueState();
  const scanRuns = createScanRunsStore({
    getLiveStatuses: () => controller.connectorStatuses,
    getPersistedStatuses: () => controller.persistedStatuses,
  });
  const connectorMetas = getConnectorsMeta();
  const sourceShortLabels: Record<MissionSource, string> = {
    'free-work': 'Free-Work',
    lehibou: 'LeHibou',
    hiway: 'Hiway',
    collective: 'Collective',
    'cherry-pick': 'Cherry',
    malt: 'Malt',
  };
  const filterSourceOptions = $derived.by(() =>
    connectorMetas.map((source) => ({
      value: source.id as MissionSource,
      label: source.name,
      shortLabel: sourceShortLabels[source.id as MissionSource],
      icon: source.icon,
      count: page.sourceMissionCounts.get(source.id) ?? 0,
    }))
  );
  onDestroy(() => page.dispose());
  onDestroy(() => {
    if (scanSummaryTimer) {
      clearTimeout(scanSummaryTimer);
    }
  });

  const trackingPendingMissionIds = new SvelteSet<string>();
  let trackingLoadPromise: Promise<TrackingStore> | null = null;
  let trackingBootstrapStarted = false;

  function loadTrackingStore(): Promise<TrackingStore> {
    if (tracking?.state === 'loaded') {
      return Promise.resolve(tracking);
    }

    if (trackingLoadPromise) {
      return trackingLoadPromise;
    }

    const pending = (async (): Promise<TrackingStore> => {
      let store = tracking;
      if (!store) {
        const { createTrackingStore } = await import('$lib/state/tracking.svelte');
        store = tracking ?? createTrackingStore();
        tracking = store;
      }
      await store.loadTrackings();
      return store;
    })();

    trackingLoadPromise = pending.finally(() => {
      trackingLoadPromise = null;
    });
    return trackingLoadPromise;
  }

  function bootstrapTrackingStore(): void {
    if (trackingBootstrapStarted) {
      return;
    }
    trackingBootstrapStarted = true;
    void loadTrackingStore().catch(async (cause: unknown) => {
      await showToast(trackingFailureMessage(cause), 'error');
    });
  }

  let VirtualMissionFeed: typeof import('../organisms/VirtualMissionFeed.svelte').default | null =
    $state(null);
  let SourceHealthPanel: typeof import('../organisms/SourceHealthPanel.svelte').default | null =
    $state(null);
  let FeedActionDashboard: typeof import('../organisms/FeedActionDashboard.svelte').default | null =
    $state(null);
  let TimeToReviewCard: typeof import('../organisms/TimeToReviewCard.svelte').default | null =
    $state(null);
  let ReviewQueuePanel: typeof import('../organisms/ReviewQueuePanel.svelte').default | null =
    $state(null);
  let ConnectorStatusList: typeof import('../molecules/ConnectorStatusList.svelte').default | null =
    $state(null);
  let KeyboardShortcutsHelp:
    typeof import('../molecules/KeyboardShortcutsHelp.svelte').default | null = $state(null);
  let MissionComparison: typeof import('../organisms/MissionComparison.svelte').default | null =
    $state(null);
  let MissionArrivalStack: typeof import('../organisms/MissionArrivalStack.svelte').default | null =
    $state(null);
  let ProfileRefinementBanner:
    typeof import('../molecules/ProfileRefinementBanner.svelte').default | null = $state(null);
  let ProfileChecklistPill:
    typeof import('../molecules/ProfileChecklistPill.svelte').default | null = $state(null);
  let checklistPillDismissed = $state(true);
  let ConnectorAlertBar: typeof import('../molecules/ConnectorAlertBar.svelte').default | null =
    $state(null);
  let FeedTourOverlay: typeof import('../molecules/FeedTourOverlay.svelte').default | null =
    $state(null);
  let SourceHealthSignalsCard:
    typeof import('../organisms/SourceHealthSignalsCard.svelte').default | null = $state(null);

  function loadFeedContent(): void {
    if (!VirtualMissionFeed) {
      import('../organisms/VirtualMissionFeed.svelte').then((module) => {
        VirtualMissionFeed = module.default;
      });
    }
  }

  function loadFeedChrome(): void {
    if (!SourceHealthPanel) {
      import('../organisms/SourceHealthPanel.svelte').then((module) => {
        SourceHealthPanel = module.default;
      });
    }
    if (!FeedActionDashboard) {
      import('../organisms/FeedActionDashboard.svelte').then((module) => {
        FeedActionDashboard = module.default;
      });
    }
    if (!TimeToReviewCard) {
      import('../organisms/TimeToReviewCard.svelte').then((module) => {
        TimeToReviewCard = module.default;
      });
    }
    if (!ReviewQueuePanel) {
      import('../organisms/ReviewQueuePanel.svelte').then((module) => {
        ReviewQueuePanel = module.default;
      });
    }
    if (!ConnectorStatusList) {
      import('../molecules/ConnectorStatusList.svelte').then((module) => {
        ConnectorStatusList = module.default;
      });
    }
    if (!SourceHealthSignalsCard) {
      import('../organisms/SourceHealthSignalsCard.svelte').then((module) => {
        SourceHealthSignalsCard = module.default;
      });
    }
  }

  function loadShortcutsHelp(): void {
    if (!KeyboardShortcutsHelp) {
      import('../molecules/KeyboardShortcutsHelp.svelte').then((module) => {
        KeyboardShortcutsHelp = module.default;
      });
    }
  }

  function loadComparison(): void {
    if (!MissionComparison) {
      import('../organisms/MissionComparison.svelte').then((module) => {
        MissionComparison = module.default;
      });
    }
  }

  function loadMissionArrivalStack(): void {
    if (!MissionArrivalStack) {
      import('../organisms/MissionArrivalStack.svelte').then((module) => {
        MissionArrivalStack = module.default;
      });
    }
  }

  function loadRefinementBanner(): void {
    if (!ProfileRefinementBanner) {
      import('../molecules/ProfileRefinementBanner.svelte').then((module) => {
        ProfileRefinementBanner = module.default;
      });
    }
  }

  // The checklist pill loads on its own condition (profile < 100%), decoupled
  // from the refinement banner. Previously it was bundled into
  // loadRefinementBanner(), so it never loaded when the banner was dismissed
  // or not yet needed — even though the pill's own render condition was true.
  function loadChecklistPill(): void {
    if (!ProfileChecklistPill) {
      import('../molecules/ProfileChecklistPill.svelte').then((module) => {
        ProfileChecklistPill = module.default;
      });
    }
  }

  function loadConnectorAlertBar(): void {
    if (!ConnectorAlertBar) {
      import('../molecules/ConnectorAlertBar.svelte').then((module) => {
        ConnectorAlertBar = module.default;
      });
    }
  }

  function loadFeedTourOverlay(): void {
    if (!FeedTourOverlay) {
      import('../molecules/FeedTourOverlay.svelte').then((module) => {
        FeedTourOverlay = module.default;
      });
    }
  }

  $effect(() => {
    requestAnimationFrame(() => {
      loadFeedContent();
      loadFeedChrome();
      bootstrapTrackingStore();
      void reviewQueue.load();
    });
  });

  // Health signals: dedup stats persisted by the service worker,
  // reloaded after each scan (dependency on the last scan timestamp).
  let scanSignalStats = $state<DedupStats | null>(null);
  $effect(() => {
    const _lastScanAt = controller.lastScanAt;
    void getScanSignalStats().then((stats) => {
      scanSignalStats = stats;
    });
  });

  // Review queue: re-derives flagged entries whenever missions or parser health change.
  $effect(() => {
    reviewQueue.sync(page.missions, controller.parserHealthRecords);
  });

  // Refinement banner: shown only on zero-config first scan (no profile yet)
  let showRefinementBanner = $state(false);
  let showTour = $state(false);
  let tourStepIndex = $state(0);
  let missionScrollTop = $state(0);
  let feedScrollContainer = $state<HTMLDivElement | null>(null);
  let missionFeedSection = $state<HTMLDivElement | null>(null);
  let visibilityState = $state<DocumentVisibilityState>();
  let showComparison = $state(false);
  let showAdvancedControls = $state(false);
  let investigationMission = $state<(typeof page.displayMissions)[number] | null>(null);
  let filterTrigger = $state<HTMLButtonElement | null>(null);
  // During its outro the sheet still owns focus, even after showFilters turns false.
  let filterSheet = $state<ReturnType<typeof FeedFilterSheet>>();
  let filterSheetWasOpen = false;
  let scrollStopTimeout: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    if (!active && page.showFilters) {
      page.dismissFilterSheet('page-hidden');
    }
  });

  $effect(() => {
    const isOpen = Boolean(filterSheet);
    if (!isOpen && filterSheetWasOpen && active && !pendingEmptyFocus) {
      void tick().then(() => filterTrigger?.focus());
    }
    filterSheetWasOpen = isOpen;
  });

  $effect(() => {
    if (page.showShortcutsHelp) {
      loadShortcutsHelp();
    }
  });

  $effect(() => {
    if (showComparison && page.comparisonMissions.length >= 2) {
      loadComparison();
    }
  });

  $effect(() => {
    if (page.arrivalStackVisible) {
      loadMissionArrivalStack();
    }
  });

  $effect(() => {
    const root = document.documentElement;
    if (!page.arrivalStackVisible) {
      root.style.removeProperty('--toast-bottom-offset');
      return;
    }

    root.style.setProperty('--toast-bottom-offset', '6.5rem');
    return () => root.style.removeProperty('--toast-bottom-offset');
  });

  $effect(() => {
    if (showRefinementBanner && page.profileLoaded && page.profileNeedsCompletion) {
      loadRefinementBanner();
    }
  });

  $effect(() => {
    if (page.profileLoaded && page.profileCompletion < 100) {
      loadChecklistPill();
    }
  });

  $effect(() => {
    if (sourceBanner) {
      loadConnectorAlertBar();
    }
  });

  $effect(() => {
    if (activeTourStep) {
      loadFeedTourOverlay();
    }
  });

  const tourSteps: FeedTourStep[] = [
    {
      id: 'score',
      title: 'La pertinence en premier',
      description:
        'Chaque mission affiche une note pour vous aider à repérer rapidement les opportunités les plus prometteuses.',
    },
    {
      id: 'filters',
      title: 'Affinez avec les filtres',
      description:
        'Utilisez la recherche, le tri et les filtres pour réduire le bruit en quelques clics.',
    },
    {
      id: 'expand',
      title: 'Ouvrez une carte pour plus de détails',
      description:
        'Touchez une mission pour développer la fiche, lire la description et accéder aux actions rapides.',
    },
    {
      id: 'seen',
      title: 'Repérez les nouveautés',
      description:
        'Les nouvelles missions sont distinguées visuellement pour éviter de re-traiter ce que vous avez déjà vu.',
    },
  ];

  const activeTourStep = $derived(showTour ? tourSteps[tourStepIndex] : null);
  const brokenConnectors = $derived.by(() => {
    const snapshots = controller.healthSnapshots;
    const enabled = controller.enabledConnectorIds;
    const names = new Map(
      controller.sourceStatuses.map((source) => [source.connectorId, source.name])
    );

    return [...snapshots.values()]
      .filter((snapshot) => deriveHealthStatus(snapshot) === 'broken')
      .map((snapshot) => ({
        connectorId: snapshot.connectorId,
        connectorName: names.get(snapshot.connectorId) ?? snapshot.connectorId,
        isEnabled: enabled.has(snapshot.connectorId),
        error:
          controller.connectorStatuses.get(snapshot.connectorId)?.error ??
          controller.persistedStatuses.find((item) => item.connectorId === snapshot.connectorId)
            ?.error,
      }));
  });

  const enabledConnectorCount = $derived(controller.enabledConnectorIds.size);

  const sessionReadyCount = $derived.by(() => {
    const enabled = controller.enabledConnectorIds;
    return controller.sourceStatuses.filter(
      (source) => enabled.has(source.connectorId) && source.sessionStatus === 'connected'
    ).length;
  });

  /** Prefer Free-Work, else first enabled source lacking a session, else first enabled. */
  const reconnectTarget = $derived.by(() => {
    const enabled = controller.enabledConnectorIds;
    const statuses = controller.sourceStatuses.filter((source) => enabled.has(source.connectorId));
    const prefer =
      statuses.find((source) => source.connectorId === 'free-work') ??
      statuses.find((source) => source.sessionStatus !== 'connected') ??
      statuses[0] ??
      null;
    if (prefer) {
      return { name: prefer.name, url: prefer.url };
    }
    const meta =
      connectorMetas.find((item) => item.id === 'free-work') ?? connectorMetas[0] ?? null;
    return meta
      ? { name: meta.name, url: meta.url }
      : { name: 'Free-Work', url: 'https://www.free-work.com' };
  });

  // ── Catch-up briefing (DAO #209) ───────────────────────────────────
  // Daily ritual on panel reopen: a discreet banner resuming missions that
  // arrived since the last active session, with a one-click wave filter.
  // lastVisitAt lives in chrome.storage.local (throttled to 30 min).
  let lastVisitHydrated = $state(false);
  let baselinePersisted = $state(false);

  $effect(() => {
    if (lastVisitHydrated) {
      return;
    }
    lastVisitHydrated = true;
    void getLastVisitAt().then((value) => {
      page.lastVisitAt = value;
      if (!value) {
        void touchLastVisitAt(new Date());
      }
    });
  });

  // Advance the baseline once per session once a briefing is actually shown,
  // so the next reopen computes its delta against this session.
  $effect(() => {
    if (!showAdvancedControls || !page.briefing || baselinePersisted) {
      return;
    }
    baselinePersisted = true;
    void touchLastVisitAt(new Date());
  });

  const visibleFeedMissions = $derived(page.segmentMissions);
  let toolbar: { clearSearch: () => void };
  let focusOrigin = $state.raw<Element | null>(null);
  let missionList = $state<{ revealActive: (focus: boolean) => void }>();
  const selection = createFeedSelection({
    missions: () => visibleFeedMissions,
    segment: () => page.segment,
    trackingLoaded: () => page.trackingLoaded,
    tracking: (id) => tracking?.getTrackingForMission(id),
    hidden: (id) => id in page.hidden,
    searchActive: () => Boolean(page.searchInputRef?.value ?? page.searchQuery),
    clearSearch: () => toolbar.clearSearch(),
    openAnnouncement: (mission) => handleOpenExternalUrl(mission.url, mission.id),
    openSheet: openInvestigation,
    follow: (id) => void handleTrackingTransition(id, 'selected'),
    toggleHidden: page.handleHide,
    reveal: (focus) => {
      if (focus) {
        focusOrigin = document.activeElement ?? document.body;
      } else if (active) {
        missionList?.revealActive(false);
      }
    },
  });
  page.setup(selection, () => active);

  const visibleFeedMissionCount = $derived(visibleFeedMissions.length);
  const hasVisibleFeedMissions = $derived(visibleFeedMissionCount > 0);
  const feedStory = $derived(
    buildFeedStory({
      error: page.error,
      isOffline: page.isOffline,
      brokenConnectorCount: page.visibleCount ? brokenConnectors.length : 0,
      firstBrokenConnectorName: brokenConnectors[0]?.connectorName ?? null,
      // Incidents describe the cache before triage. Suggestions target the active segment.
      visibleCount:
        page.error || page.isOffline ? page.visibleCount : page.storyCounts.visibleCount,
      newCount: page.storyCounts.newCount,
      highScoreCount: page.storyCounts.highScoreCount,
      alertEnabled: page.alertPreferences.enabled,
      alertScoreThreshold: page.alertPreferences.scoreThreshold,
      hasCompletedScan: controller.lastScanAt !== null,
      filterActive: page.filterActive,
      totalMissionCount: page.totalMissions,
      searchQuery: page.searchQuery,
      enabledConnectorCount,
      sessionReadyCount,
      reconnectPlatformName: reconnectTarget.name,
    })
  );

  const surface = $derived(page.resolveSurface(feedStory.primaryActionId));
  const surfaceKind = $derived(surface.kind);
  const feedIsColdLoading = $derived(surfaceKind === 'loading');
  const feedChromeBusy = $derived(
    controller.isScanning || (page.isLoading && !hasVisibleFeedMissions)
  );
  const emptyContent = $derived(
    surfaceKind === 'list' || surfaceKind === 'loading' || surfaceKind === 'operationalStory'
      ? null
      : EMPTY_STATE_CONTENT[surfaceKind]
  );
  const sourceBanner = $derived(
    resolveSourceBanner(
      surface,
      brokenConnectors.map((item) => item.connectorId)
    )
  );
  const storyShownInHero = $derived(
    !feedIsColdLoading &&
      surfaceKind !== 'operationalStory' &&
      feedStory.primaryActionId !== 'recheck-sources' &&
      (feedStory.severity === 'critical' || feedStory.severity === 'incident'
        ? page.visibleCount > 0
        : hasVisibleFeedMissions &&
          showAdvancedControls &&
          feedStory.primaryActionId === 'scroll-feed')
  );

  // Defer focus until any filter sheet or investigation drawer has closed.
  // A segment change keeps focus on the tab, a refresh keeps the user's focus.
  let previousList: { segment: string; catalogue: Mission[] } | null = null;
  let pendingEmptyFocus = $state(false);
  $effect.pre(() => {
    const kind = surfaceKind;
    const catalogue = feed.missions;
    const segment = page.segment;
    pendingEmptyFocus = Boolean(
      previousList?.segment === segment &&
      previousList.catalogue === catalogue &&
      (emptyContent !== null || kind === 'operationalStory') &&
      active &&
      document.activeElement !== page.searchInputRef
    );
    previousList = kind === 'list' ? { segment, catalogue } : null;
  });

  $effect(() => {
    if (!pendingEmptyFocus || filterSheet || investigationMission || page.showShortcutsHelp) {
      return;
    }
    pendingEmptyFocus = false;
    if (active && document.activeElement !== page.searchInputRef) {
      void tick().then(() => missionList?.revealActive(true));
    }
  });

  // Restore the list cursor only if focus has not moved elsewhere in the meantime.
  $effect(() => {
    if (
      !focusOrigin ||
      feedIsColdLoading ||
      investigationMission ||
      page.showFilters ||
      page.showShortcutsHelp
    ) {
      return;
    }
    // The drawer cannot restore its trigger if its mission left the feed.
    const current = document.activeElement;
    if (
      active &&
      surface.kind === 'list' &&
      (current === focusOrigin ||
        current === document.body ||
        current?.closest('[role="dialog"], [data-modal-document-fallback]'))
    ) {
      missionList?.revealActive(true);
    }
    focusOrigin = null;
  });

  // Session triage progress (DAO #212)
  const triageProgress = $derived(
    computeSessionTriageProgress(page.triageMissions, page.seenIds, page.favorites, page.hidden)
  );

  // Focus lens (notification deep-link): banner shows when the feed is filtered
  // to the notified missions. See src/models/notification-deep-link.model.md.
  const focusActive = $derived(page.focusActive);
  const arrivalDrawerExpanded = $derived(
    page.arrivalStackState.value === 'open' ||
      page.arrivalStackState.value === 'refreshing' ||
      (page.arrivalStackState.value === 'refresh-error' && page.arrivalStackState.drawerOpen)
  );
  const comparisonBarVisible = $derived(
    page.comparisonMissionIds.length > 0 && !arrivalDrawerExpanded
  );
  let comparisonHeight = $state(0);
  let scanSummary = $state<ScanSummaryData | null>(null);
  let scanSummaryVisible = $state(false);
  let scanSummaryTimer: ReturnType<typeof setTimeout> | undefined;
  // Plain (non-reactive) refs for edge detection on the monotonic lastScanAt.
  let prevScanAt: number | null = controller.lastScanAt;
  // Suppresses reveal until a real scan is observed this session. The
  // controller starts with lastScanAt === null and hydrates the persisted
  // timestamp asynchronously during init(); without this guard, hydration
  // reads as a newly completed scan and surfaces a stale summary on reopen.
  let everScanned = false;

  function dismissScanSummary(): void {
    scanSummaryVisible = false;
    scanSummary = null;
    if (scanSummaryTimer) {
      clearTimeout(scanSummaryTimer);
      scanSummaryTimer = undefined;
    }
  }

  $effect(() => {
    const ts = controller.lastScanAt;
    const scanning = controller.isScanning;

    // A new scan starting dismisses any visible summary immediately, and
    // nulls it so a subsequent failed/cancelled scan (no lastScanAt update)
    // can never resurface a stale success summary. The baseline is synced
    // here too, so a non-update after a failed scan produces no edge.
    if (scanning) {
      everScanned = true;
      if (scanSummaryVisible || scanSummary || scanSummaryTimer) {
        scanSummaryVisible = false;
        scanSummary = null;
        if (scanSummaryTimer) {
          clearTimeout(scanSummaryTimer);
          scanSummaryTimer = undefined;
        }
      }
      prevScanAt = ts;
      return;
    }

    // Hydration guard: treat the first observed lastScanAt as baseline, not
    // a freshly completed scan, so reopening the panel never reveals a
    // stale summary.
    if (!everScanned) {
      prevScanAt = ts;
      return;
    }

    if (ts === null || ts === prevScanAt) {
      return;
    }
    prevScanAt = ts;
    scanSummary = buildScanSummary({
      newCount: page.dashboardSummary.newCount,
      highScoreCount: page.alertMatchCount,
      brokenConnectorCount: brokenConnectors.length,
      alertScoreThreshold: page.alertPreferences.scoreThreshold,
    });
    scanSummaryVisible = true;
    if (scanSummaryTimer) {
      clearTimeout(scanSummaryTimer);
    }
    scanSummaryTimer = setTimeout(() => {
      scanSummaryVisible = false;
      scanSummary = null;
      scanSummaryTimer = undefined;
    }, 4500);
  });

  async function scrollToMissionFeed(): Promise<void> {
    await tick();

    if (!missionFeedSection) {
      return;
    }

    missionFeedSection.focus({ preventScroll: true });
    missionFeedSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleFeedStoryPrimaryAction(): void {
    // Route from the story's stable action id (model decides; shell executes).
    switch (feedStory.primaryActionId) {
      case 'retry-scan':
      case 'start-scan':
        handleMissionFeedScanAction();
        return;
      case 'offline-noop':
        return;
      case 'scroll-feed':
        if (page.isOffline) {
          page.revealCachedMissions();
        } else if (feedStory.statusLabel === 'À traiter' && page.storyCounts.newCount > 0) {
          if (!page.showNewOnly) {
            page.toggleNewOnly();
          }
        } else if (
          feedStory.statusLabel === 'Priorités prêtes' &&
          page.storyCounts.highScoreCount > 0
        ) {
          page.showAlertOnly = true;
        }
        if (hasVisibleFeedMissions) {
          void scrollToMissionFeed();
        }
        return;
      case 'recheck-sources':
        // Disabled connectors stay disabled — enabling is deliberate.
        for (const broken of brokenConnectors) {
          void controller.recheckConnector(broken.connectorId);
        }
        return;
      case 'clear-filters':
      case 'clear-search':
        handleClearMissionFilters();
        return;
      case 'open-platform':
        handleOpenExternalUrl(reconnectTarget.url);
        void showToast('Connectez-vous dans l’onglet, puis revenez ici — on revérifie la session.');
        void controller.checkSourceSessions();
        return;
      case 'enable-sources':
        showAdvancedControls = true;
        void controller.checkSourceSessions();
        return;
      case 'adjust-profile':
        onNavigateToProfile?.();
        return;
      default:
        handleMissionFeedScanAction();
    }
  }

  function handleClearMissionFilters(): void {
    page.clearAllFilters();
  }

  function openComparison(): void {
    if (page.comparisonMissions.length >= 2) {
      showComparison = true;
    }
  }

  function closeComparison(): void {
    showComparison = false;
  }

  function clearComparison(): void {
    showComparison = false;
    page.clearComparison();
  }

  function handleMissionFeedScanAction(): void {
    const presentation = page.feedPresentation;
    if (!presentation.actionEnabled || presentation.primaryAction === null) {
      return;
    }
    if (presentation.primaryAction === 'cancel') {
      void controller.stopScan();
      return;
    }
    void controller.startScan();
  }

  async function handleApplyPendingMissions(): Promise<void> {
    try {
      const completionEffects = await page.refreshArrivals();
      await tick();
      if (
        completionEffects.some((effect) => effect.type === 'scroll-feed-start') &&
        missionFeedSection
      ) {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        missionFeedSection.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.warn('[FeedPage] apply pending missions failed:', err);
      }
    }
  }

  function handleOpenExternalUrl(url: string, missionId?: string): void {
    openExternalUrl(url)
      .then(() => {
        if (missionId) {
          page.handleMissionSeen(missionId);
        }
      })
      .catch(() => showToast('Impossible d’ouvrir la plateforme source.', 'error'));
  }

  function cloneTrackingSnapshot(record: MissionTracking | undefined): MissionTracking | null {
    if (!record) {
      return null;
    }

    return {
      ...record,
      history: record.history.map((transition) => ({ ...transition })),
      generatedAssetIds: [...record.generatedAssetIds],
    };
  }

  function getTrackingUpdatedAt(missionId: string): number | null {
    const record = tracking?.getTrackingForMission(missionId);
    return record ? getLastTransitionTime(record) : null;
  }

  function trackingFailureMessage(cause: unknown): string {
    return cause instanceof Error ? cause.message : 'Impossible de confirmer le suivi.';
  }

  async function handleTrackingTransition(
    missionId: string,
    status: ApplicationStatus
  ): Promise<void> {
    if (trackingPendingMissionIds.has(missionId)) {
      return;
    }

    trackingPendingMissionIds.add(missionId);
    try {
      const trackingStore = await loadTrackingStore();
      const previousTracking = cloneTrackingSnapshot(
        trackingStore.getTrackingForMission(missionId)
      );
      await trackingStore.transitionStatus(missionId, status);
      showToastAction(`Statut: ${STATUS_LABELS[status]}`, 'success', {
        label: 'Annuler',
        onClick: () => {
          void (async () => {
            try {
              await trackingStore.restoreTracking(missionId, previousTracking);
            } catch (cause) {
              await showToast(trackingFailureMessage(cause), 'error');
            }
          })();
        },
      });
    } catch (cause) {
      await showToast(trackingFailureMessage(cause), 'error');
    } finally {
      trackingPendingMissionIds.delete(missionId);
    }
  }

  async function retryTrackingLoad(): Promise<void> {
    try {
      await loadTrackingStore();
    } catch (cause) {
      await showToast(trackingFailureMessage(cause), 'error');
    }
  }

  function openInvestigation(mission: Mission): void {
    investigationMission = mission;
    page.handleMissionSeen(mission.id);
  }

  function handleInvestigationToggleCompare(): void {
    if (!investigationMission) {
      return;
    }
    page.toggleCompare(investigationMission.id);
  }

  function handleInvestigationHide(): void {
    if (!investigationMission) {
      return;
    }
    page.handleHide(investigationMission.id);
  }

  function handleInvestigationSelectForTracking(): void {
    if (!investigationMission) {
      return;
    }
    void handleTrackingTransition(investigationMission.id, 'selected');
  }

  // ── 1-Click Pitch & Fast-Apply (DAO #211) ──────────────────────────
  const drawerPitchController = $derived(investigationMission ? createPitchCopyController() : null);
  $effect(() => {
    const current = drawerPitchController;
    return () => current?.dispose();
  });

  async function handleApplicationIntent(
    mission: Mission,
    intent: 'open' | 'confirm'
  ): Promise<void> {
    if (trackingPendingMissionIds.has(mission.id)) {
      return;
    }
    trackingPendingMissionIds.add(mission.id);
    try {
      const store = await loadTrackingStore();
      const previous = cloneTrackingSnapshot(store.getTrackingForMission(mission.id));
      const changed = await executeApplicationIntent({
        missionId: mission.id,
        intent,
        store,
        openSource: async () => {
          try {
            await openExternalUrl(mission.url);
            page.handleMissionSeen(mission.id);
          } catch {
            throw new Error('Impossible d’ouvrir la plateforme source.');
          }
        },
      });
      if (changed) {
        showToastAction(
          intent === 'confirm'
            ? 'Candidature envoyée confirmée'
            : 'Source ouverte, mission sélectionnée',
          'success',
          {
            label: 'Annuler',
            onClick: () => {
              void store
                .restoreTracking(mission.id, previous)
                .catch((cause) => showToast(trackingFailureMessage(cause), 'error'));
            },
          }
        );
      }
    } catch (cause) {
      await showToast(trackingFailureMessage(cause), 'error');
    } finally {
      trackingPendingMissionIds.delete(mission.id);
    }
  }
  async function handleFastApply(mission: Mission): Promise<void> {
    await handleApplicationIntent(mission, 'open');
  }
  async function handleConfirmApplied(mission: Mission): Promise<void> {
    await handleApplicationIntent(mission, 'confirm');
  }

  async function handleDrawerFastApply(): Promise<void> {
    if (!investigationMission) {
      return;
    }
    await handleFastApply(investigationMission);
  }

  async function handleDrawerCopyPitch(): Promise<void> {
    const current = drawerPitchController;
    if (!investigationMission || !current) {
      return;
    }
    const pitch = generateQuickPitch(investigationMission, page.profile);
    const success = await current.copy(pitch);
    if (current !== drawerPitchController) {
      return;
    }
    if (success) {
      showToast('Accroche personnalisée copiée dans le presse-papier !', 'success', 3000);
    } else {
      showToast('Impossible de copier l’accroche.', 'error', 3000);
    }
  }

  function dismissProfileReminder(): void {
    checklistPillDismissed = true;
    showRefinementBanner = false;
    void setProfileBannerDismissed().catch(() => {});
  }

  (async () => {
    const [bannerDismissed, storedAlertPreferences] = await Promise.all([
      getProfileBannerDismissed(),
      getAlertPreferences(),
    ]);
    showRefinementBanner = !bannerDismissed;
    // The checklist pill shares the profile-completion nudge's dismiss state:
    // if the user dismissed the banner, don't re-surface the pill (and vice
    // versa). Persisted via the existing flag so it survives reloads.
    checklistPillDismissed = bannerDismissed;
    page.alertPreferences = storedAlertPreferences;
  })().catch(() => {});

  // First-run tip: surface the keyboard cheatsheet once.
  (async () => {
    const seen = await getKbdCheatsheetTipSeen();
    if (seen) {
      return;
    }
    showToastAction(
      'Navigation clavier — appuie sur ? pour voir les raccourcis.',
      'info',
      {
        label: 'Voir les raccourcis',
        onClick: () => {
          page.showShortcutsHelp = true;
        },
      },
      8000
    );
    await setKbdCheatsheetTipSeen();
  })().catch(() => {});

  $effect(() => {
    function handleOpenTour() {
      tourStepIndex = 0;
      showTour = true;
    }

    const unsubscribe = subscribeMessages((message) => {
      if (message.type === 'TRACKING_UPDATED' || message.type === 'TRACKING_RESTORED') {
        tracking?.applyCommittedMessage(message);
      }
      if (message.type === 'PROFILE_UPDATED') {
        showRefinementBanner = false;
      }
    });

    window.addEventListener('feed-tour:open', handleOpenTour);
    return () => {
      unsubscribe();
      window.removeEventListener('feed-tour:open', handleOpenTour);
    };
  });

  async function closeTour() {
    showTour = false;
    await setFeedTourSeen();
  }

  /** Visible tour entry point (DAO #176 design review): the help modal
      offers to replay it — closes help then reopens the tour. */
  function replayTourFromHelp(): void {
    page.showShortcutsHelp = false;
    window.dispatchEvent(new Event('feed-tour:open'));
  }

  async function advanceTour() {
    if (tourStepIndex >= tourSteps.length - 1) {
      await closeTour();
      return;
    }

    tourStepIndex += 1;
  }

  function emitFeedScrollState(isScrolling: boolean, scrollTop: number) {
    window.dispatchEvent(
      new CustomEvent('feed:scroll-state', {
        detail: { isScrolling, scrollTop },
      })
    );
  }

  function handleMissionScroll(event: Event) {
    const target = event.currentTarget as HTMLElement;
    const nextScrollTop = target.scrollTop;
    const scrollingDown = nextScrollTop > missionScrollTop;

    missionScrollTop = nextScrollTop;

    if (scrollingDown && nextScrollTop > 12) {
      emitFeedScrollState(true, nextScrollTop);
    }

    if (scrollStopTimeout) {
      clearTimeout(scrollStopTimeout);
    }

    scrollStopTimeout = setTimeout(() => {
      emitFeedScrollState(false, missionScrollTop);
    }, 260);
  }

  $effect(() => {
    // Auto-scroll to the mission feed when the focus lens activates, so the
    // user lands on the notified missions instead of staying at the hero.
    if (focusActive) {
      void tick().then(() => {
        missionFeedSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  });

  let sourceDetails = $state<HTMLElement>();
  let showSourceHealth = $state(false);

  async function openSourceHealth() {
    showAdvancedControls = true;
    showSourceHealth = true;
    await tick();
    sourceDetails?.focus({ preventScroll: true });
    sourceDetails?.scrollIntoView({ block: 'start' });
  }

  function toggleOperationalDetails(): void {
    showSourceHealth = false;
    if (page.showFilters) {
      page.dismissFilterSheet('button');
    }

    showAdvancedControls = !showAdvancedControls;

    feedScrollContainer?.scrollTo({ top: 0 });
  }
</script>

<svelte:document bind:visibilityState />

<div class="feed-page panel-026-typography relative flex h-full min-h-0 flex-col bg-surface-white">
  <header class="shrink-0 border-b border-[var(--color-panel-line)] px-4 pt-1.5 pb-2.5">
    <div class="mb-2.5 flex items-baseline justify-between gap-2" data-testid="mission-feed-anchor">
      <h1 id="mission-feed-title" class="text-[20px] leading-[26px] font-semibold tracking-tight">
        Missions
      </h1>
      <LastScanInfo
        lastScanAt={emptyContent?.showsLastScanHeader === false ? null : controller.lastScanAt}
        isScanning={feedChromeBusy}
      />
    </div>
    <FeedSegments segment={page.segment} count={page.toReviewCount} onChange={page.setSegment} />
    <FeedToolbar
      bind:this={toolbar}
      searchQuery={page.searchQuery}
      bind:searchInputRef={page.searchInputRef}
      bind:filterTrigger
      activeFilterCount={page.panelFilterCount}
      showFilters={page.showFilters}
      {showAdvancedControls}
      scanEnabled={page.feedPresentation.actionEnabled}
      canStopScan={page.feedPresentation.primaryAction === 'cancel'}
      onSearch={page.handleSearch}
      onToggleFilters={() => page.setShowFilters(!page.showFilters)}
      onRefresh={handleMissionFeedScanAction}
      onToggleDetails={toggleOperationalDetails}
    />
  </header>
  <div
    bind:this={feedScrollContainer}
    data-testid="feed-scroll-container"
    class="relative flex min-h-0 flex-1 flex-col overflow-y-auto"
    use:pullToRefresh={{ onRefresh: () => handleMissionFeedScanAction(), threshold: 60 }}
    onscroll={handleMissionScroll}
  >
    {#if storyShownInHero}
      <div class="px-4 py-2">
        <OperationalStoryCard
          eyebrow="À faire maintenant"
          title={feedStory.title}
          description={feedStory.description}
          severity={feedStory.severity}
          statusLabel={feedStory.statusLabel}
          evidence={feedStory.evidence}
          variant="inline"
          primaryActionLabel={feedStory.primaryActionLabel}
          primaryActionIcon={feedStory.primaryActionIcon}
          onPrimaryAction={handleFeedStoryPrimaryAction}
        />
      </div>
    {/if}
    {#if sourceBanner && ConnectorAlertBar}
      <ConnectorAlertBar
        {brokenConnectors}
        onShowSources={openSourceHealth}
        onRecheck={(connectorId) => controller.recheckConnector(connectorId)}
        onEnableAndScan={(connectorId) => controller.recheckConnector(connectorId, true)}
      />
    {/if}

    {#if showAdvancedControls && !feedIsColdLoading}
      <section class="space-y-3 px-4 py-3" aria-label="Détails opérationnels">
        <SessionTriageGauge progress={triageProgress} />
        <ScanProgress
          isScanning={feedChromeBusy}
          progress={controller.scanProgress.percent}
          missionsFound={page.totalMissions}
          connectorName={controller.scanProgress.connectorName}
          current={controller.scanProgress.current}
          total={controller.scanProgress.total}
          statuses={controller.connectorStatuses}
        />

        <ScanRunsPanel items={scanRuns.items} />

        {#if ConnectorStatusList}
          <ConnectorStatusList
            statuses={controller.connectorStatuses}
            persistedStatuses={controller.persistedStatuses}
            isScanning={feedChromeBusy}
          />
        {/if}

        <div bind:this={sourceDetails} tabindex="-1">
          {#if SourceHealthPanel}
            <SourceHealthPanel
              sources={controller.sourceStatuses as SourceStatus[]}
              isChecking={controller.isCheckingSources}
              compact={!showSourceHealth}
              scanResultCounts={page.sourceMissionCounts}
              activeSourceFilter={page.selectedSource}
              enabledConnectors={controller.enabledConnectorIds}
              healthSnapshots={controller.healthSnapshots}
              parserHealthRecords={controller.parserHealthRecords}
              onRefresh={() => controller.checkSourceSessions()}
              onFilterBySource={(id) => {
                page.setSelectedSource(id as MissionSource | null);
              }}
              onToggleConnector={(id) => controller.handleToggleConnector(id)}
              onRecheckConnector={(id, enable) => controller.recheckConnector(id, enable)}
              onReconnect={handleOpenExternalUrl}
            />
          {/if}
        </div>
        {#if SourceHealthSignalsCard}
          <SourceHealthSignalsCard
            healthRecords={controller.parserHealthRecords}
            persistedStatuses={controller.persistedStatuses}
            missions={page.missions}
            dedupStats={scanSignalStats}
          />
        {/if}
        {#if page.totalMissions > 0}
          {#if FeedActionDashboard}
            <FeedActionDashboard
              summary={page.dashboardSummary}
              insightSummary={page.insightSummary}
              scoreDistribution={page.scoreDistribution}
              selectedScoreBucket={page.selectedScoreBucket}
              showNewOnly={page.showNewOnly}
              brokenConnectorCount={brokenConnectors.length}
              onToggleNewOnly={page.toggleNewOnly}
              onToggleFavorites={page.toggleFavoritesFilter}
              onSetScoreBucket={page.setSelectedScoreBucket}
            />
          {/if}
        {/if}
        {#if TimeToReviewCard}
          <TimeToReviewCard />
        {/if}

        {#if ReviewQueuePanel}
          <ReviewQueuePanel
            entries={reviewQueue.entries}
            onKeep={(id) => reviewQueue.keep(id)}
            onDismiss={(id) => reviewQueue.dismiss(id)}
          />
        {/if}

        {#if page.aiStatus === 'after-download'}
          <p class="mt-2 text-center text-panel-min text-text-muted">
            Scoring IA en téléchargement...
          </p>
        {:else if page.aiStatus === 'no'}
          <p class="mt-2 text-center text-panel-min text-text-muted">Scoring IA indisponible</p>
        {/if}
        {#if scanSummaryVisible && scanSummary && !feedChromeBusy}
          <div class="mt-3">
            <ScanSummaryCard summary={scanSummary} onDismiss={dismissScanSummary} />
          </div>
        {/if}
        {#if showRefinementBanner && !controller.isScanning && page.profileLoaded && page.profileNeedsCompletion && ProfileRefinementBanner}
          <ProfileRefinementBanner
            completion={page.profileCompletion}
            missingItems={page.missingProfileItems}
            onDismiss={dismissProfileReminder}
            onSetupProfile={() => {
              showRefinementBanner = false;
              if (onNavigateToProfile) {
                onNavigateToProfile();
                return;
              }
              onNavigateToOnboarding?.();
            }}
          />
        {:else if !checklistPillDismissed && page.profileLoaded && page.profileCompletion < 100 && ProfileChecklistPill}
          <div class="flex justify-center">
            <ProfileChecklistPill
              completion={page.profileCompletion}
              onOpenProfile={() => {
                if (onNavigateToProfile) {
                  onNavigateToProfile();
                  return;
                }
                onNavigateToOnboarding?.();
              }}
              onDismiss={dismissProfileReminder}
            />
          </div>
        {/if}

        <div class="mt-2" aria-label="Presets métier du feed">
          <div class="mb-1 flex items-center justify-between gap-2">
            <p class="eyebrow">Presets métier</p>
            {#if page.decisionPreset}
              <button
                type="button"
                class="text-panel-min font-medium text-blueprint-blue-on-tint hover:text-blueprint-blue-on-tint/80"
                onclick={handleClearMissionFilters}
              >
                Réinitialiser
              </button>
            {/if}
          </div>
          <div class="flex gap-1.5 overflow-x-auto pb-1">
            {#each page.decisionPresets as preset (preset.id)}
              <button
                type="button"
                class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-panel-min font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 {preset.active
                  ? 'border-blueprint-blue/25 bg-blueprint-blue/8 text-blueprint-blue-on-tint'
                  : 'border-border-light bg-surface-white text-text-secondary hover:bg-subtle-gray hover:text-text-primary'}"
                onclick={() => page.applyDecisionPreset(preset.id)}
                aria-pressed={preset.active}
                disabled={preset.count === 0 && !preset.active}
                title={preset.description}
              >
                <span>{preset.label}</span>
                <span class="rounded-md bg-page-canvas px-1 py-0.5 text-panel-min">
                  {preset.count}
                </span>
              </button>
            {/each}
          </div>
        </div>
      </section>
    {/if}

    <!-- ── Mission feed ── -->
    <div
      bind:this={missionFeedSection}
      data-testid="mission-feed"
      id="feed-results"
      role="tabpanel"
      class="flex flex-1 flex-col focus:outline-none {page.arrivalStackVisible ? 'pb-28' : ''}"
      data-mission-count={visibleFeedMissionCount}
      tabindex="-1"
      aria-labelledby={`feed-tab-${page.segment}`}
    >
      {#if focusActive}
        <div
          data-testid="focus-lens-banner"
          class="mb-4 flex items-start gap-3 rounded-xl border border-blueprint-blue/25 bg-blueprint-blue/[0.06] px-4 py-3"
          role="status"
        >
          <div
            class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blueprint-blue/15 text-blueprint-blue"
          >
            <svg class="h-4 w-4" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path
                d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm.75 3.75v3.69l2.47 2.47-1.06 1.06L7.25 8.06V4.75h1.5z"
              />
            </svg>
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-body-lg font-semibold text-text-primary">
              {page.focusMissions.length} mission{page.focusMissions.length > 1 ? 's' : ''} issue{page
                .focusMissions.length > 1
                ? 's'
                : ''} de la notification
            </p>
            <p class="mt-0.5 text-meta leading-5 text-text-subtle">
              Notifications · {page.focusSinceLabel}
            </p>
          </div>
          <button
            type="button"
            onclick={() => page.dismissFocus()}
            class="shrink-0 rounded-lg px-2.5 py-1.5 text-meta font-semibold text-blueprint-blue-on-tint transition-colors hover:bg-blueprint-blue/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-blueprint-blue/40"
            data-testid="focus-lens-dismiss"
          >
            Voir tout le feed
          </button>
        </div>
      {/if}
      {#if page.briefing && hasVisibleFeedMissions && (showAdvancedControls || page.waveActive)}
        <CatchUpBriefingBanner
          briefing={page.briefing}
          waveActive={page.waveActive}
          onShowWave={() => (page.waveActive = true)}
          onExitWave={() => (page.waveActive = false)}
        />
      {/if}
      <div
        class="relative flex flex-1 flex-col rounded-xl transition-all duration-200 {activeTourStep?.id ===
          'expand' || activeTourStep?.id === 'seen'
          ? 'ring-2 ring-blueprint-blue/40 ring-offset-2 ring-offset-page-canvas'
          : ''}"
      >
        {#if VirtualMissionFeed}
          <VirtualMissionFeed
            bind:this={missionList}
            {selection}
            followPending={selection.state.activeId !== null &&
              trackingPendingMissionIds.has(selection.state.activeId)}
            missions={visibleFeedMissions}
            {surface}
            story={feedStory}
            error={page.error}
            seenIds={page.seenIds}
            sortBy={page.sortBy}
            resetKey={page.missionListResetKey}
            stableQueueActive={page.stableQueueActive}
            dwellPaused={!active ||
              visibilityState === 'hidden' ||
              Boolean(
                (page.arrivalStackVisible && MissionArrivalStack && arrivalDrawerExpanded) ||
                filterSheet ||
                investigationMission ||
                page.showShortcutsHelp ||
                showComparison ||
                activeTourStep
              )}
            onMissionReadSignal={page.handleMissionReadSignal}
            userProfile={page.profile}
            triageProgress={showAdvancedControls ? triageProgress : null}
            onReviewAll={handleClearMissionFilters}
            onStartScan={() => {
              if (!controller.isScanning) {
                handleMissionFeedScanAction();
              }
            }}
            onProfile={() => (onNavigateToProfile ?? onNavigateToOnboarding)?.()}
            onFilters={() => page.setShowFilters(true)}
            onShowAll={() => page.setSegment('all')}
            onStoryAction={handleFeedStoryPrimaryAction}
          />
        {:else}
          <FeedSkeleton />
        {/if}
        {#if tracking?.state === 'error'}
          <div
            class="absolute inset-x-4 top-4 rounded-xl border border-border-control bg-surface-white p-4 text-body"
          >
            <p role="status">{tracking.error?.message ?? 'Suivi indisponible'}</p>
            <button
              type="button"
              class="mt-2 min-h-9 font-semibold text-blueprint-blue-on-tint"
              onclick={retryTrackingLoad}
            >
              Réessayer le suivi
            </button>
          </div>
        {/if}
      </div>
      {#if !feedIsColdLoading && page.hiddenCount > 0 && !page.showFavoritesOnly}
        <button
          class="mt-3 w-full rounded-xl border border-border-light bg-surface-white py-2.5 text-panel-min text-text-secondary transition-all duration-200 hover:border-disabled-gray hover:bg-subtle-gray hover:text-text-primary"
          onclick={page.toggleHiddenFilter}
          aria-pressed={page.showHidden}
        >
          {page.showHidden ? 'Masquer les écartées' : 'Voir les écartées'}
          <span class="sr-only">Raccourci clavier : h.</span>
        </button>
      {/if}
    </div>
  </div>

  {#if page.showFilters && page.filterSheetDraft}
    <FeedFilterSheet
      bind:this={filterSheet}
      draft={page.filterSheetDraft}
      visibleCount={page.filterSheetPreviewCount}
      sources={filterSourceOptions}
      tjmTarget={page.profileTjmMin}
      sortBy={page.sortBy}
      onSort={(value) => {
        page.sortBy = value;
      }}
      favoritesOnly={page.showFavoritesOnly}
      alertsOnly={page.showAlertOnly}
      onToggleAlerts={page.alertPreferences.enabled || page.showAlertOnly
        ? () => (page.showAlertOnly = !page.showAlertOnly)
        : undefined}
      waveOnly={page.waveActive}
      onToggleWave={page.briefing || page.waveActive
        ? () => (page.waveActive = !page.waveActive)
        : undefined}
      onToggleFavorites={page.toggleFavoritesFilter}
      savedViews={page.savedViews}
      onSaveView={page.saveCurrentView}
      onApplyView={page.applySavedView}
      onDeleteView={page.deleteSavedView}
      onEdit={page.editFilterSheet}
      onDismiss={page.dismissFilterSheet}
    />
  {/if}

  {#if page.arrivalStackVisible && MissionArrivalStack}
    <MissionArrivalStack
      comparisonHeight={comparisonBarVisible ? comparisonHeight : 0}
      count={page.arrivalStackCount}
      missions={page.arrivalPreviewMissions}
      state={page.arrivalStackState.value}
      visible={page.arrivalStackVisible}
      expanded={page.arrivalStackState.drawerOpen}
      errorMessage={page.arrivalStackState.message}
      onOpen={page.openArrivalStack}
      onClose={page.closeArrivalStack}
      onRefresh={handleApplyPendingMissions}
    />
  {/if}

  {#if KeyboardShortcutsHelp}
    <KeyboardShortcutsHelp bind:isOpen={page.showShortcutsHelp} onReplayTour={replayTourFromHelp} />
  {/if}

  {#if activeTourStep && FeedTourOverlay}
    <FeedTourOverlay
      step={activeTourStep}
      stepIndex={tourStepIndex}
      totalSteps={tourSteps.length}
      onNext={advanceTour}
      onSkip={closeTour}
    />
  {/if}

  {#if investigationMission}
    <MissionInvestigationDrawer
      mission={investigationMission}
      isFavorite={investigationMission.id in page.favorites}
      isFavoritePending={page.favoritePendingIds.has(investigationMission.id)}
      onToggleFavorite={() =>
        investigationMission && page.handleToggleFavorite(investigationMission.id)}
      onCopyLink={page.handleCopyLink}
      feedback={page.feedback[investigationMission.id] ?? null}
      onFeedback={(value) =>
        investigationMission && page.setFeedback(investigationMission.id, value)}
      onStatusTransition={(status) =>
        investigationMission && handleTrackingTransition(investigationMission.id, status)}
      isCompared={page.comparisonMissionIds.includes(investigationMission.id)}
      compareDisabled={page.comparisonMissionIds.length >= 3 &&
        !page.comparisonMissionIds.includes(investigationMission.id)}
      isHidden={investigationMission.id in page.hidden}
      trackingStatus={tracking?.getTrackingForMission(investigationMission.id)?.currentStatus ??
        null}
      trackingUpdatedAt={getTrackingUpdatedAt(investigationMission.id)}
      trackingState={tracking?.state ?? 'loading'}
      trackingError={tracking?.error?.message ?? null}
      onClose={() => (investigationMission = null)}
      onOpenLink={(url) => handleOpenExternalUrl(url, investigationMission?.id)}
      onToggleCompare={handleInvestigationToggleCompare}
      onHide={handleInvestigationHide}
      onSelectForTracking={handleInvestigationSelectForTracking}
      onRetryTracking={() => void retryTrackingLoad()}
      onFastApply={handleDrawerFastApply}
      statusPending={trackingPendingMissionIds.has(investigationMission.id)}
      onConfirmApplied={() => investigationMission && handleConfirmApplied(investigationMission)}
      onCopyPitch={handleDrawerCopyPitch}
      copyPitchStatus={drawerPitchController?.status}
    />
  {/if}

  {#if comparisonBarVisible}
    <div
      bind:offsetHeight={comparisonHeight}
      class="shrink-0 flex flex-wrap items-center justify-center gap-3 border-t border-blueprint-blue/20 bg-surface-white px-4 py-2.5"
    >
      <span class="text-meta text-text-secondary">
        {page.comparisonMissionIds.length}/3 sélectionnée{page.comparisonMissionIds.length > 1
          ? 's'
          : ''}
      </span>
      {#if page.comparisonMissions.length >= 2}
        <button
          class="rounded-lg bg-blueprint-blue/10 px-3 py-1.5 text-meta font-medium text-blueprint-blue-on-tint hover:bg-blueprint-blue/15 transition-colors"
          onclick={openComparison}
        >
          Comparer
        </button>
      {/if}
      <button
        class="rounded-lg px-2 py-1.5 text-meta text-text-muted hover:text-text-primary transition-colors"
        onclick={clearComparison}
      >
        Annuler
      </button>
    </div>
  {/if}

  {#if active}
    <div
      data-testid="feed-keyboard-strip"
      class="flex h-[34px] shrink-0 items-center gap-[5px] border-t border-[var(--color-panel-line)] bg-surface-white px-4 text-panel-min text-[var(--color-panel-muted)]"
    >
      <kbd>↑</kbd> <kbd>↓</kbd> naviguer · <kbd>↵</kbd>
      {selection.state.selectedId ? 'ouvrir l’annonce' : 'expliquer la note'}
    </div>
  {/if}

  {#if showComparison && page.comparisonMissions.length >= 2 && MissionComparison}
    {#key page.comparisonMissionIds.join(',')}
      <MissionComparison missions={page.comparisonMissions} onClose={closeComparison} />
    {/key}
  {/if}
</div>

<style>
  kbd {
    font: inherit;
    border: 1px solid var(--color-border-control);
    border-radius: 4px;
    padding: 0 4px;
    color: var(--color-panel-ink-secondary);
  }
</style>
