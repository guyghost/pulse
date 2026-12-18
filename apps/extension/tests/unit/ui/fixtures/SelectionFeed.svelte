<script lang="ts">
  import { untrack } from 'svelte';
  import type { Mission } from '$lib/core/types/mission';
  import type { MissionTracking } from '$lib/core/types/tracking';
  import { createFeedSelection } from '$lib/state/feed-selection.svelte';
  import VirtualMissionFeed from '../../../../src/ui/organisms/VirtualMissionFeed.svelte';

  const {
    initial,
    options,
  }: {
    initial: Mission[];
    options: Omit<
      Parameters<typeof createFeedSelection>[0],
      'missions' | 'segment' | 'tracking' | 'trackingLoaded'
    >;
  } = $props();
  let missions = $state.raw(untrack(() => initial));
  let loaded = $state(true);
  let tracking = $state.raw<MissionTracking>();
  export const selection = createFeedSelection({
    ...untrack(() => options),
    missions: () => missions,
    segment: () => 'toReview',
    tracking: () => tracking,
    trackingLoaded: () => loaded,
  });

  export function replace(next: Mission[]) {
    missions = next;
  }

  export function updateTracking(ready: boolean, record?: MissionTracking) {
    loaded = ready;
    tracking = record;
  }
</script>

<VirtualMissionFeed
  {missions}
  {selection}
  surface={{ kind: 'list' }}
  onStartScan={() => {}}
  onProfile={() => {}}
  onFilters={() => {}}
  onShowAll={() => {}}
/>
