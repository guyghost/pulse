import { describe, expect, it } from 'vitest';
import {
  CARD_ACTION_PLACEMENT,
  DETAIL_SHEET_ACTIONS_TO_ADD,
  countSegments,
  filterSegment,
  isFollowed,
  isNewMission,
  isToReview,
  marksSeen,
  resolvePanelSurface,
  resolveSourceBanner,
  segmentLabel,
  type MissionDisposition,
} from '$lib/core/panel';

const m = (
  id: string,
  trackingStatus: MissionDisposition['trackingStatus'] = null,
  hidden = false,
  nextActionAt: string | null = null
): MissionDisposition => ({ id, trackingStatus, hidden, nextActionAt });

const LIST: MissionDisposition[] = [
  m('new'),
  m('seen-detected', 'detected'),
  m('followed', 'selected'),
  m('applied', 'applied'),
  m('dismissed', null, true),
  m('detected-scheduled', 'detected', false, '2026-12-20T09:00:00Z'),
  m('followed-dismissed', 'selected', true),
];

describe('segments', () => {
  it('« suivie » follows the existing tracked-dossier rule', () => {
    expect(isFollowed({ trackingStatus: null })).toBe(false);
    expect(isFollowed({ trackingStatus: 'detected' })).toBe(false);
    expect(isFollowed({ trackingStatus: 'detected', nextActionAt: null })).toBe(false);
    expect(isFollowed({ trackingStatus: 'detected', nextActionAt: 'invalide' })).toBe(false);
    expect(isFollowed({ trackingStatus: 'detected', nextActionAt: '2026-12-20T09:00:00Z' })).toBe(
      true
    );
    expect(isFollowed({ trackingStatus: 'selected' })).toBe(true);
    expect(isFollowed({ trackingStatus: 'archived' })).toBe(true);
  });

  it('« À examiner » = neither followed nor dismissed', () => {
    expect(filterSegment(LIST, 'toReview', { showHidden: false }).map((x) => x.id)).toEqual([
      'new',
      'seen-detected',
    ]);
    expect(isToReview(m('x', 'detected'))).toBe(true);
  });

  it('« Toutes » includes followed missions but not dismissed ones', () => {
    expect(filterSegment(LIST, 'all', { showHidden: false }).map((x) => x.id)).toEqual([
      'new',
      'seen-detected',
      'followed',
      'applied',
      'detected-scheduled',
    ]);
  });

  it('« Voir les écartées » lets dismissed missions into « Toutes » only', () => {
    expect(filterSegment(LIST, 'all', { showHidden: true })).toHaveLength(7);
    expect(filterSegment(LIST, 'toReview', { showHidden: true })).toHaveLength(2);
  });

  it('counts and labels', () => {
    expect(countSegments(LIST, { showHidden: false })).toEqual({ toReview: 2, all: 5 });
    expect(segmentLabel('toReview', 9)).toBe('À examiner · 9');
    expect(segmentLabel('toReview', null)).toBe('À examiner');
    expect(segmentLabel('all', 4)).toBe('Toutes');
  });
});

describe('« Nouveau »', () => {
  it('is shown iff the mission is not seen', () => {
    const seen = new Set(['seen']);
    expect(isNewMission('fresh', seen)).toBe(true);
    expect(isNewMission('seen', seen)).toBe(false);
  });

  it('selecting does not mark as seen; dwell and explicit opening do', () => {
    expect(marksSeen('select')).toBe(false);
    expect(marksSeen('dwell')).toBe(true);
    expect(marksSeen('openAnnouncement')).toBe(true);
    expect(marksSeen('openSheet')).toBe(true);
  });
});

describe('card actions placement', () => {
  it('keeps favourite, comparison and copy in the detail sheet; removes only the swipe', () => {
    expect(CARD_ACTION_PLACEMENT.favorite).toBe('detailSheet');
    expect(CARD_ACTION_PLACEMENT.compare).toBe('detailSheet');
    expect(CARD_ACTION_PLACEMENT.copyLink).toBe('detailSheet');
    expect(CARD_ACTION_PLACEMENT.copyPitch).toBe('detailSheet');
    expect(CARD_ACTION_PLACEMENT.swipeFavorite).toBe('removed');
    expect(CARD_ACTION_PLACEMENT.swipeHide).toBe('removed');
    expect(DETAIL_SHEET_ACTIONS_TO_ADD).toEqual([
      'favorite',
      'copyLink',
      'trackingTransitions',
      'relevanceFeedback',
    ]);
    expect(CARD_ACTION_PLACEMENT.trackingTransitions).toBe('detailSheet');
    expect(CARD_ACTION_PLACEMENT.relevanceFeedback).toBe('detailSheet');
  });
});

describe('surfaces', () => {
  const base = {
    loading: false,
    trackingLoaded: true,
    blockingStory: false,
    hasCompletedScan: true,
    segment: 'toReview' as const,
    counts: { toReview: 3, all: 5 },
    filtersActive: false,
    activeFilterCount: 0,
  };

  it('shows the list when the segment has rows', () => {
    expect(resolvePanelSurface(base)).toEqual({ kind: 'list' });
  });

  it('shows the skeleton while cold loading', () => {
    expect(resolvePanelSurface({ ...base, loading: true })).toEqual({ kind: 'loading' });
  });

  it('first scan when nothing was scanned', () => {
    expect(
      resolvePanelSurface({ ...base, hasCompletedScan: false, counts: { toReview: 0, all: 0 } })
    ).toEqual({ kind: 'emptyFirstScan' });
  });

  it('filters too restrictive', () => {
    expect(
      resolvePanelSurface({
        ...base,
        counts: { toReview: 0, all: 0 },
        filtersActive: true,
        activeFilterCount: 2,
      })
    ).toEqual({ kind: 'emptyFilters', activeFilterCount: 2 });
  });

  it('all reviewed when « À examiner » is empty but « Toutes » is not', () => {
    expect(resolvePanelSurface({ ...base, counts: { toReview: 0, all: 4 } })).toEqual({
      kind: 'emptyAllReviewed',
    });
  });

  it('waits for tracking records before deciding the segments', () => {
    expect(resolvePanelSurface({ ...base, trackingLoaded: false })).toEqual({ kind: 'loading' });
  });

  it('lets a blocking operational story own the surface', () => {
    expect(
      resolvePanelSurface({ ...base, blockingStory: true, counts: { toReview: 0, all: 0 } })
    ).toEqual({ kind: 'operationalStory' });
  });

  it('scanned with no mission at all', () => {
    expect(resolvePanelSurface({ ...base, counts: { toReview: 0, all: 0 } })).toEqual({
      kind: 'emptyAll',
    });
    expect(
      resolvePanelSurface({ ...base, segment: 'all', counts: { toReview: 0, all: 0 } })
    ).toEqual({ kind: 'emptyAll' });
  });

  it('source error is a banner, not a surface', () => {
    const surface = resolvePanelSurface(base);
    expect(resolveSourceBanner(surface, ['Hiway'])).toEqual({
      kind: 'sourceError',
      sources: ['Hiway'],
    });
    expect(resolveSourceBanner(surface, [])).toBeNull();
    expect(resolveSourceBanner({ kind: 'loading' }, ['Hiway'])).toBeNull();
  });
});
