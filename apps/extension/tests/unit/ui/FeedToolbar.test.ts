import { describe, it, expect, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import FeedToolbar from '../../../src/ui/molecules/FeedToolbar.svelte';

function setup(expanded: boolean) {
  const target = document.createElement('div');
  const props = {
    searchQuery: '',
    activeFilterCount: expanded ? 2 : 0,
    showFilters: expanded,
    showAdvancedControls: expanded,
    scanEnabled: !expanded,
    canStopScan: false,
    onSearch: vi.fn(),
    onToggleFilters: vi.fn(),
    onRefresh: vi.fn(),
    onToggleDetails: vi.fn(),
  };
  const component = mount(FeedToolbar, { target, props });
  return { target, props, component };
}

describe('FeedToolbar', () => {
  it('exposes the collapsed controls, forwards actions and debounces search', async () => {
    vi.useFakeTimers();
    const { target, props, component } = setup(false);
    try {
      const [filters, refresh, details] = target.querySelectorAll('button');
      expect(filters.hasAttribute('aria-controls')).toBe(false);
      expect(filters.getAttribute('aria-expanded')).toBe('false');
      expect(target.querySelector('#feed-filter-count')).toBeNull();
      expect(refresh.getAttribute('aria-label')).toBe('Actualiser');
      expect(details.getAttribute('aria-label')).toBe('Afficher les détails opérationnels');
      filters.click();
      refresh.click();
      details.click();
      expect(props.onToggleFilters).toHaveBeenCalledOnce();
      expect(props.onRefresh).toHaveBeenCalledOnce();
      expect(props.onToggleDetails).toHaveBeenCalledOnce();
      const input = target.querySelector('input')!;
      input.value = 'Svelte';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await tick();
      vi.advanceTimersByTime(300);
      expect(props.onSearch).toHaveBeenCalledWith('Svelte');
    } finally {
      await unmount(component);
      vi.useRealTimers();
    }
  });

  it('reports the active count, expanded states and unavailable refresh', async () => {
    const { target, component } = setup(true);
    expect(
      target.querySelector('[aria-controls="filter-panel"]')?.getAttribute('aria-expanded')
    ).toBe('true');
    expect(target.querySelectorAll('[aria-expanded="true"]')).toHaveLength(2);
    expect(target.querySelector('#feed-filter-count')?.textContent).toContain('2');
    expect(target.querySelector<HTMLButtonElement>('[aria-label="Actualiser"]')?.disabled).toBe(
      true
    );
    await unmount(component);
  });
});
