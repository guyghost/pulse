/**
 * Where each 0.2.5 card action lives in 0.2.6.
 * Decision: favourite, comparison and copy stay reachable from the detail
 * sheet (« Voir la fiche »). Only the swipe gesture is removed.
 *
 * Detail sheet in 0.2.5 (MissionInvestigationDrawer): tracking action,
 * « Copier l'accroche IA », « Comparer », « Masquer » / « Restaurer »,
 * « Ouvrir » link. Missing there: favourite, copy link, status transitions
 * beyond « Suivre », relevance feedback.
 */

import type { CardActionPlacement, LegacyCardAction } from './panel-types';

export const CARD_ACTION_PLACEMENT: Readonly<Record<LegacyCardAction, CardActionPlacement>> = {
  favorite: 'detailSheet',
  compare: 'detailSheet',
  copyLink: 'detailSheet',
  copyPitch: 'detailSheet',
  hide: 'detailSheet',
  follow: 'detailSheet',
  trackingTransitions: 'detailSheet',
  relevanceFeedback: 'detailSheet',
  openToApply: 'detailSheet',
  // The dense row shows the essentials; the details move to the sheet.
  expandDetails: 'detailSheet',
  swipeFavorite: 'removed',
  swipeHide: 'removed',
};

/** Actions offered directly in the « Pourquoi A ? » block. */
export const WHY_BLOCK_ACTIONS = ['openAnnouncement', 'follow', 'dismiss', 'viewSheet'] as const;
export type WhyBlockAction = (typeof WHY_BLOCK_ACTIONS)[number];

/**
 * Actions of the 0.2.5 card that the detail sheet does not offer yet and that
 * lot 3 must add so that only the swipe disappears.
 */
export const DETAIL_SHEET_ACTIONS_TO_ADD: readonly LegacyCardAction[] = [
  'favorite',
  'copyLink',
  'trackingTransitions',
  'relevanceFeedback',
];
