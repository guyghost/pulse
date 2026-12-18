<script lang="ts">
  import {
    buildWhyBlock,
    VIEW_SHEET_LINK,
    type WhyControl,
    type WhyProfile,
  } from '$lib/core/panel';
  import { PLATFORMS } from '$lib/core/panel/panel-row';
  import type { Mission } from '$lib/core/types/mission';
  import PanelGradeBadge from '../atoms/PanelGradeBadge.svelte';

  const {
    id,
    mission,
    profile,
    canFollow,
    followed,
    hidden,
    onActivate,
  }: {
    id: string;
    mission: Mission;
    profile: WhyProfile | null;
    canFollow: boolean;
    followed: boolean;
    hidden: boolean;
    onActivate: (control: WhyControl) => void;
  } = $props();

  const why = $derived(buildWhyBlock(mission, profile));
  const secondary =
    'inline-flex min-h-8 items-center gap-1 rounded-md border border-border-control bg-surface-white px-2 font-medium hover:bg-page-canvas disabled:cursor-not-allowed disabled:text-text-subtle';
</script>

<div
  {id}
  role="region"
  aria-labelledby={`${id}-title`}
  class="bg-panel-selected px-4 pb-3 text-panel-min [overflow-wrap:anywhere]"
>
  <h2 id={`${id}-title`} class="mb-2 text-body-lg font-semibold">{why.title}</h2>
  {#if why.kind === 'criteria'}
    <dl class="grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-1.5">
      {#each why.lines as line (line.criterion)}
        <dt class="font-medium">{line.label}</dt>
        <dd class="flex items-baseline gap-2 text-panel-ink-secondary">
          <PanelGradeBadge grade={line.grade} compact />
          <span>{line.sentence}</span>
        </dd>
      {/each}
    </dl>
  {:else}
    <p>{why.message}</p>
  {/if}
  {#if why.semanticReason}
    <p class="mt-2 text-panel-ink-secondary">{why.semanticReason}</p>
  {/if}
  {#if why.disclaimer}
    <p class="mt-2 text-[var(--color-panel-muted)]">{why.disclaimer}</p>
  {/if}
  <div class="mt-3 flex flex-wrap items-center gap-1.5">
    <button
      type="button"
      data-why-control="openAnnouncement"
      class="min-h-8 rounded-md bg-blueprint-blue-strong px-2 font-semibold text-white hover:underline"
      onclick={() => onActivate('openAnnouncement')}
    >
      Ouvrir sur {PLATFORMS[mission.source]}
    </button>
    <button
      type="button"
      data-why-control="follow"
      aria-keyshortcuts="S"
      class={secondary}
      disabled={!canFollow}
      onclick={() => onActivate('follow')}
    >
      {followed ? 'Suivie' : 'Suivre'} <kbd aria-hidden="true">S</kbd>
    </button>
    <button
      type="button"
      data-why-control="dismiss"
      aria-keyshortcuts="X"
      class={secondary}
      onclick={() => onActivate('dismiss')}
    >
      {hidden ? 'Restaurer' : 'Écarter'} <kbd aria-hidden="true">X</kbd>
    </button>
    <button
      type="button"
      role="link"
      aria-haspopup="dialog"
      data-why-control="viewSheet"
      class="ml-auto min-h-8 font-medium text-[var(--color-panel-blue-text)] hover:underline"
      onclick={() => onActivate('viewSheet')}
    >
      {VIEW_SHEET_LINK.label}
    </button>
  </div>
</div>

<style>
  kbd {
    font: inherit;
    color: var(--color-panel-muted);
  }
</style>
