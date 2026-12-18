import { mount, unmount } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_STATE_CONTENT } from '$lib/core/panel';
import PanelEmptyState from '../../../src/ui/molecules/PanelEmptyState.svelte';

describe('PanelEmptyState', () => {
  it.each([
    ['emptyFirstScan', 'scan', 'profile'],
    ['emptyFilters', 'filters', 'scan'],
    ['emptyAllReviewed', 'all', 'scan'],
    ['emptyAll', 'profile', 'scan'],
  ] as const)('renders %s and routes both actions', async (kind, primary, secondary) => {
    const target = document.createElement('div');
    const action = vi.fn();
    const component = mount(PanelEmptyState, {
      target,
      props: {
        kind,
        onScan: () => action('scan'),
        onProfile: () => action('profile'),
        onFilters: () => action('filters'),
        onShowAll: () => action('all'),
      },
    });
    const content = EMPTY_STATE_CONTENT[kind];
    expect(target.querySelector('h2[tabindex="-1"]')?.textContent?.trim()).toBe(content.title);
    expect(target.textContent).toContain(content.text);
    expect(target.textContent).not.toMatch(/[0-9%]/);
    expect(target.textContent?.includes('Chaque mission reçoit une note de A à F.')).toBe(
      kind === 'emptyFirstScan'
    );
    const buttons = [...target.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent?.trim())).toEqual([
      content.primaryAction,
      content.secondaryAction,
    ]);
    buttons.forEach((button) => button.click());
    expect(action.mock.calls).toEqual([[primary], [secondary]]);
    await unmount(component);
  });
});
