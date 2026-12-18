<script lang="ts">
  import { Icon, type IconName } from '@pulse/ui';
  import type { Mission } from '$lib/core/types/mission';
  import type { ApplicationStatus } from '$lib/core/types/tracking';
  import { onDestroy } from 'svelte';
  import { createLinkCopyController } from '$lib/state/link-copy.svelte';
  import { panelText, panelTitle } from '$lib/core/panel/panel-row';
  import { STATUS_LABELS, VALID_TRANSITIONS } from '$lib/core/types/tracking';
  import { getMissionGrade, getMissionScore } from '$lib/core/scoring/mission-grade';
  import { safeSemanticReason } from '$lib/core/panel';
  import { scoreToGrade } from '$lib/core/types/score';
  import { formatTJM } from '$lib/core/utils/format';
  import { modalFocus, requestModalClose } from '$lib/shell/ui/modal-focus';
  import OperationalStoryCard, {
    type OperationalEvidence,
  } from '../molecules/OperationalStoryCard.svelte';

  const {
    mission,
    isFavorite = false,
    isFavoritePending = false,
    onToggleFavorite,
    onCopyLink,
    feedback = null,
    onFeedback,
    onStatusTransition,
    isCompared = false,
    compareDisabled = false,
    isHidden = false,
    trackingStatus = null,
    trackingUpdatedAt = null,
    trackingState = 'loading',
    trackingError = null,
    onClose,
    onOpenLink,
    onToggleCompare,
    onHide,
    onSelectForTracking,
    onRetryTracking,
    onFastApply,
    onConfirmApplied,
    statusPending = false,
    onCopyPitch,
    copyPitchStatus = 'idle' as 'idle' | 'copying' | 'copied' | 'error',
  }: {
    mission: Mission;
    isFavorite?: boolean;
    isFavoritePending?: boolean;
    onToggleFavorite?: () => void;
    onCopyLink?: (id: string) => void;
    feedback?: 'relevant' | 'off-target' | null;
    onFeedback?: (value: 'relevant' | 'off-target' | null) => void;
    onStatusTransition?: (status: ApplicationStatus) => void;
    isCompared?: boolean;
    compareDisabled?: boolean;
    isHidden?: boolean;
    trackingStatus?: ApplicationStatus | null;
    trackingUpdatedAt?: number | null;
    trackingState?: 'idle' | 'loading' | 'loaded' | 'error';
    trackingError?: string | null;
    onClose?: () => void;
    onOpenLink?: (url: string) => void;
    onToggleCompare?: () => void;
    onHide?: () => void;
    onSelectForTracking?: () => void;
    onRetryTracking?: () => void;
    /** 1-click fast apply (DAO #211) */
    onFastApply?: () => void;
    onConfirmApplied?: () => void;
    statusPending?: boolean;
    /** 1-click pitch copy callback (DAO #211) */
    onCopyPitch?: () => void;
    /** Transient status of the pitch copy action (DAO #211) */
    copyPitchStatus?: 'idle' | 'copying' | 'copied' | 'error';
  } = $props();

  const feedbackOptions = ['relevant', 'off-target'] as const;
  const linkCopy = createLinkCopyController();
  onDestroy(() => linkCopy.dispose());

  async function copyLink() {
    const { id, url } = mission;
    if (await linkCopy.copy(url)) {
      onCopyLink?.(id);
    }
  }

  let modalRoot = $state<HTMLElement | null>(null);
  let dialogElement = $state<HTMLElement | null>(null);
  // Kebab disclosure — UI-local state, see models/drawer-footer-actions.model.md
  let actionsMenuOpen = $state(false);
  let kebabButton = $state<HTMLButtonElement | null>(null);
  let actionsMenuElement = $state<HTMLElement | null>(null);

  function toggleActionsMenu(): void {
    actionsMenuOpen = !actionsMenuOpen;
  }

  function closeActionsMenu(): void {
    actionsMenuOpen = false;
    kebabButton?.focus();
  }

  $effect(() => {
    if (!actionsMenuOpen) {
      return;
    }
    // Move keyboard focus into the disclosure as soon as it opens.
    actionsMenuElement?.querySelector<HTMLElement>('button:not([disabled])')?.focus();
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement;
      if (!target.closest('[data-actions-menu]')) {
        actionsMenuOpen = false;
        // Keep keyboard flow predictable inside the modal: if the outside
        // click landed on nothing focusable, hand focus back to the kebab.
        if (
          !target.closest('button, a, input, select, textarea, [tabindex]:not([tabindex="-1"])')
        ) {
          kebabButton?.focus();
        }
      }
    }
    document.addEventListener('click', handleClickOutside);
    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  });

  function handleClose(): void {
    if (!requestModalClose(modalRoot, 'explicit')) {
      onClose?.();
    }
  }

  type MissionFact = {
    label: string;
    value: string;
    icon: IconName;
  };

  const score = $derived(getMissionScore(mission) ?? 0);
  const missionGrade = $derived(getMissionGrade(mission));
  const semanticReason = $derived(
    safeSemanticReason(mission.scoreBreakdown?.semanticReason ?? mission.semanticReason)
  );
  const criteria = $derived(mission.scoreBreakdown?.criteria ?? null);
  const formattedStartDate = $derived(formatMissionDate(mission.startDate));
  const formattedPublishedAt = $derived(formatMissionDate(mission.publishedAt));
  const visibleStack = $derived(mission.stack.slice(0, 10).map(panelText).filter(Boolean));
  const missionFacts = $derived<MissionFact[]>([
    {
      label: 'Client',
      value: mission.client || 'Non précisé',
      icon: 'briefcase',
    },
    {
      label: 'Zone',
      value: mission.location || 'Non précisée',
      icon: 'radar',
    },
    {
      label: 'Durée',
      value: mission.duration || 'Non précisée',
      icon: 'clock',
    },
    {
      label: 'Début',
      value: formattedStartDate ?? 'Non précisé',
      icon: 'calendar-clock',
    },
  ]);
  const storyEvidence = $derived<OperationalEvidence[]>([
    {
      label: 'Note',
      value: missionGrade ?? 'Non notée',
      icon: 'target',
      severity: score >= 80 ? 'success' : score >= 60 ? 'attention' : 'neutral',
    },
    {
      label: 'TJM',
      value: mission.tjm !== null ? formatTJM(mission.tjm) : 'À vérifier',
      icon: 'badge-euro',
      severity: mission.tjm !== null ? 'success' : 'attention',
    },
    {
      label: 'Source',
      value: mission.source,
      icon: 'database',
      severity: 'neutral',
    },
  ]);

  const story = $derived.by(() => {
    if (score >= 80) {
      return {
        severity: 'success' as const,
        statusLabel: 'Prioritaire',
        title: 'Cette mission mérite une qualification rapide',
        description:
          'La note globale indique un bon alignement. Vérifiez les points faibles ci-dessous avant de postuler.',
      };
    }

    if ((criteria?.tjm ?? 100) < 60) {
      return {
        severity: 'attention' as const,
        statusLabel: 'À négocier',
        title: 'Le principal risque est le TJM',
        description:
          'Gardez cette mission si le client ou le contexte compense, sinon priorisez une opportunité mieux alignée.',
      };
    }

    return {
      severity: score >= 60 ? ('attention' as const) : ('neutral' as const),
      statusLabel: score >= 60 ? 'À comparer' : 'Faible priorité',
      title: score >= 60 ? 'Mission à comparer avant action' : 'Mission à garder en observation',
      description:
        'Utilisez le détail des critères pour comprendre pourquoi elle ne remonte pas plus haut.',
    };
  });

  const scoreLines = $derived(
    criteria
      ? [
          { label: 'Compétences', value: criteria.stack },
          { label: 'TJM', value: criteria.tjm },
          { label: 'Localisation', value: criteria.location },
          { label: 'Mode de travail', value: criteria.remote },
        ]
      : []
  );

  const trackingReady = $derived(trackingState === 'loaded');
  const canSelectForTracking = $derived(
    trackingReady && (trackingStatus === null || trackingStatus === 'detected')
  );
  const trackingBadgeLabel = $derived(
    trackingState === 'error'
      ? 'Suivi indisponible'
      : trackingState === 'loading'
        ? 'Chargement du suivi'
        : trackingStatus
          ? STATUS_LABELS[trackingStatus]
          : 'Non suivie'
  );
  const trackingActionLabel = $derived(
    trackingState === 'error'
      ? 'Réessayer le suivi'
      : trackingState === 'loading'
        ? 'Chargement du suivi'
        : canSelectForTracking
          ? 'Suivre'
          : `Suivi: ${STATUS_LABELS[trackingStatus ?? 'detected']}`
  );
  const trackingUpdatedLabel = $derived(formatTrackingTimestamp(trackingUpdatedAt));

  function formatTrackingTimestamp(timestamp: number | null | undefined): string | null {
    if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) {
      return null;
    }

    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  }

  function formatMissionDate(value: string | null | undefined): string | null {
    if (!value) {
      return null;
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  }

  function handleSelectForTracking(): void {
    if (trackingState === 'error') {
      onRetryTracking?.();
      return;
    }
    if (!canSelectForTracking) {
      return;
    }
    onSelectForTracking?.();
  }

  function handleToggleCompare(): void {
    if (compareDisabled && !isCompared) {
      return;
    }
    onToggleCompare?.();
  }

  function handleOpenForTracking(): void {
    if (onFastApply) {
      onFastApply();
    } else {
      onOpenLink?.(mission.url);
    }
  }

  function handleCopyPitch(): void {
    onCopyPitch?.();
  }
</script>

<div
  bind:this={modalRoot}
  use:modalFocus={{
    surface: 'mission_investigation',
    variant: 'investigation',
    ownerScopePath: ['feed', 'mission_investigation'],
    onBeforeClose: (reason) => {
      if (reason === 'escape' && actionsMenuOpen) {
        closeActionsMenu();
        return 'rejected';
      }
      onClose?.();
      return 'accepted';
    },
    onRejected: () => onClose?.(),
  }}
  class="panel-026-typography fixed inset-0 z-50 bg-page-canvas"
  role="presentation"
>
  <div
    bind:this={dialogElement}
    class="absolute inset-0 flex w-full flex-col bg-page-canvas"
    role="dialog"
    tabindex="-1"
    aria-label="Investigation mission"
  >
    <div
      class="shrink-0 border-b border-border-light bg-surface-white/92 px-4 py-4 sm:px-6 lg:px-8"
    >
      <div class="mx-auto flex w-full max-w-6xl items-start justify-between gap-4">
        <div class="min-w-0 flex-1">
          <p class="eyebrow eyebrow--strong">Investigation</p>
          <h2 class="mt-1 max-w-4xl text-heading-lg font-semibold leading-tight text-text-primary">
            {panelTitle(mission.title)}
          </h2>
          <div class="mt-3 flex flex-wrap gap-2">
            <span
              class="inline-flex items-center gap-1 rounded-lg border border-border-light bg-page-canvas px-2.5 py-1 text-panel-min font-medium text-text-secondary"
            >
              <Icon name="database" size={12} />
              {mission.source}
            </span>
            <span
              class="inline-flex items-center gap-1 rounded-lg border border-border-light bg-page-canvas px-2.5 py-1 text-panel-min font-medium text-text-secondary"
            >
              <Icon name="badge-euro" size={12} />
              {mission.tjm !== null ? formatTJM(mission.tjm) : 'TJM à vérifier'}
            </span>
            {#if formattedPublishedAt}
              <span
                class="inline-flex items-center gap-1 rounded-lg border border-border-light bg-page-canvas px-2.5 py-1 text-panel-min font-medium text-text-secondary"
              >
                <Icon name="calendar-clock" size={12} />
                Publiée {formattedPublishedAt}
              </span>
            {/if}
          </div>
        </div>
        <button
          type="button"
          class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-subtle-gray hover:text-text-primary"
          onclick={handleClose}
          aria-label="Fermer l'investigation"
          data-modal-close
        >
          <Icon name="x" size={18} />
        </button>
      </div>
    </div>

    <div class="flex-1 overflow-y-auto px-4 py-4 sm:px-6 lg:px-8">
      <div
        class="mx-auto grid w-full max-w-6xl gap-4 lg:grid-cols-[minmax(20rem,0.85fr)_minmax(0,1.15fr)] lg:items-start"
      >
        <div class="space-y-4 lg:sticky lg:top-4">
          <OperationalStoryCard
            eyebrow="Décision"
            title={story.title}
            description={story.description}
            severity={story.severity}
            statusLabel={story.statusLabel}
            evidence={storyEvidence}
            primaryActionLabel="Ouvrir la mission"
            primaryActionIcon="external-link"
            onPrimaryAction={() => onOpenLink?.(mission.url)}
          />

          <section
            class="section-card-strong rounded-xl p-4 sm:p-5"
            aria-label="Actions rapides mission"
          >
            <div class="flex items-start justify-between gap-3">
              <div>
                <h3 class="text-subheading font-semibold text-text-primary">
                  Transformer la décision
                </h3>
                <p class="mt-1 text-body-lg leading-6 text-text-subtle">
                  Gardez le contrôle avant de sortir vers la plateforme source.
                </p>
              </div>
              <div class="shrink-0 text-right">
                <span
                  class="inline-flex rounded-lg border border-border-light bg-page-canvas px-2.5 py-1.5 text-panel-min font-medium text-text-subtle"
                >
                  {trackingBadgeLabel}
                </span>
                {#if trackingReady && trackingUpdatedLabel}
                  <p class="mt-1 text-panel-min text-text-muted">Modifié {trackingUpdatedLabel}</p>
                {/if}
              </div>
            </div>

            <div class="mt-4 flex flex-wrap items-stretch gap-2" data-actions-menu>
              <button
                type="button"
                class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-control px-3 text-body font-medium aria-pressed:text-link-secondary"
                aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                aria-pressed={isFavorite}
                disabled={isFavoritePending}
                onclick={onToggleFavorite}
              >
                <Icon name="star" size={16} filled={isFavorite} /> Favori
              </button>
              <button
                type="button"
                class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-control px-3 text-body font-medium"
                onclick={copyLink}
              >
                <Icon name={linkCopy.status === 'copied' ? 'check' : 'link'} size={16} />
                <span aria-live="polite">
                  {linkCopy.status === 'copied'
                    ? 'Lien copié'
                    : linkCopy.status === 'error'
                      ? 'Copie impossible'
                      : 'Copier le lien'}
                </span>
              </button>
              <button
                type="button"
                class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-blueprint-blue/25 bg-blueprint-blue/8 px-3 text-body-lg font-semibold text-blueprint-blue transition-colors hover:border-blueprint-blue/40 hover:bg-blueprint-blue/12 disabled:cursor-not-allowed disabled:opacity-45"
                onclick={handleSelectForTracking}
                disabled={statusPending || (!canSelectForTracking && trackingState !== 'error')}
                aria-label={trackingActionLabel}
              >
                <Icon name="list-checks" size={14} />
                {trackingActionLabel}
              </button>
              <button
                type="button"
                class="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border-light bg-surface-white px-3.5 text-body-lg font-medium text-text-primary transition-colors hover:bg-subtle-gray hover:text-blueprint-blue-on-tint"
                onclick={handleCopyPitch}
                aria-label="Copier l'accroche personnalisée"
                data-testid="drawer-copy-pitch-btn"
              >
                <Icon
                  name={copyPitchStatus === 'copied'
                    ? 'check'
                    : copyPitchStatus === 'error'
                      ? 'x-circle'
                      : 'sparkles'}
                  size={14}
                  class={copyPitchStatus === 'copied'
                    ? 'text-[var(--color-grade-a-ink)]'
                    : copyPitchStatus === 'error'
                      ? 'text-status-red-text'
                      : 'text-blueprint-blue'}
                />
                <span>
                  {copyPitchStatus === 'copied' ? 'Accroche copiée !' : 'Copier l’accroche'}
                </span>
              </button>
              <button
                type="button"
                class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-blueprint-blue px-3 text-body-lg font-semibold text-surface-white transition-colors hover:bg-blueprint-blue/90"
                disabled={statusPending}
                onclick={handleOpenForTracking}
                data-testid="drawer-fast-apply-btn"
              >
                <Icon name="send" size={14} />
                Ouvrir pour postuler
              </button>
              {#if onConfirmApplied && (trackingStatus === null || trackingStatus === 'detected' || trackingStatus === 'selected' || trackingStatus === 'application_prepared')}
                <button
                  type="button"
                  class="soft-ring min-h-11 rounded-lg border border-blueprint-blue/30 px-3 text-panel-min"
                  disabled={statusPending}
                  onclick={onConfirmApplied}
                >
                  J’ai envoyé ma candidature
                </button>
              {/if}
              <div class="relative ml-auto">
                <button
                  type="button"
                  bind:this={kebabButton}
                  class="inline-flex h-11 w-10 items-center justify-center rounded-lg border border-border-light bg-surface-white text-text-muted transition-colors hover:bg-subtle-gray hover:text-text-primary"
                  onclick={toggleActionsMenu}
                  aria-haspopup="menu"
                  aria-expanded={actionsMenuOpen}
                  aria-label="Plus d'actions"
                >
                  <Icon name="more-vertical" size={16} />
                </button>
                {#if actionsMenuOpen}
                  <div
                    bind:this={actionsMenuElement}
                    class="absolute right-0 top-full z-50 mt-2 w-52 rounded-lg border border-border-light bg-surface-white p-1.5 shadow-xl"
                    role="menu"
                    tabindex="-1"
                    aria-label="Actions secondaires"
                  >
                    <button
                      type="button"
                      class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-body-lg text-text-primary transition-colors hover:bg-subtle-gray"
                      onclick={() => {
                        closeActionsMenu();
                        handleCopyPitch();
                      }}
                      role="menuitem"
                    >
                      <Icon name="sparkles" size={14} class="text-blueprint-blue" />
                      Copier l’accroche IA
                    </button>
                    <button
                      type="button"
                      class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-body-lg text-text-primary transition-colors hover:bg-subtle-gray disabled:cursor-not-allowed disabled:opacity-45 {isCompared
                        ? 'text-blueprint-blue'
                        : ''}"
                      onclick={() => {
                        closeActionsMenu();
                        handleToggleCompare();
                      }}
                      disabled={compareDisabled && !isCompared}
                      role="menuitemcheckbox"
                      aria-checked={isCompared}
                    >
                      <Icon name="git-compare-arrows" size={14} />
                      {isCompared ? 'Retirer comparaison' : 'Comparer'}
                    </button>
                    <button
                      type="button"
                      class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-body-lg text-text-primary transition-colors hover:bg-subtle-gray hover:text-status-red-text"
                      onclick={() => {
                        closeActionsMenu();
                        onHide?.();
                      }}
                      role="menuitemcheckbox"
                      aria-checked={isHidden}
                    >
                      <Icon name={isHidden ? 'eye' : 'x-circle'} size={14} />
                      {isHidden ? 'Restaurer' : 'Masquer'}
                    </button>
                  </div>
                {/if}
              </div>
            </div>
            {#if trackingReady && trackingStatus && onStatusTransition}
              <div class="mt-3 flex flex-wrap gap-2" aria-label="Changer le statut">
                {#each VALID_TRANSITIONS[trackingStatus] as status (status)}
                  {#if status !== 'applied' && !(canSelectForTracking && status === 'selected')}
                    <button
                      type="button"
                      disabled={statusPending}
                      onclick={() => onStatusTransition?.(status)}
                      aria-label={`Passer le statut à ${STATUS_LABELS[status]}`}
                      class="min-h-9 rounded-lg border border-border-control px-3 text-panel-min"
                    >
                      {STATUS_LABELS[status]}
                    </button>
                  {/if}
                {/each}
              </div>
            {/if}
            {#if onFeedback}
              <div class="mt-3 flex flex-wrap gap-2">
                {#each feedbackOptions as value (value)}
                  <button
                    type="button"
                    class="min-h-9 rounded-lg border border-border-control px-3 text-panel-min aria-pressed:bg-panel-blue-tint"
                    aria-pressed={feedback === value}
                    onclick={() => onFeedback?.(feedback === value ? null : value)}
                  >
                    {value === 'relevant' ? 'Pertinent' : 'Hors cible'}
                  </button>
                {/each}
                {#if feedback}
                  <button
                    type="button"
                    onclick={() => onFeedback?.(null)}
                    class="min-h-9 text-panel-min text-link-secondary"
                  >
                    Effacer le retour
                  </button>
                {/if}
              </div>
            {/if}
            {#if trackingState === 'error' && trackingError}
              <p class="mt-2 text-meta leading-5 text-status-red-text" role="status">
                {trackingError}
              </p>
            {/if}
          </section>
        </div>

        <div class="space-y-4">
          <section class="section-card-strong rounded-xl p-4 sm:p-5">
            <h3 class="text-subheading font-semibold text-text-primary">Preuves principales</h3>
            <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {#each missionFacts as fact, i (i)}
                <div class="rounded-lg bg-page-canvas px-3 py-3">
                  <p class="flex items-center gap-1.5 eyebrow">
                    <Icon name={fact.icon} size={11} />
                    {fact.label}
                  </p>
                  <p class="mt-1.5 break-words text-body-lg font-medium text-text-primary">
                    {panelText(fact.value) || 'Non précisé'}
                  </p>
                </div>
              {/each}
            </div>
          </section>

          {#if visibleStack.length > 0}
            <section class="section-card rounded-xl p-4 sm:p-5">
              <h3 class="text-subheading font-semibold text-text-primary">Compétences détectées</h3>
              <div class="mt-3 flex flex-wrap gap-2">
                {#each visibleStack as skill, i (i)}
                  <span
                    class="rounded-lg border border-border-light bg-surface-white px-2.5 py-1.5 text-meta font-medium text-text-secondary"
                  >
                    {skill}
                  </span>
                {/each}
              </div>
            </section>
          {/if}

          {#if scoreLines.length > 0}
            <section class="section-card rounded-xl p-4 sm:p-5">
              <details
                class="rounded-lg border border-blueprint-blue/15 bg-blueprint-blue/5 px-3 py-2"
              >
                <summary class="cursor-pointer text-body-lg font-semibold text-blueprint-blue">
                  Pourquoi cette note ?
                </summary>
                <p class="mt-2 text-body-lg leading-6 text-text-secondary">
                  Note finale {missionGrade ?? 'non notée'}, calculée depuis le profil, l’annonce et
                  les critères ci-dessous.
                </p>
                {#if mission.scoreBreakdown}
                  <p class="mt-2 text-meta leading-5 text-text-subtle">
                    Note de base {scoreToGrade(mission.scoreBreakdown.deterministic)}. L’analyse
                    locale, quand elle existe, ajoute une hypothèse non bloquante.
                  </p>
                  {#if semanticReason}
                    <p class="mt-2 text-meta leading-5 text-blueprint-blue">
                      {semanticReason}
                    </p>
                  {/if}
                {/if}
              </details>
              <h3 class="mt-5 text-subheading font-semibold text-text-primary">Note par critère</h3>
              <div class="mt-3 grid gap-2 sm:grid-cols-2">
                {#each scoreLines as line, i (i)}
                  {@const grade = scoreToGrade(line.value)}
                  <div
                    class="flex items-center justify-between gap-3 rounded-lg bg-page-canvas px-3 py-3"
                  >
                    <span class="text-body-lg text-text-subtle">{line.label}</span>
                    <span class="font-mono text-body-lg font-semibold text-text-primary">
                      {grade}
                    </span>
                  </div>
                {/each}
              </div>
            </section>
          {/if}

          {#if mission.description}
            <section class="section-card rounded-xl p-4 sm:p-5">
              <h3 class="text-subheading font-semibold text-text-primary">Détails techniques</h3>
              <p class="mt-3 whitespace-pre-wrap text-body-lg leading-6 text-text-subtle">
                {mission.description}
              </p>
            </section>
          {/if}
        </div>
      </div>
    </div>
  </div>
</div>
