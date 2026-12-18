<script lang="ts">
  import { Icon } from '@pulse/ui';
  import { getMissionGrade } from '$lib/core/scoring/mission-grade';
  import { missionRowSummary } from '$lib/core/panel/panel-row';
  import { NEW_BADGE_LABEL } from '$lib/core/panel/panel-new';
  import type { MissionDwellSignal } from '$lib/core/feed/mission-arrival-queue';
  import type { Mission } from '$lib/core/types/mission';
  import type { UserProfile } from '$lib/core/types/profile';
  import { formatTJM } from '$lib/core/utils/format';
  import { onVisible } from '../actions/on-visible';

  const {
    mission,
    isSeen = false,
    profile = null,
    onInvestigate,
    onReadSignal,
  }: {
    mission: Mission;
    isSeen?: boolean;
    profile?: Pick<UserProfile, 'remote' | 'tjmMin'> | null;
    onInvestigate: () => void;
    onReadSignal?: (signal: MissionDwellSignal) => void;
  } = $props();

  const grade = $derived(getMissionGrade(mission));
  const summary = $derived(missionRowSummary(mission, profile));
  const gradeStyle = {
    A: 'bg-grade-a-bg text-grade-a-ink',
    B: 'bg-grade-b-bg text-grade-b-ink',
    C: 'bg-grade-c-bg text-grade-c-ink',
    D: 'bg-grade-d-bg text-grade-d-ink border border-border-control',
    F: 'bg-grade-f-bg text-grade-f-ink border border-border-control',
  };
  // No grade: neutral outline, never the filled style of a real grade (C).
  const UNSCORED_STYLE =
    'border border-dashed border-border-control bg-surface-white text-panel-ink-secondary';

  function navigate(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    event.preventDefault();
    const row = (event.currentTarget as HTMLButtonElement).closest('article');
    const next = event.key === 'ArrowDown' ? row?.nextElementSibling : row?.previousElementSibling;
    next?.querySelector('button')?.focus();
  }
</script>

<article
  aria-label={summary.title}
  use:onVisible={{ disabled: isSeen, onSignal: (signal) => onReadSignal?.(signal) }}
  class="min-h-[77px] bg-surface-white"
>
  <button
    type="button"
    class="flex w-full min-h-[77px] border-b border-[var(--color-panel-line)] items-start gap-3 px-4 py-2.5 text-left text-panel-min hover:bg-page-canvas"
    onclick={onInvestigate}
    onkeydown={navigate}
  >
    <span
      role="img"
      aria-label={grade ? `Note ${grade}` : 'Non notée'}
      class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[15px] font-bold {grade
        ? gradeStyle[grade]
        : UNSCORED_STYLE}"
    >
      {grade ?? '—'}
    </span>
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-1.5 text-[14px] font-semibold leading-[19px]">
        <span class="truncate">{summary.title}</span>
        {#if !isSeen}
          <span
            class="shrink-0 rounded-[5px] bg-[var(--color-badge-new-bg)] px-1.5 text-panel-min leading-[18px] text-link-secondary"
          >
            {NEW_BADGE_LABEL}
          </span>
        {/if}
      </span>
      <span class="mt-px block truncate leading-[17px] text-[var(--color-panel-muted)]">
        {summary.meta}
      </span>
      <span
        class="mt-0.5 flex items-center gap-[5px] overflow-hidden whitespace-nowrap leading-[17px] text-panel-ink-secondary"
      >
        {#if summary.technologies}<span class="truncate">{summary.technologies}</span>{/if}
        {#if summary.warning}
          <span class="inline-flex shrink-0 items-center gap-[3px] text-panel-warn">
            <Icon name="triangle-alert" size={13} />{summary.warning}
          </span>
        {/if}
      </span>
    </span>
    {#if mission.tjm !== null}
      <span class="shrink-0 text-body font-semibold leading-[19px] tabular-nums">
        {formatTJM(mission.tjm)}
      </span>
    {:else}
      <span class="shrink-0 leading-[19px] text-[var(--color-panel-muted)]">TJM à vérifier</span>
    {/if}
  </button>
</article>

<style>
  button:focus-visible {
    outline-offset: -2px;
  }
</style>
