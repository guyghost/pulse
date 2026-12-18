import { mount, unmount } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import FeedSegments from '../../../src/ui/molecules/FeedSegments.svelte';

describe('FeedSegments', () => {
  it.each([null, 0, 12])('has a single tab stop and a review count of %s', async (count) => {
    const target = document.createElement('div');
    document.body.append(target);
    const onChange = vi.fn();
    const component = mount(FeedSegments, {
      target,
      props: { segment: 'toReview', count, onChange },
    });
    const tabs = target.querySelectorAll<HTMLButtonElement>('[role=tablist] [role=tab]');
    expect(tabs).toHaveLength(2);
    expect([...tabs].map((tab) => [tab.id, tab.getAttribute('aria-controls')])).toEqual([
      ['feed-tab-toReview', 'feed-results'],
      ['feed-tab-all', 'feed-results'],
    ]);
    expect(tabs[0].textContent?.trim()).toBe(
      count === null ? 'À examiner' : `À examiner · ${count}`
    );
    expect(tabs[1].textContent?.trim()).toBe('Toutes');
    expect([...tabs].map((tab) => [tab.getAttribute('aria-selected'), tab.tabIndex])).toEqual([
      ['true', 0],
      ['false', -1],
    ]);
    tabs[0].focus();
    for (const [index, key] of ['ArrowRight', 'ArrowLeft'].entries()) {
      tabs[index].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      expect(document.activeElement).toBe(tabs[1 - index]);
    }
    expect(onChange.mock.calls).toEqual([['all'], ['toReview']]);
    await unmount(component);
    target.remove();
  });
});
