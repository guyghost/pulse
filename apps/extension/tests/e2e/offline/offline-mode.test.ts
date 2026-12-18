import { test, expect } from '../fixtures';
import {
  allMissionsToggle,
  expectMissionCount,
  favoriteMission,
  feedSearchInput,
  getDisplayedMissionCount,
  hideMission,
  clearFeedSearch,
  injectMissions,
  missionCards,
  navButton,
  setFeedState,
  toggleFavoritesFilter,
  waitForMissions,
  toggleOffline,
  triggerScan,
} from '../helpers';

test.describe('Offline Mode', { tag: '@slow' }, () => {
  test.afterEach(async ({ page }) => {
    await toggleOffline(page, false);
  });

  test('shows offline banner on the empty-feed hero when connection is lost', async ({ page }) => {
    // The offline banner lives in the full (empty-feed) hero — the compact
    // hero has no banner, cached-mission visibility is covered below.
    await setFeedState(page, 'empty');

    await toggleOffline(page, true);
    await page.waitForTimeout(500);

    await expect(page.getByText('Mode hors ligne — Données en cache')).toBeVisible();
  });

  test('missions remain visible when going offline', async ({ page }) => {
    await injectMissions(page, 8);
    await page.waitForTimeout(700);

    const firstCard = missionCards(page).first();
    const missionTitle = await firstCard.getByTestId('mission-title').innerText();

    await toggleOffline(page, true);
    await page.waitForTimeout(500);

    const cardCount = await missionCards(page).count();
    expect(cardCount).toBeGreaterThanOrEqual(8);

    if (missionTitle) {
      await expect(page.getByText(missionTitle).first()).toBeVisible();
    }
  });

  test('scan is disabled when offline', async ({ page }) => {
    // With missions loaded the hero is compact and exposes the scan control;
    // the offline banner itself is covered by the empty-hero test above.
    await injectMissions(page, 5);
    await waitForMissions(page, 5, 5000);

    await toggleOffline(page, true);
    await page.waitForTimeout(300);

    const overviewScan = page.getByRole('button', { name: 'Actualiser', exact: true });
    await expect(overviewScan).toBeVisible({ timeout: 10000 });
    await expect(overviewScan).toBeDisabled();
  });

  test('restores connection and allows scan again', async ({ page }) => {
    await toggleOffline(page, true);
    await page.waitForTimeout(300);

    await toggleOffline(page, false);
    await page.waitForTimeout(500);

    await injectMissions(page, 5);
    await waitForMissions(page, 5, 5000);
    await expectMissionCount(page, 5);

    await triggerScan(page);
    await page.waitForTimeout(1000);

    await expect(navButton(page, 'Missions')).toHaveAttribute('aria-current', 'page');
  });

  test('favorite actions work while offline', async ({ page }) => {
    await injectMissions(page, 5);
    await page.waitForTimeout(700);

    await toggleOffline(page, true);
    await page.waitForTimeout(300);

    const firstCard = missionCards(page).first();
    await favoriteMission(firstCard);
    await toggleFavoritesFilter(page, true);
    await expectMissionCount(page, 1, 5000);
  });

  test('hide action works while offline', async ({ page }) => {
    await injectMissions(page, 5);
    await waitForMissions(page, 5, 5000);

    await toggleOffline(page, true);
    await page.waitForTimeout(300);

    const firstCard = missionCards(page).first();
    await hideMission(firstCard);

    await expect(page.getByRole('button', { name: /Voir les écartées/ })).toBeVisible();
  });

  test('search works with cached missions while offline', async ({ page }) => {
    await injectMissions(page, 10);
    await waitForMissions(page, 10, 5000);

    const initialCount = 10;

    await toggleOffline(page, true);
    await page.waitForTimeout(300);

    await feedSearchInput(page).fill('React');
    await page.waitForTimeout(500);

    const resultsCount = await getDisplayedMissionCount(page);
    expect(resultsCount).toBeLessThanOrEqual(initialCount);

    await clearFeedSearch(page);
    await page.waitForTimeout(300);
    await expectMissionCount(page, initialCount, 2000);
  });

  test('navigation between tabs works offline', async ({ page }) => {
    await injectMissions(page, 3);
    await waitForMissions(page, 3, 5000);

    await toggleOffline(page, true);
    await page.waitForTimeout(300);

    // DEV (right-2 top-14) and QA (left-2 top-14) floating badges
    // overlap the navigation buttons at both ends. A "force" click
    // still dispatches at the badge coordinates —
    // dispatchEvent('click') targets the element itself, without hit-testing.
    await page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('button', { name: 'TJM' })
      .dispatchEvent('click');
    await expect(
      page
        .getByRole('navigation', { name: 'Navigation principale' })
        .getByRole('button', { name: 'TJM' })
    ).toHaveAttribute('aria-current', 'page');

    await page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('button', { name: 'Réglages' })
      .dispatchEvent('click');
    await expect(
      page
        .getByRole('navigation', { name: 'Navigation principale' })
        .getByRole('button', { name: 'Réglages' })
    ).toHaveAttribute('aria-current', 'page');

    await page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('button', { name: 'Missions' })
      .dispatchEvent('click');
    await expect(
      page
        .getByRole('navigation', { name: 'Navigation principale' })
        .getByRole('button', { name: 'Missions' })
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible({
      timeout: 3000,
    });
  });

  test('page reload while offline shows cached data', async ({ page }) => {
    await injectMissions(page, 5);
    await waitForMissions(page, 5, 5000);

    const missionTitles = missionCards(page).getByTestId('mission-title');
    await expect(missionTitles).toHaveCount(5);
    const titles = await missionTitles.allInnerTexts();

    // A packaged extension loads its own assets locally. Keep only the Vite
    // shell available while the browser and all data requests remain offline.
    const origin = new URL(page.url()).origin;
    await page.route(`${origin}/**`, async (route) => {
      if (
        ['document', 'script', 'stylesheet', 'font', 'image'].includes(
          route.request().resourceType()
        )
      ) {
        await route.fulfill({ response: await route.fetch() });
      } else {
        await route.continue();
      }
    });
    await toggleOffline(page, true);
    await page.reload();

    await expect(page.getByText('Mode hors ligne — Données en cache')).toBeVisible();
    await allMissionsToggle(page).click();
    await expectMissionCount(page, 5);
    await expect(missionTitles).toHaveText(titles, { useInnerText: true });
    // Let the last lazy Vite imports finish before the context disposes their responses.
    await page.waitForLoadState('networkidle');
  });
});
