<script lang="ts">
  import { slide } from 'svelte/transition';
  import type { Mission } from '$lib/core/types/mission';
  import type { MissionDwellSignal } from '$lib/core/feed/mission-arrival-queue';
  import type { ApplicationStatus } from '$lib/core/types/tracking';
  import { STATUS_LABELS, STATUS_VARIANTS, VALID_TRANSITIONS } from '$lib/core/types/tracking';
  import { Badge } from '@pulse/ui';
  import { Icon } from '@pulse/ui';
  import { getMissionGrade } from '$lib/core/scoring/mission-grade';
  import { safeSemanticReason } from '$lib/core/panel';
  import { missionRatePosition } from '$lib/core/scoring/mission-rate-position';
  import { missionCategoryLabel } from '$lib/core/classification/labels';
  import { scoreToGrade } from '$lib/core/types/score';
  import {
    formatAbsoluteDate,
    formatTJMRange,
    formatTJMValue,
    formatTimestamp,
  } from '$lib/core/utils/format';
  import { parseIsoDateTimeToEpochMs } from '$lib/core/utils/iso-time';
  import { deriveTopMatchSignals } from '$lib/core/scoring/top-match-signals';
  import { formatVelocityLabel } from '$lib/core/feed/catch-up-briefing';
  import type { PitchCopyStatus } from '$lib/state/pitch-copy.svelte';
  import { createClock } from '$lib/state/clock.svelte';
  import { onVisible as onVisibleAction } from '../actions/on-visible';
  import { swipe } from '../actions/swipe';
  import Tooltip, { type TooltipTriggerState } from '../atoms/Tooltip.svelte';

  const {
    mission,
    isSeen = true,
    isFavorite = false,
    isFavoritePending = false,
    isHidden = false,
    isCompared = false,
    compareDisabled = false,
    isVirtualized = false,
    showSeenStatus = false,
    tourHighlight = null,
    onVisible: onVisibleCallback,
    onReadSignal,
    onToggleFavorite,
    onHide,
    onToggleCompare,
    onCopyLink,
    onOpenLink,
    onInvestigate,
    trackingStatus = null as ApplicationStatus | null,
    trackingUpdatedAt = null as number | null,
    isStatusTransitionPending = false,
    onStatusTransition = null as ((status: ApplicationStatus) => void) | null,
    profileTjmMin = null as number | null,
    copyStatus = 'idle' as 'idle' | 'copied',
    onCopyPitch = null as (() => void) | null,
    copyPitchStatus = 'idle' as PitchCopyStatus,
    onConfirmApplied,
    feedback = null,
    onFeedback,
    onFastApply = null as (() => void) | null,
  }: {
    mission: Mission;
    isSeen?: boolean;
    isFavorite?: boolean;
    isFavoritePending?: boolean;
    isHidden?: boolean;
    isCompared?: boolean;
    compareDisabled?: boolean;
    isVirtualized?: boolean;
    showSeenStatus?: boolean;
    tourHighlight?: 'score' | 'expand' | 'seen' | 'filters' | null;
    onVisible?: () => void;
    onReadSignal?: (signal: MissionDwellSignal) => void;
    onToggleFavorite?: () => void;
    onHide?: () => void;
    onToggleCompare?: () => void;
    onCopyLink?: () => void;
    onOpenLink?: (url: string) => void;
    onInvestigate?: () => void;
    trackingStatus?: ApplicationStatus | null;
    trackingUpdatedAt?: number | null;
    isStatusTransitionPending?: boolean;
    onStatusTransition?: ((status: ApplicationStatus) => void) | null;
    /** Profile floor (DAO #175) — null = profile without floor, gauge hidden. */
    profileTjmMin?: number | null;
    /** Copy-link feedback owned by the parent (DAO #179): the molecule never
     * touches the clipboard itself — it renders this status and emits the
     * copy request through onCopyLink. The error state is perceptible:
     * tooltip, icon and a polite live announcement (DAO #178). */
    copyStatus?: 'idle' | 'copied' | 'error';
    /** 1-click pitch copy callback (DAO #211) */
    onCopyPitch?: () => void;
    /** Transient status of the pitch copy action (DAO #211) */
    copyPitchStatus?: PitchCopyStatus;
    /** 1-click fast apply callback opening the source without claiming an application was sent (DAO #211) */
    onFastApply?: () => void;
    onConfirmApplied?: () => void;
    feedback?: 'relevant' | 'off-target' | null;
    onFeedback?: (value: 'relevant' | 'off-target' | null) => void;
  } = $props();

  // Collapsed by default: the feed's quick scan comes first. Compact density:
  // reduced paddings and vertical margins, 32px action target. The collapsed
  // bar exposes the triage triad only (hide, compare, favorite)
  // — ≤ 4 affordances (DAO #176 design review); copy, open, Analyze,
  // and tracking transitions live in the expanded state. Location,
  // seniority and publication date stay in the quick-scan line,
  // source in the header badge.
  let expanded = $state(false);
  let scoreDetailsOpen = $state(false);

  // Swipe-to-triage (models/mission-card-swipe.model.md): presentation
  // shortcut over the existing favorite/hide callbacks — never a new workflow.
  const swipeParams = $derived({
    onSwipeRight: () => onToggleFavorite?.(),
    onSwipeLeft: () => onHide?.(),
    enabled: Boolean(onToggleFavorite) && Boolean(onHide) && !isCompared,
  });

  const seniorityLabels: Record<string, string> = {
    junior: 'Junior (0-2 ans)',
    confirmed: 'Confirmé (3-7 ans)',
    senior: 'Senior (7+ ans)',
  };

  const seniorityLabel = $derived(
    mission.seniority ? (seniorityLabels[mission.seniority] ?? mission.seniority) : null
  );

  // Jev classification (DAO #203): category chip + remote hint, both only
  // rendered when the service stored a confident classification. The remote
  // hint appears only when the source did not expose a remote policy.
  const classification = $derived(mission.classification ?? null);
  const categoryLabel = $derived(
    classification ? missionCategoryLabel(classification.category) : null
  );
  const remoteCompatibleHint = $derived(
    classification !== null && mission.remote === null ? classification.remoteCompatible : null
  );

  const tjmValue = $derived(formatTJMValue(mission.tjm));

  // Rate block (DAO #175): amount for the right column + floor gauge.
  // Empty suffix: the "/d" unit stays carried by the template's muted span.
  // Single bound => "starting at X" (open-ended on the right).
  const tjmRange = $derived(
    typeof mission.tjmMin === 'number' &&
      typeof mission.tjmMax === 'number' &&
      mission.tjmMin !== mission.tjmMax
      ? formatTJMRange(mission.tjmMin, mission.tjmMax, { suffix: '' })
      : null
  );
  const tjmBlockAmount = $derived(
    tjmRange ??
      (typeof mission.tjmMin === 'number' && typeof mission.tjmMax === 'number'
        ? formatTJMRange(mission.tjmMin, mission.tjmMax, { suffix: '' })
        : typeof mission.tjmMin === 'number'
          ? formatTJMRange(mission.tjmMin, null, { suffix: '', minOnlyPrefix: 'à partir de' })
          : tjmValue)
  );
  const ratePos = $derived(
    missionRatePosition({
      tjmMin: mission.tjmMin,
      tjmMax: mission.tjmMax,
      tjm: mission.tjm,
      profileTjmMin,
    })
  );

  // Publication date — same disclosure rule as seniority: omitted (never
  // "null"/"Invalid Date") when missing or not ISO-parsable. Pure core
  // formatting keeps the card mock-free testable.
  const publishedLabel = $derived(formatPublishedDate(mission.publishedAt));

  // Market-velocity badge (DAO #209): a mission published less than an hour
  // ago is a fast-moving opportunity. Discrete chip in the quick-scan line —
  // it reuses the existing line slot, so the card's predictable height for
  // the lazy/virtualized list is never altered.
  const clock = createClock();
  const velocityLabel = $derived(formatVelocityLabel(mission, new Date(clock.now)));

  const availableTransitions = $derived(
    trackingStatus ? (VALID_TRANSITIONS[trackingStatus] ?? []) : []
  );
  const trackingUpdatedLabel = $derived(formatTrackingTimestamp(trackingUpdatedAt));

  const missionGrade = $derived(getMissionGrade(mission));
  const topMatchSignals = $derived(deriveTopMatchSignals(mission, { profileTjmMin }));
  const isTopMatch = $derived(topMatchSignals.isTopMatch);
  const semanticDisplayValue = $derived(mission.scoreBreakdown?.semantic ?? mission.semanticScore);
  const semanticReason = $derived(
    safeSemanticReason(mission.scoreBreakdown?.semanticReason ?? mission.semanticReason)
  );
  const hasScoreDetails = $derived(
    mission.scoreBreakdown !== null ||
      mission.score !== null ||
      mission.semanticScore !== null ||
      Boolean(semanticReason)
  );
  const scoreDetailsId = $derived(
    `mission-score-details-${mission.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`
  );

  function stableIdHash(value: string): string {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  const missionDetailsId = $derived(
    `mission-details-m-${
      mission.id
        .replace(/[^A-Za-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 53) || 'mission'
    }-${stableIdHash(mission.id)}`
  );

  // Tier hue carried by the background tint; glyph stays neutral for WCAG AA.
  // Low tier is intentionally de-emphasized (subtle text on a calm neutral block).
  const scoreColor = $derived(
    missionGrade === 'A'
      ? 'bg-accent-green/15 ring-1 ring-inset ring-accent-green/40'
      : missionGrade === 'B'
        ? 'bg-accent-amber/15 ring-1 ring-inset ring-accent-amber/40'
        : 'bg-subtle-gray ring-1 ring-inset ring-disabled-gray/50'
  );

  function barColor(value: number): string {
    const grade = scoreToGrade(value);
    return grade === 'A'
      ? 'bg-blueprint-blue'
      : grade === 'B'
        ? 'bg-accent-amber'
        : 'bg-status-red';
  }

  function formatTrackingTimestamp(timestamp: number | null | undefined): string | null {
    if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) {
      return null;
    }
    return formatTimestamp(timestamp);
  }

  function formatPublishedDate(value: string | null | undefined): string | null {
    if (!value) {
      return null;
    }
    const epochMs = parseIsoDateTimeToEpochMs(value);
    if (epochMs === null) {
      return null;
    }
    return formatAbsoluteDate(epochMs, { style: 'medium' });
  }

  function toggleExpand() {
    expanded = !expanded;
  }

  function handleScoreDetailsToggle(e: MouseEvent) {
    e.stopPropagation();
    scoreDetailsOpen = !scoreDetailsOpen;
  }

  // Copy-link presentation (DAO #179): the parent owns the clipboard and the
  // transient "copied" feedback (link-copy controller); the molecule only
  // renders copyStatus and emits the copy request via onCopyLink.
  const copied = $derived(copyStatus === 'copied');

  function handleCopyLink(e: MouseEvent) {
    e.stopPropagation();
    onCopyLink?.();
  }

  // Touch targets (DAO #180): icon buttons stay 32px visually (compact
  // density, DAO #176) but their clickable area extends to 44×44 via an
  // invisible pseudo-element. Adjacent gaps are 6px, matching the 6px
  // extension on each side — zones touch but never overlap (no ghost taps).
  const HIT_TARGET_EXTENSION =
    "relative after:absolute after:-inset-1.5 after:rounded-lg after:content-['']";

  function handleToggleFavorite(e: MouseEvent) {
    e.stopPropagation();
    onToggleFavorite?.();
  }

  function handleHide(e: MouseEvent) {
    e.stopPropagation();
    onHide?.();
  }

  function handleToggleCompare(e: MouseEvent) {
    e.stopPropagation();
    if (compareDisabled && !isCompared) {
      return;
    }
    onToggleCompare?.();
  }

  function handleOpenLink(e: MouseEvent) {
    e.stopPropagation();
    onOpenLink?.(mission.url);
  }

  function handleInvestigate(e: MouseEvent) {
    e.stopPropagation();
    onInvestigate?.();
  }

  function handleCopyPitch(e: MouseEvent) {
    e.stopPropagation();
    onCopyPitch?.();
  }

  function handleFastApply(e: MouseEvent) {
    e.stopPropagation();
    onFastApply?.();
  }
</script>

<article
  use:swipe={swipeParams}
  use:onVisibleAction={{
    disabled: isSeen,
    onSignal: (signal) => {
      onReadSignal?.(signal);
      if (signal.type === 'elapsed' && !onReadSignal) {
        onVisibleCallback?.();
      }
    },
  }}
  class="group relative rounded-xl border px-3 py-2.5 transition-[border-color,box-shadow,opacity] duration-200 ease-out {isTopMatch
    ? 'border-blueprint-blue/35 bg-surface-white shadow-[0_2px_12px_-3px_rgba(11,100,233,0.1)] hover:border-blueprint-blue/50'
    : isSeen
      ? 'border-border-light bg-surface-white hover:border-disabled-gray'
      : 'border-blueprint-blue/20 bg-surface-white hover:border-disabled-gray'} {isHidden
    ? 'opacity-50'
    : ''} {tourHighlight === 'seen'
    ? 'ring-2 ring-blueprint-blue/40 ring-offset-2 ring-offset-page-canvas'
    : ''}"
  style="contain: layout style paint;"
  aria-label={`Mission ${mission.title || 'sans titre'} chez ${mission.client || 'client non précisé'}`}
  data-top-match={isTopMatch ? 'true' : undefined}
>
  <!-- Spotlight highlight banner for Top Match (Grade A) -->
  {#if isTopMatch && topMatchSignals.highlights.length > 0}
    <div
      class="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-blueprint-blue/20 bg-blueprint-blue/6 px-2.5 py-1 text-micro text-blueprint-blue-on-tint"
      aria-label="Points forts de la mission"
      data-testid="spotlight-highlights"
    >
      <span class="inline-flex items-center gap-1 font-semibold text-blueprint-blue-on-tint">
        <Icon name="sparkles" size={11} />
        <span>Top Match</span>
      </span>
      <span class="text-blueprint-blue-on-tint/40" aria-hidden="true">•</span>
      {#each topMatchSignals.highlights.slice(0, 2) as highlight, i (i)}
        <span>{highlight}</span>
        {#if i < Math.min(2, topMatchSignals.highlights.length) - 1}
          <span class="text-blueprint-blue-on-tint/40" aria-hidden="true">•</span>
        {/if}
      {/each}
    </div>
  {/if}

  <!-- Header row -->
  <div class="flex items-start justify-between gap-3">
    <div class="min-w-0 flex-1">
      <div class="flex flex-wrap items-center gap-1.5">
        <Badge label={mission.source} variant="source" />
        {#if trackingStatus}
          <Badge
            label={STATUS_LABELS[trackingStatus]}
            variant={STATUS_VARIANTS[trackingStatus] as 'source'}
          />
          {#if trackingUpdatedLabel}
            <span
              class="inline-flex items-center rounded-full bg-page-canvas px-2 py-0.5 text-micro font-medium text-text-subtle"
            >
              Modifié {trackingUpdatedLabel}
            </span>
          {/if}
        {/if}
        {#if !isSeen}
          <span
            class="inline-flex items-center rounded-full bg-blueprint-blue/8 px-2 py-0.5 eyebrow text-blueprint-blue-on-tint"
          >
            Nouveau
          </span>
        {:else if showSeenStatus}
          <span
            class="inline-flex items-center rounded-full bg-subtle-gray px-2 py-0.5 eyebrow eyebrow--subtle"
          >
            Vu
          </span>
        {/if}
        {#if mission.remote}
          <span
            class="inline-flex items-center rounded-full border border-border-light px-2 py-0.5 text-micro capitalize text-text-subtle"
          >
            {{ full: 'Télétravail', hybrid: 'Hybride', onsite: 'Présentiel' }[mission.remote]}
          </span>
        {/if}
      </div>
      <h3
        class="mt-1 line-clamp-2 break-words text-subheading font-medium leading-snug text-text-primary"
        title={mission.title}
      >
        {mission.title}
      </h3>
      {#if mission.client}
        <p
          class="mt-0.5 line-clamp-1 break-words text-meta text-text-subtle"
          title={mission.client}
        >
          {mission.client}
        </p>
      {/if}
    </div>
    <div class="flex shrink-0 flex-col items-end gap-1">
      <div class="flex items-center gap-1.5">
        {#if missionGrade !== null}
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-heading font-bold leading-none text-text-primary {scoreColor} {tourHighlight ===
            'score'
              ? 'ring-2 ring-blueprint-blue/40 ring-offset-2 ring-offset-page-canvas'
              : ''}"
            aria-label={`Note ${missionGrade}`}
            title={`Note ${missionGrade}`}
          >
            {missionGrade}
          </span>
        {/if}
        {#if mission.description}
          <button
            type="button"
            class="{HIT_TARGET_EXTENSION} flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-subtle-gray hover:text-text-primary {tourHighlight ===
            'expand'
              ? 'ring-2 ring-blueprint-blue/40 ring-offset-2 ring-offset-page-canvas'
              : ''}"
            onclick={toggleExpand}
            aria-label={`${expanded ? 'Masquer' : 'Afficher'} les détails de la mission ${mission.title}`}
            aria-expanded={expanded}
            aria-controls={missionDetailsId}
          >
            <Icon
              name="chevron-down"
              size={12}
              class="transition-transform duration-200 {expanded ? 'rotate-180' : ''}"
            />
          </button>
        {/if}
      </div>

      <!-- Rate block (DAO #175): the card's economic anchor, under the grade.
           aria-label carrying the numeric value (never hidden — lesson from
           review #371); the title carries the native tooltip. -->
      {#if tjmBlockAmount}
        <div
          class="text-right"
          title="TJM annoncé par la plateforme"
          aria-label={`TJM annoncé par la plateforme : ${tjmBlockAmount} par jour`}
        >
          <p class="font-mono text-caption font-bold leading-none tabular-nums text-text-primary">
            {tjmBlockAmount}<span class="font-normal text-text-muted">/j</span>
          </p>
          <p class="eyebrow eyebrow--subtle">annoncé</p>
        </div>
      {:else}
        <p class="text-right text-caption text-text-muted">TJM à vérifier</p>
      {/if}
    </div>
  </div>

  <!-- Tags -->
  <div class="mt-1.5 flex flex-wrap gap-1.5">
    {#if categoryLabel}
      <Badge label={categoryLabel} variant="status" />
    {/if}
    {#if remoteCompatibleHint === true}
      <Badge label="Télétravail possible" variant="success" />
    {/if}
    {#each mission.stack.slice(0, 3) as tech (tech)}
      <Badge label={tech} variant="tech" />
    {/each}
    {#if mission.stack.length > 3}
      <Badge label="+{mission.stack.length - 3}" variant="source" />
    {/if}
    {#if semanticReason}
      <span
        class="inline-flex items-center gap-1 rounded-full border border-blueprint-blue/15 bg-blueprint-blue/5 px-2 py-0.5 text-micro text-blueprint-blue-on-tint"
      >
        {semanticReason}
      </span>
    {/if}
  </div>

  <!-- Quick-scan line: location + seniority + publication date (the TJM lives
       in the right column's rate block — DAO #175). Separators are rendered
       only between items — never before the first. -->
  <div class="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 text-body">
    {#if mission.location}
      <span class="text-text-secondary">{mission.location}</span>
    {/if}
    {#if seniorityLabel}
      {#if mission.location}
        <span class="text-text-muted" aria-hidden="true">•</span>
      {/if}
      <span class="text-text-secondary">{seniorityLabel}</span>
    {/if}
    {#if velocityLabel}
      {#if mission.location || seniorityLabel}
        <span class="text-text-muted" aria-hidden="true">•</span>
      {/if}
      <span
        class="inline-flex items-center gap-1 rounded-full bg-accent-green/10 py-0.5 pl-1.5 pr-2 text-micro font-medium text-accent-green"
        data-testid="velocity-badge"
      >
        <span class="h-1.5 w-1.5 rounded-full bg-accent-green" aria-hidden="true"></span>
        {velocityLabel}
      </span>
    {:else if publishedLabel}
      {#if mission.location || seniorityLabel}
        <span class="text-text-muted" aria-hidden="true">•</span>
      {/if}
      <span class="text-text-secondary">
        Publiée {publishedLabel}
      </span>
    {/if}
  </div>

  <!-- Floor gauge (DAO #175): visual readout of the ratio between the
       advertised range and the profile floor. Only the track is decorative
       (aria-hidden) — the "below floor" chip stays in the accessibility
       tree (color never carries meaning alone). -->
  {#if ratePos.visible}
    <div class="mt-1 flex items-center gap-2">
      <div class="relative h-1 w-12 rounded-full bg-subtle-gray" aria-hidden="true">
        <div
          class="absolute inset-y-0 rounded-full bg-blueprint-blue"
          style="left:{ratePos.ratioMin * 100}%; width:{(ratePos.ratioMax - ratePos.ratioMin) *
            100}%"
        ></div>
        {#if ratePos.underFloor}
          <div
            class="absolute inset-y-0 rounded-full bg-status-red/70"
            style="left:{ratePos.ratioMin * 100}%; width:{(ratePos.ratioFloor - ratePos.ratioMin) *
              100}%"
          ></div>
        {/if}
        <div
          class="absolute top-[-2px] h-[8px] w-px bg-text-muted"
          style="left:{ratePos.ratioFloor * 100}%"
        ></div>
      </div>
      {#if ratePos.underFloor}
        <span class="text-micro font-medium text-status-red-text">sous plancher</span>
      {/if}
    </div>
  {/if}

  {#if hasScoreDetails}
    <button
      type="button"
      class="mt-1 -mb-0.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-caption text-text-subtle transition-colors hover:text-blueprint-blue"
      onclick={handleScoreDetailsToggle}
      onkeydown={(e) => e.stopPropagation()}
      aria-expanded={scoreDetailsOpen}
      aria-controls={scoreDetailsId}
    >
      <Icon name="help-circle" size={12} />
      <span>Pourquoi cette note ?</span>
      <Icon
        name="chevron-down"
        size={11}
        class="transition-transform duration-200 {scoreDetailsOpen ? 'rotate-180' : ''}"
      />
    </button>
  {/if}

  <!-- Score breakdown — explicit disclosure for quick scan state -->
  {#if scoreDetailsOpen && hasScoreDetails}
    <div
      id={scoreDetailsId}
      class="mt-2 rounded-lg border border-blueprint-blue/15 bg-blueprint-blue/5 p-2.5"
    >
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="eyebrow eyebrow--strong eyebrow--blue">Note expliquée</p>
          <p class="mt-1 text-caption leading-4 text-text-secondary">
            {#if missionGrade !== null}
              Note finale {missionGrade}, calculée depuis le profil, l’annonce et les critères
              disponibles.
            {:else}
              L’explication disponible vient de l’analyse locale conservée sur l’appareil.
            {/if}
          </p>
        </div>
        {#if mission.scoreBreakdown}
          <span
            class="shrink-0 rounded-md bg-surface-white px-2 py-1 font-mono text-micro font-semibold text-text-primary"
          >
            Base {scoreToGrade(mission.scoreBreakdown.deterministic)}
          </span>
        {/if}
      </div>
      <p class="mt-2 text-micro leading-4 text-text-subtle">
        Les critères sont calculés depuis l’annonce et votre profil. L’analyse locale, quand elle
        existe, ajoute une hypothèse courte et reste facultative.
      </p>

      {#if mission.scoreBreakdown}
        {@const lines = [
          { label: 'Compétences', value: mission.scoreBreakdown.criteria.stack },
          { label: 'TJM', value: mission.scoreBreakdown.criteria.tjm },
          { label: 'Localisation', value: mission.scoreBreakdown.criteria.location },
          { label: 'Mode de travail', value: mission.scoreBreakdown.criteria.remote },
        ]}
        <div class="mt-3 space-y-1.5">
          {#each lines as line, i (i)}
            {@const grade = scoreToGrade(line.value)}
            {@const color =
              grade === 'A'
                ? 'bg-accent-green text-text-on-bright'
                : grade === 'B'
                  ? 'bg-accent-amber text-text-on-bright'
                  : grade === 'C'
                    ? 'bg-status-orange-graphic text-surface-white'
                    : 'bg-disabled-gray text-text-secondary'}
            <div class="flex items-center gap-2.5 py-0.5">
              <span class="text-caption text-text-subtle flex-1">{line.label}</span>
              <span
                class="inline-flex items-center justify-center w-5 h-5 rounded-full text-micro font-bold font-mono {color}"
              >
                {grade}
              </span>
            </div>
          {/each}
          {#if semanticDisplayValue !== null}
            {@const sg = scoreToGrade(semanticDisplayValue)}
            <div class="flex items-center gap-2.5 py-0.5">
              <span class="text-caption text-blueprint-blue flex-1">IA sémantique</span>
              <span
                class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blueprint-blue-strong text-white text-micro font-bold font-mono"
              >
                {sg}
              </span>
            </div>
          {/if}
        </div>
      {:else}
        <p class="mt-3 rounded-md bg-surface-white px-3 py-2 text-micro leading-4 text-text-subtle">
          Note historique conservée sans détail par critère. Relancez un scan pour reconstruire les
          critères stack, TJM, localisation et remote.
        </p>
      {/if}

      {#if semanticReason}
        <p class="pt-2 text-micro leading-snug text-blueprint-blue">
          {semanticReason}
        </p>
      {/if}
    </div>
  {/if}

  <!-- Inline details controlled by the scoped disclosure. -->
  {#if expanded && mission.description}
    <div
      id={missionDetailsId}
      role="region"
      aria-label={`Détails de la mission ${mission.title}`}
      class="mt-2 border-t border-border-light pt-2"
      transition:slide={{ duration: isVirtualized ? 0 : 200 }}
    >
      <p class="line-clamp-2 max-w-prose text-meta leading-relaxed text-text-subtle">
        {mission.description}
      </p>
    </div>
  {/if}

  <!-- Tracking transitions: expanded state only (DAO #176 design
       review) — the header status badge remains the collapsed announcement. -->
  {#if trackingStatus && expanded}
    <div
      class="mt-2 flex flex-wrap gap-1.5"
      role="group"
      aria-label={`Statut de la mission ${mission.title}`}
      aria-busy={isStatusTransitionPending}
    >
      <span
        role="status"
        aria-label={`Statut actuel : ${STATUS_LABELS[trackingStatus]}`}
        class="sr-only"
      >
        Statut actuel : {STATUS_LABELS[trackingStatus]}
      </span>
      {#each availableTransitions as nextStatus, i (i)}
        {@const label =
          nextStatus === 'applied' ? 'J’ai envoyé ma candidature' : STATUS_LABELS[nextStatus]}
        {#if onStatusTransition}
          <button
            class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-transparent bg-page-canvas px-2.5 text-caption text-text-secondary transition-colors duration-150 hover:border-border-light hover:bg-subtle-gray hover:text-text-primary active:border-transparent disabled:cursor-wait disabled:opacity-50"
            onclick={() =>
              nextStatus === 'applied' && onConfirmApplied
                ? onConfirmApplied()
                : onStatusTransition?.(nextStatus)}
            aria-label={`Passer le statut à ${label}`}
            disabled={isStatusTransitionPending}
          >
            {label}
          </button>
        {/if}
      {/each}
    </div>
  {/if}

  <!-- Action bar — collapsed: triage triad (DAO #176 design review).
       Expanded: copy, open and Analyze join the bar. Wraps only
       on very narrow side panels rather than overflowing. -->
  <div class="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border-light pt-2">
    <Tooltip
      label={isHidden ? 'Restaurer la mission' : 'Masquer la mission'}
      description={isHidden
        ? 'La mission reviendra dans le feed actif.'
        : 'Retirez cette mission du flux de décision.'}
    >
      {#snippet children(tooltip: TooltipTriggerState)}
        <button
          class="{HIT_TARGET_EXTENSION} inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:bg-subtle-gray hover:text-status-red-text active:bg-page-canvas"
          onclick={handleHide}
          onkeydown={tooltip.onKeydown}
          aria-label={isHidden ? 'Restaurer la mission masquée' : 'Masquer la mission'}
          aria-describedby={tooltip.isOpen ? tooltip.id : undefined}
        >
          <Icon name={isHidden ? 'eye' : 'x-circle'} size={13} />
        </button>
      {/snippet}
    </Tooltip>
    <Tooltip
      label={isCompared ? 'Retirer de la comparaison' : 'Comparer cette mission'}
      description={compareDisabled && !isCompared
        ? 'Trois missions sont déjà sélectionnées. Retirez-en une pour comparer celle-ci.'
        : 'Ajoutez cette mission à la sélection pour départager les missions.'}
    >
      {#snippet children(tooltip: TooltipTriggerState)}
        <!-- aria-disabled (et non disabled) : le bouton reste focalisable pour
             que l'explication du blocage soit atteignable au clavier ; le
             handler garde l'action inactive. -->
        <button
          class="{HIT_TARGET_EXTENSION} inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:bg-subtle-gray hover:text-blueprint-blue-on-tint active:bg-page-canvas aria-disabled:cursor-not-allowed aria-disabled:opacity-40 {isCompared
            ? 'bg-blueprint-blue/8 text-blueprint-blue'
            : ''}"
          onclick={handleToggleCompare}
          onkeydown={tooltip.onKeydown}
          aria-disabled={compareDisabled && !isCompared ? 'true' : undefined}
          aria-label={isCompared
            ? 'Retirer la mission de la comparaison'
            : 'Ajouter la mission à la comparaison'}
          aria-pressed={isCompared}
          aria-describedby={tooltip.isOpen ? tooltip.id : undefined}
        >
          <Icon name="git-compare-arrows" size={13} />
        </button>
      {/snippet}
    </Tooltip>
    <Tooltip
      label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      description={isFavorite
        ? 'La mission quitte le fil des favoris.'
        : 'Épinglez la mission pour la retrouver dans le fil des favoris.'}
    >
      {#snippet children(tooltip: TooltipTriggerState)}
        <button
          type="button"
          class="{HIT_TARGET_EXTENSION} inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:bg-subtle-gray hover:text-text-primary active:bg-page-canvas disabled:cursor-wait {isFavorite
            ? 'text-blueprint-blue hover:text-blueprint-blue'
            : ''}"
          onclick={handleToggleFavorite}
          onkeydown={tooltip.onKeydown}
          disabled={isFavoritePending}
          aria-label={isFavorite
            ? 'Retirer la mission des favoris'
            : 'Ajouter la mission aux favoris'}
          aria-pressed={isFavorite}
          aria-describedby={tooltip.isOpen ? tooltip.id : undefined}
        >
          <Icon name="star" size={13} class={isFavorite ? 'fill-blueprint-blue' : ''} />
        </button>
      {/snippet}
    </Tooltip>
    {#if expanded}
      <!-- Copy feedback announcements (DAO #178 & #211): the region stays mounted so
           screen readers catch the message; empty while idle. -->
      <span class="sr-only" role="status" aria-live="polite">
        {copied
          ? 'Lien copié'
          : copyStatus === 'error'
            ? 'Échec de la copie du lien'
            : copyPitchStatus === 'copied'
              ? 'Accroche personnalisée copiée'
              : copyPitchStatus === 'error'
                ? 'Échec de la copie de l’accroche'
                : ''}
      </span>
      <Tooltip
        label={copied
          ? 'Lien copié'
          : copyStatus === 'error'
            ? 'Échec de la copie'
            : 'Copier le lien'}
        description="Partagez ou archivez la mission sans ouvrir la plateforme."
      >
        {#snippet children(tooltip: TooltipTriggerState)}
          <button
            class="{HIT_TARGET_EXTENSION} inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:bg-subtle-gray hover:text-text-primary active:bg-page-canvas"
            onclick={handleCopyLink}
            onkeydown={tooltip.onKeydown}
            aria-label={copied
              ? 'Lien copié'
              : copyStatus === 'error'
                ? 'Échec de la copie du lien'
                : 'Copier le lien de la mission'}
            aria-describedby={tooltip.isOpen ? tooltip.id : undefined}
          >
            <Icon
              name={copied ? 'check' : copyStatus === 'error' ? 'x-circle' : 'link'}
              size={13}
              class={copied
                ? 'text-blueprint-blue'
                : copyStatus === 'error'
                  ? 'text-status-red-text'
                  : ''}
            />
          </button>
        {/snippet}
      </Tooltip>
      <Tooltip
        label={copyPitchStatus === 'copied'
          ? 'Accroche copiée !'
          : copyPitchStatus === 'copying'
            ? 'Copie en cours...'
            : copyPitchStatus === 'error'
              ? 'Échec de la copie'
              : 'Copier l’accroche'}
        description="Phrase d'introduction percutante prête à coller pour postuler."
      >
        {#snippet children(tooltip: TooltipTriggerState)}
          <button
            class="{HIT_TARGET_EXTENSION} inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:bg-subtle-gray hover:text-blueprint-blue-on-tint active:bg-page-canvas"
            onclick={handleCopyPitch}
            onkeydown={tooltip.onKeydown}
            aria-label={copyPitchStatus === 'copied'
              ? 'Accroche copiée dans le presse-papier'
              : 'Copier l’accroche de candidature'}
            aria-describedby={tooltip.isOpen ? tooltip.id : undefined}
            data-testid="copy-pitch-btn"
          >
            <Icon
              name={copyPitchStatus === 'copied'
                ? 'check'
                : copyPitchStatus === 'error'
                  ? 'x-circle'
                  : 'sparkles'}
              size={13}
              class={copyPitchStatus === 'copied'
                ? 'text-accent-green'
                : copyPitchStatus === 'error'
                  ? 'text-status-red-text'
                  : ''}
            />
          </button>
        {/snippet}
      </Tooltip>
      <Tooltip
        label="Ouvrir la mission"
        description="Passez à la plateforme source pour vérifier ou postuler."
      >
        {#snippet children(tooltip: TooltipTriggerState)}
          <button
            class="{HIT_TARGET_EXTENSION} inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:bg-subtle-gray hover:text-text-primary active:bg-page-canvas"
            onclick={handleOpenLink}
            onkeydown={tooltip.onKeydown}
            aria-label="Ouvrir la mission sur la plateforme source"
            aria-describedby={tooltip.isOpen ? tooltip.id : undefined}
          >
            <Icon name="external-link" size={13} />
          </button>
        {/snippet}
      </Tooltip>
      {#if onFastApply}
        <button
          type="button"
          class="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-blueprint-blue/30 bg-blueprint-blue/8 px-2.5 text-caption font-semibold text-blueprint-blue transition-colors duration-150 hover:border-blueprint-blue/50 hover:bg-blueprint-blue/15 active:translate-y-px"
          onclick={handleFastApply}
          aria-label="Ouvrir pour postuler"
          disabled={isStatusTransitionPending}
          data-testid="fast-apply-btn"
        >
          <Icon name="send" size={12} />
          <span>Ouvrir pour postuler</span>
        </button>
      {/if}
      <button
        type="button"
        class="ml-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-blueprint-blue-strong px-3 text-body font-medium text-white shadow-subtle-2 transition-colors duration-150 ease-out hover:bg-blueprint-blue-strong/90 active:translate-y-px"
        onclick={handleInvestigate}
      >
        <span>Analyser</span>
        <Icon name="arrow-right" size={13} />
      </button>
    {/if}
  </div>
  {#if expanded}
    {#if onConfirmApplied && !availableTransitions.includes('applied') && (trackingStatus === null || trackingStatus === 'detected' || trackingStatus === 'selected' || trackingStatus === 'application_prepared')}
      <button
        type="button"
        class="soft-ring min-h-11 w-full rounded-lg border border-blueprint-blue/30 px-2 text-caption text-blueprint-blue"
        disabled={isStatusTransitionPending}
        onclick={(event) => {
          event.stopPropagation();
          onConfirmApplied?.();
        }}
      >
        J’ai envoyé ma candidature
      </button>
    {/if}
    {#if onFeedback}
      <div class="flex flex-wrap gap-2 pt-2" role="group" aria-label="Retour local de pertinence">
        <button
          type="button"
          class="soft-ring min-h-11 rounded-lg border border-border-light px-2 text-caption"
          aria-pressed={feedback === 'relevant'}
          onclick={(event) => {
            event.stopPropagation();
            onFeedback?.(feedback === 'relevant' ? null : 'relevant');
          }}
        >
          Pertinent
        </button>
        <button
          type="button"
          class="soft-ring min-h-11 rounded-lg border border-border-light px-2 text-caption"
          aria-pressed={feedback === 'off-target'}
          onclick={(event) => {
            event.stopPropagation();
            onFeedback?.(feedback === 'off-target' ? null : 'off-target');
          }}
        >
          Hors cible
        </button>
        {#if feedback}<button
            type="button"
            class="soft-ring min-h-11 px-2 text-caption"
            onclick={(event) => {
              event.stopPropagation();
              onFeedback?.(null);
            }}
          >
            Effacer le retour
          </button>{/if}
      </div>
    {/if}
  {/if}
</article>
