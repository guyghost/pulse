<script lang="ts">
  import { Icon } from '@pulse/ui';

  const {
    completion = 0,
    missingItems = [],
    onSetupProfile,
    onDismiss,
  }: {
    completion?: number;
    missingItems?: string[];
    onSetupProfile: () => void;
    onDismiss: () => void;
  } = $props();

  const missingSummary = $derived.by(() => {
    if (missingItems.length === 0) {
      return 'Tes critères principaux sont prêts pour classer les missions.';
    }

    const visibleItems = missingItems.slice(0, 2).join(', ');
    const remainingCount = missingItems.length - 2;
    return remainingCount > 0
      ? `${visibleItems} + ${remainingCount} autre${remainingCount > 1 ? 's' : ''}`
      : visibleItems;
  });
</script>

<div
  class="mx-4 mb-3 flex items-center gap-3 rounded-xl border border-blueprint-blue/20
           bg-blueprint-blue/8 px-4 py-3"
  role="status"
>
  <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blueprint-blue/15">
    <Icon name="star" size={16} class="text-blueprint-blue" />
  </div>

  <div class="min-w-0 flex-1">
    <p class="text-meta font-semibold text-text-primary">
      {completion >= 100 ? 'Profil complet' : 'Profil incomplet · affine tes résultats'}
    </p>
    <p class="text-panel-min leading-4 text-text-secondary">
      {missingItems.length ? `À compléter · ${missingSummary}` : missingSummary}
    </p>
  </div>

  <div class="flex shrink-0 items-center gap-1">
    <button
      class="rounded-lg border border-blueprint-blue/30 bg-blueprint-blue/15 px-3 py-1.5
               text-panel-min font-medium text-blueprint-blue-on-tint transition-colors hover:bg-blueprint-blue/25"
      onclick={onSetupProfile}
    >
      Compléter
    </button>
    <button
      class="flex h-7 w-7 items-center justify-center rounded-lg text-text-muted
               transition-colors hover:bg-subtle-gray hover:text-text-secondary"
      onclick={onDismiss}
      aria-label="Ignorer"
    >
      <Icon name="x" size={14} />
    </button>
  </div>
</div>
