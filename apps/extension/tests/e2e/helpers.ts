import { expect } from '@playwright/test';
import type { Page, Locator } from '@playwright/test';
import type { UserProfile } from '../../src/lib/core/types/profile';
import type { Mission } from '../../src/lib/core/types/mission';

export const SIDE_PANEL = '/src/sidepanel/index.html';

/**
 * Enables all surfaces (tabs + connected layer) for an e2e test.
 *
 * At launch, `applications` and `connected` are disabled
 * (`EXTENSION_SURFACE_FLAGS`). Les tests qui couvrent ces surfaces seedent
 * l'override dev via localStorage avant le chargement du side panel — voir
 * `apps/extension/src/models/surface-feature-flags.model.md` §5bis.
 */
export async function enableAllSurfaceFlags(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      '__missionpulse_dev_surface_flags',
      JSON.stringify({
        feed: true,
        profile: true,
        cv: true,
        applications: true,
        tjm: true,
        settings: true,
        connected: true,
      })
    );
  });
}
export const FEED_SEARCH_PLACEHOLDER = 'Rechercher une mission…';

export function feedSearchInput(page: Page): Locator {
  return page.getByRole('textbox', { name: FEED_SEARCH_PLACEHOLDER });
}

export function mainNavigation(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Navigation principale' });
}

export function navButton(page: Page, name: string): Locator {
  return mainNavigation(page).getByRole('button', { name });
}

type SettingsSectionId = 'sources' | 'alerts' | 'account' | 'data';

/**
 * Settings are organized in accordions (`SettingsSectionId`, defined in
 * SettingsPage.svelte) and only the 'sources' section is open by default.
 * This helper expands the requested section via stable ids
 * `settings-trigger-{id}` / `settings-panel-{id}`.
 */
export async function openSettingsSection(page: Page, sectionId: SettingsSectionId): Promise<void> {
  const trigger = page.locator(`#settings-trigger-${sectionId}`);
  const panel = page.locator(`#settings-panel-${sectionId}`);
  // Fail fast with diagnostics if the id no longer matches the DOM (typo, redesign).
  await expect(trigger).toBeVisible({ timeout: 2000 });
  if (await panel.isVisible().catch(() => false)) {
    return;
  }
  await trigger.click();
  await expect(panel).toBeVisible();
}

export function missionCards(page: Page): Locator {
  return page.getByTestId('mission-feed').getByRole('option');
}

/**
 * Favorites filter — moved into the operational-details dashboard by the
 * filter-dock redesign. Anchored by its tooltip title; requires the details
 * panel to be open (see openOperationalDetails).
 */
export function favoritesToggle(page: Page): Locator {
  return page.getByTitle('Filtrer les favoris');
}

/** All missions in the current filter scope, including tracked dossiers. */
export function allMissionsToggle(page: Page): Locator {
  return page.getByRole('tab', { name: 'Toutes', exact: true });
}

/** Hidden-missions toggle — renamed by the filter-dock redesign. */
export function hiddenMissionsToggle(page: Page): Locator {
  return page.getByRole('button', { name: /Voir les écartées|Masquer les écartées/ });
}

export function scanButton(page: Page): Locator {
  return page
    .getByTestId('feed-toolbar')
    .getByRole('button', { name: /^(Actualiser|Stopper le scan en cours)$/ });
}

/** Opens the operational-details dashboard and waits for its filters. */
export async function openOperationalDetails(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /détails opérationnels/i });
  if ((await toggle.getAttribute('aria-expanded').catch(() => null)) !== 'true') {
    await toggle.click();
  }
  await expect(favoritesToggle(page)).toBeVisible({ timeout: 5000 });
}

export async function openMissionDetails(row: Locator): Promise<Locator> {
  const title = await row.getByTestId('mission-title').innerText();
  await row.click();
  const why = row.page().getByRole('region', { name: /^Pourquoi / });
  await expect(row).toHaveAttribute('aria-selected', 'true');
  await why.getByRole('link', { name: 'Voir la fiche' }).click();
  const dialog = row.page().getByRole('dialog', { name: 'Investigation mission' });
  await expect(dialog.getByRole('heading', { name: title, exact: true })).toBeVisible();
  return dialog;
}

export async function closeMissionDetails(dialog: Locator) {
  await dialog.getByRole('button', { name: "Fermer l'investigation" }).click();
  await expect(dialog).toHaveCount(0);
}

export async function openMissionMenu(dialog: Locator) {
  await dialog.getByRole('button', { name: "Plus d'actions" }).click();
  const menu = dialog.getByRole('menu', { name: 'Actions secondaires' });
  await expect(menu).toBeVisible();
  return menu;
}

export function favoriteButton(dialog: Locator): Locator {
  return dialog.getByRole('button', { name: 'Ajouter aux favoris' });
}

export function unfavoriteButton(dialog: Locator): Locator {
  return dialog.getByRole('button', { name: 'Retirer des favoris' });
}

export function hideButton(menu: Locator): Locator {
  return menu.getByRole('menuitemcheckbox', { name: 'Masquer' });
}

export function copyLinkButton(dialog: Locator): Locator {
  return dialog.getByRole('button', { name: 'Copier le lien' });
}

export function openMissionButton(dialog: Locator): Locator {
  return dialog.getByRole('button', { name: 'Ouvrir la mission', exact: true });
}

export async function clearFeedSearch(page: Page) {
  const clearButton = page.getByRole('button', { name: 'Effacer la recherche' });
  if (await clearButton.isVisible().catch(() => false)) {
    await clearButton.click();
  } else {
    await feedSearchInput(page).fill('');
  }
  await expect(feedSearchInput(page)).toHaveValue('');
}

export async function dismissFeedTour(page: Page) {
  const skipButton = page.getByRole('button', { name: 'Passer' });
  if (await skipButton.isVisible().catch(() => false)) {
    await skipButton.click();
  }
}

export async function expectFeedReady(page: Page) {
  await expect(mainNavigation(page)).toBeVisible({
    timeout: 10000,
  });
  await expect(page.locator('[data-initial-shell]')).toHaveCount(0, {
    timeout: 10000,
  });
  await expect(navButton(page, 'Missions')).toHaveAttribute('aria-current', 'page', {
    timeout: 10000,
  });
  await expect(feedSearchInput(page)).toBeVisible({ timeout: 10000 });
  await dismissFeedTour(page);
}

// ============================================================================
// Dev Panel Helpers
// ============================================================================

export function devPanel(page: Page): Locator {
  return page.locator('div.fixed.bottom-0').filter({ has: page.getByText('DEV PANEL') });
}

export function devPanelMissionCountInput(page: Page): Locator {
  return devPanel(page).locator('input[type="range"][max="500"]');
}

export function feedRegion(page: Page): Locator {
  return page.getByTestId('mission-feed');
}

export async function expectFeedEmptyState(page: Page, timeout = 5000) {
  const empty = feedRegion(page).getByTestId('feed-list-empty');
  if ((await empty.count()) > 0) {
    await expect(empty).toBeVisible({ timeout });
    return;
  }
  await expect(
    feedRegion(page).getByText(
      /Aucune mission|Lance ton premier scan|Tu as tout examiné|Aucune source|Aucune session|Aucune correspondance/
    )
  ).toBeVisible({ timeout });
}

export async function waitForDevPanel(page: Page) {
  await page.locator('button:has-text("Ctrl+Shift+D")').waitFor({ state: 'visible' });
}

export async function openDevPanel(page: Page) {
  if (
    await page
      .getByText('DEV PANEL')
      .isVisible()
      .catch(() => false)
  ) {
    return;
  }
  // Wait for DevPanel component to finish loading (it's dynamically imported in App.svelte)
  await page.waitForFunction(
    () => {
      return (window as unknown as { __devPanelReady?: boolean }).__devPanelReady === true;
    },
    { timeout: 10000 }
  );
  await page.keyboard.press('Control+Shift+KeyD');
  await expect(page.getByText('DEV PANEL')).toBeVisible({ timeout: 10000 });
}

export async function closeDevPanel(page: Page) {
  const closeButton = page.getByRole('button', { name: 'Fermer le centre de contrôle dev' });
  if (await closeButton.isVisible().catch(() => false)) {
    await closeButton.dispatchEvent('click');
  } else {
    await page.keyboard.press('Control+Shift+D');
  }
  await expect(page.getByText('DEV PANEL')).not.toBeVisible();
}

export async function setFeedState(page: Page, state: 'empty' | 'loading' | 'loaded' | 'error') {
  await openDevPanel(page);
  await devPanel(page).getByRole('button', { name: state }).click();
  await closeDevPanel(page);
}

export async function injectMissions(page: Page, count: number) {
  await openDevPanel(page);
  const missionCountInput = devPanelMissionCountInput(page);
  await missionCountInput.evaluate((el, val) => {
    (el as HTMLInputElement).value = String(val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, count);
  await expect(missionCountInput).toHaveValue(String(count));
  // exact: true — the DevPanel also has an "Inject QA seed (500)" button whose
  // accessible name contains "inject", which would otherwise cause a strict-mode
  // violation (2 elements). We want the volume injector button named exactly "inject".
  await devPanel(page).getByRole('button', { name: 'inject', exact: true }).dispatchEvent('click');
  await closeDevPanel(page);

  // The volume fixture may reuse the ids of the default tracked dossiers.
  await allMissionsToggle(page).click();

  // Two dev-mode timing hazards can mask the injected set:
  //  1. The feed wires its `dev:missions` listener in a Svelte $effect that may not be attached
  //     yet when the DevPanel click dispatches the event.
  //  2. `smartLoad()` auto-scans on mount; its delayed SCAN_COMPLETE (~800ms) re-reads the
  //     pre-injection localStorage snapshot and overwrites the feed with the default 10 missions.
  // Waiting for the scan to settle, then re-dispatching synchronously, makes the injection stick.
  await expect.poll(async () => getMissionTotalCount(page), { timeout: 5000 }).toBeGreaterThan(0);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const detail = JSON.parse(window.localStorage.getItem('__missionpulse_dev_missions') ?? '[]');
    window.dispatchEvent(new CustomEvent('dev:missions', { detail }));
  });
  await expect.poll(async () => getMissionTotalCount(page), { timeout: 5000 }).toBe(count);
}

/**
 * Vide le feed puis injecte exactement `count` missions.
 * Uses the DevPanel to guarantee a clean state without residual missions.
 */
export async function clearAndInjectMissions(page: Page, count: number) {
  await setFeedState(page, 'empty');
  await page.waitForTimeout(200);
  await injectMissions(page, count);
  // The feed renders missions in batches (BATCH_SIZE=20), so missionCards().count() reflects only
  // the rendered slice. Assert on the feed's reported total instead.
  await expectMissionCount(page, count, 5000);
}

// ============================================================================
// Onboarding Helpers
// ============================================================================

/**
 * Mocks the user profile to simulate a first visit (no profile)
 */
export async function mockNoProfile(page: Page) {
  await page.addInitScript(() => {
    const storedProfile = window.localStorage.getItem('__missionpulse_dev_profile');
    if (storedProfile === null || storedProfile === 'null') {
      window.localStorage.setItem('__missionpulse_dev_profile', 'null');
      window.localStorage.setItem('__missionpulse_dev_first_scan_done', 'false');
      window.localStorage.setItem('__missionpulse_dev_onboarding_completed', 'false');
    }
  });
}

/**
 * Onboarding wizard — machine-driven 5-step flow (OnboardingFlow.svelte):
 * welcome → connecting (sources) → identity → preferences → skills →
 * notifying → persisting/scanning → completed. Guards live in the flow
 * machine: ≥1 source, firstName+jobTitle, tjmMin>0 (tjmMax removed, DAO #174), ≥1 keyword.
 */

/** Welcome heading of the outcome-led onboarding screen. */
export function onboardingWelcomeHeading(page: Page): Locator {
  return page.getByRole('heading', { name: 'Toutes tes missions freelance' });
}

/**
 * Attend exactement un bouton « Continuer » puis le clique. Les transitions
 * fade (120ms) may keep the previous step's button attached to the DOM —
 * toHaveCount(1) waits for the transition to finish.
 */
export async function clickContinue(page: Page) {
  const button = page.getByRole('button', { name: 'Continuer', exact: true });
  await expect(button).toHaveCount(1);
  await button.click();
}

/**
 * Passes the welcome screen (outcome-led welcome) and waits for the
 * "Connectez vos sources" step (`connecting` phase of the state machine).
 */
export async function startOnboardingWizard(page: Page) {
  const connectingHeading = page.getByRole('heading', { name: 'Connectez vos sources' });
  if (!(await connectingHeading.isVisible().catch(() => false))) {
    const welcomeStart = page.getByRole('button', { name: 'Commencer', exact: true });
    // Wait for the welcome screen to mount before deciding to click
    // (an immediate isVisible() may run before app hydration).
    await expect(welcomeStart.or(connectingHeading)).toBeVisible({ timeout: 10000 });
    if (await welcomeStart.isVisible().catch(() => false)) {
      await welcomeStart.click();
    }
  }
  await expect(connectingHeading).toBeVisible({ timeout: 10000 });
}

/** Connects the first proposed source then moves to the identity step. */
export async function connectFirstSource(page: Page, sourceName = 'Free-Work') {
  // Flux P0-B (#379) : les sources ne sont plus des toggles directs — un clic
  // on "Connecter" triggers the connector's session verification and the
  // source becomes ready ("Session détectée") when detectSession() succeeds.
  const row = page.getByRole('listitem').filter({ hasText: sourceName });
  await expect(row).toBeVisible();
  const connectButton = row.getByRole('button', { name: 'Connecter', exact: true });
  await expect(connectButton).toBeVisible();
  await connectButton.click();
  await expect(row).toContainText('Session détectée');
  await clickContinue(page);
  await expect(page.getByRole('heading', { name: 'Qui êtes-vous ?' })).toBeVisible();
}

/** Fills the identity step (Prénom/Métier required) then continues. */
export async function fillIdentityStep(
  page: Page,
  profile: { firstName?: string; jobTitle?: string; location?: string }
) {
  if (profile.firstName !== undefined) {
    await page.getByLabel('Prénom').fill(profile.firstName);
  }
  if (profile.jobTitle !== undefined) {
    // Role + textbox: with VITE_COPILOT_ROLLOUT_ENABLED=true (CI), the
    // Applications page mounted in the background exposes a "Métier" checkbox
    // (CopilotPanel) — raw getByLabel would violate strict mode. The role
    // query also ignores the aria-hidden subtree.
    await page.getByRole('textbox', { name: 'Métier', exact: true }).fill(profile.jobTitle);
  }
  if (profile.location !== undefined) {
    await page.getByLabel('Localisation (optionnel)').fill(profile.location);
  }
  await clickContinue(page);
  await expect(page.getByRole('heading', { name: 'Quels sont vos critères ?' })).toBeVisible();
}

/** Fills the criteria step (TJM) then continues to skills. */
export async function fillPreferencesStep(page: Page, tjmMin = 500) {
  await page.getByLabel('TJM minimum (€)').fill(String(tjmMin));
  await clickContinue(page);
  await expect(page.getByRole('heading', { name: 'Vos compétences clés' })).toBeVisible();
}

/** Adds a keyword (field + Enter) then continues to alerts. */
export async function fillSkillsStep(page: Page, keyword = 'React') {
  const input = page.locator('#onboarding-skill-input');
  await expect(input).toBeVisible();
  await input.fill(keyword);
  await input.press('Enter');
  await expect(page.getByRole('button', { name: `Retirer ${keyword}` })).toBeVisible();
  await clickContinue(page);
  await expect(page.getByRole('heading', { name: 'Soyez alerté·e' })).toBeVisible();
}

/**
 * Starts the first scan from the notifications step and waits for the
 * redirection vers le feed (persist → scan → completed → onComplete).
 */
export async function submitOnboardingScan(page: Page) {
  const launch = page.getByRole('button', { name: 'Lancer mon premier scan' });
  await expect(launch).toBeEnabled({ timeout: 10000 });
  await launch.click();
  await expect(navButton(page, 'Missions')).toHaveAttribute('aria-current', 'page', {
    timeout: 15000,
  });
}

/**
 * Completes onboarding with a full profile (all steps).
 */
export async function completeOnboarding(page: Page, profile: Partial<UserProfile> = {}) {
  const {
    firstName = 'Test',
    jobTitle = 'Développeur Fullstack',
    location = 'Paris',
    tjmMin = 500,
  } = profile;
  const keyword = profile.keywords?.[0] ?? 'React';

  await startOnboardingWizard(page);
  await connectFirstSource(page);
  await fillIdentityStep(page, { firstName, jobTitle, location });
  await fillPreferencesStep(page, tjmMin);
  await fillSkillsStep(page, keyword);
  await submitOnboardingScan(page);
}

/**
 * Opens the application and completes onboarding if needed to reach the feed.
 */
export async function ensureFeedVisible(page: Page, profile: Partial<UserProfile> = {}) {
  await page.goto(SIDE_PANEL);

  const navigation = mainNavigation(page);
  const welcomeStart = page.getByRole('button', { name: 'Commencer', exact: true });
  const connectingHeading = page.getByRole('heading', { name: 'Connectez vos sources' });
  await expect(navigation.or(welcomeStart).or(connectingHeading)).toBeVisible({
    timeout: 10000,
  });

  if (
    (await welcomeStart.isVisible().catch(() => false)) ||
    (await connectingHeading.isVisible().catch(() => false))
  ) {
    await completeOnboarding(page, {
      firstName: 'Jean',
      jobTitle: 'Développeur React Senior',
      location: 'Paris',
      ...profile,
    });
  }

  await expectFeedReady(page);
}

// ============================================================================
// Scan & Missions Helpers
// ============================================================================

/**
 * Mocks scan results with custom missions
 */
export async function mockScanResults(page: Page, missions: Mission[]) {
  await page.addInitScript((missionsData: Mission[]) => {
    // Stocker les missions pour le prochain scan
    (window as unknown as Record<string, unknown>).__mockMissions = missionsData;

    let _chrome: unknown = undefined;
    const runtimeListeners: Array<
      (message: unknown, sender: unknown, sendResponse: (response?: unknown) => void) => void
    > = [];

    function emitRuntimeMessage(message: unknown): void {
      for (const listener of runtimeListeners) {
        listener(message, { id: 'e2e-scan-results' }, () => {});
      }
    }

    Object.defineProperty(window, 'chrome', {
      configurable: true,
      enumerable: true,
      get() {
        return _chrome;
      },
      set(val) {
        _chrome = val;
        const chromeStub = val as {
          runtime?: {
            sendMessage?: (msg: unknown) => Promise<unknown>;
            onMessage?: {
              addListener?: (
                listener: (
                  message: unknown,
                  sender: unknown,
                  sendResponse: (response?: unknown) => void
                ) => void
              ) => void;
              removeListener?: (
                listener: (
                  message: unknown,
                  sender: unknown,
                  sendResponse: (response?: unknown) => void
                ) => void
              ) => void;
            };
          };
        };
        if (!chromeStub.runtime?.sendMessage) {
          return;
        }

        const originalSendMessage = chromeStub.runtime.sendMessage.bind(chromeStub.runtime);
        const originalAddListener = chromeStub.runtime.onMessage?.addListener?.bind(
          chromeStub.runtime.onMessage
        );
        const originalRemoveListener = chromeStub.runtime.onMessage?.removeListener?.bind(
          chromeStub.runtime.onMessage
        );

        if (chromeStub.runtime.onMessage) {
          chromeStub.runtime.onMessage.addListener = (listener) => {
            runtimeListeners.push(listener);
            originalAddListener?.(listener);
          };
          chromeStub.runtime.onMessage.removeListener = (listener) => {
            const index = runtimeListeners.indexOf(listener);
            if (index >= 0) {
              runtimeListeners.splice(index, 1);
            }
            originalRemoveListener?.(listener);
          };
        }

        chromeStub.runtime.sendMessage = async (msg: unknown) => {
          const message = msg as { type?: string; payload?: { operationId?: string } };
          if (message.type !== 'SCAN_START' || !message.payload?.operationId) {
            return originalSendMessage(msg);
          }

          const operationId = message.payload.operationId;
          const mockMissions = (window as unknown as Record<string, unknown>).__mockMissions;
          window.setTimeout(() => {
            emitRuntimeMessage({
              type: 'SCAN_COMPLETE',
              payload: { operationId, missions: mockMissions },
            });
          }, 0);

          return { type: 'SCAN_STARTED', payload: { operationId } };
        };
      },
    });
  }, missions);

  await page.reload();
  await expectFeedReady(page);
}

/**
 * Waits until the specified number of missions is visible
 */
export async function waitForMissions(page: Page, count: number, timeout = 5000) {
  await expect
    .poll(async () => missionCards(page).count(), { timeout })
    .toBeGreaterThanOrEqual(count);
}

/**
 * Waits until the feed is loaded (scan complete)
 */
export async function waitForScanComplete(page: Page, timeout = 10000) {
  await expect(page.getByText(/mission|Aucune mission/)).toBeVisible({ timeout });
}

export async function triggerScan(page: Page) {
  const button = scanButton(page);
  await expect(button).toBeVisible();
  if ((await button.getAttribute('aria-label')) === 'Actualiser') {
    await button.click();
  }
}

// ============================================================================
// Mission Actions Helpers
// ============================================================================

/**
 * Gets the first visible mission card
 */
export async function getFirstMissionCard(page: Page): Promise<Locator> {
  return missionCards(page).first();
}

/**
 * Marque une mission comme favorite
 */
export async function favoriteMission(row: Locator) {
  const dialog = await openMissionDetails(row);
  await favoriteButton(dialog).click();
  await expect(unfavoriteButton(dialog)).toHaveAttribute('aria-pressed', 'true');
  await closeMissionDetails(dialog);
}

export async function unfavoriteMission(row: Locator) {
  const dialog = await openMissionDetails(row);
  await unfavoriteButton(dialog).click();
  await expect(favoriteButton(dialog)).toHaveAttribute('aria-pressed', 'false');
  await closeMissionDetails(dialog);
}

export async function hideMission(row: Locator) {
  const dialog = await openMissionDetails(row);
  await hideButton(await openMissionMenu(dialog)).click();
  await closeMissionDetails(dialog);
}

/**
 * Toggles the favorites filter. The dashboard exposes a single toggle
 * control (no aria-pressed), so both directions click the same button after
 * making sure the operational-details dashboard is open.
 */
export async function toggleFavoritesFilter(page: Page, _showOnlyFavorites: boolean) {
  await openOperationalDetails(page);
  await favoritesToggle(page).click();
  await dismissFeedTour(page);
}

/**
 * Shows hidden missions
 */
export async function showHiddenMissions(page: Page) {
  const showHiddenBtn = hiddenMissionsToggle(page);
  await expect(showHiddenBtn).toBeVisible({ timeout: 5000 });
  await dismissFeedTour(page);
  await showHiddenBtn.click();
}

// ============================================================================
// Network & Offline Helpers
// ============================================================================

/**
 * Toggles offline mode
 */
export async function toggleOffline(page: Page, offline: boolean) {
  await page.context().setOffline(offline);
}

/**
 * Simulates a network error for a specific connector
 */
export async function mockConnectorFailure(
  page: Page,
  connectorId: string,
  errorCode: number = 500
) {
  await page.addInitScript(
    ({ connector, code }: { connector: string; code: number }) => {
      let _chrome: unknown = undefined;
      const runtimeListeners: Array<
        (message: unknown, sender: unknown, sendResponse: (response?: unknown) => void) => void
      > = [];

      function emitRuntimeMessage(message: unknown): void {
        for (const listener of runtimeListeners) {
          listener(message, { id: 'e2e-connector-failure' }, () => {});
        }
      }

      Object.defineProperty(window, 'chrome', {
        configurable: true,
        enumerable: true,
        get() {
          return _chrome;
        },
        set(val) {
          _chrome = val;
          const chromeStub = val as {
            runtime?: {
              sendMessage?: (msg: unknown) => Promise<unknown>;
              onMessage?: {
                addListener?: (
                  listener: (
                    message: unknown,
                    sender: unknown,
                    sendResponse: (response?: unknown) => void
                  ) => void
                ) => void;
                removeListener?: (
                  listener: (
                    message: unknown,
                    sender: unknown,
                    sendResponse: (response?: unknown) => void
                  ) => void
                ) => void;
              };
            };
          };
          if (!chromeStub.runtime?.sendMessage) {
            return;
          }

          const originalSendMessage = chromeStub.runtime.sendMessage.bind(chromeStub.runtime);
          const originalAddListener = chromeStub.runtime.onMessage?.addListener?.bind(
            chromeStub.runtime.onMessage
          );
          const originalRemoveListener = chromeStub.runtime.onMessage?.removeListener?.bind(
            chromeStub.runtime.onMessage
          );

          if (chromeStub.runtime.onMessage) {
            chromeStub.runtime.onMessage.addListener = (listener) => {
              runtimeListeners.push(listener);
              originalAddListener?.(listener);
            };
            chromeStub.runtime.onMessage.removeListener = (listener) => {
              const index = runtimeListeners.indexOf(listener);
              if (index >= 0) {
                runtimeListeners.splice(index, 1);
              }
              originalRemoveListener?.(listener);
            };
          }

          chromeStub.runtime.sendMessage = async (msg: unknown) => {
            const message = msg as { type?: string; payload?: { operationId?: string } };
            if (message.type !== 'SCAN_START' || !message.payload?.operationId) {
              return originalSendMessage(msg);
            }

            const operationId = message.payload.operationId;
            window.setTimeout(() => {
              emitRuntimeMessage({
                type: 'SCAN_ERROR',
                payload: {
                  operationId,
                  message: `Le connecteur ${connector} a échoué avec HTTP ${code}.`,
                  code: `HTTP_${code}`,
                },
              });
            }, 0);

            return { type: 'SCAN_STARTED', payload: { operationId } };
          };
        },
      });
    },
    { connector: connectorId, code: errorCode }
  );

  await page.reload();
  await expectFeedReady(page);
}

// ============================================================================
// UI State Helpers
// ============================================================================

/**
 * Checks that text is visible (helper with retry)
 */
export async function expectTextVisible(page: Page, text: string | RegExp, timeout = 2000) {
  await expect(page.getByText(text)).toBeVisible({ timeout });
}

/**
 * Attend que le loader disparaisse
 */
export async function waitForLoadingComplete(page: Page, timeout = 5000) {
  const loader = page.getByRole('status').filter({ hasText: /Chargement/ });
  await expect(loader).not.toBeVisible({ timeout });
}

/** The logical count includes rows not mounted by the batch renderer yet. */
export async function getDisplayedMissionCount(page: Page): Promise<number> {
  const count = await feedRegion(page).getAttribute('data-mission-count');
  if (count === null) {
    throw new Error('Missing data-mission-count on the mission feed');
  }
  return Number(count);
}

export const getMissionTotalCount = getDisplayedMissionCount;

/**
 * Asserts the filtered mission total displays exactly `count`.
 */
export async function expectMissionCount(page: Page, count: number, timeout = 5000) {
  await expect.poll(async () => getMissionTotalCount(page), { timeout }).toBe(count);
}

/**
 * Checks whether the offline indicator is visible
 */
export async function isOfflineIndicatorVisible(page: Page): Promise<boolean> {
  const indicator = page.locator('[data-testid="offline-indicator"], text=Hors ligne').first();
  try {
    await expect(indicator).toBeVisible({ timeout: 1000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Takes a performance snapshot (memory)
 */
export async function captureMemoryMetrics(page: Page): Promise<{
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}> {
  const metrics = await page.evaluate(() => {
    const memory = (performance as unknown as Record<string, unknown>).memory as
      | {
          usedJSHeapSize: number;
          totalJSHeapSize: number;
          jsHeapSizeLimit: number;
        }
      | undefined;
    return {
      usedJSHeapSize: memory?.usedJSHeapSize ?? 0,
      totalJSHeapSize: memory?.totalJSHeapSize ?? 0,
      jsHeapSizeLimit: memory?.jsHeapSizeLimit ?? 0,
    };
  });
  return metrics;
}

/**
 * Counts elements in the DOM
 */
export async function countDomElements(page: Page, selector: string): Promise<number> {
  return page.locator(selector).count();
}

/** Deterministic scored rows with no pre-existing tracking or seen records. */
export async function seedSelectionFeed(page: Page, count = 10) {
  await page.addInitScript((size) => {
    const now = new Date().toISOString();
    const missions = Array.from({ length: size }, (_, i) => ({
      id: `selection-${i}`,
      title: `Mission ${i + 1} · ${i < 2 ? 'React' : 'Svelte'}`,
      description: '',
      client: null,
      location: 'Paris',
      source: 'free-work',
      url: `https://www.free-work.com/fr/tech-it/jobs/selection-${i}`,
      scrapedAt: now,
      publishedAt: now,
      startDate: null,
      duration: null,
      stack: [i < 2 ? 'React' : 'Svelte', 'TypeScript'],
      remote: 'hybrid',
      tjm: 650,
      seniority: null,
      score: 95 - i,
      semanticScore: null,
      semanticReason: null,
      scoreBreakdown: {
        total: 95 - i,
        deterministic: 95 - i,
        semantic: null,
        semanticReason: null,
        grade: i < 16 ? 'A' : i < 36 ? 'B' : 'C',
        criteria: {
          stack: 95,
          tjm: 75,
          location: 55,
          remote: 30,
          seniorityBonus: 0,
          startDateBonus: 0,
        },
      },
    }));
    localStorage.setItem('__missionpulse_dev_missions', JSON.stringify(missions));
    localStorage.setItem('__missionpulse_dev_trackings', '[]');
    localStorage.setItem('__missionpulse_dev_onboarding_completed', 'true');
    localStorage.setItem('__missionpulse_dev_first_scan_done', 'true');
    localStorage.setItem(
      '__missionpulse_dev_profile',
      JSON.stringify({
        firstName: 'Lou',
        jobTitle: 'Dev',
        keywords: ['React', 'TypeScript'],
        remote: 'full',
        tjmMin: 500,
        tjmMax: null,
        location: 'Paris',
        seniority: 'senior',
        experiences: [],
        availability: null,
      })
    );
  }, count);
  await page.goto(SIDE_PANEL);
  await expectMissionCount(page, count);
  await expect(missionCards(page).first()).toBeVisible();
}
