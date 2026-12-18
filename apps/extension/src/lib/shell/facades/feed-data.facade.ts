/**
 * Feed Data Facade — Single entry point for feed-related data operations.
 *
 * Groups missions, seen, favorites, hidden, and connector status access
 * behind a clean API. UI pages import this instead of individual storage modules.
 */
import { sendMessage } from '../messaging/bridge';
import { validateMessage } from '../messaging/schemas';
import type { UserProfile } from '../../core/types/profile';
import type { Mission } from '../../core/types/mission';
import type { PersistedConnectorStatus } from '../../core/types/connector-status';
import type { SavedFeedView } from '../../core/types/feed-view';
import type { DeepLinkIntent } from '../../core/deep-link/deep-link-intent';

export type FeedSortBy = 'score' | 'date' | 'tjm' | 'personalized';

export { getConnectorsMeta } from '../connectors/meta';
export { markAsSeen } from '../../core/seen/mark-seen';
export {
  toggleFavorite,
  toggleHidden,
  filterHidden,
  filterFavoritesOnly,
} from '../../core/favorites/favorites';

export async function getMissions(): Promise<Mission[]> {
  const response = await sendMessage({ type: 'GET_FEED_MISSIONS' });
  if (response?.type === 'FEED_MISSIONS_RESULT' && Array.isArray(response.payload)) {
    return response.payload;
  }
  if (response?.type === 'FEED_MISSIONS_FAILED' && validateMessage(response).valid) {
    throw new Error(response.payload.message);
  }
  throw new Error('La réponse du catalogue local est invalide. Réessayez.');
}

export interface FeedMissionsPage {
  missions: Mission[];
  total: number;
  hasMore: boolean;
}

/**
 * Read one date-sorted slice of the persisted catalogue (newest first).
 * Used by the feed bootstrap so the first screen renders from a small page
 * instead of waiting for the whole store; remaining pages are hydrated
 * progressively by the caller.
 */
export async function getFeedMissionsPage(options: {
  page: number;
  pageSize: number;
}): Promise<FeedMissionsPage> {
  const response = await sendMessage({
    type: 'GET_FEED_MISSIONS_PAGE',
    payload: { page: options.page, pageSize: options.pageSize },
  });
  return response.type === 'FEED_MISSIONS_PAGE_RESULT'
    ? response.payload
    : { missions: [], total: 0, hasMore: false };
}

export async function getConnectorStatuses(): Promise<PersistedConnectorStatus[]> {
  const response = await sendMessage({ type: 'GET_PERSISTED_CONNECTOR_STATUSES' });
  return response.type === 'PERSISTED_CONNECTOR_STATUSES_RESULT' ? response.payload : [];
}

export async function getFavorites(): Promise<Record<string, number>> {
  const response = await sendMessage({ type: 'GET_FEED_FAVORITES' });
  return response.type === 'FEED_FAVORITES_RESULT' ? response.payload : {};
}

export async function saveFavorites(favorites: Record<string, number>): Promise<void> {
  const response = await sendMessage({ type: 'SAVE_FEED_FAVORITES', payload: favorites });
  if (response.type !== 'FEED_FAVORITES_SAVED' || !response.payload.saved) {
    throw new Error('Favorite mission save failed.');
  }
}

export async function getHidden(): Promise<Record<string, number>> {
  const response = await sendMessage({ type: 'GET_FEED_HIDDEN' });
  return response.type === 'FEED_HIDDEN_RESULT' ? response.payload : {};
}

export async function saveHidden(hidden: Record<string, number>): Promise<void> {
  const response = await sendMessage({ type: 'SAVE_FEED_HIDDEN', payload: hidden });
  if (response.type !== 'FEED_HIDDEN_SAVED' || !response.payload.saved) {
    throw new Error('Hidden mission save failed.');
  }
}

export async function getFeedSortBy(): Promise<FeedSortBy> {
  const response = await sendMessage({ type: 'GET_FEED_SORT' });
  return response.type === 'FEED_SORT_RESULT' ? response.payload : 'score';
}

export async function setFeedSortBy(sortBy: FeedSortBy): Promise<void> {
  const response = await sendMessage({ type: 'SAVE_FEED_SORT', payload: sortBy });
  if (response.type !== 'FEED_SORT_SAVED' || !response.payload.saved) {
    throw new Error('Feed sort save failed.');
  }
}

export async function getFeedSavedViews(): Promise<SavedFeedView[]> {
  const response = await sendMessage({ type: 'GET_FEED_SAVED_VIEWS' });
  if (response.type !== 'FEED_SAVED_VIEWS_RESULT') {
    throw new Error('Impossible de charger les recherches enregistrées.');
  }
  return response.payload;
}

export async function setFeedSavedViews(views: SavedFeedView[]): Promise<void> {
  const response = await sendMessage({ type: 'SAVE_FEED_SAVED_VIEWS', payload: views });
  if (response.type !== 'FEED_SAVED_VIEWS_SAVED' || !response.payload.saved) {
    throw new Error('Feed saved views save failed.');
  }
}

export async function getNotifiedIds(): Promise<string[]> {
  const response = await sendMessage({ type: 'GET_NOTIFIED_MISSIONS' });
  return response.type === 'NOTIFIED_MISSIONS_RESULT' ? response.payload : [];
}

export async function getSeenIds(): Promise<string[]> {
  const response = await sendMessage({ type: 'GET_SEEN_MISSIONS' });
  return response.type === 'SEEN_MISSIONS_RESULT' ? response.payload : [];
}

export async function saveSeenIds(seenIds: string[]): Promise<void> {
  const response = await sendMessage({ type: 'SAVE_SEEN_MISSIONS', payload: seenIds });
  if (response.type !== 'SEEN_MISSIONS_SAVED' || !response.payload.saved) {
    throw new Error('Seen mission save failed.');
  }
}

export async function resetNewMissionCount(): Promise<void> {
  const response = await sendMessage({ type: 'RESET_NEW_MISSION_COUNT' });
  if (response.type !== 'NEW_MISSION_COUNT_RESET' || !response.payload.reset) {
    throw new Error('New mission count reset failed.');
  }
}

export async function clearExtensionBadge(): Promise<void> {
  const response = await sendMessage({ type: 'CLEAR_EXTENSION_BADGE' });
  if (response.type !== 'EXTENSION_BADGE_CLEARED' || !response.payload.cleared) {
    throw new Error('Extension badge clear failed.');
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  const response = await sendMessage({ type: 'OPEN_EXTERNAL_URL', payload: { url } });
  if (response.type !== 'EXTERNAL_URL_OPENED' || !response.payload.opened) {
    throw new Error('External URL open failed.');
  }
}

export async function getProfile(): Promise<UserProfile | null> {
  const response = await sendMessage({ type: 'GET_PROFILE' });
  return response.type === 'PROFILE_RESULT' ? response.payload : null;
}

/**
 * Atomically consume the pending deep-link focus intent (single-consume, I1).
 * Returns the intent if one was pending, or null. Never throws — a failure to
 * consume is non-fatal (panel simply opens on the normal feed).
 */
export async function consumeDeepLinkIntent(): Promise<DeepLinkIntent | null> {
  try {
    const response = await sendMessage({ type: 'CONSUME_DEEP_LINK_INTENT' });
    return response.type === 'DEEP_LINK_INTENT_CONSUMED' ? response.payload.intent : null;
  } catch {
    return null;
  }
}

/**
 * Subscribe to NOTIFICATION_CLICKED broadcasts from the service worker.
 *
 * The SW fires this when the user clicks a mission notification while the side
 * panel is already open. chrome.sidePanel.open() is a no-op on an already-open
 * panel, so without this broadcast the panel would never learn that a fresh
 * deep-link intent was written and should be consumed (thread A fix).
 *
 * Returns an unsubscribe function. The handler is invoked with no arguments.
 */
export function subscribeToNotificationClicked(handler: () => void): () => void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) {
    return () => {};
  }

  const listener = (message: unknown): undefined => {
    if (
      typeof message === 'object' &&
      message !== null &&
      (message as { type?: unknown }).type === 'NOTIFICATION_CLICKED'
    ) {
      handler();
    }
    return undefined;
  };

  chrome.runtime.onMessage.addListener(listener);
  return () => {
    chrome.runtime.onMessage.removeListener(listener);
  };
}

export async function getMissionFeedback(): Promise<
  import('../../core/feed/local-feedback').MissionFeedbackMap
> {
  const response = await sendMessage({ type: 'GET_MISSION_FEEDBACK' });
  if (response.type !== 'MISSION_FEEDBACK_RESULT' || !validateMessage(response).valid) {
    throw new Error('Impossible de charger les retours locaux.');
  }
  return response.payload;
}

export async function saveMissionFeedback(
  feedback: import('../../core/feed/local-feedback').MissionFeedbackMap
): Promise<void> {
  const response = await sendMessage({ type: 'SAVE_MISSION_FEEDBACK', payload: feedback });
  if (response.type !== 'MISSION_FEEDBACK_SAVED' || !response.payload.saved) {
    throw new Error('Impossible d’enregistrer le retour local.');
  }
}
