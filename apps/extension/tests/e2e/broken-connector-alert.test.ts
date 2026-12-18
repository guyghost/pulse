import { expect, test } from '@playwright/test';
import { dismissFeedTour, SIDE_PANEL } from './helpers';

// Empty feeds must keep per-source recovery available even with details collapsed.
test('broken connector alert stays visible on an empty idle feed', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('__missionpulse_dev_missions', '[]');
    // One broken snapshot (circuit open, 5 consecutive failures) mirroring the
    // qa-seed 'hiway' broken variant — deriveHealthStatus() yields 'broken'.
    const now = Date.now();
    window.localStorage.setItem(
      '__missionpulse_dev_health',
      JSON.stringify([
        {
          connectorId: 'hiway',
          circuitState: 'open',
          consecutiveFailures: 5,
          totalFailures: 5,
          totalSuccesses: 3,
          lastSuccessAt: now - 60 * 60_000,
          lastFailureAt: now - 60_000,
          lastStateChangeAt: now - 60_000,
          recentLatenciesMs: [2000, 1800, 2400],
        },
      ])
    );
  });

  await page.goto(SIDE_PANEL);
  await dismissFeedTour(page);

  const banner = page.getByRole('status').filter({ hasText: 'Hiway · Source à vérifier' });
  await expect(banner.getByRole('button', { name: 'Activer et scanner' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Aucune mission trouvée' })).toBeVisible();
  await expect(page.getByText(/Dernier scan/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Vérifier mes critères' }).click();
  await expect(page.getByTestId('page-profile')).toBeVisible();
});
