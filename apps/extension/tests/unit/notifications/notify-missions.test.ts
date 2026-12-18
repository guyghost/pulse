import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mission } from '$lib/core/types/mission';

const getSettings = vi.fn();
const getMissions = vi.fn();
const getSeenIds = vi.fn();
const saveSeenIds = vi.fn();
const getNotifiedIds = vi.fn();
const saveNotifiedIds = vi.fn();
const getConnectedAlertPreferences = vi.fn();
const recordAlertHistoryEntry = vi.fn();

const notificationsCreate = vi.fn();
const sessionGet = vi.fn();
const sessionSet = vi.fn();
const sessionRemove = vi.fn();

vi.mock('../../../src/lib/shell/storage/chrome-storage', () => ({
  getSettings,
}));

vi.mock('../../../src/lib/shell/settings-release/settings-release-reader', () => ({
  readSettingsReleaseSnapshot: vi.fn(async () => ({
    settings: await getSettings(),
    onboardingCompleted: true,
    revision: 0,
    generation: 0,
  })),
}));

vi.mock('../../../src/lib/shell/storage/db', () => ({
  getMissions,
}));

vi.mock('../../../src/lib/shell/storage/seen-missions', () => ({
  getSeenIds,
  saveSeenIds,
}));

vi.mock('../../../src/lib/shell/storage/notified-missions', () => ({
  getNotifiedIds,
  saveNotifiedIds,
}));

vi.mock('../../../src/lib/shell/storage/connected-alert-preferences', () => ({
  getConnectedAlertPreferences,
}));

vi.mock('../../../src/lib/shell/storage/alert-history', () => ({
  recordAlertHistoryEntry,
}));

const makeMission = (overrides: Partial<Mission> = {}): Mission => ({
  id: 'mission-1',
  title: 'Mission test',
  client: null,
  description: 'Description',
  stack: ['React'],
  tjm: 700,
  location: 'Paris',
  remote: 'hybrid',
  duration: '6 mois',
  url: 'https://example.com',
  source: 'free-work',
  scrapedAt: new Date('2026-01-01'),
  score: 80,
  semanticScore: null,
  semanticReason: null,
  ...overrides,
});

describe('notifyHighScoreMissions', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);

    getSettings.mockResolvedValue({
      scanIntervalMinutes: 30,
      enabledConnectors: ['free-work'],
      notifications: true,
      autoScan: true,
      maxSemanticPerScan: 10,
      notificationScoreThreshold: 70,
      respectRateLimits: true,
      customDelayMs: 0,
    });

    getSeenIds.mockResolvedValue([]);
    saveSeenIds.mockResolvedValue(undefined);
    getNotifiedIds.mockResolvedValue([]);
    saveNotifiedIds.mockResolvedValue(undefined);
    getMissions.mockResolvedValue([]);
    getConnectedAlertPreferences.mockResolvedValue(null);
    recordAlertHistoryEntry.mockResolvedValue(undefined);
    sessionGet.mockResolvedValue({});
    sessionSet.mockResolvedValue(undefined);
    sessionRemove.mockResolvedValue(undefined);
    notificationsCreate.mockResolvedValue(undefined);

    vi.stubGlobal('chrome', {
      storage: {
        session: {
          get: sessionGet,
          set: sessionSet,
          remove: sessionRemove,
        },
      },
      notifications: {
        create: notificationsCreate,
        onClicked: {
          addListener: vi.fn(),
        },
        clear: vi.fn(async () => undefined),
      },
      tabs: {
        query: vi.fn(),
        create: vi.fn(),
      },
      sidePanel: {
        open: vi.fn(),
      },
      runtime: {
        getURL: vi.fn((path: string) => path),
        sendMessage: vi.fn(async () => undefined),
      },
    });
  });

  it('returns false when notifications are disabled', async () => {
    getSettings.mockResolvedValueOnce({
      scanIntervalMinutes: 30,
      enabledConnectors: ['free-work'],
      notifications: false,
      autoScan: true,
      maxSemanticPerScan: 10,
      notificationScoreThreshold: 70,
      respectRateLimits: true,
      customDelayMs: 0,
    });

    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([makeMission()]);

    expect(result).toEqual({
      shown: false,
      notifiedMissionIds: [],
      notifiableMissionIds: [],
    });
    expect(notificationsCreate).not.toHaveBeenCalled();
    expect(saveNotifiedIds).not.toHaveBeenCalled();
  });

  it('uses semantic score for threshold filtering and creates a notification', async () => {
    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([
      makeMission({ id: 'low-basic', score: 40, semanticScore: 91, title: 'Mission IA' }),
      makeMission({
        id: 'below-threshold',
        score: 65,
        semanticScore: null,
        title: 'Mission faible',
      }),
    ]);

    expect(result).toEqual({
      shown: true,
      notifiedMissionIds: ['low-basic'],
      notifiableMissionIds: ['low-basic'],
    });
    expect(notificationsCreate).toHaveBeenCalledWith(
      'high-score-missions',
      expect.objectContaining({
        title: '🎯 Nouvelle mission pertinente',
        message: 'Mission IA',
      })
    );
    expect(sessionSet).toHaveBeenCalledWith({ last_notification_time: 1_700_000_000_000 });
    expect(recordAlertHistoryEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        triggeredAt: 1_700_000_000_000,
        missionCount: 1,
        missionIds: ['low-basic'],
        missionTitles: ['Mission IA'],
        scoreThreshold: 70,
        minDailyRate: 0,
        requiredStacks: [],
      })
    );
  });

  it('excludes previous deliveries and legacy seen IDs without copying reads into delivery history', async () => {
    getNotifiedIds.mockResolvedValueOnce(['notified']);
    getSeenIds.mockResolvedValueOnce(['already-seen']);

    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([
      makeMission({ id: 'notified', score: 99 }),
      makeMission({ id: 'already-seen', title: 'Déjà vue', score: 95 }),
      makeMission({ id: 'new-one', title: 'Nouvelle mission', score: 92 }),
    ]);

    expect(result).toEqual({
      shown: true,
      notifiedMissionIds: ['new-one'],
      notifiableMissionIds: ['new-one'],
    });
    expect(saveNotifiedIds).toHaveBeenCalledExactlyOnceWith(['notified', 'new-one']);
    expect(saveSeenIds).not.toHaveBeenCalled();
    expect(notificationsCreate).toHaveBeenCalledWith(
      'high-score-missions',
      expect.objectContaining({ message: 'Nouvelle mission' })
    );
  });

  it('groups more than 3 missions in a single notification', async () => {
    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([
      makeMission({ id: '1', title: 'Mission 1', score: 95 }),
      makeMission({ id: '2', title: 'Mission 2', score: 94 }),
      makeMission({ id: '3', title: 'Mission 3', score: 93 }),
      makeMission({ id: '4', title: 'Mission 4', score: 92 }),
    ]);

    expect(result).toEqual({
      shown: true,
      notifiedMissionIds: ['1', '2', '3', '4'],
      notifiableMissionIds: ['1', '2', '3', '4'],
    });
    expect(notificationsCreate).toHaveBeenCalledWith(
      'high-score-missions',
      expect.objectContaining({
        title: '🎯 4 nouvelles missions pertinentes',
        message: '• Mission 1\n• Mission 2\n• Mission 3\n• ...et 1 autres',
      })
    );
  });

  it('uses connected dashboard alert preferences when synchronized', async () => {
    getNotifiedIds.mockResolvedValueOnce(['previous']);
    getSeenIds.mockResolvedValueOnce(['legacy']);
    getConnectedAlertPreferences.mockResolvedValueOnce({
      enabled: true,
      scoreThreshold: 80,
      minDailyRate: 650,
      requiredStacks: ['Svelte'],
      maxResults: 1,
      mutedUntil: null,
      revision: 2,
      updatedAt: '2026-05-22T08:00:00.000Z',
    });

    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([
      makeMission({ id: 'previous', score: 99, stack: ['Svelte'] }),
      makeMission({ id: 'legacy', score: 98, stack: ['Svelte'] }),
      makeMission({ id: 'react', title: 'React', stack: ['React'], score: 95, tjm: 800 }),
      makeMission({ id: 'svelte', title: 'Svelte', stack: ['Svelte'], score: 86, tjm: 700 }),
      makeMission({ id: 'low-tjm', title: 'Low TJM', stack: ['Svelte'], score: 90, tjm: 500 }),
    ]);

    expect(result).toEqual({
      shown: true,
      notifiedMissionIds: ['svelte'],
      notifiableMissionIds: ['svelte'],
    });
    expect(notificationsCreate).toHaveBeenCalledWith(
      'high-score-missions',
      expect.objectContaining({ message: 'Svelte' })
    );
    expect(recordAlertHistoryEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        missionCount: 1,
        missionIds: ['svelte'],
        scoreThreshold: 80,
        minDailyRate: 650,
        requiredStacks: ['Svelte'],
        maxResults: 1,
      })
    );
  });

  it('does not notify when connected dashboard alert preferences disable alerts', async () => {
    getConnectedAlertPreferences.mockResolvedValueOnce({
      enabled: false,
      scoreThreshold: 0,
      minDailyRate: 0,
      requiredStacks: [],
      maxResults: 5,
      mutedUntil: null,
      revision: 2,
      updatedAt: '2026-05-22T08:00:00.000Z',
    });

    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([makeMission({ score: 99 })]);

    expect(result).toEqual({
      shown: false,
      notifiedMissionIds: [],
      notifiableMissionIds: [],
    });
    expect(notificationsCreate).not.toHaveBeenCalled();
    expect(saveNotifiedIds).not.toHaveBeenCalled();
  });

  it('does not notify while connected alert preferences are temporarily muted', async () => {
    getConnectedAlertPreferences.mockResolvedValueOnce({
      enabled: true,
      scoreThreshold: 70,
      minDailyRate: 0,
      requiredStacks: [],
      maxResults: 5,
      mutedUntil: '2099-05-22T08:00:00.000Z',
      revision: 2,
      updatedAt: '2026-05-22T08:00:00.000Z',
    });

    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([makeMission({ score: 99 })]);

    expect(result).toEqual({
      shown: false,
      notifiedMissionIds: [],
      notifiableMissionIds: [],
    });
    expect(notificationsCreate).not.toHaveBeenCalled();
    expect(saveNotifiedIds).not.toHaveBeenCalled();
    expect(recordAlertHistoryEntry).not.toHaveBeenCalled();
  });

  it('returns notifiable ids without showing when cooldown is still active', async () => {
    sessionGet.mockResolvedValueOnce({ last_notification_time: 1_700_000_000_000 - 60_000 });

    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([
      makeMission({ id: 'rate-limited', title: 'Mission rate-limited', score: 90 }),
    ]);

    expect(result).toEqual({
      shown: false,
      notifiedMissionIds: [],
      notifiableMissionIds: ['rate-limited'],
    });
    expect(notificationsCreate).not.toHaveBeenCalled();
    expect(saveNotifiedIds).not.toHaveBeenCalled();
  });

  it('writes the deep-link intent BEFORE showing the notification (thread C race)', async () => {
    const order: string[] = [];
    notificationsCreate.mockImplementation(async () => {
      order.push('notify');
    });
    sessionSet.mockImplementation(async (payload: unknown) => {
      if (payload && typeof payload === 'object' && 'deepLinkIntent' in payload) {
        order.push('intent');
      }
    });

    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    await notifyHighScoreMissions([makeMission({ id: 'm1', score: 90 })]);

    const intentIdx = order.indexOf('intent');
    const notifyIdx = order.indexOf('notify');
    expect(intentIdx).toBeGreaterThanOrEqual(0);
    expect(notifyIdx).toBeGreaterThanOrEqual(0);
    // The intent MUST be persisted first so a fast click can never consume null.
    expect(intentIdx).toBeLessThan(notifyIdx);
  });

  it('rolls back the deep-link intent when notification creation fails', async () => {
    notificationsCreate.mockRejectedValueOnce(new Error('chrome refused'));

    const { notifyHighScoreMissions } =
      await import('../../../src/lib/shell/notifications/notify-missions');
    const result = await notifyHighScoreMissions([makeMission({ id: 'm1', score: 90 })]);

    expect(result).toEqual({
      shown: false,
      notifiedMissionIds: [],
      notifiableMissionIds: ['m1'],
    });
    // The optimistic intent write must be cleaned up so the next panel open
    // does not land on missions the user was never actually notified about.
    expect(sessionRemove).toHaveBeenCalled();
    expect(saveNotifiedIds).not.toHaveBeenCalled();
  });
});

describe('sendDailyDigest', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);

    getSettings.mockResolvedValue({
      scanIntervalMinutes: 30,
      enabledConnectors: ['free-work'],
      notifications: true,
      autoScan: true,
      maxSemanticPerScan: 10,
      notificationScoreThreshold: 70,
      respectRateLimits: true,
      customDelayMs: 0,
    });
    getMissions.mockResolvedValue([makeMission({ id: 'digest-1', title: 'Digest mission' })]);
    getSeenIds.mockResolvedValue([]);
    saveSeenIds.mockResolvedValue(undefined);
    getNotifiedIds.mockResolvedValue([]);
    saveNotifiedIds.mockResolvedValue(undefined);
    getConnectedAlertPreferences.mockResolvedValue(null);
    recordAlertHistoryEntry.mockResolvedValue(undefined);
    sessionGet.mockResolvedValue({});
    sessionSet.mockResolvedValue(undefined);
    sessionRemove.mockResolvedValue(undefined);
    notificationsCreate.mockResolvedValue(undefined);

    vi.stubGlobal('chrome', {
      storage: {
        session: {
          get: sessionGet,
          set: sessionSet,
          remove: sessionRemove,
        },
      },
      notifications: {
        create: notificationsCreate,
        onClicked: {
          addListener: vi.fn(),
        },
        clear: vi.fn(async () => undefined),
      },
    });
  });

  it('filters both histories before the digest limit and only records the top three', async () => {
    getSeenIds.mockResolvedValueOnce(['legacy']);
    getNotifiedIds.mockResolvedValueOnce(['alert']);
    getMissions.mockResolvedValueOnce(
      ['legacy', 'alert', 'a', 'b', 'c', 'd'].map((id, i) =>
        makeMission({ id, title: id, score: 99 - i, tjm: id === 'b' ? null : 650 })
      )
    );
    const { sendDailyDigest } = await import('../../../src/lib/shell/notifications/daily-digest');
    expect(await sendDailyDigest()).toEqual({ sent: true, missionIds: ['a', 'b', 'c'] });
    expect(notificationsCreate).toHaveBeenCalledWith(
      'daily-digest',
      expect.objectContaining({
        title: 'Top 3 missions du jour',
        message: '• a — 650\u00a0€/j\n• b\n• c — 650\u00a0€/j',
      })
    );
    expect(saveNotifiedIds).toHaveBeenCalledExactlyOnceWith(['alert', 'a', 'b', 'c']);
    expect(saveSeenIds).not.toHaveBeenCalled();
  });

  it.each(['scan', 'digest'])(
    'serializes concurrent deliveries when %s starts first',
    async (first) => {
      const { sendDailyDigest } = await import('../../../src/lib/shell/notifications/daily-digest');
      const { notifyHighScoreMissions } =
        await import('../../../src/lib/shell/notifications/notify-missions');
      const missions = [makeMission()];
      getMissions.mockResolvedValue(missions);
      saveNotifiedIds.mockImplementation(async (ids: string[]) => {
        getNotifiedIds.mockResolvedValue(ids);
      });
      const scan = () => notifyHighScoreMissions(missions);
      await Promise.all(
        first === 'scan' ? [scan(), sendDailyDigest()] : [sendDailyDigest(), scan()]
      );
      expect(notificationsCreate).toHaveBeenCalledTimes(1);
      expect(saveNotifiedIds).toHaveBeenCalledExactlyOnceWith(['mission-1']);
      expect(saveSeenIds).not.toHaveBeenCalled();
    }
  );

  describe.each(['scan', 'digest'])('%s history failures', (source) => {
    async function deliver() {
      const { sendDailyDigest } = await import('../../../src/lib/shell/notifications/daily-digest');
      const { notifyHighScoreMissions } =
        await import('../../../src/lib/shell/notifications/notify-missions');
      return source === 'scan'
        ? (await notifyHighScoreMissions([makeMission()])).shown
        : (await sendDailyDigest()).sent;
    }
    it.each(['seen', 'notified'])(
      'skips delivery when the %s history cannot be read',
      async (key) => {
        (key === 'seen' ? getSeenIds : getNotifiedIds).mockRejectedValueOnce(
          new Error('unavailable')
        );
        expect(await deliver()).toBe(false);
        expect(notificationsCreate).not.toHaveBeenCalled();
        expect(saveNotifiedIds).not.toHaveBeenCalled();
        expect(saveSeenIds).not.toHaveBeenCalled();
      }
    );

    it('keeps the successful delivery and focus when persistence fails', async () => {
      saveNotifiedIds.mockRejectedValueOnce(new Error('quota'));
      expect(await deliver()).toBe(true);
      expect(saveNotifiedIds).toHaveBeenCalledTimes(1);
      expect(saveSeenIds).not.toHaveBeenCalled();
      expect(sessionRemove).not.toHaveBeenCalled();
      expect(recordAlertHistoryEntry).toHaveBeenCalledTimes(1);
    });
  });

  it('writes a digest deep-link intent before creating the notification', async () => {
    const order: string[] = [];
    sessionSet.mockImplementation(async (payload: unknown) => {
      if (payload && typeof payload === 'object' && 'deepLinkIntent' in payload) {
        order.push('intent');
      }
    });
    notificationsCreate.mockImplementation(async () => {
      order.push('notify');
    });

    const { sendDailyDigest } = await import('../../../src/lib/shell/notifications/daily-digest');
    const result = await sendDailyDigest();

    expect(result).toEqual({ sent: true, missionIds: ['digest-1'] });
    expect(notificationsCreate).toHaveBeenCalledWith(
      'daily-digest',
      expect.objectContaining({
        title: 'Top mission du jour',
        message: '• Digest mission — 700\u00a0€/j',
      })
    );
    expect(saveNotifiedIds).toHaveBeenCalledExactlyOnceWith(['digest-1']);
    expect(saveSeenIds).not.toHaveBeenCalled();
    expect(sessionSet).toHaveBeenCalledWith({
      deepLinkIntent: {
        focusMissionIds: ['digest-1'],
        source: 'digest',
        triggeredAt: 1_700_000_000_000,
      },
    });
    expect(order).toEqual(['intent', 'notify']);
  });

  it('clears the digest deep-link intent when notification creation fails', async () => {
    notificationsCreate.mockRejectedValueOnce(new Error('notification blocked'));

    const { sendDailyDigest } = await import('../../../src/lib/shell/notifications/daily-digest');
    const result = await sendDailyDigest();

    expect(result).toEqual({ sent: false, missionIds: [] });
    expect(sessionRemove).toHaveBeenCalled();
    expect(saveNotifiedIds).not.toHaveBeenCalled();
    expect(saveSeenIds).not.toHaveBeenCalled();
  });
});
