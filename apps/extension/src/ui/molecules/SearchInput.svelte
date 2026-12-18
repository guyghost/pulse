<script lang="ts">
  import { Icon } from '@pulse/ui';
  import { useDebouncedSearch } from '$lib/shell/utils/debounce-svelte.svelte';

  /* eslint-disable prefer-const */
  let {
    value = '',
    onSearch,
    variant = 'default',
    placeholder = 'Rechercher une mission, une stack, un client...',
    inputRef = $bindable<HTMLInputElement | null>(null),
  }: {
    value?: string;
    onSearch?: (query: string) => void;
    variant?: 'default' | 'toolbar';
    placeholder?: string;
    inputRef?: HTMLInputElement | null;
  } = $props();
  /* eslint-enable prefer-const */

  const search = useDebouncedSearch((q) => onSearch?.(q), 300);

  // Sync external value to internal state ONLY when the prop actually changes
  // (e.g. parent calls clearSearch). We track the previous prop value to avoid
  // resetting user input — without this, the $effect would fire on every
  // keystroke because localValue diverges from the prop during debounce.
  let prevValue = $state('');
  $effect(() => {
    // Read `value` reactively — this makes the effect re-run when the prop changes.
    // Compare against prevValue using untrack to avoid circular dependency.
    const currentProp = value;
    const prev = $state.snapshot(prevValue);
    if (currentProp !== prev) {
      prevValue = currentProp;
      search.setValue(currentProp);
    }
  });

  export function focus() {
    inputRef?.focus();
  }

  export function clear() {
    search.handleClear();
  }

  export function getValue() {
    return search.query;
  }
</script>

<div class="relative h-full w-full min-w-0">
  <div class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted">
    <Icon name="search" size={variant === 'toolbar' ? 16 : 14} />
  </div>
  <input
    bind:this={inputRef}
    type="text"
    {placeholder}
    aria-label={placeholder}
    class="w-full text-body text-text-primary placeholder:text-[var(--color-panel-muted)] transition-all duration-200 focus:outline-none pl-9 {search.query
      ? 'pr-9'
      : 'pr-2'} {variant === 'toolbar'
      ? 'h-9 rounded-[9px] border border-border-control bg-surface-white'
      : 'soft-ring rounded-xl border border-border-light bg-surface-white py-3 focus:border-blueprint-blue/30 focus:ring-2 focus:ring-blueprint-blue/15'}"
    value={search.query}
    oninput={search.handleInput}
  />
  {#if search.query}
    <button
      class="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-subtle-gray text-text-muted transition-colors duration-200 hover:text-text-primary"
      onclick={search.handleClear}
      aria-label="Effacer la recherche"
    >
      <Icon name="x" size={14} />
    </button>
  {:else if variant === 'default'}
    <kbd
      class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 select-none rounded-md border border-border-light bg-subtle-gray px-1.5 py-0.5 font-mono text-micro font-medium text-text-muted"
      aria-hidden="true"
      title="Appuyez sur / pour rechercher"
    >
      /
    </kbd>
  {/if}
</div>
