<script lang="ts">
  import { segmentLabel, type PanelSegment } from '$lib/core/panel';

  const {
    segment,
    count,
    onChange,
  }: {
    segment: PanelSegment;
    count: number | null;
    onChange: (segment: PanelSegment) => void;
  } = $props();

  const segments: PanelSegment[] = ['toReview', 'all'];

  function navigate(event: KeyboardEvent & { currentTarget: HTMLButtonElement }) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }
    event.preventDefault();
    const tab = event.currentTarget;
    const next = tab.nextElementSibling ?? tab.previousElementSibling;
    if (next instanceof HTMLButtonElement) {
      next.focus();
      next.click();
    }
  }
</script>

<div role="tablist" aria-label="Missions" class="mb-2 flex rounded-[9px] bg-page-canvas p-[3px]">
  {#each segments as item (item)}
    <button
      type="button"
      role="tab"
      id={`feed-tab-${item}`}
      aria-controls="feed-results"
      aria-selected={segment === item}
      tabindex={segment === item ? 0 : -1}
      class="h-[30px] flex-1 rounded-[7px] border border-transparent text-body font-medium text-panel-ink-secondary aria-selected:border-[var(--color-panel-line)] aria-selected:bg-surface-white aria-selected:font-semibold aria-selected:text-text-primary aria-selected:shadow-sm dark:aria-selected:bg-subtle-gray"
      onclick={() => onChange(item)}
      onkeydown={navigate}
    >
      {segmentLabel(item, count)}
    </button>
  {/each}
</div>
