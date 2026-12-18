<script lang="ts">
  import { panelText, panelTitle } from '$lib/core/panel/panel-row';
  import { tick } from 'svelte';
  import { fly } from 'svelte/transition';
  import { quartOut } from 'svelte/easing';
  import { Icon } from '@pulse/ui';
  import type { Mission } from '$lib/core/types/mission';
  import { formatTJM } from '$lib/core/utils/format';

  type ArrivalStackState = 'empty' | 'collapsed' | 'open' | 'refreshing' | 'refresh-error';

  const {
    count,
    comparisonHeight = 0,
    missions = [],
    state: stackState = 'collapsed',
    visible = true,
    expanded,
    errorMessage = null,
    onOpen,
    onClose,
    onRefresh,
  }: {
    count: number;
    comparisonHeight?: number;
    missions?: Mission[];
    state?: ArrivalStackState;
    visible?: boolean;
    expanded?: boolean;
    errorMessage?: string | null;
    onOpen?: () => void;
    onClose?: () => void;
    onRefresh?: () => void;
  } = $props();

  let triggerElement: HTMLButtonElement | undefined = $state();
  let drawerHeading: HTMLHeadingElement | undefined = $state();
  let wasExpanded = false;

  const boundedCount = $derived(Math.max(0, count));
  const layerIndexes = $derived(Array.from({ length: Math.min(3, boundedCount) }));
  const previews = $derived(missions.slice(0, 3));
  const isExpanded = $derived(
    stackState === 'open' ||
      stackState === 'refreshing' ||
      (stackState === 'refresh-error' && (expanded ?? true))
  );
  const isRefreshing = $derived(stackState === 'refreshing');
  const countLabel = $derived(
    boundedCount === 1
      ? '1 nouvelle mission arrivée'
      : `${boundedCount} nouvelles missions arrivées`
  );
  const refreshLabel = $derived(
    boundedCount === 1
      ? 'Actualiser la file avec la mission'
      : `Actualiser la file avec les ${boundedCount} missions`
  );

  $effect(() => {
    if (isExpanded && !wasExpanded) {
      drawerHeading?.focus();
    } else if (!isExpanded && wasExpanded) {
      void tick().then(() => triggerElement?.focus());
    }
    wasExpanded = isExpanded;
  });

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !isExpanded || isRefreshing) {
      return;
    }
    event.preventDefault();
    onClose?.();
  }

  function remoteLabel(remote: Mission['remote']): string {
    if (remote === 'full') {
      return 'Remote';
    }
    if (remote === 'hybrid') {
      return 'Hybride';
    }
    if (remote === 'onsite') {
      return 'Sur site';
    }
    return 'Mode non précisé';
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if visible}
  <aside
    class="mission-arrival-stack fixed inset-x-4 z-40 mx-auto max-w-lg"
    style:--comparison-height="{comparisonHeight}px"
    data-testid="mission-arrival-stack"
    aria-label="Nouvelles missions en attente"
  >
    {#if isExpanded}
      <section
        class="overflow-hidden rounded-xl border border-border-light bg-surface-white shadow-lg"
        aria-labelledby="arrival-drawer-title"
        transition:fly={{ y: 6, duration: 180, easing: quartOut }}
      >
        <div class="flex items-start justify-between gap-4 border-b border-border-light px-4 py-3">
          <div class="min-w-0">
            <p class="mb-1 eyebrow eyebrow--strong eyebrow--blue">En attente</p>
            <h2
              id="arrival-drawer-title"
              class="text-body-lg font-semibold text-text-primary outline-none"
              data-testid="arrival-drawer-heading"
              tabindex="-1"
              bind:this={drawerHeading}
            >
              {countLabel}
            </h2>
            <p class="mt-1 text-meta leading-5 text-text-subtle">
              Votre position de lecture reste en place jusqu’à l’actualisation.
            </p>
          </div>

          <button
            type="button"
            class="grid size-9 shrink-0 place-items-center rounded-lg text-text-subtle transition-colors hover:bg-subtle-gray hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blueprint-blue disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-text-subtle"
            aria-label="Fermer les nouvelles arrivées"
            disabled={isRefreshing}
            onclick={() => onClose?.()}
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <div class="max-h-[min(48vh,20rem)] overflow-y-auto px-4 py-2">
          {#if previews.length > 0}
            <ul class="divide-y divide-border-light" aria-label="Aperçu des nouvelles missions">
              {#each previews as mission (mission.id)}
                <li class="py-3" data-testid="arrival-preview">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <p class="truncate text-body-lg font-medium text-text-primary">
                        {panelTitle(mission.title)}
                      </p>
                      <p class="mt-1 truncate text-meta text-text-subtle">
                        {panelText(mission.client ?? '') || mission.source} · {remoteLabel(
                          mission.remote
                        )}
                      </p>
                    </div>
                    {#if mission.tjm !== null}
                      <span
                        class="shrink-0 text-meta font-semibold tabular-nums text-text-secondary"
                      >
                        {formatTJM(mission.tjm)}
                      </span>
                    {/if}
                  </div>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="py-4 text-meta leading-5 text-text-subtle">
              Les aperçus seront disponibles à la fin de la collecte.
            </p>
          {/if}
        </div>

        {#if stackState === 'refresh-error'}
          <p
            class="mx-4 mb-3 rounded-lg bg-status-red/10 px-3 py-2 text-meta text-status-red-text"
            role="alert"
          >
            {errorMessage ?? 'Impossible d’actualiser la file. Réessayez.'}
          </p>
        {/if}

        <div class="border-t border-border-light p-3">
          <button
            type="button"
            class="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-blueprint-blue-strong px-4 py-2.5 text-body-lg font-semibold text-white transition-colors hover:bg-blueprint-blue-strong/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blueprint-blue disabled:cursor-wait disabled:opacity-60"
            aria-label={isRefreshing ? 'Actualisation de la file en cours' : refreshLabel}
            disabled={isRefreshing}
            onclick={() => onRefresh?.()}
          >
            <Icon
              name={isRefreshing ? 'loader-2' : 'refresh-cw'}
              size={15}
              class={isRefreshing ? 'animate-spin' : ''}
            />
            {isRefreshing ? 'Actualisation…' : refreshLabel}
          </button>
        </div>
      </section>
    {:else}
      <div class="relative h-[4.75rem]">
        {#each layerIndexes as _, index (index)}
          <div
            class="absolute inset-x-0 h-14 rounded-xl border border-border-light bg-surface-white"
            class:top-0={index === 0}
            class:top-1.5={index === 1}
            class:top-3={index === 2}
            style={`z-index: ${layerIndexes.length - index}`}
            aria-hidden="true"
            data-testid="arrival-stack-layer"
          ></div>
        {/each}

        <button
          type="button"
          class="absolute inset-x-0 top-3 z-10 flex min-h-14 items-center gap-3 rounded-xl border border-border-light bg-surface-white px-4 text-left shadow-md transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blueprint-blue"
          aria-label={`Ouvrir les ${countLabel}`}
          onclick={() => onOpen?.()}
          bind:this={triggerElement}
        >
          <span
            class="grid size-9 shrink-0 place-items-center rounded-lg bg-blueprint-blue/10 text-blueprint-blue"
          >
            <Icon name="layers" size={17} />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-meta font-semibold text-text-primary">Nouvelles arrivées</span>
            <span class="mt-0.5 block truncate text-caption text-text-subtle">
              Prêtes à rejoindre votre file
            </span>
          </span>
          <span
            class="rounded-md bg-blueprint-blue-strong px-2 py-1 text-meta font-semibold tabular-nums text-white"
            aria-hidden="true"
          >
            +{boundedCount}
          </span>
          <Icon name="chevron-up" size={15} class="text-text-subtle" />
        </button>
      </div>
    {/if}
  </aside>
{/if}

<style>
  .mission-arrival-stack {
    bottom: calc(34px + var(--comparison-height, 0px) + 14px);
  }

  @media (prefers-reduced-motion: reduce) {
    .mission-arrival-stack,
    .mission-arrival-stack * {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
</style>
