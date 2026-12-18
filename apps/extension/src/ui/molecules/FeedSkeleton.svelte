<script lang="ts">
  const titleWidths = ['w-2/3', 'w-5/6', 'w-3/4', 'w-1/2', 'w-4/5', 'w-2/3', 'w-3/4', 'w-5/6'];
</script>

<div role="status" class="sr-only text-panel-min">Scan en cours</div>
<div aria-busy="true" data-testid="feed-skeleton">
  {#each titleWidths as width, i (i)}
    <div
      aria-hidden="true"
      class="flex h-[77px] gap-3 border-b border-[var(--color-panel-line)] px-4 py-2.5"
    >
      <div class="size-8 shrink-0 rounded-lg bg-subtle-gray"></div>
      <div class="flex-1 space-y-2 pt-0.5">
        <div class="h-[13px] rounded-[5px] bg-subtle-gray {width}"></div>
        <div class="h-2.5 w-2/3 rounded-[5px] bg-subtle-gray"></div>
        <div class="h-2.5 w-1/2 rounded-[5px] bg-subtle-gray"></div>
      </div>
      <div class="mt-0.5 h-3 w-12 rounded-[5px] bg-subtle-gray"></div>
    </div>
  {/each}
</div>
