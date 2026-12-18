<script lang="ts">
  import { Icon } from '@pulse/ui';
  import { getMissionGrade } from '$lib/core/scoring/mission-grade';
  import { missionRowSummary } from '$lib/core/panel/panel-row';
  import { NEW_BADGE_LABEL } from '$lib/core/panel/panel-new';
  import type { MissionDwellSignal } from '$lib/core/feed/mission-arrival-queue';
  import type { Mission } from '$lib/core/types/mission';
  import type { UserProfile } from '$lib/core/types/profile';
  import { formatTJM } from '$lib/core/utils/format';
  import PanelGradeBadge from '../atoms/PanelGradeBadge.svelte';
  import { onVisible } from '../actions/on-visible';

  const {
    mission,
    isSeen = false,
    dwellPaused = false,
    profile = null,
    id,
    blockId,
    onSelect,
    onReadSignal,
  }: {
    mission: Mission;
    isSeen?: boolean;
    dwellPaused?: boolean;
    profile?: Pick<UserProfile, 'remote' | 'tjmMin'> | null;
    id: string;
    blockId?: string;
    onSelect: () => void;
    onReadSignal?: (signal: MissionDwellSignal) => void;
  } = $props();

  const grade = $derived(getMissionGrade(mission));
  const summary = $derived(missionRowSummary(mission, profile));
  const rate = $derived(mission.tjm === null ? 'TJM à vérifier' : formatTJM(mission.tjm));
  const label = $derived(
    [
      grade ? `Note ${grade}` : 'Non notée',
      summary.title,
      isSeen ? null : NEW_BADGE_LABEL,
      rate,
      summary.meta,
      summary.technologies,
      summary.warning,
    ]
      .filter(Boolean)
      .join(' ')
  );
</script>

<button
  {id}
  type="button"
  role="option"
  tabindex="-1"
  aria-selected={Boolean(blockId)}
  aria-controls={blockId}
  aria-label={label}
  use:onVisible={{ disabled: isSeen || dwellPaused, onSignal: (signal) => onReadSignal?.(signal) }}
  class="grid grid-cols-[auto_minmax(0,1fr)_auto] w-full min-h-[77px] items-start gap-x-3 px-4 py-2.5 text-left text-panel-min {blockId
    ? 'bg-panel-selected'
    : 'border-b border-[var(--color-panel-line)] bg-surface-white hover:bg-page-canvas'}"
  onclick={onSelect}
>
  <span class="row-span-3 inline-flex"><PanelGradeBadge {grade} /></span>
  <span class="flex items-center gap-1.5 text-[14px] font-semibold leading-[19px]">
    <span data-testid="mission-title" class="truncate">{summary.title}</span>
    {#if !isSeen}
      <span
        class="shrink-0 rounded-[5px] bg-[var(--color-badge-new-bg)] px-1.5 text-panel-min leading-[18px] text-[var(--color-panel-blue-text)]"
      >
        {NEW_BADGE_LABEL}
      </span>
    {/if}
  </span>
  {#if mission.tjm !== null}
    <span class="shrink-0 text-body font-semibold leading-[19px] tabular-nums">
      {rate}
    </span>
  {:else}
    <span class="shrink-0 leading-[19px] text-[var(--color-panel-muted)]">{rate}</span>
  {/if}
  <span class="col-start-2 mt-px block truncate leading-[17px] text-[var(--color-panel-muted)]">
    {summary.meta}
  </span>
  <span
    class="col-start-2 mt-0.5 flex items-center gap-[5px] overflow-hidden whitespace-nowrap leading-[17px] text-panel-ink-secondary"
  >
    {#if summary.technologies}<span class="truncate">{summary.technologies}</span>{/if}
    {#if summary.warning}
      <span class="inline-flex shrink-0 items-center gap-[3px] text-panel-warn">
        <Icon name="triangle-alert" size={13} />{summary.warning}
      </span>
    {/if}
  </span>
</button>
