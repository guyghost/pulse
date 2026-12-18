<script lang="ts">
  import { Icon, type IconName } from '@pulse/ui';
  import { EMPTY_STATE_CONTENT, type EmptySurfaceKind } from '$lib/core/panel';

  const {
    kind,
    onScan,
    onProfile,
    onFilters,
    onShowAll,
  }: {
    kind: EmptySurfaceKind;
    onScan: () => void;
    onProfile: () => void;
    onFilters: () => void;
    onShowAll: () => void;
  } = $props();

  const content = $derived(EMPTY_STATE_CONTENT[kind]);
  const actions = $derived({
    emptyFirstScan: { icon: 'radar', primary: onScan, secondary: onProfile },
    emptyFilters: { icon: 'filter-x', primary: onFilters, secondary: onScan },
    emptyAllReviewed: { icon: 'check', primary: onShowAll, secondary: onScan },
    emptyAll: { icon: 'search', primary: onProfile, secondary: onScan },
  } satisfies Record<
    EmptySurfaceKind,
    { icon: IconName; primary: () => void; secondary: () => void }
  >);
</script>

<section
  class="flex flex-1 flex-col items-center justify-center px-8 pt-8 pb-[72px] text-center"
  data-testid="feed-list-empty"
>
  <div
    class="mb-4 grid size-14 place-items-center rounded-2xl {kind === 'emptyAllReviewed'
      ? 'bg-grade-a-bg text-grade-a-ink'
      : 'bg-page-canvas text-panel-ink-secondary'}"
  >
    <Icon name={actions[kind].icon} size={26} />
  </div>
  <h2 tabindex="-1" class="text-[17px] leading-[23px] font-[650] tracking-tight text-text-primary">
    {content.title}
  </h2>
  <p class="mt-1.5 max-w-[300px] text-body leading-[19px] text-text-subtle">{content.text}</p>
  <div class="mt-5 flex w-full max-w-[300px] flex-col gap-2 font-semibold">
    <button
      type="button"
      class="min-h-11 rounded-[9px] bg-blueprint-blue-strong px-3 text-sm text-white"
      onclick={actions[kind].primary}
    >
      {content.primaryAction}
    </button>
    <button
      type="button"
      class="min-h-9 rounded-[9px] border border-border-control px-3 text-body text-text-primary hover:bg-page-canvas"
      onclick={actions[kind].secondary}
    >
      {content.secondaryAction}
    </button>
  </div>
  {#if kind === 'emptyFirstScan'}
    <p class="mt-3.5 text-panel-min text-text-subtle">Chaque mission reçoit une note de A à F.</p>
  {/if}
</section>
