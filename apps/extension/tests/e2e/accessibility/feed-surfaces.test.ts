import axe from 'axe-core';
import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_CONNECTED_ALERT_PREFERENCES } from '../../../src/lib/core/types/alert-preferences';
import {
  allMissionsToggle,
  feedSearchInput,
  missionCards,
  mockNoProfile,
  onboardingWelcomeHeading,
  openOperationalDetails,
  seedSelectionFeed,
  setFeedState,
  SIDE_PANEL,
  toggleOffline,
} from '../helpers';

async function checkSurface(page: Page, selector = '.feed-page') {
  await page.addScriptTag({ content: axe.source });
  const report = await page.evaluate(async (scope) => {
    const result = await window.axe.run(scope);
    const roots = [...document.querySelectorAll<HTMLElement>(scope)];
    const small = roots
      .flatMap((root) => [root, ...root.querySelectorAll('*')])
      .filter(
        (el) =>
          el.getClientRects().length &&
          parseFloat(getComputedStyle(el).fontSize) < 12 &&
          [...el.childNodes].some(
            (child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim()
          )
      );
    return {
      violations: result.violations.map(({ id, nodes }) => [
        id,
        nodes.map((node) => [node.target, node.failureSummary]),
      ]),
      small: small.map((el) => el.textContent),
      forbiddenText: roots
        .map((root) => root.innerText)
        .join(' ')
        .match(/%|\/100|ignorées/gi),
    };
  }, selector);
  expect(report).toEqual({ violations: [], small: [], forbiddenText: null });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 800 });
});

for (const dark of [false, true]) {
  const theme = dark ? 'dark' : 'light';
  test(`review segments preserve valid selections and reconcile triage in ${theme}`, async ({
    page,
  }) => {
    await seedSelectionFeed(page, 2);
    await page.evaluate((value) => document.documentElement.classList.toggle('dark', value), dark);
    const tabs = page.getByRole('tablist', { name: 'Missions' });
    const review = tabs.getByRole('tab').first();
    const all = allMissionsToggle(page);
    await expect(review).toHaveText('À examiner · 2');
    await expect(review).toHaveAttribute('aria-selected', 'true');
    await missionCards(page).first().click();
    await review.press('ArrowRight');
    await expect(all).toBeFocused();
    await expect(all).toHaveAttribute('aria-selected', 'true');
    await expect(missionCards(page).first()).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Suivre', exact: true }).click();
    await expect(review).toHaveText('À examiner · 1');
    await expect(missionCards(page)).toHaveCount(2);
    await all.press('ArrowLeft');
    await expect(review).toBeFocused();
    await expect(missionCards(page)).toHaveCount(1);
    await expect(page.getByRole('region', { name: /^Pourquoi / })).toHaveCount(0);
    await checkSurface(page);
    await page.getByRole('listbox').press('s');
    const done = page.getByRole('heading', { name: 'Tu as tout examiné' });
    await expect(done).toBeFocused();
    await expect(review).toHaveText('À examiner · 0');
    await checkSurface(page);
    await page.getByRole('button', { name: 'Voir toutes les missions' }).click();
    await expect(all).toHaveAttribute('aria-selected', 'true');
    await expect(missionCards(page)).toHaveCount(2);
    await review.click();
    await expect(review).toBeFocused();
    await expect(done).toBeVisible();
  });

  test(`cold skeleton hides the source warning until the list is ready in ${theme}`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem('__missionpulse_dev_feed_state', 'loading');
      localStorage.setItem(
        '__missionpulse_dev_health',
        JSON.stringify([
          {
            connectorId: 'free-work',
            circuitState: 'open',
            consecutiveFailures: 4,
            totalFailures: 4,
            totalSuccesses: 1,
            lastSuccessAt: null,
            lastFailureAt: Date.now(),
            lastStateChangeAt: Date.now(),
            recentLatenciesMs: [],
          },
        ])
      );
    });
    await page.goto(SIDE_PANEL);
    await page.evaluate((value) => document.documentElement.classList.toggle('dark', value), dark);
    const skeleton = page.getByTestId('feed-skeleton');
    await expect(skeleton).toHaveAttribute('aria-busy', 'true');
    await expect(skeleton.locator(':scope > div')).toHaveCount(8);
    await expect(skeleton.locator(':scope > div').first()).toHaveCSS('height', '77px');
    await expect(page.getByRole('status').filter({ hasText: /^Scan en cours$/ })).toHaveCount(1);
    await expect(page.getByText('Scan en cours…', { exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'À examiner', exact: true })).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    const warning = page.getByRole('status').filter({ hasText: 'Free-Work · Source à vérifier' });
    await expect(warning).toHaveCount(0);
    await checkSurface(page);
    await page.evaluate(() =>
      window.dispatchEvent(new CustomEvent('dev:feed-state', { detail: 'loaded' }))
    );
    await expect(warning).toBeVisible();
    await expect(missionCards(page).first()).toBeVisible();
    await expect(warning.getByRole('button', { name: 'Réessayer Free-Work' })).toBeVisible();
    await checkSurface(page);
    await warning.getByRole('button', { name: "Voir l'état des sources" }).click();
    await expect(page.getByRole('region', { name: 'Détails opérationnels' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Vérifier les connexions des sources' })
    ).toBeVisible();
  });
}

for (const incident of ['scan error', 'offline'] as const) {
  const offline = incident === 'offline';
  const trigger = (page: Page) =>
    offline ? toggleOffline(page, true) : setFeedState(page, 'error');

  test(`${incident} stays above the empty review segment when all missions are followed`, async ({
    page,
  }) => {
    await seedSelectionFeed(page, 1);
    await missionCards(page).first().click();
    await page.getByRole('button', { name: 'Suivre', exact: true }).click();
    const done = page.getByRole('heading', { name: 'Tu as tout examiné' });
    await expect(done).toBeVisible();
    await trigger(page);

    const hero = page.getByTestId('operational-story-inline');
    await expect(hero).toHaveAccessibleName(offline ? /Hors ligne/ : /Données en cache/);
    const action = hero.getByRole('button', {
      name: offline ? 'Voir la mission en cache' : 'Réessayer le scan',
    });
    await expect(action).toBeVisible();
    await expect(done).toBeVisible();
    await expect(hero.or(done)).toHaveText([
      offline ? /Pulse affiche les données en cache/ : /Récupération interrompue/,
      'Tu as tout examiné',
    ]);
    await checkSurface(page);
    await (offline ? action : allMissionsToggle(page)).click();
    await expect(allMissionsToggle(page)).toHaveAttribute('aria-selected', 'true');
    await expect(missionCards(page)).toHaveCount(1);
  });

  test(`${incident} without cache replaces the list only once`, async ({ page }) => {
    await page.addInitScript(() =>
      sessionStorage.setItem('__missionpulse_dev_feed_state', 'empty')
    );
    await page.goto(SIDE_PANEL);
    await expect(page.getByRole('heading', { name: 'Lance ton premier scan' })).toBeVisible();
    await trigger(page);

    const title = offline
      ? 'Pulse affiche les données en cache'
      : 'Impossible de récupérer les missions';
    await expect(
      page.getByTestId('feed-list-empty').getByRole('heading', { name: title })
    ).toBeVisible();
    await expect(page.getByTestId('operational-story-inline')).toHaveCount(0);
    await expect(page.getByTestId('feed-list-empty')).toHaveCount(1);
    await expect(page.getByRole('button', { name: /Voir .* en cache/ })).toHaveCount(0);
  });
}

test('offline after an empty scan offers no cache action', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('__missionpulse_dev_missions', '[]'));
  await page.goto(SIDE_PANEL);
  await expect(page.getByRole('heading', { name: 'Aucune mission trouvée' })).toBeVisible();
  await toggleOffline(page, true);
  await expect(
    page.getByRole('heading', { name: 'Pulse affiche les données en cache' })
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Voir .* en cache/ })).toHaveCount(0);
});

test('offline cache clears a search matching only a followed mission and keeps review open', async ({
  page,
}) => {
  await seedSelectionFeed(page, 2);
  await missionCards(page).first().click();
  await page.getByRole('button', { name: 'Suivre', exact: true }).click();
  await expect(missionCards(page)).toHaveCount(1);
  const search = feedSearchInput(page);
  await search.fill('Mission 1');
  await expect(page.getByRole('heading', { name: 'Aucune mission à examiner' })).toBeVisible();
  await toggleOffline(page, true);
  await page.getByRole('button', { name: 'Voir la mission en cache' }).click();

  await expect(search).toHaveValue('');
  await expect(allMissionsToggle(page)).toHaveAttribute('aria-selected', 'false');
  await expect(missionCards(page)).toContainText('Mission 2');
  await expect(page.getByTestId('mission-feed')).toBeFocused();
});

test('offline cache clears filters then switches to all when review stays empty', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      '__missionpulse_dev_favorites',
      JSON.stringify({ 'selection-0': Date.now() })
    )
  );
  await seedSelectionFeed(page, 1);
  await missionCards(page).first().click();
  await page.getByRole('button', { name: 'Suivre', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tu as tout examiné' })).toBeVisible();
  await page.keyboard.press('f');
  await expect(page.getByRole('heading', { name: 'Aucune mission à examiner' })).toBeVisible();
  await toggleOffline(page, true);
  await page.getByRole('button', { name: 'Voir la mission en cache' }).click();

  await expect(page.getByRole('button', { name: 'Afficher les filtres' })).toHaveText('Filtres');
  await expect(allMissionsToggle(page)).toHaveAttribute('aria-selected', 'true');
  await expect(missionCards(page)).toHaveCount(1);
  await expect(page.getByTestId('mission-feed')).toBeFocused();
});

test('ready story counts only missions in the active segment', async ({ page }) => {
  await page.addInitScript((defaults) => {
    localStorage.setItem('__missionpulse_dev_seen', JSON.stringify(['selection-0', 'selection-1']));
    localStorage.setItem(
      '__missionpulse_dev_alert_preferences',
      JSON.stringify({ ...defaults, enabled: false })
    );
  }, DEFAULT_CONNECTED_ALERT_PREFERENCES);
  await seedSelectionFeed(page, 2);
  await missionCards(page).first().click();
  await page.getByRole('button', { name: 'Suivre', exact: true }).click();
  await expect(missionCards(page)).toHaveCount(1);
  await openOperationalDetails(page);

  const hero = page.getByTestId('operational-story-inline');
  await expect(hero).toContainText('1 mission disponible');
  await expect(hero.getByRole('button')).toHaveAccessibleName('Voir la mission');
  await allMissionsToggle(page).click();
  await expect(hero).toContainText('2 missions disponibles');
  await expect(hero.getByRole('button')).toHaveAccessibleName('Voir les 2 missions');
});

test('search keeps focus and editing filters restores focus to the empty heading', async ({
  page,
}) => {
  await seedSelectionFeed(page, 3);
  const search = feedSearchInput(page);
  await search.fill('React');
  await expect(page.getByRole('tab', { name: 'À examiner · 2' })).toBeVisible();
  await search.fill('zzzz-no-match');
  const heading = page.getByRole('heading', { name: 'Aucune mission à examiner' });
  await expect(heading).toBeVisible();
  await expect(search).toBeFocused();
  await checkSurface(page);
  await page.getByRole('button', { name: 'Modifier les filtres' }).click();
  const dialog = page.getByRole('dialog', { name: 'Filtrer les missions' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await search.fill('');
  await expect(missionCards(page)).toHaveCount(3);
  await page.getByRole('button', { name: 'Afficher les filtres' }).click();
  await dialog.getByRole('button', { name: 'Favoris', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(heading).toBeFocused();
  await page.keyboard.press('f');
  await expect(missionCards(page)).toHaveCount(3);
});

test('first scan has no previous timestamp or unsolicited focus', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('__missionpulse_dev_feed_state', 'empty'));
  await page.goto(SIDE_PANEL);
  const first = page.getByRole('heading', { name: 'Lance ton premier scan' });
  await expect(first).toBeVisible();
  await expect(first).not.toBeFocused();
  await expect(page.getByText("Aucun scan pour l'instant", { exact: true })).toBeVisible();
  await expect(page.getByText('Chaque mission reçoit une note de A à F.')).toBeVisible();
  await checkSurface(page);
  await page.getByRole('button', { name: 'Lancer le scan', exact: true }).click();
  await expect(missionCards(page).first()).toBeVisible();
});

test('a completed scan without matches retains its timestamp and offers a profile check', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('__missionpulse_dev_missions', '[]'));
  await page.goto(SIDE_PANEL);
  await expect(page.getByRole('heading', { name: 'Aucune mission trouvée' })).toBeVisible();
  await expect(page.getByText(/^Dernier scan/)).toBeVisible();
  await expect(page.getByTestId('feed-list-empty')).not.toContainText(/\d/);
  await checkSurface(page);
  await page.getByRole('button', { name: 'Vérifier mes critères' }).click();
  await expect(page.getByTestId('page-profile')).toBeVisible();
});

test('h and the dismissed toggle both switch from review to all', async ({ page }) => {
  await seedSelectionFeed(page, 3);
  await missionCards(page).first().click();
  await page.keyboard.press('x');
  await expect(missionCards(page)).toHaveCount(2);
  await page.keyboard.press('h');
  await expect(allMissionsToggle(page)).toHaveAttribute('aria-selected', 'true');
  await expect(missionCards(page)).toHaveCount(3);
  await page.getByRole('button', { name: /Masquer les écartées/ }).click();
  await page.getByRole('tab', { name: 'À examiner · 2' }).click();
  await page.getByRole('button', { name: /Voir les écartées/ }).click();
  await expect(allMissionsToggle(page)).toHaveAttribute('aria-selected', 'true');
  await expect(missionCards(page)).toHaveCount(3);
});

test('welcome explains the existing sessions and grading', async ({ page }) => {
  await mockNoProfile(page);
  await page.goto(SIDE_PANEL);
  await expect(onboardingWelcomeHeading(page)).toHaveAccessibleName(
    'Toutes tes missions freelance, centralisées et notées.'
  );
  await expect(
    page.getByText(
      'Reste connecté à tes plateformes habituelles. MissionPulse récupère et classe les missions pour que tu repères vite celles qui te correspondent.'
    )
  ).toBeVisible();
  await expect(page.getByText('Tes sources freelance, un seul feed.')).toBeVisible();
  await expect(page.getByText('Noté', { exact: true })).toBeVisible();
  await checkSurface(
    page,
    '[data-testid="page-onboarding"] h1, [data-testid="page-onboarding"] h1 + p, [data-testid="page-onboarding"] ul'
  );
});
