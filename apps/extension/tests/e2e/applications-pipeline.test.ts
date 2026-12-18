import { expect, test, type Page } from '@playwright/test';
import { closeMissionDetails, missionCards, openMissionDetails, SIDE_PANEL } from './helpers';

const mission = {
  id: 'mission-pipeline-1',
  title: 'Mission Svelte dashboard',
  client: 'Atelier Nova',
  description: 'Construire un dashboard SvelteKit connecté.',
  stack: ['Svelte', 'TypeScript'],
  tjm: 720,
  location: 'Paris',
  remote: 'hybrid',
  duration: '3 mois',
  startDate: '2026-06-01',
  publishedAt: '2026-05-22T08:00:00.000Z',
  url: 'https://www.free-work.com/fr/tech-it/svelte/mission/mission-pipeline-1',
  source: 'free-work',
  scrapedAt: '2026-05-22T09:00:00.000Z',
  seniority: 'senior',
  scoreBreakdown: null,
  score: 88,
  semanticScore: null,
  semanticReason: null,
};

async function mockApplicationsPipelineBridge(page: Page) {
  await page.goto(SIDE_PANEL);
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  await page.evaluate(
    ({ missionRow }) => {
      const generatedAsset = {
        id: 'asset-pipeline-1',
        missionId: missionRow.id,
        type: 'pitch',
        content: 'Bonjour, je peux cadrer et livrer votre dashboard SvelteKit connecté.',
        createdAt: 1779436800000,
        modelUsed: 'gemini-nano',
      };
      let tracking = {
        missionId: missionRow.id,
        currentStatus: 'selected',
        history: [
          { from: null, to: 'detected', timestamp: 1779433200000, note: null },
          { from: 'detected', to: 'selected', timestamp: 1779435000000, note: null },
        ],
        generatedAssetIds: [],
        userRating: null,
        notes: '',
        nextActionAt: null,
      };
      let generatedAssets: (typeof generatedAsset)[] = [];
      const bridgeMessages: string[] = [];

      Object.defineProperty(window, '__missionPulseBridgeMessages', {
        configurable: true,
        value: bridgeMessages,
      });

      const chromeApi = window.chrome;
      const originalSendMessage = chromeApi.runtime?.sendMessage;
      if (!originalSendMessage) {
        return;
      }

      chromeApi.runtime.sendMessage = async (message) => {
        bridgeMessages.push(message.type);

        if (message.type === 'GET_FEED_MISSIONS') {
          return { type: 'FEED_MISSIONS_RESULT', payload: [missionRow] };
        }

        if (message.type === 'GET_TRACKINGS') {
          return { type: 'TRACKINGS_RESULT', payload: [tracking] };
        }

        if (message.type === 'GET_GENERATED_ASSETS') {
          return { type: 'GENERATED_ASSETS_RESULT', payload: generatedAssets };
        }

        if (message.type === 'GENERATE_ASSET') {
          generatedAssets = [generatedAsset];
          tracking = {
            ...tracking,
            currentStatus: 'application_prepared',
            generatedAssetIds: [generatedAsset.id],
            history: [
              ...tracking.history,
              {
                from: 'selected',
                to: 'application_prepared',
                timestamp: generatedAsset.createdAt,
                note: 'Candidature préparée par assistant.',
              },
            ],
          };
          return {
            type: 'GENERATION_RESULT',
            payload: { asset: generatedAsset, creditBalance: 9, creditsConsumed: 1 },
          };
        }

        return originalSendMessage.call(chromeApi.runtime, message);
      };
    },
    { missionRow: mission }
  );
}

test.describe('applications pipeline', () => {
  test('refreshes the prepared pipeline state after generating an application asset', async ({
    page,
  }) => {
    await mockApplicationsPipelineBridge(page);
    const seeded = await page.evaluate(async () => {
      const result = await chrome.runtime.sendMessage({ type: 'GET_FEED_MISSIONS' });
      return result.payload.map((item: { id: string }) => item.id);
    });
    expect(seeded).toEqual([mission.id]);

    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    await expect(nav).toBeVisible();
    await nav.getByRole('button', { name: 'Suivi' }).click();

    // The "Candidatures" title appears twice: the page header (h1) and the
    // kanban column of the same name (h3). Target level 1 to remove ambiguity.
    await expect(page.getByRole('heading', { name: 'Candidatures', level: 1 })).toBeVisible();
    // The mission title appears in both the "Dossier recommandé" section and the selected dossier
    // detail. Use .first() to disambiguate (they show the same mission here).
    await expect(
      page.getByRole('heading', { name: 'Mission Svelte dashboard' }).first()
    ).toBeVisible();
    await expect(page.getByText('Sélectionnée').first()).toBeVisible();

    await page.getByRole('button', { name: 'Pitch candidature' }).click();

    await expect(page.getByText('Contenu généré')).toBeVisible();
    await expect(page.getByText('Préparée').first()).toBeVisible();
    await expect(page.getByText('Bonjour, je peux cadrer')).toBeVisible();
    await expect(
      page.evaluate(
        () =>
          (window as unknown as { __missionPulseBridgeMessages: string[] })
            .__missionPulseBridgeMessages
      )
    ).resolves.toContain('GENERATE_ASSET');
  });
});

test('updates the already mounted Feed after a status change and undo in Applications', async ({
  page,
}) => {
  await page.addInitScript(
    ({ missionRow }) => {
      localStorage.setItem('__missionpulse_dev_missions', JSON.stringify([missionRow]));
      localStorage.setItem(
        '__missionpulse_dev_trackings',
        JSON.stringify([
          {
            missionId: missionRow.id,
            currentStatus: 'selected',
            history: [
              { from: null, to: 'detected', timestamp: 1779433200000, note: null },
              { from: 'detected', to: 'selected', timestamp: 1779435000000, note: null },
            ],
            generatedAssetIds: [],
            userRating: null,
            notes: '',
            nextActionAt: null,
          },
        ])
      );
    },
    { missionRow: mission }
  );
  await page.goto(SIDE_PANEL);
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  const row = missionCards(page).filter({ hasText: mission.title });
  async function expectTrackingStatus(status: string) {
    const dialog = await openMissionDetails(row);
    await expect(dialog.getByText(status, { exact: true })).toBeVisible();
    await closeMissionDetails(dialog);
  }
  await expect(page.getByRole('heading', { name: 'Tu as tout examiné' })).toBeVisible();
  await page.getByRole('tab', { name: 'Toutes' }).click();
  await expectTrackingStatus('Sélectionnée');
  await nav.getByRole('button', { name: 'Suivi', exact: true }).click();
  await page.getByRole('button', { name: 'Préparée', exact: true }).click();
  await expect(page.getByText('Statut: Préparée', { exact: true })).toBeVisible();
  await nav.getByRole('button', { name: 'Missions', exact: true }).click();
  await expectTrackingStatus('Préparée');
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expectTrackingStatus('Sélectionnée');
});
