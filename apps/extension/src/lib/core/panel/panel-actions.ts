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

/**
 * « Voir la fiche » (design decision, 17 Dec. 2026), for lot 3: secondary
 * text link at the end of the action row, right-aligned, after « Écarter ».
 * Link colour #0a56c9, no icon, hit target at least 24 px. Tab order in the
 * block: « Ouvrir sur {plateforme} », « Suivre » (S), « Écarter » (X), then
 * « Voir la fiche ».
 */
export const VIEW_SHEET_LINK = {
  label: 'Voir la fiche',
  placement: 'afterDismiss',
  align: 'right',
  style: 'secondaryTextLink',
  color: '#0a56c9',
  icon: false,
  minTargetPx: 24,
} as const;

export const WHY_BLOCK_TAB_ORDER = ['openAnnouncement', 'follow', 'dismiss', 'viewSheet'] as const;
