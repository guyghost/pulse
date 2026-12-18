import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getNotifiedIds, saveNotifiedIds } from '$lib/shell/storage/notified-missions';
import { MAX_NOTIFIED_IDS } from '$lib/core/seen/mark-notified';

describe('notified mission storage', () => {
  let stored: Record<string, string[]>;
  const get = vi.fn(async (keys: string[]) => Object.fromEntries(keys.map((k) => [k, stored[k]])));
  const set = vi.fn(async (values: Record<string, string[]>) => {
    Object.assign(stored, values);
  });

  beforeEach(() => {
    stored = { seenMissionIds: ['legacy'] };
    vi.stubGlobal('chrome', { storage: { local: { get, set } } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts empty on upgrade and round-trips independently of seen IDs', async () => {
    expect(await getNotifiedIds()).toEqual([]);
    await saveNotifiedIds(['a', 'b']);
    expect(stored).toEqual({ seenMissionIds: ['legacy'], notifiedMissionIds: ['a', 'b'] });
    expect(await getNotifiedIds()).toEqual(['a', 'b']);
    await saveNotifiedIds([]);
    expect(await getNotifiedIds()).toEqual([]);
  });

  it('bounds direct writes without mutating the caller’s array', async () => {
    const ids = Array.from({ length: MAX_NOTIFIED_IDS + 2 }, (_, i) => String(i));
    await saveNotifiedIds(ids);
    expect(await getNotifiedIds()).toEqual(ids.slice(2));
    expect(ids).toHaveLength(MAX_NOTIFIED_IDS + 2);
  });

  it('propagates storage errors so callers can distinguish a failed read from an empty list', async () => {
    get.mockRejectedValueOnce(new Error('offline'));
    set.mockRejectedValueOnce(new Error('quota'));
    await expect(getNotifiedIds()).rejects.toThrow('offline');
    await expect(saveNotifiedIds(['a'])).rejects.toThrow('quota');
    expect(stored).toEqual({ seenMissionIds: ['legacy'] });
  });
});
