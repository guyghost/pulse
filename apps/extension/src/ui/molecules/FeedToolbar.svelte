<script lang="ts">
  import { Icon } from '@pulse/ui';
  import SearchInput from './SearchInput.svelte';

  /* eslint-disable prefer-const -- Svelte bindings require a mutable destructuring declaration. */
  let {
    searchQuery,
    searchInputRef = $bindable(null),
    filterTrigger = $bindable(null),
    activeFilterCount,
    showFilters,
    showAdvancedControls,
    scanEnabled,
    canStopScan,
    onSearch,
    onToggleFilters,
    onRefresh,
    onToggleDetails,
  }: {
    searchQuery: string;
    searchInputRef?: HTMLInputElement | null;
    filterTrigger?: HTMLButtonElement | null;
    activeFilterCount: number;
    showFilters: boolean;
    showAdvancedControls: boolean;
    scanEnabled: boolean;
    canStopScan: boolean;
    onSearch: (query: string) => void;
    onToggleFilters: () => void;
    onRefresh: () => void;
    onToggleDetails: () => void;
  } = $props();
  /* eslint-enable prefer-const */

  let search: { clear: () => void };
  export function clearSearch() {
    search.clear();
  }

  const control =
    'inline-flex h-9 shrink-0 items-center justify-center rounded-[9px] border border-border-control text-body font-medium hover:bg-page-canvas';
</script>

<div class="flex items-center gap-2" data-testid="feed-toolbar">
  <SearchInput
    bind:this={search}
    variant="toolbar"
    placeholder="Rechercher une mission…"
    value={searchQuery}
    {onSearch}
    bind:inputRef={searchInputRef}
  />
  <button
    type="button"
    bind:this={filterTrigger}
    class="{control} gap-1.5 px-3"
    onclick={onToggleFilters}
    aria-expanded={showFilters}
    aria-controls={showFilters ? 'filter-panel' : undefined}
    aria-label={showFilters ? 'Masquer les filtres' : 'Afficher les filtres'}
    aria-describedby={activeFilterCount ? 'feed-filter-count' : undefined}
  >
    <Icon name="list-filter" size={16} /> Filtres
    {#if activeFilterCount}
      <span
        id="feed-filter-count"
        class="rounded-full bg-text-primary px-1.5 text-panel-min leading-[18px] text-surface-white"
      >
        {activeFilterCount}<span class="sr-only">
          filtre{activeFilterCount > 1 ? 's actifs' : ' actif'}
        </span>
      </span>
    {/if}
  </button>
  <button
    type="button"
    class="{control} w-9 disabled:opacity-50"
    onclick={onRefresh}
    disabled={!scanEnabled}
    aria-label={canStopScan ? 'Stopper le scan en cours' : 'Actualiser'}
  >
    <Icon name={canStopScan ? 'square' : 'refresh-cw'} size={16} />
  </button>
  <button
    type="button"
    class="{control} w-9 aria-expanded:bg-panel-blue-tint"
    onclick={onToggleDetails}
    aria-expanded={showAdvancedControls}
    aria-label={showAdvancedControls
      ? 'Masquer les détails opérationnels'
      : 'Afficher les détails opérationnels'}
  >
    <Icon name="activity" size={17} />
  </button>
</div>
