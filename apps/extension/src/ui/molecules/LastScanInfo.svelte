<script lang="ts">
  import { formatRelativeTime } from '$lib/core/utils/format';
  import { createClock } from '$lib/state/clock.svelte';

  const { lastScanAt, isScanning }: { lastScanAt: number | null; isScanning: boolean } = $props();
  const clock = createClock();
  const timeAgo = $derived(formatRelativeTime(lastScanAt, clock.now));
</script>

<span role="status" class="text-panel-min text-[var(--color-panel-muted)]">
  {isScanning
    ? 'Scan en cours…'
    : timeAgo
      ? `Dernier scan ${timeAgo}`
      : "Aucun scan pour l'instant"}
</span>
