import { test, expect, type Page } from '@playwright/test';
import {
  SIDE_PANEL,
  copyLinkButton,
  expectMissionCount,
  feedSearchInput,
  favoriteButton,
  favoritesToggle,
  hideButton,
  openMissionDetails,
  openMissionMenu,
  hideMission,
  favoriteMission,
  injectMissions,
  missionCards,
  openMissionButton,
  openOperationalDetails,
  setFeedState,
  toggleFavoritesFilter,
  triggerScan,
  unfavoriteButton,
  feedRegion,
} from './helpers';

/**
 * Mock chrome to simulate a user who has already completed onboarding.
 * This ensures the feed page is shown directly without going through onboarding.
 */
async function mockUserWithProfile(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('__missionpulse_dev_trackings', '[]');
    localStorage.setItem('__missionpulse_dev_onboarding_completed', 'true');
    localStorage.setItem('__missionpulse_dev_first_scan_done', 'true');
    localStorage.setItem(
      '__missionpulse_dev_profile',
      JSON.stringify({
        firstName: 'Test',
        jobTitle: 'Developer',
        location: 'Paris',
        keywords: ['React', 'TypeScript'],
        tjmMin: 600,
        tjmMax: null,
        seniority: 'senior',
        remote: 'any',
        experiences: [],
        availability: null,
      })
    );
  });
}

async function mockUserWithProfileAndSlowPartialScan(page: Page) {
  await mockUserWithProfile(page);
  await page.goto(SIDE_PANEL);
  await expect(feedSearchInput(page)).toBeVisible();
  await expect(missionCards(page)).toHaveCount(10);
  await expect(page.getByText('Scan en cours…', { exact: true })).toBeHidden();
  await page.evaluate(() => {
    const runtime = chrome.runtime;
    const original = runtime.sendMessage.bind(runtime);
    const fixture = { installed: true, partialPublished: false, terminalPublished: false };
    Object.assign(window, { __partialScanFixture: fixture });
    const now = new Date().toISOString();
    const mission = {
      id: 'partial-scan-action-test',
      title: 'Partial Scan Action Test',
      client: 'Test Client',
      description: 'Mission partielle disponible avant la fin du scan complet.',
      stack: ['Svelte', 'TypeScript'],
      tjm: 720,
      location: 'Paris',
      remote: 'hybrid',
      duration: '6 mois',
      startDate: null,
      publishedAt: now,
      url: 'https://www.free-work.com/fr/tech-it/jobs/partial-scan-action-test',
      source: 'free-work',
      scrapedAt: now,
      seniority: 'senior',
      scoreBreakdown: null,
      score: 86,
      semanticScore: null,
      semanticReason: null,
    };
    runtime.sendMessage = async (request: unknown) => {
      const message = request as { type: string; payload?: { operationId: string } };
      if (message.type !== 'SCAN_START' || !message.payload?.operationId) {
        return original(request);
      }
      const operationId = message.payload.operationId;
      setTimeout(() => {
        fixture.partialPublished = true;
        void original({
          type: 'SCAN_PARTIAL_RESULT',
          payload: {
            operationId,
            connectorId: 'free-work',
            connectorName: 'Free-Work',
            missions: [mission],
          },
        });
      }, 150);
      setTimeout(() => {
        fixture.terminalPublished = true;
        localStorage.setItem('__missionpulse_dev_missions', JSON.stringify([mission]));
        void original({ type: 'SCAN_COMPLETE', payload: { operationId, missions: [mission] } });
      }, 2500);
      return { type: 'SCAN_STARTED', payload: { operationId } };
    };
  });
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __partialScanFixture: { installed: boolean } }).__partialScanFixture
          .installed
    )
  ).toBe(true);
}

test.describe('Feed', () => {
  test('auto-loads missions on mount', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    // Wait for feed to be ready - search input is always visible on feed
    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    // Wait for the feed to show something - either missions or empty state
    await expect(page.getByText(/(Aucune mission|\d+ missions)/).first()).toBeVisible({
      timeout: 5000,
    });
  });

  test('shows empty state via DevPanel', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    await setFeedState(page, 'empty');

    // On a slow CI runner, the setup scan's SCAN_COMPLETE (stub ~2.5s after
    // SCAN_START) may arrive AFTER the switch to "empty" and repopulate the
    // feed: re-emit the DevPanel dev event (same mechanism as its button)
    // until the empty state persists.
    await expect
      .poll(
        async () => {
          await page.evaluate(() => {
            window.dispatchEvent(new CustomEvent('dev:feed-state', { detail: 'empty' }));
          });
          return (
            (await feedRegion(page).getByTestId('feed-list-empty').count()) > 0 ||
            (await feedRegion(page)
              .getByText(/Aucune mission|Lance ton premier scan|Tu as tout examiné/)
              .isVisible())
          );
        },
        { timeout: 10_000 }
      )
      .toBe(true);
  });

  test('search filters missions', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    await injectMissions(page, 5);

    await expectMissionCount(page, 5);

    await feedSearchInput(page).fill('React');
    await expect(missionCards(page)).toHaveCount(2);
    await expect(missionCards(page).filter({ hasText: 'React' })).toHaveCount(2);
    await expect(feedSearchInput(page)).toHaveValue('React');
  });

  test('search with no result stays a filtered state and can be cleared', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);
    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });
    await injectMissions(page, 5);
    await expectMissionCount(page, 5);

    await feedSearchInput(page).fill('zzzz-introuvable');

    await expect(
      page.getByRole('heading', { name: 'Aucune mission à examiner' }).first()
    ).toBeVisible({ timeout: 3000 });
    await expect(
      page.getByRole('heading', { name: /Lance ton premier scan|Aucune mission trouvée/ })
    ).toHaveCount(0);

    await page.getByRole('button', { name: 'Effacer la recherche' }).first().click();
    await expect(feedSearchInput(page)).toHaveValue('');
    await expectMissionCount(page, 5);
  });

  test('error state shows error message', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    await setFeedState(page, 'error');

    await expect(feedRegion(page).getByText('[Dev] Simulated error')).toBeVisible({
      timeout: 5000,
    });
  });

  test('shows seven full rows between the toolbar and the keyboard strip at 420 × 800', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 420, height: 800 });
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);
    await expect(missionCards(page)).toHaveCount(10);
    await expect(missionCards(page).first().getByText('Nouveau')).toBeVisible();
    await expect(page.getByRole('navigation').getByRole('button')).toHaveCount(6);
    const strip = page.getByTestId('feed-keyboard-strip');
    await expect(strip).toHaveCSS('height', '34px');
    await expect(strip).toContainText('naviguer');
    await expect(page.getByTestId('feed-toolbar').getByRole('textbox')).toHaveCSS('height', '36px');
    const bottom = (await strip.boundingBox())!.y;
    const seventh = (await missionCards(page).nth(6).boundingBox())!;
    expect(seventh.height).toBe(77);
    expect(seventh.y + seventh.height).toBeLessThanOrEqual(bottom);
  });

  test('arrow keys move the active option and Enter explains it', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);
    const list = page.getByRole('listbox', { name: 'Missions' });
    const rows = missionCards(page);
    await list.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await expect(list).toHaveAttribute(
      'aria-activedescendant',
      (await rows.nth(1).getAttribute('id'))!
    );
    await page.keyboard.press('ArrowUp');
    await expect(list).toHaveAttribute(
      'aria-activedescendant',
      (await rows.first().getAttribute('id'))!
    );
    await page.keyboard.press('Enter');
    await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('region', { name: /^Pourquoi / })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('actions and link copy are available in the detail sheet', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    await injectMissions(page, 5);

    await expectMissionCount(page, 5);

    const firstCard = missionCards(page).first();
    await expect(firstCard).toBeVisible();

    const dialog = await openMissionDetails(firstCard);
    const starBtn = favoriteButton(dialog);
    const copyBtn = copyLinkButton(dialog);
    const openBtn = openMissionButton(dialog);
    await page
      .context()
      .grantPermissions(['clipboard-write'], { origin: new URL(page.url()).origin });
    await copyBtn.click();
    await expect(dialog.getByText('Lien copié')).toBeVisible();
    const hideBtn = hideButton(await openMissionMenu(dialog));

    await expect(starBtn).toBeVisible();
    await expect(hideBtn).toBeVisible();
    await expect(copyBtn).toBeVisible();
    await expect(openBtn).toBeVisible();

    // Verify buttons are not disabled
    await expect(starBtn).toBeEnabled();
    await expect(hideBtn).toBeEnabled();
    await expect(copyBtn).toBeEnabled();
    await expect(openBtn).toBeEnabled();
  });

  test('clicking favorite toggles star state', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    await injectMissions(page, 5);

    await expectMissionCount(page, 5);

    const firstCard = await openMissionDetails(missionCards(page).first());
    const starBtn = favoriteButton(firstCard);
    await expect(starBtn).toBeVisible();

    // Click to favorite
    await starBtn.click();
    await expect(unfavoriteButton(firstCard)).toBeVisible({ timeout: 1000 });

    // Click again to unfavorite
    await unfavoriteButton(firstCard).click();
    await expect(favoriteButton(firstCard)).toBeVisible({ timeout: 1000 });
  });

  test('clicking hide removes mission and shows toggle link', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    await injectMissions(page, 5);

    await expectMissionCount(page, 5);

    await hideMission(missionCards(page).first());

    // Mission count should decrease
    await expectMissionCount(page, 4, 2000);

    // "Voir les écartées (N)" link should appear
    await expect(page.getByRole('button', { name: /Voir les écartées/ })).toBeVisible();
  });

  test('favorites toggle filters to favorites only', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    await injectMissions(page, 5);

    await expectMissionCount(page, 5);

    await favoriteMission(missionCards(page).first());

    // Opens the operational dashboard, then clicks the favorites filter
    await toggleFavoritesFilter(page, true);

    // Should show only 1 mission (the favorited one)
    await expectMissionCount(page, 1, 2000);

    await favoritesToggle(page).click();
    await expectMissionCount(page, 5, 2000);
  });

  test('manual partial results become interactive only after the terminal projection', async ({
    page,
  }) => {
    await mockUserWithProfileAndSlowPartialScan(page);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });
    await expect(missionCards(page)).toHaveCount(10, { timeout: 5000 });

    await triggerScan(page);

    await page.waitForFunction(
      () =>
        (window as unknown as { __partialScanFixture: { partialPublished: boolean } })
          .__partialScanFixture.partialPublished
    );
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __partialScanFixture: { terminalPublished: boolean } })
            .__partialScanFixture.terminalPublished
      )
    ).toBe(false);
    const arrivalStack = page.getByTestId('mission-arrival-stack');
    await expect(arrivalStack).not.toBeVisible();
    await expect(page.getByText('Partial Scan Action Test')).not.toBeVisible();
    await expect(page.getByText('Scan en cours…')).toBeVisible();

    const partialCard = missionCards(page).filter({ hasText: 'Partial Scan Action Test' });
    await expect(partialCard).toBeVisible({ timeout: 10000 });
    await expect(missionCards(page)).toHaveCount(1);
    await expect(arrivalStack).not.toBeVisible();

    const investigation = await openMissionDetails(partialCard);
    await expect(investigation).toContainText('Partial Scan Action Test');
  });

  test('keeps the active new-mission queue stable while visible cards become seen', async ({
    page,
  }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);
    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });
    await injectMissions(page, 8);

    await page.getByRole('button', { name: 'Afficher les détails opérationnels' }).click();
    const newMissionsToggle = page.getByTitle('Filtrer les nouvelles missions');
    await newMissionsToggle.click();
    await expect(newMissionsToggle).toHaveAttribute('aria-pressed', 'true');

    const cards = missionCards(page);
    const initialCount = await cards.count();
    const firstCard = cards.first();
    const firstId = await firstCard.getAttribute('id');
    await firstCard.scrollIntoViewIfNeeded();

    await expect(firstCard.getByText('Nouveau')).toBeHidden({ timeout: 4000 });

    await expect(cards).toHaveCount(initialCount);
    await expect(cards.first()).toHaveAttribute('id', firstId!);
  });

  test('top toolbar and operational dashboard controls are visible', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });

    // Top toolbar trigger
    await expect(page.getByRole('button', { name: 'Afficher les filtres' })).toBeVisible();
    // Favorites toggle lives in the operational-details dashboard
    await openOperationalDetails(page);
    await expect(favoritesToggle(page)).toBeVisible();
  });

  test('ARIA attributes for accessibility are properly set', async ({ page }) => {
    await mockUserWithProfile(page);
    await page.goto(SIDE_PANEL);

    // Verify we're on the feed by checking navigation is visible
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
    // Verify feed content exists — check for search input (always visible in feed)
    await expect(feedSearchInput(page)).toBeVisible();

    // aria-pressed on the dashboard quick filters (the favorites filter is a
    // plain toggle without aria-pressed since the filter-dock redesign)
    await injectMissions(page, 5);
    await openOperationalDetails(page);
    const newMissionsFilter = page.getByTitle('Filtrer les nouvelles missions');
    await expect(newMissionsFilter).toHaveAttribute('aria-pressed', 'false');
    await newMissionsFilter.click();
    await expect(newMissionsFilter).toHaveAttribute('aria-pressed', 'true');
    await newMissionsFilter.click();
    await expect(newMissionsFilter).toHaveAttribute('aria-pressed', 'false');

    // Test aria-expanded on filter toggle
    const filterToggle = page.getByRole('button', { name: 'Afficher les filtres' });
    await expect(filterToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(filterToggle).not.toHaveAttribute('aria-controls');

    await filterToggle.click();
    const expandedToggle = page.getByRole('button', {
      name: 'Masquer les filtres',
      includeHidden: true,
    });
    await expect(expandedToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(expandedToggle).toHaveAttribute('aria-controls', 'filter-panel');
    // Filter panel uses role="dialog" (bottom sheet) titled "Filtrer les missions"
    const filterPanel = page.getByRole('dialog', { name: 'Filtrer les missions' });
    await expect(filterPanel).toBeVisible();

    const panelIsTopmost = await filterPanel.evaluate((panel) => {
      const rect = panel.getBoundingClientRect();
      // Probe at the vertical center: the panel's top edge moves below the
      // sticky feed toolbar (z-20), which would skew a top+24 probe.
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return hit === panel || (hit !== null && panel.contains(hit));
    });
    expect(panelIsTopmost).toBe(true);

    const remoteFilter = filterPanel.getByRole('button', { name: 'Télétravail', exact: true });
    await remoteFilter.click();
    await expect(remoteFilter).toHaveAttribute('aria-pressed', 'true');
  });
});
