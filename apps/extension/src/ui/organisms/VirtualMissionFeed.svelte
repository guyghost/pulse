<script lang="ts">
  import type { Mission } from '$lib/core/types/mission';
  import type { MissionDwellSignal } from '$lib/core/feed/mission-arrival-queue';
  import type { FeedStory } from '$lib/core/feed/build-feed-story';
  import { tick } from 'svelte';
  import type { FeedSelection } from '$lib/state/feed-selection.svelte';
  import MissionWhyBlock from '../molecules/MissionWhyBlock.svelte';
  import MissionRow from '../molecules/MissionRow.svelte';
  import type { UserProfile } from '$lib/core/types/profile';
  import { Skeleton } from '@pulse/ui';
  import { Icon } from '@pulse/ui';
  import OperationalEmptyState from '../molecules/OperationalEmptyState.svelte';
  import InboxZeroCompletionCard from '../molecules/InboxZeroCompletionCard.svelte';
  import type { SessionTriageProgress } from '$lib/core/feed/session-triage';

  const BATCH_SIZE = 20;

  const {
    missions = [],
    isLoading = false,
    error = null,
    seenIds = [],
    sortBy = 'score',
    resetKey = '',
    filterActive = false,
    searchQuery = '',
    stableQueueActive = false,
    onMissionReadSignal,
    selection,
    followPending = false,
    userProfile = null,
    triageProgress = null,
    onReviewAll,
    onRetry,
    onStartScan,
    onClearFilters,
    emptyStory = null,
    suppressEmptyState = false,
    onEmptyPrimaryAction,
  }: {
    missions?: Mission[];
    isLoading?: boolean;
    error?: string | null;
    seenIds?: string[];
    sortBy?: 'score' | 'date' | 'tjm' | 'personalized';
    resetKey?: string;
    filterActive?: boolean;
    searchQuery?: string;
    stableQueueActive?: boolean;
    onMissionReadSignal?: (id: string, signal: MissionDwellSignal) => void;
    selection: FeedSelection;
    followPending?: boolean;
    userProfile?: UserProfile | null;
    triageProgress?: SessionTriageProgress | null;
    onReviewAll?: () => void;
    onRetry?: () => void;
    onStartScan?: () => void;
    onClearFilters?: () => void;
    /** Operational empty from `buildFeedStory` — single source of copy/CTA. */
    emptyStory?: FeedStory | null;
    /** Parent already rendered the empty story — do not show a second card. */
    suppressEmptyState?: boolean;
    onEmptyPrimaryAction?: () => void;
  } = $props();

  // Unwrap Svelte 5 $state proxy — proxied arrays aren't iterable in template context
  const seenArr = $derived(Array.isArray(seenIds) ? Array.from(seenIds) : []);
  const seenSet = $derived(new Set(seenArr));
  const sortedMissions = $derived.by(() => {
    if (!missions || !Array.isArray(missions) || missions.length === 0) {
      return [];
    }
    return missions;
  });

  // Lazy loading: show only visibleCount missions, expand on scroll or click
  let visibleCount = $state(BATCH_SIZE);
  let lastResetKey = $state<string | null>(null);

  $effect(() => {
    if (lastResetKey === null) {
      lastResetKey = resetKey;
      return;
    }

    if (resetKey === lastResetKey) {
      return;
    }
    lastResetKey = resetKey;
    visibleCount = BATCH_SIZE;
  });

  const prefix = $props.id();
  const blockId = `${prefix}-why`;
  const optionId = (id: string) => `${prefix}-option-${encodeURIComponent(id)}`;
  let root: HTMLDivElement;
  let listbox = $state<HTMLDivElement>();
  let listFocused = $state(false);
  const activeIndex = $derived(sortedMissions.findIndex((m) => m.id === selection.state.activeId));

  // A refresh may move the saved cursor far down an unfocused list. Mount
  // that batch only when needed for keyboard focus or an open explanation.
  $effect.pre(() => {
    if ((listFocused || selection.state.selectedId !== null) && activeIndex >= visibleCount) {
      visibleCount = (Math.floor(activeIndex / BATCH_SIZE) + 1) * BATCH_SIZE;
    }
  });

  const visibleMissions = $derived(sortedMissions.slice(0, visibleCount));
  const optionIds = $derived(visibleMissions.map((mission) => optionId(mission.id)));
  let mountedIds = $state.raw<string[]>([]);
  let mountedSelection = $state<string | null>(null);
  // Publish relationships only after Svelte has mounted the corresponding nodes.
  $effect(() => {
    mountedIds = optionIds;
    mountedSelection = selection.state.selectedId;
  });

  export async function revealActive(focus: boolean) {
    await tick();
    if (!root?.isConnected || document.querySelector('[role="dialog"][aria-modal="true"]')) {
      return;
    }
    const row = root.querySelector<HTMLElement>('[data-active="true"]');
    if (focus) {
      const target = listbox ?? root.querySelector<HTMLElement>('h3');
      target?.focus({ preventScroll: Boolean(listbox) });
    }
    row?.scrollIntoView?.({ block: 'nearest' });
  }

  const hasMore = $derived(visibleCount < sortedMissions.length);
  const remainingCount = $derived(sortedMissions.length - visibleCount);

  function loadMore() {
    visibleCount = Math.min(visibleCount + BATCH_SIZE, sortedMissions.length);
  }

  // IntersectionObserver sentinel for auto-loading
  let sentinelEl: HTMLDivElement | undefined = $state(undefined);

  $effect(() => {
    if (!sentinelEl || !hasMore) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(sentinelEl);
    return () => observer.disconnect();
  });

  if (import.meta.env.DEV) {
    $effect(() => {
      console.debug(
        '[VirtualMissionFeed] missions:',
        missions?.length ?? 0,
        'visible:',
        visibleMissions.length,
        'total:',
        sortedMissions.length
      );
    });
  }
</script>

<div bind:this={root} class="flex flex-col gap-3">
  {#if isLoading && sortedMissions.length === 0}
    {#each Array(3) as _, i (i)}
      <div class="section-card rounded-xl p-4 space-y-3">
        <Skeleton width="58%" height="1.15rem" />
        <Skeleton width="34%" height="0.8rem" />
        <div class="flex gap-2">
          <Skeleton width="3rem" height="1.25rem" variant="circle" />
          <Skeleton width="4rem" height="1.25rem" variant="circle" />
          <Skeleton width="3.5rem" height="1.25rem" variant="circle" />
        </div>
        <Skeleton width="100%" height="3rem" />
      </div>
    {/each}
  {:else if suppressEmptyState && sortedMissions.length === 0}
    <!-- Parent already rendered the operational empty story. Stay silent. -->
  {:else if emptyStory && sortedMissions.length === 0}
    <div data-testid="feed-list-empty">
      <OperationalEmptyState
        title={emptyStory.title}
        description={error && emptyStory.primaryActionId === 'retry-scan'
          ? error
          : emptyStory.description}
        severity={emptyStory.severity}
        statusLabel={emptyStory.statusLabel}
        icon={emptyStory.primaryActionIcon}
        proofLabel="Feed actuel"
        proofValue="0 mission"
        primaryActionLabel={emptyStory.primaryActionLabel}
        primaryActionIcon={emptyStory.primaryActionIcon}
        onPrimaryAction={onEmptyPrimaryAction ?? onStartScan}
      />
    </div>
  {:else if error && sortedMissions.length === 0}
    <OperationalEmptyState
      title="Impossible de récupérer les missions"
      description={error}
      severity="critical"
      statusLabel="Incident"
      icon="triangle-alert"
      proofLabel="Résultat affiché"
      proofValue="0 mission"
      primaryActionLabel="Réessayer le scan"
      primaryActionIcon="refresh-cw"
      secondaryActionLabel={filterActive ? 'Réinitialiser les filtres' : null}
      secondaryActionIcon="filter-x"
      onPrimaryAction={onRetry}
      onSecondaryAction={onClearFilters}
    />
  {:else if sortedMissions.length === 0 && filterActive}
    <OperationalEmptyState
      title={searchQuery.trim()
        ? `Aucune mission pour « ${searchQuery.trim()} »`
        : 'Aucune mission ne correspond à cette décision'}
      description={searchQuery.trim()
        ? 'Des missions sont disponibles, mais aucune ne correspond à cette recherche.'
        : 'Aucune mission ne correspond aux filtres actuels. Élargissez les critères avant de relancer un scan.'}
      severity="attention"
      statusLabel={searchQuery.trim() ? 'Recherche sans résultat' : 'Filtre trop strict'}
      icon="filter-x"
      proofLabel="Résultat filtré"
      proofValue="0 mission"
      primaryActionLabel={searchQuery.trim() ? 'Effacer la recherche' : 'Réinitialiser les filtres'}
      primaryActionIcon="filter-x"
      onPrimaryAction={onClearFilters}
    />
  {:else if sortedMissions.length === 0}
    <!-- No generic never-scanned fallback — `buildFeedStory` owns that copy. -->
  {:else}
    {#if error}
      <div class="section-card rounded-xl flex items-center gap-3 px-4 py-3">
        <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-status-red/10">
          <Icon name="x" size={14} class="text-status-red-text" />
        </div>
        <p class="text-meta leading-relaxed text-text-secondary">{error}</p>
      </div>
    {/if}

    {#if triageProgress?.isInboxZero}
      <InboxZeroCompletionCard
        favoritesCount={triageProgress.favoritesCount}
        totalCount={triageProgress.totalCount}
        {onReviewAll}
        onTriggerScan={onStartScan}
      />
    {/if}

    <div class="mission-list relative">
      <div
        bind:this={listbox}
        role="listbox"
        onfocus={() => {
          listFocused = true;
          if (listbox?.matches(':focus-visible')) {
            void revealActive(false);
          }
        }}
        onblur={() => (listFocused = false)}
        tabindex="0"
        aria-label="Missions"
        aria-owns={mountedIds.join(' ') || undefined}
        aria-activedescendant={mountedIds[activeIndex]}
        class="sr-only"
      ></div>
      {#key stableQueueActive}
        {#each visibleMissions as mission (mission.id)}
          {@const selected = mission.id === selection.state.selectedId}
          <div data-active={mission.id === selection.state.activeId} class:selected>
            <MissionRow
              {mission}
              id={optionId(mission.id)}
              blockId={selected && mountedSelection === mission.id ? blockId : undefined}
              isSeen={seenSet.has(mission.id)}
              profile={userProfile}
              onReadSignal={(signal) => onMissionReadSignal?.(mission.id, signal)}
              onSelect={() => {
                listbox?.focus({ preventScroll: true });
                selection.select(mission.id);
              }}
            />
            {#if selected}
              <MissionWhyBlock
                id={blockId}
                {mission}
                profile={userProfile}
                canFollow={selection.canFollow && !followPending}
                followed={selection.followed}
                hidden={selection.hidden}
                onActivate={selection.activate}
              />
            {/if}
          </div>
        {/each}
      {/key}
    </div>

    <!-- Sentinel for IntersectionObserver auto-loading -->
    {#if hasMore}
      <div bind:this={sentinelEl} class="flex items-center justify-center py-4">
        <button
          class="rounded-full border border-border-light bg-surface-white px-4 py-2 text-meta text-text-secondary transition-all hover:bg-subtle-gray hover:text-text-primary"
          onclick={loadMore}
        >
          Voir {Math.min(BATCH_SIZE, remainingCount)} missions de plus ({remainingCount} restantes)
        </button>
      </div>
    {/if}

    <p class="py-2 text-center text-panel-min text-text-muted shrink-0">
      {visibleMissions.length} sur un total de {sortedMissions.length} mission{sortedMissions.length >
      1
        ? 's'
        : ''} triée{sortedMissions.length > 1 ? 's' : ''} par {sortBy === 'score'
        ? 'pertinence'
        : sortBy === 'date'
          ? 'date'
          : sortBy === 'personalized'
            ? 'préférence'
            : 'TJM'}
    </p>
  {/if}
</div>

<style>
  .selected {
    position: relative;
    border-bottom: 1px solid var(--color-panel-line);
  }

  .selected::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: var(--color-panel-blue);
    pointer-events: none;
  }

  [role='listbox']:focus-visible ~ [data-active='true'] {
    outline: 2px solid var(--color-panel-blue);
    outline-offset: -2px;
  }
</style>
