import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import type { createFeedStore } from '$lib/state/feed.svelte';
import { createTracking, transitionStatus } from '$lib/core/tracking';
import FeedPage from '../../../src/ui/pages/FeedPage.svelte';
import { generateMockMissions } from '../../fixtures/large-dataset';

const loadTracking = vi.hoisted(() => vi.fn());
vi.mock('$lib/shell/messaging/bridge', () => ({
  subscribeMessages: () => () => {},
  sendMessage: async ({ type }: { type: string }) => {
    switch (type) {
      case 'GET_TRACKINGS':
        return loadTracking();
      case 'GET_FEED_SAVED_VIEWS':
        return { type: 'FEED_SAVED_VIEWS_RESULT', payload: [] };
      case 'GET_MISSION_FEEDBACK':
        return { type: 'MISSION_FEEDBACK_RESULT', payload: {} };
      default:
        return { type: 'NOOP' };
    }
  },
}));

let feed: ReturnType<typeof createFeedStore>;
vi.mock('$lib/shell/facades/feed-controller.svelte', () => ({
  createFeedController: (store: ReturnType<typeof createFeedStore>) => {
    feed = store;
    return {
      isScanning: false,
      scanProgress: { current: 0, total: 0, percent: 0, connectorName: '' },
      ownedScan: null,
      lastScanAt: Date.now(),
      pendingMissions: [],
      enabledConnectorIds: new Set(),
      healthSnapshots: new Map(),
      parserHealthRecords: new Map(),
      sourceStatuses: [],
      connectorStatuses: new Map(),
      persistedStatuses: [],
      dispose: () => {},
    };
  },
}));

describe('FeedPage', () => {
  let target: HTMLElement;
  let component: ReturnType<typeof FeedPage>;

  beforeEach(() => {
    vi.stubGlobal('chrome', {
      storage: {
        local: { get: async () => ({ lastVisitAt: Date.now() - 3_600_000 }), set: async () => {} },
      },
    });
    loadTracking.mockReset().mockResolvedValue({ type: 'TRACKINGS_RESULT', payload: [] });
    target = document.createElement('div');
    document.body.append(target);
  });

  function mountPage() {
    component = mount(FeedPage, { target });
    flushSync();
  }

  async function openDetails() {
    await vi.waitFor(() => expect(target.querySelector('[role=listbox]')).not.toBeNull());
    target.querySelector<HTMLElement>('[data-testid=feed-scroll-container]')!.scrollTo = vi.fn();
    target
      .querySelector<HTMLButtonElement>('[aria-label="Afficher les détails opérationnels"]')!
      .click();
    await tick();
  }

  afterEach(async () => {
    await unmount(component);
    target.remove();
    vi.unstubAllGlobals();
  });

  it('stops announcing a scan once the feed loads, even while tracking loads or fails', async () => {
    const tracking = Promise.withResolvers<never>();
    loadTracking.mockReturnValue(tracking.promise);
    mountPage();
    const header = target.querySelector('header')!;
    expect(header.textContent).toContain('Scan en cours…');
    feed.setMissions(generateMockMissions(1));
    await vi.waitFor(() => expect(loadTracking).toHaveBeenCalled());
    expect(header.textContent).toContain('Dernier scan');
    tracking.reject(new Error('Tracking unavailable'));
    await vi.waitFor(() => expect(target.textContent).toContain('Réessayer le suivi'));
    expect(header.textContent).toContain('Dernier scan');
  });

  it('clears the wave filter permanently when only older search results remain', async () => {
    mountPage();
    const [fresh, older] = generateMockMissions(2);
    feed.setMissions([fresh, { ...older, title: 'Rust' }]);
    await openDetails();
    target.querySelector<HTMLButtonElement>('[data-testid=catch-up-briefing] button')!.click();
    await tick();
    expect(target.querySelectorAll('[role=option]')).toHaveLength(1);
    feed.search('Rust');
    await tick();
    expect(target.querySelector('#feed-filter-count')).toBeNull();
    feed.clearSearch();
    await tick();
    expect(target.querySelectorAll('[role=option]')).toHaveLength(2);
  });

  it('suggests only visible missions and keeps the all-reviewed state with cached dossiers', async () => {
    const [pending, followed] = generateMockMissions(2);
    loadTracking.mockResolvedValue({
      type: 'TRACKINGS_RESULT',
      payload: [transitionStatus(createTracking(followed.id, 1), 'selected', 2)],
    });
    mountPage();
    feed.setMissions([
      { ...pending, score: 40 },
      { ...followed, score: 95 },
    ]);
    await openDetails();
    const story = () => target.querySelector('[data-testid=operational-story-inline]');
    expect(story()?.textContent).toContain('Voir la nouvelle mission');
    feed.setMissions([followed]);
    await tick();
    expect(story()).toBeNull();
    expect(target.querySelector('[data-testid=feed-list-empty] h2')?.textContent).toContain(
      'Tu as tout examiné'
    );
  });

  it.each(['list', 'search'])(
    'moves focus to the blocking story only when focus is outside search (%s)',
    async (origin) => {
      mountPage();
      feed.setMissions(generateMockMissions(1));
      feed.setError('Récupération interrompue');
      await vi.waitFor(() => expect(target.querySelector('[role=listbox]')).not.toBeNull());
      const search = target.querySelector<HTMLInputElement>('[data-testid=feed-toolbar] input')!;
      const list = target.querySelector<HTMLElement>('[role=listbox]')!;
      (origin === 'search' ? search : list).focus();

      feed.search('no-such-mission');
      await tick();
      const heading = target.querySelector<HTMLElement>('[data-testid=feed-list-empty] h3');
      expect(heading?.textContent).toContain('Impossible de récupérer les missions');
      // Wait for both the page's deferred reveal and the list's DOM update.
      await tick();
      await tick();
      expect(document.activeElement).toBe(origin === 'search' ? search : heading);
    }
  );
});
