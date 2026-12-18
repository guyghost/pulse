<script lang="ts">
  import type { Grade } from '$lib/core/types/score';

  const { grade, compact = false }: { grade: Grade | null; compact?: boolean } = $props();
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
</script>

<span
  role="img"
  aria-label={grade ? `Note ${grade}` : 'Non notée'}
  class="inline-flex shrink-0 items-center justify-center font-bold {compact
    ? 'size-5 rounded-[5px] text-panel-min'
    : 'size-8 rounded-lg text-[15px]'} {grade ? gradeStyle[grade] : UNSCORED_STYLE}"
>
  {grade ?? '—'}
</span>
