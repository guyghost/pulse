/**
 * Which surface the list area shows: list, skeleton, or one of the empty
 * states (04 filters, 07 first scan, 08 all reviewed). A source error is a
 * banner above the list, never a replacement (screen 06).
 *
 * Composition with the existing feed story (`buildFeedStory`): operational
 * stories that replace the list (feed load error, no connector enabled, no
 * browser session, offline without cache) keep priority and stay the single
 * owner of those cases. `resolvePanelSurface` only decides between the list
 * and the 0.2.6 empty states once no blocking story applies.
 */

import type { PanelSegment } from './panel-types';
import type { SegmentCounts } from './panel-segments';

export type PanelSurface =
  | { readonly kind: 'loading' }
  | { readonly kind: 'operationalStory' }
  | { readonly kind: 'emptyFirstScan' }
  | { readonly kind: 'emptyFilters'; readonly activeFilterCount: number }
  | { readonly kind: 'emptyAllReviewed' }
  | { readonly kind: 'emptyAll' }
  | { readonly kind: 'list' };

export interface PanelSurfaceInput {
  /** Cold load: no mission available yet and a load/scan is running. */
  readonly loading: boolean;
  /** Tracking records loaded; until then followed missions are unknown. */
  readonly trackingLoaded: boolean;
  /** A blocking operational story from `buildFeedStory` applies and no cached mission is shown. */
  readonly blockingStory: boolean;
  readonly hasCompletedScan: boolean;
  readonly segment: PanelSegment;
  readonly counts: SegmentCounts;
  /**
   * Search or filters active. Must include the favourites-only filter (f),
   * alert and wave filters, which the existing `filterActive` does not all
   * cover.
   */
  readonly filtersActive: boolean;
  readonly activeFilterCount: number;
}

export function resolvePanelSurface(input: PanelSurfaceInput): PanelSurface {
  if (input.loading || !input.trackingLoaded) {
    return { kind: 'loading' };
  }
  if (input.blockingStory) {
    return { kind: 'operationalStory' };
  }
  const shown = input.segment === 'toReview' ? input.counts.toReview : input.counts.all;
  if (shown > 0) {
    return { kind: 'list' };
  }
  if (!input.hasCompletedScan && input.counts.all === 0 && !input.filtersActive) {
    return { kind: 'emptyFirstScan' };
  }
  if (input.filtersActive) {
    return { kind: 'emptyFilters', activeFilterCount: input.activeFilterCount };
  }
  if (input.segment === 'toReview' && input.counts.all > 0) {
    return { kind: 'emptyAllReviewed' };
  }
  // Scanned, nothing stored at all, or « Toutes » empty without filters.
  return { kind: 'emptyAll' };
}

export interface SourceErrorBanner {
  readonly kind: 'sourceError';
  readonly sources: readonly string[];
}

/** The banner coexists with any surface except the cold loading skeleton. */
export function resolveSourceBanner(
  surface: PanelSurface,
  brokenSources: readonly string[]
): SourceErrorBanner | null {
  if (surface.kind === 'loading' || brokenSources.length === 0) {
    return null;
  }
  return { kind: 'sourceError', sources: [...brokenSources] };
}
