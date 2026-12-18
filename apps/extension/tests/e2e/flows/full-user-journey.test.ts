import { test as baseTest, expect } from '@playwright/test';
import { test as feedTest } from '../fixtures';
import {
  SIDE_PANEL,
  allMissionsToggle,
  mockNoProfile,
  completeOnboarding,
  waitForMissions,
  getFirstMissionCard,
  favoriteMission,
  feedSearchInput,
  hideMission,
  expectFeedReady,
  expectMissionCount,
  missionCards,
  navButton,
  toggleFavoritesFilter,
  showHiddenMissions,
  injectMissions,
  getDisplayedMissionCount,
  clearFeedSearch,
} from '../helpers';

baseTest.describe('Full User Journey', () => {
  baseTest('complete user journey from onboarding to feed interactions', async ({ page }) => {
    await mockNoProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(page.getByRole('heading', { name: 'Toutes tes missions freelance' })).toBeVisible({
      timeout: 5000,
    });

    await completeOnboarding(page, {
      firstName: 'Jean',
      jobTitle: 'Développeur React Senior',
    });
    await page.waitForFunction(
      () => !['null', null].includes(window.localStorage.getItem('__missionpulse_dev_profile')),
      undefined,
      { timeout: 10000 }
    );

    await expectFeedReady(page);

    await waitForMissions(page, 1, 10000);

    const initialCount = await getDisplayedMissionCount(page);
    expect(initialCount).toBeGreaterThanOrEqual(1);

    await injectMissions(page, 5);
    await expectMissionCount(page, 5, 5000);

    const firstCard = await getFirstMissionCard(page);
    await favoriteMission(firstCard);

    await toggleFavoritesFilter(page, true);
    await expectMissionCount(page, 1, 5000);

    await toggleFavoritesFilter(page, false);
    await expectMissionCount(page, 5, 5000);

    const cardToHide = await getFirstMissionCard(page);
    await hideMission(cardToHide);

    await expectMissionCount(page, 4, 2000);
    await expect(page.getByRole('button', { name: /Voir les écartées/ })).toBeVisible();

    await showHiddenMissions(page);
    await expectMissionCount(page, 5, 2000);

    await page.reload();

    // Persisted profile: onboarding doesn't reappear after reload.
    await expect(page.getByRole('button', { name: 'Commencer', exact: true })).not.toBeVisible({
      timeout: 5000,
    });
    await expectFeedReady(page);
  });

  feedTest.describe('Feed interactions', () => {
    feedTest('user can favorite multiple missions and filter persists', async ({ page }) => {
      await injectMissions(page, 10);
      await waitForMissions(page, 10, 5000);

      for (let i = 0; i < 3; i++) {
        const card = missionCards(page).nth(i);
        await favoriteMission(card);
      }

      await toggleFavoritesFilter(page, true);
      await expectMissionCount(page, 3, 2000);

      await page.reload();
      await expectFeedReady(page);
      await expect(page.getByRole('tab', { name: 'À examiner · 7' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      await allMissionsToggle(page).click();
      await expectMissionCount(page, 10, 5000);
      await toggleFavoritesFilter(page, true);
      await expectMissionCount(page, 3, 5000);
    });

    feedTest('user can navigate through different views and back', async ({ page }) => {
      await injectMissions(page, 3);
      await waitForMissions(page, 3, 5000);

      await navButton(page, 'TJM').click();
      await expect(navButton(page, 'TJM')).toHaveAttribute('aria-current', 'page');

      await navButton(page, 'Réglages').click();
      await expect(navButton(page, 'Réglages')).toHaveAttribute('aria-current', 'page');

      await navButton(page, 'Missions').click();
      await expectFeedReady(page);

      await expectMissionCount(page, 3, 3000);
    });

    feedTest('user can search and favorite from search results', async ({ page }) => {
      await injectMissions(page, 10);
      await waitForMissions(page, 10, 5000);

      const initialCount = 10;

      await feedSearchInput(page).fill('Svelte');
      await expectMissionCount(page, 1);
      const result = missionCards(page).filter({ hasText: 'Svelte' });
      await favoriteMission(result);

      await clearFeedSearch(page);
      await expectMissionCount(page, initialCount, 2000);

      await toggleFavoritesFilter(page, true);
      await expectMissionCount(page, 1, 2000);
      await expect(result).toBeVisible();
    });

    feedTest('hidden missions count shows correct number', async ({ page }) => {
      await injectMissions(page, 8);
      await waitForMissions(page, 8, 5000);

      for (let i = 0; i < 3; i++) {
        const card = missionCards(page).first();
        await hideMission(card);
      }

      await expectMissionCount(page, 5, 2000);
      await expect(page.getByRole('button', { name: /Voir les écartées/ })).toBeVisible();

      await showHiddenMissions(page);
      await expectMissionCount(page, 8, 2000);
    });
  });
});
