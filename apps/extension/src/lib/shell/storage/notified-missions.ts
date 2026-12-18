import { MAX_NOTIFIED_IDS } from '../../core/seen/mark-notified';

const STORAGE_KEY = 'notifiedMissionIds';

export async function getNotifiedIds(): Promise<string[]> {
  const result = await chrome.storage.local.get([STORAGE_KEY]);
  return (result[STORAGE_KEY] as string[] | undefined) ?? [];
}

export async function saveNotifiedIds(ids: string[]): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: ids.slice(-MAX_NOTIFIED_IDS) });
}
