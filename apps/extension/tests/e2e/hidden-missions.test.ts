import { test, expect } from '@playwright/test';
import {
  showHiddenMissions,
  ensureFeedVisible,
  favoriteMission,
  favoritesToggle,
  hideMission,
  openMissionDetails,
  closeMissionDetails,
  openMissionMenu,
  missionCards,
  toggleFavoritesFilter,
  expectMissionCount,
  clearAndInjectMissions,
} from './helpers';

test.describe('Hidden Missions Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Clear hidden state from previous tests (must run before navigation)
    await page.addInitScript(() => {
      try {
        localStorage.removeItem('hiddenMissions');
      } catch {
        /* ignore */
      }
    });
    await ensureFeedVisible(page);
  });

  test('hides a mission and decreases count', async ({ page }) => {
    await clearAndInjectMissions(page, 5);

    const initialCount = await missionCards(page).count();

    const card = missionCards(page).first();
    await hideMission(card);

    await expectMissionCount(page, initialCount - 1);
    await expect(page.getByRole('button', { name: /Voir les écartées/ })).toBeVisible({
      timeout: 5000,
    });
  });

  test('revealing hidden missions restores count', async ({ page }) => {
    await clearAndInjectMissions(page, 5);

    const initialCount = await missionCards(page).count();

    const card = missionCards(page).first();
    await hideMission(card);
    await expectMissionCount(page, initialCount - 1);

    await showHiddenMissions(page);
    await expectMissionCount(page, initialCount);
    const dialog = await openMissionDetails(card);
    await (
      await openMissionMenu(dialog)
    )
      .getByRole('menuitemcheckbox', { name: 'Restaurer' })
      .click();
    await closeMissionDetails(dialog);
    await expect(page.getByRole('button', { name: /Masquer les écartées/ })).toHaveCount(0);
  });

  test('hidden missions link is not visible when none are hidden', async ({ page }) => {
    await clearAndInjectMissions(page, 5);

    await expect(page.getByRole('button', { name: /Voir les écartées/ })).not.toBeVisible();
  });

  test('combining hide and favorite filters works', async ({ page }) => {
    await clearAndInjectMissions(page, 5);

    const initialCount = await missionCards(page).count();

    // Favorite the first card
    const firstCard = missionCards(page).first();
    await favoriteMission(firstCard);
    await hideMission(missionCards(page).nth(1));
    await expectMissionCount(page, initialCount - 1);

    // Show only favorites (opens the operational dashboard)
    await toggleFavoritesFilter(page, true);
    await expectMissionCount(page, 1);

    // Back to all — same dashboard toggle
    await favoritesToggle(page).click();
    await expectMissionCount(page, initialCount - 1);
    await expect(page.getByRole('button', { name: /Voir les écartées/ })).toBeVisible({
      timeout: 5000,
    });
  });
});
