import { describe, expect, it } from 'vitest';
import { markAsNotified, MAX_NOTIFIED_IDS } from '$lib/core/seen/mark-notified';

describe('markAsNotified', () => {
  it('keeps first delivery order and does not mutate either input', () => {
    const previous = Object.freeze(['a', 'b']);
    const delivered = Object.freeze(['b', 'c', 'c', 'a', 'd']);
    expect(markAsNotified(previous, delivered)).toEqual(['a', 'b', 'c', 'd']);
    expect(markAsNotified([], [])).toEqual([]);
  });

  it('evicts only the oldest unique IDs above 2,000', () => {
    expect(MAX_NOTIFIED_IDS).toBe(2000);
    const ids = Array.from({ length: MAX_NOTIFIED_IDS }, (_, i) => String(i));
    expect(markAsNotified(ids, ['0'])).toEqual(ids);
    expect(markAsNotified(ids, ['0', 'new', 'new'])).toEqual([...ids.slice(1), 'new']);
    expect(markAsNotified([], ['old', ...ids])).toEqual(ids);
  });
});
