/** Capture the shipped MV3 panel in disposable Chrome profiles. See docs/store-screenshots/0.2.6. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { chromium, type Page, type Worker } from '@playwright/test';

import type { MissionTracking } from '../../apps/extension/src/lib/core/types/tracking';
import { loadDemoApplications, type DemoApplication } from './demo-applications';
import { loadDemoCatalogue, serializeMissions } from './demo-missions';
import { attachSidePanel, type PanelDriver } from './panel-driver';

const REPO_ROOT = resolve(import.meta.dirname, '../..');
const EXTENSION_ROOT = resolve(REPO_ROOT, 'apps/extension');
const DIST_PATH = resolve(EXTENSION_ROOT, 'dist');
const OUTPUT_DIR = process.env.STORE_SCREENSHOTS_OUTPUT
  ? resolve(REPO_ROOT, process.env.STORE_SCREENSHOTS_OUTPUT)
  : resolve(REPO_ROOT, 'docs/store-screenshots/0.2.6');

const EXPECTED_VERSION = '0.2.6';
const PANEL_TARGET_WIDTH = 420;
const PANEL_CROP_HEIGHT = 661;
const DEVICE_SCALE = Number(process.env.STORE_SCREENSHOTS_DEVICE_SCALE ?? '1');
const PANEL_DIR = resolve(OUTPUT_DIR, `panel-${DEVICE_SCALE}x`);
const PANELS_ONLY = DEVICE_SCALE === 2 || process.env.STORE_SCREENSHOTS_PANELS_ONLY === '1';
const DEBUG_PORT = Number(process.env.STORE_SCREENSHOTS_DEBUG_PORT ?? '9333');

const BLOCKED_HOSTS = [
  'www.free-work.com',
  'free-work.com',
  'www.lehibou.com',
  'lehibou.com',
  'hiway-missions.fr',
  'app.cherry-pick.io',
  'www.cherry-pick.io',
  'cherry-pick.io',
  'jhgjtlkfewuiiofxfrvh.supabase.co',
  'ai-gateway.vercel.sh',
  'www.malt.fr',
  'malt.fr',
  'www.collective.work',
  'collective.work',
];

interface ScreenSpec {
  readonly id: string;

  readonly prepare: (panel: PanelDriver) => Promise<void>;
}

function readCommittedVersion(): { packageVersion: string; manifestVersion: string } {
  const packageJson = JSON.parse(readFileSync(resolve(EXTENSION_ROOT, 'package.json'), 'utf8')) as {
    version?: string;
  };
  const manifest = JSON.parse(
    readFileSync(resolve(EXTENSION_ROOT, 'src/manifest.json'), 'utf8')
  ) as { version?: string };
  return {
    packageVersion: packageJson.version ?? '',
    manifestVersion: manifest.version ?? '',
  };
}

function buildExtension(): void {
  if (process.env.STORE_SCREENSHOTS_SKIP_BUILD === '1') {
    return;
  }
  for (const args of [
    ['--filter', '@pulse/ui', 'build'],
    ['--filter', '@pulse/extension', 'build'],
  ]) {
    const result = spawnSync('pnpm', args, { cwd: REPO_ROOT, stdio: 'inherit' });
    if (result.status !== 0) {
      throw new Error(`Extension build failed: pnpm ${args.join(' ')}`);
    }
  }
}

function assertBuiltVersion(): string {
  const built = JSON.parse(readFileSync(resolve(DIST_PATH, 'manifest.json'), 'utf8')) as {
    version?: string;
  };
  if (built.version !== EXPECTED_VERSION) {
    throw new Error(
      `Built manifest version is ${built.version ?? 'missing'}, expected ${EXPECTED_VERSION}.`
    );
  }
  return built.version;
}

function pngSize(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  const signature = bytes.subarray(0, 8).toString('hex');
  if (signature !== '89504e470d0a1a0a') {
    throw new Error(`${path} is not a PNG.`);
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function run(command: string, args: string[]): string {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr || result.stdout}`);
  }
  return result.stdout;
}

async function ensureNameHelper(page: Page): Promise<void> {
  await page.evaluate('globalThis.__name = (target) => target');
}

async function settle(panel: PanelDriver): Promise<void> {
  const deadline = Date.now() + 8_000;
  let status = 'unknown';
  while (Date.now() < deadline) {
    status = await panel.evaluate<string>(`() => document.fonts.status`);
    if (status === 'loaded') {
      await new Promise((resolve) => setTimeout(resolve, 450));
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Panel fonts did not finish loading (status ${status}).`);
}

async function seedExtension(
  page: Page,
  missions: { source: string }[],
  profile: unknown
): Promise<void> {
  await ensureNameHelper(page);
  await page.waitForLoadState('load');

  await page.evaluate(async () => {
    await chrome.runtime.sendMessage({ type: 'GET_FEED_MISSIONS' });
  });

  const seeded = await page.evaluate(async (records) => {
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    let open: IDBDatabase | null = null;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const databases = await indexedDB.databases();
      const existing = databases.find((entry) => entry.name === 'missionpulse');
      if (existing && (existing.version ?? 0) >= 5) {
        open = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('missionpulse');
          request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
          request.onsuccess = () => resolve(request.result);
        });
        if (open.objectStoreNames.contains('missions')) {
          break;
        }
        open.close();
        open = null;
      }
      await sleep(250);
    }
    if (!open || !open.objectStoreNames.contains('missions')) {
      throw new Error('missions store is missing');
    }
    await new Promise<void>((resolve, reject) => {
      const tx = open.transaction('missions', 'readwrite');
      const store = tx.objectStore('missions');
      store.clear();
      for (const record of records) {
        store.put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('mission seed failed'));
    });
    open.close();
    return records.length;
  }, missions);
  if (seeded !== missions.length) {
    throw new Error(`Seeded ${seeded} missions, expected ${missions.length}.`);
  }

  // A fresh profile has no connector sync time, so the feed starts a live scan.
  // Hosts are blocked for this capture, and a failed scan replaces the fixture
  // feed with an empty error state. Record one successful local sync per
  // seeded platform so the panel keeps the stored missions.
  await page.evaluate(async (records) => {
    const open = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('missionpulse');
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
      request.onsuccess = () => resolve(request.result);
    });
    const now = Date.now();
    const statuses = [
      ['free-work', 'Free-Work'],
      ['lehibou', 'LeHibou'],
      ['hiway', 'Hiway'],
      ['cherry-pick', 'Cherry Pick'],
    ].map(([connectorId, connectorName]) => ({
      connectorId,
      connectorName,
      lastState: 'done',
      missionsCount: records.filter((record) => record.source === connectorId).length,
      error: null,
      lastSyncAt: now,
      lastSuccessAt: now,
    }));
    await new Promise<void>((resolve, reject) => {
      const tx = open.transaction('connector_status', 'readwrite');
      const store = tx.objectStore('connector_status');
      for (const status of statuses) {
        store.put(status);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('connector status seed failed'));
    });
    open.close();
  }, missions);

  const settingsResult = await page.evaluate(async () => {
    const read = (await chrome.runtime.sendMessage({ type: 'GET_SETTINGS_RELEASE' })) as {
      type?: string;
      payload?: {
        status?: string;
        snapshot?: { revision: number; settings: Record<string, unknown> };
      };
    };
    const snapshot = read.payload?.snapshot;
    if (!snapshot) {
      return { ok: false, detail: read };
    }
    const requestId = crypto.randomUUID();
    const mutation = (await chrome.runtime.sendMessage({
      type: 'MUTATE_SETTINGS_RELEASE',
      payload: {
        kind: 'save_settings',
        requestId,
        baseRevision: snapshot.revision,
        settings: {
          ...snapshot.settings,
          theme: 'light',
          autoScan: false,
          notifications: true,
        },
      },
    })) as { payload?: { status?: string; reason?: string } };
    return { ok: mutation.payload?.status === 'settled', detail: mutation.payload ?? mutation };
  });
  if (!settingsResult.ok) {
    throw new Error(`Could not persist light theme: ${JSON.stringify(settingsResult.detail)}`);
  }

  const consent = await page.evaluate(async () => {
    const read = (await chrome.runtime.sendMessage({ type: 'GET_SETTINGS_RELEASE' })) as {
      payload?: { snapshot?: { revision: number; onboardingCompleted?: boolean } };
    };
    const snapshot = read.payload?.snapshot;
    if (!snapshot) {
      return { ok: false, detail: 'no snapshot' };
    }
    if (snapshot.onboardingCompleted) {
      return { ok: true, detail: 'already completed' };
    }
    const mutation = (await chrome.runtime.sendMessage({
      type: 'MUTATE_SETTINGS_RELEASE',
      payload: {
        kind: 'set_consent',
        requestId: crypto.randomUUID(),
        baseRevision: snapshot.revision,
        targetConsent: true,
      },
    })) as { payload?: { status?: string } };
    return { ok: mutation.payload?.status === 'settled', detail: mutation.payload ?? mutation };
  });
  if (!consent.ok) {
    throw new Error(`Could not mark onboarding complete: ${JSON.stringify(consent.detail)}`);
  }

  const profileSaved = await page.evaluate(async (value) => {
    const response = (await chrome.runtime.sendMessage({
      type: 'SAVE_PROFILE',
      payload: value,
    })) as { type?: string; payload?: unknown };
    return response.type === 'PROFILE_RESULT' && response.payload !== null;
  }, profile);
  if (!profileSaved) {
    throw new Error('Profile seed was rejected.');
  }

  await page.evaluate(async () => {
    await chrome.runtime.sendMessage({ type: 'SET_FEED_TOUR_SEEN' });
  });

  await page.waitForFunction(
    async (count) => {
      const response = (await chrome.runtime.sendMessage({ type: 'GET_FEED_MISSIONS' })) as {
        payload?: Array<{ score?: number | null }>;
      };
      return (
        Array.isArray(response.payload) &&
        response.payload.length === count &&
        response.payload.every((mission) => typeof mission.score === 'number')
      );
    },
    missions.length,
    { timeout: 15_000, polling: 250 }
  );

  const stored = await page.evaluate(async () => {
    const response = (await chrome.runtime.sendMessage({ type: 'GET_FEED_MISSIONS' })) as {
      payload?: Array<{
        source?: string;
        title?: string;
        scoreBreakdown?: { grade: string } | null;
      }>;
    };
    const missions = Array.isArray(response.payload) ? response.payload : [];
    return missions.map(
      (mission) =>
        `${mission.source}:${mission.scoreBreakdown?.grade ?? 'none'}:${mission.title ?? ''}`
    );
  });
  console.log(`Feed after seed: ${stored.join(' | ') || 'empty'}`);
}

async function seedApplications(page: Page, applications: DemoApplication[]): Promise<void> {
  for (const application of applications) {
    const missionId = application.mission.id;
    for (const step of application.path) {
      const response = await page.evaluate(
        async (input: { missionId: string; status: string; note?: string }) =>
          (await chrome.runtime.sendMessage({
            type: 'UPDATE_TRACKING',
            payload: {
              missionId: input.missionId,
              status: input.status,
              ...(input.note ? { note: input.note } : {}),
            },
          })) as { type?: string; payload?: unknown },
        { missionId, status: step.status, note: step.note }
      );
      if (response.type !== 'TRACKING_UPDATED') {
        throw new Error(
          `Transition ${missionId} -> ${step.status} failed: ${JSON.stringify(response)}`
        );
      }
    }
    if (application.followUpInDays !== null) {
      const when = new Date();
      when.setDate(when.getDate() + application.followUpInDays);
      when.setHours(10, 0, 0, 0);
      const response = await page.evaluate(
        async (input: { missionId: string; nextActionAt: string }) =>
          (await chrome.runtime.sendMessage({
            type: 'UPDATE_TRACKING_DETAILS',
            payload: { missionId: input.missionId, nextActionAt: input.nextActionAt },
          })) as { type?: string },
        { missionId, nextActionAt: when.toISOString() }
      );
      if (response.type !== 'TRACKING_UPDATED') {
        throw new Error(`Follow-up ${missionId} failed: ${JSON.stringify(response)}`);
      }
    }
  }

  // Replay the real transitions on the demo timeline so a due follow-up
  // never predates the application that triggered it.
  await page.evaluate(
    async (starts) => {
      const { payload } = (await chrome.runtime.sendMessage({ type: 'GET_TRACKINGS' })) as {
        payload: MissionTracking[];
      };
      for (const record of payload) {
        const missionId = record.missionId;
        const history = record.history.map((entry, i) => ({
          ...entry,
          timestamp: starts[missionId] + [0, 20, 105, 1440, 2820][i] * 60000,
        }));
        const restored = await chrome.runtime.sendMessage({
          type: 'RESTORE_TRACKING',
          payload: { missionId, tracking: { ...record, history } },
        });
        if (restored.type !== 'TRACKING_RESTORED') throw new Error('Failed to date ' + missionId);
      }
    },
    Object.fromEntries(applications.map(({ mission }) => [mission.id, mission.scrapedAt.getTime()]))
  );
}

// Only skip the feed row dwell observer in this disposable capture session.
// Selection, sorting, badges and the notification history all run in production code.
const PRESERVE_NEW = `{
  const observe = IntersectionObserver.prototype.observe;
  IntersectionObserver.prototype.observe = function (element) {
    if (this.thresholds.length === 1 && this.thresholds[0] === 0.5 &&
        element.matches('button[role="option"]') && element.querySelector('[data-testid="mission-title"]')) return;
    return observe.call(this, element);
  };
}`;

async function openDockedPanel(
  extensionId: string,
  seedPage: Page,
  initialSeenIds?: string[]
): Promise<PanelDriver> {
  const windowId = await seedPage.evaluate(async () => (await chrome.windows.getCurrent()).id);
  if (windowId === undefined) throw new Error('No Chrome window for the side panel.');
  await seedPage.evaluate((id) => {
    const button = document.createElement('button');
    button.id = 'store-open-side-panel';
    button.textContent = 'Ouvrir le panneau';
    button.style.position = 'fixed';
    button.style.zIndex = '2147483647';
    button.style.left = '8px';
    button.style.top = '8px';
    button.addEventListener('click', () => {
      chrome.sidePanel
        .open({ windowId: id })
        .then(() => {
          button.dataset.opened = 'true';
        })
        .catch((error: unknown) => {
          button.dataset.error = error instanceof Error ? error.message : String(error);
        });
    });
    document.body.appendChild(button);
  }, windowId);
  await seedPage.locator('#store-open-side-panel').click({ force: true });
  await seedPage.waitForFunction(
    () => {
      const button = document.querySelector('#store-open-side-panel');
      return (
        button instanceof HTMLButtonElement &&
        (button.dataset.opened === 'true' || Boolean(button.dataset.error))
      );
    },
    undefined,
    { timeout: 10_000, polling: 100 }
  );
  const openError = await seedPage.locator('#store-open-side-panel').getAttribute('data-error');
  if (openError) {
    throw new Error(`chrome.sidePanel.open failed: ${openError}`);
  }

  const panel = await attachSidePanel(DEBUG_PORT, extensionId);
  await panel.send('Page.addScriptToEvaluateOnNewDocument', { source: PRESERVE_NEW });
  const panelUrl = await panel.evaluate<string>(`() => location.href`);
  // Tear down the initial unpatched document and wait for about:blank to finish
  // loading before restoring seenMissionIds, so no dwell timer or unload flush
  // from the first load can overwrite the seeded state.
  await panel.send('Page.stopLoading');
  await panel.send('Page.navigate', { url: 'about:blank' });
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    try {
      const unloaded = await panel.evaluate<boolean>(
        `() => location.href === 'about:blank' && document.readyState === 'complete'`
      );
      if (unloaded) break;
    } catch {
      // Execution context is destroyed while navigating to about:blank; retry.
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  await new Promise((resolve) => setTimeout(resolve, 150));
  if (initialSeenIds) {
    await seedPage.evaluate(async (ids) => {
      await chrome.runtime.sendMessage({ type: 'SAVE_SEEN_MISSIONS', payload: ids });
    }, initialSeenIds);
  }
  await panel.send('Page.navigate', { url: panelUrl });
  await seedPage.close();
  await new Promise((resolve) => setTimeout(resolve, 600));
  await panel.waitForText('Navigation principale');
  return panel;
}

async function prepareFeed(panel: PanelDriver): Promise<void> {
  // Chrome's standard font preference keeps the native search placeholder
  // fully readable with both filters at 420 CSS pixels.
  await panel.send('Page.setFontSizes', { fontSizes: { standard: 13 } });
  await panel.clickNamed('Missions');
  await panel.waitForText('À examiner · 9');
  await panel.clickSelector('#feed-tab-toReview');
  if ((await panel.attribute('[role="option"]', 'aria-selected')) === 'true') {
    await panel.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
    });
    await panel.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
    });
  }
  if (!(await panel.attribute('#feed-filter-count', 'id'))) {
    await panel.clickNamed('Afficher les filtres');
    await panel.waitForText('Terminer');
    await panel.evaluate(`async () => {
      for (const [label, value] of [['Note minimale', 'weak'], ['TJM minimum', '400']]) {
        const input = document.querySelector('select[aria-label="' + label + '"]');
        input.value = value;
        input.dispatchEvent(new Event('change', {bubbles:true}));
        await Promise.resolve();
      }
    }`);
    await panel.clickNamed('Terminer');
    await panel.waitUntilGone('#filter-panel');
  }
  await panel.resetScroll();
  await panel.evaluate(`() => document.activeElement?.blur()`);
  await settle(panel);
}

async function prepareDetail(panel: PanelDriver): Promise<void> {
  await prepareFeed(panel);
  await panel.clickNamed('Dev React Senior');
  await panel.waitForText('Pourquoi A ?');
  await panel.requireTextInView('Ouvrir sur Hiway');
}

async function prepareAll(panel: PanelDriver): Promise<void> {
  await prepareFeed(panel);
  await panel.clickSelector('#feed-tab-all');
}

async function alignText(panel: PanelDriver, text: string, inset = 0): Promise<void> {
  await panel.evaluate(
    `({text,inset})=>{
    const el = Array.from(document.querySelectorAll('p, h3, span')).find(e=>e.textContent.trim().startsWith(text) && e.getBoundingClientRect().height>0);
    for(let sc=el.parentElement;sc;sc=sc.parentElement){
      if(/auto|scroll/.test(getComputedStyle(sc).overflowY)&&sc.scrollHeight>sc.clientHeight){
        sc.scrollTop+=el.getBoundingClientRect().top-sc.getBoundingClientRect().top-inset;
        return;
      }
    }
    throw new Error('No scroller for '+text);
  }`,
    { text, inset }
  );
}

async function prepareFilters(panel: PanelDriver): Promise<void> {
  await panel.clickNamed('Profil');
  await panel.waitForText('Bonjour Alex');
  await panel.resetScroll();
  await panel.waitForText('Remote');
  await panel.clickSelector('[data-testid="page-profile"] details summary');
  await alignText(panel, 'Profil prêt', 10);
  await panel.requireTextInView('Remote');
  await panel.requireTextInView('TJM');
}

async function prepareAlerts(panel: PanelDriver): Promise<void> {
  await panel.clickNamed('Réglages');
  await panel.waitForText('Alertes prioritaires');
  await panel.clickSelector('#settings-trigger-alerts');
  await panel.waitForText('Alerte prioritaire');
  await settle(panel);
  await panel.alignToScrollTop('#settings-panel-alerts', -12);
  await settle(panel);
  await panel.requireTextInView('Alerte prioritaire');
  await panel.requireTextInView('Stacks requises');
  await panel.requireTextInView('TJM min');
}

async function prepareLocalData(panel: PanelDriver): Promise<void> {
  await panel.clickNamed('Réglages');
  await panel.waitForText('Exports et sécurité');
  const expanded = await panel.attribute('#settings-trigger-data', 'aria-expanded');
  if (expanded !== 'true') {
    await panel.clickSelector('#settings-trigger-data');
  }
  await panel.waitForText('Une archive locale');
  await settle(panel);

  await alignText(panel, 'Formats secondaires', 16);
  await panel.requireTextInView('Créer une sauvegarde');
}

async function prepareTracking(panel: PanelDriver): Promise<void> {
  await panel.clickNamed('Suivi');
  await panel.waitForText('À relancer (1)');
  await panel.clickSelector('section[aria-label="À relancer"] button');
  await panel.waitForText('Prochaine action :');
  await panel.clickSelector('[data-testid="page-applications"] details summary');
  await settle(panel);
  await panel.alignToScrollTop('section[aria-label="À relancer"]');
  await panel.requireFieldInView('Prochaine action');
  const valid = await panel.evaluate(`() => {
    const field = document.querySelector('input[aria-label="Prochaine action"]');
    const card = field?.closest('.section-card');
    return field?.value && card.innerText.includes('ENVOYÉE') &&
      card.querySelector('h3').innerText === 'Développeur Frontend Senior React' &&
      ['Entretien', 'Offre', 'Refusée', 'Archivée'].every(label => card.innerText.includes(label));
  }`);
  if (!valid) throw new Error('Missing sent application or scheduled follow-up.');
}

async function captureTrackingSections(panel: PanelDriver): Promise<void> {
  // Capture the two contiguous regions directly from the tall viewport.
  // Leave the unrelated tools between the dossier and the pipeline out of the PNGs.
  await panel.viewport(PANEL_TARGET_WIDTH, 4200, DEVICE_SCALE);
  await panel.resetScroll();
  await settle(panel);
  const sections = await panel.evaluate<Record<string, { y: number; height: number }>>(`() => {
    const root = document.querySelector('[data-testid="page-applications"]');
    const due = root.querySelector('section[aria-label="À relancer"]');
    const dossier = root.querySelector('[aria-label="Historique des décisions"]').closest('.section-card');
    const kanban = root.querySelector('[data-testid="application-kanban"]');
    const range = (first,last) => {
      const y = Math.floor(first.getBoundingClientRect().top) - 8;
      const bottom = Math.ceil(last.getBoundingClientRect().bottom) + 8;
      if (y < 0 || bottom > innerHeight || bottom-y < 750 || bottom-y > 880)
        throw new Error('Unexpected tracking layout: '+y+'..'+bottom);
      return {y,height:bottom-y};
    };
    return {dossier:range(due,dossier),avancement:range(kanban.closest('details'),kanban)};
  }`);
  for (const [name, clip] of Object.entries(sections)) {
    await capturePanel(panel, '06-suivi-' + name, clip);
  }
}

async function verifyFeed(panel: PanelDriver, screen: ScreenSpec): Promise<void> {
  const snapshot = await panel.evaluate<{
    tab: string;
    count: string;
    filters: string;
    search: string;
    selected: boolean;
    rows: string[];
    badges: boolean[];
    why: string | null;
    actions: string[];
  }>(`() => {
    const rows = [...document.querySelectorAll('button[role="option"]')];
    return {
      tab:document.querySelector('#feed-results')?.getAttribute('aria-labelledby'),
      count:document.querySelector('#feed-tab-toReview').textContent.trim(),
      filters:document.querySelector('#feed-filter-count')?.firstChild?.textContent.trim(),
      search:document.querySelector('[data-testid="feed-toolbar"] input').value,
      selected:rows.some(r=>r.getAttribute('aria-selected')==='true'),
      rows:rows.map(r=>r.getAttribute('aria-label')),
      badges:rows.slice(0,3).map(row=>{
        const title = row.querySelector('[data-testid="mission-title"]');
        const badge = title.nextElementSibling;
        return title.scrollWidth<=title.clientWidth && badge?.textContent.trim()==='Nouveau' &&
          badge.getBoundingClientRect().height>0 && badge.getBoundingClientRect().bottom<innerHeight;
      }),
      why:document.querySelector('[role="region"] h2')?.textContent.trim() ?? null,
      actions:[...document.querySelectorAll('[data-why-control]')].map(e=>e.innerText)
    };
  }`);
  const detail = screen.prepare === prepareDetail;
  const expectedTab = screen.prepare === prepareAll ? 'feed-tab-all' : 'feed-tab-toReview';
  const expectedRows = [
    'Note A Dev React Senior Nouveau',
    'Note A Expert Splunk Nouveau',
    'Note B Lead Svelte / TypeScript Nouveau',
  ];
  if (
    snapshot.count !== 'À examiner · 9' ||
    snapshot.rows.length !== 9 ||
    snapshot.filters !== '2' ||
    snapshot.tab !== expectedTab ||
    snapshot.search ||
    snapshot.selected !== detail ||
    !expectedRows.every((title, i) => snapshot.rows[i]?.startsWith(title) && snapshot.badges[i]) ||
    (detail &&
      (snapshot.why !== 'Pourquoi A ?' ||
        !['Ouvrir sur Hiway', 'Suivre', 'Écarter'].every((label, i) =>
          snapshot.actions[i]?.startsWith(label)
        )))
  ) {
    throw new Error('Unexpected feed: ' + JSON.stringify(snapshot));
  }
}

async function captureDigest(worker: Worker): Promise<void> {
  const before = run('xwininfo', ['-root', '-tree']);
  // Read back the product schedule before advancing this one alarm.
  const scheduled = await worker.evaluate(async () => {
    const alarm = await chrome.alarms.get('daily-digest');
    if (!alarm) throw new Error('Daily digest is not scheduled.');
    const time = new Date(alarm.scheduledTime);
    if (time.getHours() !== 9 || time.getMinutes() !== 0)
      throw new Error('Unexpected digest hour.');
    await chrome.alarms.create('daily-digest', { when: Date.now() + 300 });
    return time.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  });
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (
      !(await worker.evaluate(async () =>
        Boolean((await chrome.notifications.getAll())['daily-digest'])
      ))
    )
      continue;
    // Wait for the Chrome popup animation to finish on the isolated X display.
    await new Promise((resolve) => setTimeout(resolve, 700));
    const windows = run('xwininfo', ['-root', '-tree'])
      .split('\n')
      .filter((line) => !before.includes(line));
    const bubble = windows
      .map((line) => line.match(/\(has no name\).*? (360)x(\d+)\+\d+\+\d+\s+\+(\d+)\+(\d+)/))
      .find((match) => match && Number(match[2]) >= 120 && Number(match[2]) <= 180);
    if (!bubble) continue;
    const [, w, h, x, y] = bubble;
    const path = resolve(OUTPUT_DIR, 'notification.png');
    run('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'x11grab',
      '-draw_mouse',
      '0',
      '-video_size',
      w + 'x' + h,
      '-i',
      (process.env.DISPLAY ?? ':2') + '+' + x + ',' + y,
      '-frames:v',
      '1',
      path,
    ]);
    console.log(`Captured daily-digest at ${x},${y} (${w}×${h}), scheduled for ${scheduled}.`);
    return;
  }
  throw new Error('Chrome digest popup unavailable. Run on a dedicated Xvfb display.');
}

async function capturePanel(
  panel: PanelDriver,
  id: string,
  clip?: { y: number; height: number }
): Promise<void> {
  const path = resolve(PANEL_DIR, id + '.png');
  await panel.screenshot(path, clip && { x: 0, width: PANEL_TARGET_WIDTH, ...clip, scale: 1 });
  const { width, height } = pngSize(path);
  if (
    width !== PANEL_TARGET_WIDTH * DEVICE_SCALE ||
    height !== (clip?.height ?? PANEL_CROP_HEIGHT) * DEVICE_SCALE
  )
    throw new Error(`Unexpected PNG size for ${id}: ${width}×${height}`);
  console.log(`Captured ${id} at ${width}×${height}.`);
}

const ALL_SCREENS: ScreenSpec[] = [
  { id: '01b-feed-scrolled', prepare: prepareFeed },
  { id: '02-mission-detail', prepare: prepareDetail },
  { id: '02b-toutes', prepare: prepareAll },
  { id: '03-filters-settings', prepare: prepareFilters },
  { id: '04-alerts', prepare: prepareAlerts },
  { id: '05b-local-privacy', prepare: prepareLocalData },
  { id: '06-suivi', prepare: prepareTracking },
];

function screensToCapture(): ScreenSpec[] {
  const requested = (process.env.STORE_SCREENSHOTS_SCREENS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (requested.length === 0) {
    return ALL_SCREENS;
  }
  const known = new Set(ALL_SCREENS.map((screen) => screen.id));
  const missing = requested.filter((id) => !known.has(id));
  if (missing.length > 0) {
    throw new Error(`Unknown store screenshot id(s): ${missing.join(', ')}.`);
  }
  return ALL_SCREENS.filter((screen) => requested.includes(screen.id));
}

async function main(): Promise<void> {
  if (![1, 2].includes(DEVICE_SCALE)) {
    throw new Error(`STORE_SCREENSHOTS_DEVICE_SCALE must be 1 or 2, got ${DEVICE_SCALE}.`);
  }
  const screens = screensToCapture();
  const committed = readCommittedVersion();
  if (
    committed.packageVersion !== EXPECTED_VERSION ||
    committed.manifestVersion !== EXPECTED_VERSION
  ) {
    throw new Error(
      `Committed version is package ${committed.packageVersion} / manifest ${committed.manifestVersion}, expected ${EXPECTED_VERSION}.`
    );
  }
  console.log(
    `Committed version ${committed.manifestVersion} (package ${committed.packageVersion}).`
  );

  buildExtension();
  const builtVersion = assertBuiltVersion();
  console.log(`Built unpacked extension ${builtVersion} at ${DIST_PATH}.`);

  for (const tracking of [false, true]) {
    const batch = screens.filter((screen) => (screen.prepare === prepareTracking) === tracking);
    if (batch.length) await captureBatch(batch, tracking);
  }
}

async function captureBatch(screens: ScreenSpec[], tracking: boolean): Promise<void> {
  const catalogue = loadDemoCatalogue();
  const applications = tracking ? loadDemoApplications(catalogue.missions) : [];
  const missions = tracking ? applications.map((a) => a.mission) : catalogue.missions;
  mkdirSync(PANEL_DIR, { recursive: true });

  const profileDir = mkdtempSync(resolve(tmpdir(), 'missionpulse-store-'));

  const hostRules = BLOCKED_HOSTS.map((host) => `MAP ${host} 127.0.0.1`).join(', ');
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: null,
    colorScheme: 'light',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    env: {
      ...process.env,
      HOME: profileDir,
      LANG: 'fr_FR.UTF-8',
      LC_ALL: 'fr_FR.UTF-8',
      LANGUAGE: 'fr_FR:fr',
      TZ: 'Europe/Paris',
    },
    ignoreDefaultArgs: ['--enable-automation', '--disable-extensions'],
    args: [
      `--disable-extensions-except=${DIST_PATH}`,
      `--load-extension=${DIST_PATH}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-default-apps',
      '--disable-sync',
      '--disable-popup-blocking',
      '--hide-crash-restore-bubble',
      '--disable-infobars',
      '--lang=fr-FR',
      '--accept-lang=fr-FR',
      '--force-device-scale-factor=1',
      '--ozone-platform=x11',
      '--window-size=1280,800',
      '--window-position=0,0',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--host-resolver-rules=${hostRules}`,
    ],
  });
  await context.addInitScript('globalThis.__name = (target) => target;');

  let panel: PanelDriver | undefined;
  try {
    const seedPage = context.pages()[0] ?? (await context.newPage());
    await seedPage.goto('about:blank');
    let worker = context.serviceWorkers()[0];
    if (!worker) {
      worker = await context.waitForEvent('serviceworker', { timeout: 30_000 });
    }
    const extensionId = new URL(worker.url()).host;
    console.log(`Extension id ${extensionId}.`);

    // Seed from a static extension resource. No feed can mark a mission seen here.
    const extensionPage = await context.newPage();
    await extensionPage.goto(`chrome-extension://${extensionId}/static/icons/icon-128.png`);
    await extensionPage.bringToFront();
    await seedExtension(extensionPage, serializeMissions(missions), catalogue.profile);
    const initialSeenIds = tracking ? undefined : missions.slice(3).map((m) => m.id);
    if (tracking) await seedApplications(extensionPage, applications);
    else if (initialSeenIds)
      await extensionPage.evaluate(async (ids) => {
        await chrome.runtime.sendMessage({ type: 'SAVE_SEEN_MISSIONS', payload: ids });
      }, initialSeenIds);

    panel = await openDockedPanel(extensionId, extensionPage, initialSeenIds);

    await panel.send('Emulation.setScrollbarsHidden', { hidden: true });
    await panel.viewport(PANEL_TARGET_WIDTH, PANEL_CROP_HEIGHT, DEVICE_SCALE);
    await settle(panel);
    const locale = await panel.evaluate<string>(
      `()=>new Intl.DateTimeFormat().format(new Date(2026,11,17))`
    );
    if (locale !== '17/12/2026') throw new Error('Unexpected panel date format: ' + locale);
    run('xdotool', ['mousemove', '10', '10']);
    const dark = await panel.isDark();
    const pixelRatio = await panel.devicePixelRatio();
    if (dark || pixelRatio !== DEVICE_SCALE) {
      throw new Error(
        `Expected light theme at device scale ${DEVICE_SCALE}, observed dark=${dark} dpr=${pixelRatio}.`
      );
    }

    for (const screen of screens) {
      const feed = [prepareFeed, prepareDetail, prepareAll].includes(screen.prepare);
      if (!feed) await panel.send('Page.setFontSizes', { fontSizes: { standard: 16 } });
      await screen.prepare(panel);
      await settle(panel);
      if (feed) await verifyFeed(panel, screen);
      const clip = screen.prepare === prepareLocalData ? { y: 0, height: 550 } : undefined;
      await capturePanel(panel, screen.id, clip);
      if (!PANELS_ONLY && screen.prepare === prepareFeed) {
        await captureDigest(worker);
        await verifyFeed(panel, screen);
      }
      if (tracking) await captureTrackingSections(panel);
    }
  } finally {
    panel?.close();
    await context.close().catch(() => undefined);
    rmSync(profileDir, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
