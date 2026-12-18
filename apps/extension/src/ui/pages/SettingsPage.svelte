<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { Button, Icon, Toggle } from '@pulse/ui';
  import type { IconName } from '@pulse/ui';
  import ScanSettings from '../organisms/ScanSettings.svelte';
  import DangerZone from '../organisms/DangerZone.svelte';
  import type { Mission } from '$lib/core/types/mission';
  import { SettingsPageController } from '$lib/state/settings-page.svelte';
  import type { ExportFormat } from '$lib/core/export/mission-export';
  import { showToast, showToastAction } from '$lib/shell/notifications/toast-service';
  import OperationalStoryCard, {
    type OperationalEvidence,
  } from '../molecules/OperationalStoryCard.svelte';
  import OfflineNotice from '../molecules/OfflineNotice.svelte';
  import PageHeader from '../molecules/PageHeader.svelte';
  import PageShell from '../templates/PageShell.svelte';
  import AlertBuilderCard from '../molecules/AlertBuilderCard.svelte';
  import ThemeSelector from '../molecules/ThemeSelector.svelte';
  import { DEFAULT_CONNECTED_ALERT_PREFERENCES } from '$lib/core/types/alert-preferences';
  import type { ConnectedAlertPreferences } from '$lib/core/types/alert-preferences';
  import {
    getAlertHistory,
    getAlertPreferences,
    saveAlertPreferences,
  } from '$lib/shell/facades/alert-preferences.facade';
  import type { AlertHistoryEntry } from '$lib/core/types/alert-history';
  import {
    getFavorites,
    getMissions,
    getNotifiedIds,
    getSeenIds,
  } from '$lib/shell/facades/feed-data.facade';
  import { getConnectionStore } from '$lib/state/connection-singleton.svelte';
  import PlatformAccountsPanel from '../organisms/PlatformAccountsPanel.svelte';
  import { features } from '$lib/state/features.svelte';

  const {
    onBack,
    onNavigateToOnboarding,
    active = true,
  }: { onBack?: () => void; onNavigateToOnboarding?: () => void; active?: boolean } = $props();

  const settings = new SettingsPageController({
    onNavigateToOnboarding: () => {
      onNavigateToOnboarding?.();
    },
  });
  const connection = getConnectionStore();
  const isOffline = $derived(connection.status === 'offline');

  type SettingsSectionId = 'sources' | 'alerts' | 'account' | 'data';
  type SettingsDataStatus = 'inactive' | 'refreshing' | 'ready' | 'refresh-error';

  type SettingsSectionLink = {
    id: SettingsSectionId;
    label: string;
    title: string;
    description: string;
    icon: IconName;
  };

  type AiTransparencyItem = {
    label: string;
    value: string;
    icon: IconName;
  };

  const settingsSections: SettingsSectionLink[] = $derived.by(() => [
    {
      id: 'sources',
      label: 'Sources',
      title: 'Sources et fréquence',
      description: 'Plateformes locales et fréquence de scan.',
      icon: 'radar',
    },
    {
      id: 'alerts',
      label: 'Alertes',
      title: 'Alertes prioritaires',
      description: 'Seuil, stack et volume de notifications prévu.',
      icon: 'bell',
    },
    {
      id: 'account',
      label: features.isFeatureEnabled('connected') ? 'Compte & IA' : 'IA',
      title: 'Intelligence artificielle',
      description: features.isFeatureEnabled('connected')
        ? 'Dashboard connecté et analyse locale.'
        : 'Analyse dans le navigateur et service cloud facultatif.',
      icon: 'cpu',
    },
    {
      id: 'data',
      label: 'Données',
      title: 'Exports et sécurité',
      description: 'Sauvegardes, apparence et suppression locale.',
      icon: 'database',
    },
  ]);

  const aiTransparencyItems: AiTransparencyItem[] = [
    {
      label: 'Mission',
      value: 'Titre, technologies, TJM, localisation, mode de travail et durée',
      icon: 'file-text',
    },
    {
      label: 'Profil',
      value: 'Poste, technologies, TJM, localisation, mode de travail et séniorité',
      icon: 'user',
    },
    {
      label: 'Scores IA',
      value: 'Scores conservés 7 jours, vidés quand le profil change',
      icon: 'database',
    },
    {
      label: 'Exclus',
      value: 'Sessions, cookies et identifiants exclus du contexte analysé',
      icon: 'shield-check',
    },
  ];

  settings.load();
  onDestroy(() => settings.destroy());
  let alertPreferences = $state<ConnectedAlertPreferences>(DEFAULT_CONNECTED_ALERT_PREFERENCES);
  let isSavingAlertPreferences = $state(false);
  let alertPreferencesReady = $state(false);
  let favoriteExportCount = $state(0);
  let alertPreviewMissions = $state<Mission[]>([]);
  let alertPreviewNotifiedIds = $state<string[]>([]);
  let alertPreviewSeenIds = $state<string[]>([]);
  let alertHistory = $state<AlertHistoryEntry[]>([]);
  let aiSettingsSection: HTMLElement | null = $state(null);
  let dataStatus = $state<SettingsDataStatus>('inactive');
  let previousActive = false;
  let refreshPromise: Promise<void> | null = null;

  async function refreshPageData(): Promise<void> {
    if (refreshPromise) {
      return refreshPromise;
    }

    refreshPromise = (async () => {
      dataStatus = 'refreshing';
      try {
        const [
          storedAlertPreferences,
          favorites,
          missions,
          seenIds,
          notifiedIds,
          storedAlertHistory,
        ] = await Promise.all([
          getAlertPreferences(),
          getFavorites(),
          getMissions(),
          getSeenIds(),
          getNotifiedIds(),
          getAlertHistory(),
        ]);
        alertPreferences = storedAlertPreferences;
        alertPreferencesReady = true;
        favoriteExportCount = Object.keys(favorites).length;
        alertPreviewMissions = missions;
        alertPreviewSeenIds = seenIds;
        alertPreviewNotifiedIds = notifiedIds;
        alertHistory = storedAlertHistory;
        dataStatus = 'ready';
      } catch (error) {
        dataStatus = 'refresh-error';
        throw error;
      }
    })().finally(() => {
      refreshPromise = null;
    });

    return refreshPromise;
  }

  $effect(() => {
    const becameActive = active && !previousActive;
    const becameInactive = !active && previousActive;
    previousActive = active;
    if (becameInactive) {
      dataStatus = 'inactive';
    }
    if (becameActive) {
      void refreshPageData().catch(() => {
        // Keep the last known values. The page remains usable and retries on
        // the next activation.
      });
    }
  });

  async function handleExportFavorites(format: ExportFormat) {
    const result = await settings.exportFavorites(format);
    if (!result.ok) {
      await showToast(result.error, 'error');
      return;
    }
    await showToast('Export des favoris lancé', 'success');
  }

  async function handleCreateBackup() {
    const result = await settings.createBackupFile();
    if (!result.ok) {
      await showToast(result.error, 'error');
      return;
    }
    await showToast('Sauvegarde créée', 'success');
  }

  async function handleScanIntervalChange(event: Event) {
    const value = Number.parseInt((event.target as HTMLInputElement).value, 10);
    await settings.updateScanInterval(value);
  }

  async function handleSaveAlertPreferences(nextPreferences: ConnectedAlertPreferences) {
    if (!alertPreferencesReady || isSavingAlertPreferences) {
      await showToast(
        'Les alertes enregistrées sont indisponibles. Réessayez avant de les modifier.',
        'error'
      );
      return;
    }
    isSavingAlertPreferences = true;
    try {
      const previousPreferences = await getAlertPreferences();
      alertPreferences = await saveAlertPreferences({
        ...nextPreferences,
        revision: previousPreferences.revision,
      });
      showToastAction('Alerte prioritaire mise à jour', 'success', {
        label: 'Annuler',
        onClick: () => {
          void (async () => {
            try {
              alertPreferences = await saveAlertPreferences(previousPreferences);
              await showToast('Alerte prioritaire restaurée', 'success');
            } catch {
              await showToast("Impossible de restaurer l'alerte", 'error');
            }
          })();
        },
      });
    } catch {
      await showToast("Impossible d'enregistrer l'alerte", 'error');
    } finally {
      isSavingAlertPreferences = false;
    }
  }

  let openSettingsSection = $state<SettingsSectionId | null>('sources');

  $effect(() => {
    if (active && openSettingsSection === 'sources') {
      void settings.refreshSources();
    }
  });

  $effect(() => {
    if (!active || openSettingsSection !== 'sources') {
      return;
    }
    const recheck = () => {
      for (const source of settings.connectorSources) {
        if (source.enabled && source.state === 'reconnect') {
          void settings.verifySource(source.id);
        }
      }
    };
    window.addEventListener('focus', recheck);
    return () => window.removeEventListener('focus', recheck);
  });

  function toggleSettingsSection(sectionId: SettingsSectionId) {
    openSettingsSection = openSettingsSection === sectionId ? null : sectionId;
  }

  async function focusAiSettings() {
    openSettingsSection = 'account';
    await tick();
    aiSettingsSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    aiSettingsSection?.focus({ preventScroll: true });
  }

  async function handleExportDiagnostic() {
    const result = await settings.exportDiagnostic();
    if (!result.ok) {
      await showToast(result.error, 'error');
      return;
    }
    await showToast('Diagnostic exporté', 'success');
  }

  const profileReadyForBackup = $derived(
    settings.firstName.trim().length > 0 ||
      settings.jobTitle.trim().length > 0 ||
      settings.profileKeywords.length > 0
  );

  const exportStory = $derived.by(() => {
    const evidence: OperationalEvidence[] = [
      {
        label: 'Favoris',
        value: favoriteExportCount,
        icon: 'star',
        severity: favoriteExportCount > 0 ? 'success' : 'attention',
      },
      {
        label: 'Formats',
        value: 3,
        icon: 'file-down',
        severity: 'neutral',
      },
      {
        label: 'État',
        value: settings.isExporting ? 'En cours' : 'Prêt',
        icon: settings.isExporting ? 'loader' : 'check',
        severity: settings.isExporting ? 'attention' : 'success',
      },
    ];

    if (favoriteExportCount === 0) {
      return {
        severity: 'attention' as const,
        statusLabel: 'Rien à exporter',
        title: 'Aucune mission favorite ne peut être transmise',
        description:
          'L’export devient utile après qualification du feed. Retournez marquer les missions à suivre, puis revenez ici.',
        evidence,
        primaryActionLabel: 'Retourner au feed',
        primaryActionIcon: 'arrow-left',
      };
    }

    return {
      severity: 'success' as const,
      statusLabel: 'Export prêt',
      title: `${favoriteExportCount} mission${favoriteExportCount > 1 ? 's' : ''} prête${favoriteExportCount > 1 ? 's' : ''} à partager`,
      description:
        'Le prochain geste utile est de produire un rapport Markdown lisible avant les formats techniques.',
      evidence,
      primaryActionLabel: 'Exporter le rapport',
      primaryActionIcon: 'file-text',
    };
  });

  const backupStory = $derived.by(() => {
    const evidence: OperationalEvidence[] = [
      {
        label: 'Profil',
        value: profileReadyForBackup ? 'Prêt' : 'Manquant',
        icon: 'user',
        severity: profileReadyForBackup ? 'success' : 'attention',
      },
      {
        label: 'Favoris',
        value: favoriteExportCount,
        icon: 'star',
        severity: favoriteExportCount > 0 ? 'success' : 'neutral',
      },
      {
        label: 'Import',
        value: 'Non proposé',
        icon: 'shield-check',
        severity: 'neutral',
      },
    ];

    if (!profileReadyForBackup) {
      return {
        severity: 'attention' as const,
        statusLabel: 'Préparation requise',
        title: 'La sauvegarde serait trop pauvre pour être utile',
        description: 'Complétez au moins le profil ou la stack avant de créer une archive locale.',
        evidence,
        primaryActionLabel: 'Compléter le profil',
        primaryActionIcon: 'user',
      };
    }

    return {
      severity: 'success' as const,
      statusLabel: 'Sauvegardable',
      title: 'Une archive locale peut être créée',
      description:
        'La sauvegarde capture profil, réglages, favoris et missions masquées. L’import reste désactivé tant que sa fiabilité n’est pas pleinement validée.',
      evidence,
      primaryActionLabel: 'Créer une sauvegarde',
      primaryActionIcon: 'download',
    };
  });

  const aiStory = $derived.by(() => {
    if (settings.aiAvailability === 'available') {
      return {
        severity: 'success' as const,
        statusLabel: 'Actif',
        title: 'L’analyse locale peut préciser le classement',
        description:
          'Pulse analysera les premières missions du scan, puis réutilisera ces analyses pour éviter les recalculs inutiles.',
        primaryActionLabel: null,
        primaryActionIcon: 'play',
      };
    }

    return {
      severity:
        settings.aiAvailability === 'after-download'
          ? ('attention' as const)
          : ('incident' as const),
      statusLabel:
        settings.aiAvailability === 'after-download' ? 'Téléchargement requis' : 'Indisponible',
      title: 'Pulse utilise le score de base pour l’instant',
      description:
        'Les missions restent classées. Activez l’analyse locale pour enrichir les explications.',
      primaryActionLabel: 'Ouvrir l’aide IA Chrome',
      primaryActionIcon: 'external-link',
    };
  });

  async function handleSettingsStoryAction() {
    if (!settings.isConnectedAccount) {
      await settings.openAccountCenter();
      return;
    }

    if (settings.connectedPendingUploads + settings.connectedPendingDownloads > 0) {
      await settings.openConnectedDashboard();
      return;
    }

    if (settings.aiAvailability !== 'available') {
      focusAiSettings();
      return;
    }

    await settings.openConnectedDashboard();
  }

  async function handleExportStoryAction() {
    if (favoriteExportCount === 0) {
      onBack?.();
      return;
    }
    await handleExportFavorites('markdown');
  }

  const settingsStory = $derived.by(() => {
    const pendingTotal = settings.connectedPendingUploads + settings.connectedPendingDownloads;
    const evidence: OperationalEvidence[] = [
      {
        label: 'Compte',
        value: settings.isConnectedAccount ? 'Connecté' : 'Local',
        icon: 'user',
        severity: settings.isConnectedAccount ? 'success' : 'attention',
      },
      {
        label: 'Sync',
        value: pendingTotal,
        icon: 'refresh-cw',
        severity: pendingTotal > 0 ? 'attention' : 'success',
      },
      {
        label: 'IA',
        value:
          settings.aiAvailability === 'available'
            ? 'OK'
            : settings.aiAvailability === 'after-download'
              ? 'À télécharger'
              : 'Inactive',
        icon: 'cpu',
        severity:
          settings.aiAvailability === 'available'
            ? 'success'
            : settings.aiAvailability === 'after-download'
              ? 'attention'
              : 'incident',
      },
    ];

    if (!settings.isConnectedAccount) {
      return {
        severity: 'attention' as const,
        statusLabel: 'Local uniquement',
        title: 'Pulse fonctionne, mais la synchronisation dashboard est inactive',
        description:
          'Les scans restent disponibles dans Chrome. Connectez le compte pour consolider l’historique des scans, les candidatures, le CV et les préférences.',
        evidence,
        primaryActionLabel: 'Connecter mon compte',
        primaryActionIcon: 'user',
      };
    }

    if (pendingTotal > 0) {
      return {
        severity: 'attention' as const,
        statusLabel: 'Synchronisation en attente',
        title: `${pendingTotal} opération${pendingTotal > 1 ? 's' : ''} de synchronisation en file`,
        description:
          'Le dashboard connecté peut afficher un état légèrement en retard tant que la file locale n’est pas vide.',
        evidence,
        primaryActionLabel: 'Ouvrir le dashboard',
        primaryActionIcon: 'external-link',
      };
    }

    if (settings.aiAvailability !== 'available') {
      return {
        severity:
          settings.aiAvailability === 'after-download'
            ? ('attention' as const)
            : ('incident' as const),
        statusLabel: 'Analyse locale inactive',
        title: 'Pulse utilise le score de base pour l’instant',
        description:
          'Les missions restent classées. Configurez l’analyse locale pour enrichir les explications.',
        evidence,
        primaryActionLabel: 'Voir les réglages IA',
        primaryActionIcon: 'cpu',
      };
    }

    return {
      severity: 'success' as const,
      statusLabel: 'Système sain',
      title: 'Configuration opérationnelle',
      description:
        'Compte, synchronisation et IA locale sont prêts. Les réglages ci-dessous servent surtout à ajuster le comportement.',
      evidence,
      primaryActionLabel: 'Ouvrir le dashboard',
      primaryActionIcon: 'external-link',
    };
  });
</script>

<PageShell ariaBusy={dataStatus === 'refreshing'}>
  <PageHeader eyebrow="Configuration" title="Réglages" icon="settings">
    {#if features.isFeatureEnabled('connected')}
      <OperationalStoryCard
        eyebrow="À vérifier"
        variant="compact"
        title={settingsStory.title}
        description={settingsStory.description}
        severity={settingsStory.severity}
        statusLabel={settingsStory.statusLabel}
        evidence={settingsStory.evidence}
        primaryActionLabel={settingsStory.primaryActionLabel}
        primaryActionIcon={settingsStory.primaryActionIcon as IconName}
        onPrimaryAction={handleSettingsStoryAction}
      />
    {/if}
    {#snippet footer()}
      {#if isOffline}
        <OfflineNotice
          description="Les réglages locaux restent accessibles. Certaines vérifications ou restaurations peuvent être indisponibles jusqu’au retour de la connexion."
          action="Prochaine action : ajuster les alertes et continuer à utiliser les fonctions locales."
        />
      {/if}
    {/snippet}
  </PageHeader>

  {#snippet sourcesPanel()}
    <ScanSettings
      autoScan={settings.autoScan}
      scanInterval={settings.scanInterval}
      notifications={settings.notifications}
      lastScanLabel={settings.lastScanLabel}
      scanHistoryLabel={settings.scanHistoryLabel}
      nextScanLabel={settings.nextScanLabel}
      scanHistoryTone={settings.scanHistoryTone}
      onToggleAutoScan={() => settings.toggleAutoScan()}
      onToggleNotifications={() => settings.toggleNotifications()}
      onScanIntervalChange={handleScanIntervalChange}
    />

    <div class="section-card space-y-3 rounded-xl p-5">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-meta font-semibold text-text-primary">
            Sources incluses dans cette version
          </p>
          <p class="mt-1 text-caption leading-4 text-text-muted">
            Seules les plateformes réellement livrées avec l’extension peuvent être activées.
          </p>
        </div>
        <span
          class="shrink-0 rounded-md border border-border-light bg-page-canvas px-2 py-1 text-micro font-medium text-text-subtle"
        >
          {settings.connectorSources.filter((source) => source.enabled).length}/{settings
            .connectorSources.length} actives
        </span>
      </div>

      <div
        class="divide-y divide-border-light rounded-lg border border-border-light bg-surface-white"
      >
        {#each settings.connectorSources as source (source.id)}
          <div class="px-3 py-3">
            <div class="flex min-h-14 items-center justify-between gap-3">
              <div class="flex min-w-0 items-center gap-2.5">
                <span
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blueprint-blue/6 text-blueprint-blue"
                >
                  <Icon name="database" size={13} />
                </span>
                <span class="min-w-0">
                  <span class="block truncate text-meta font-medium text-text-primary">
                    {source.name}
                  </span>
                  <span class="mt-0.5 block text-micro text-text-muted">
                    {settings.settingsLoaded
                      ? source.statusLabel
                      : 'État inconnu — réglages indisponibles'}
                  </span>
                </span>
              </div>

              <Toggle
                checked={source.enabled}
                disabled={settings.isSavingSettings || !settings.settingsLoaded}
                aria-label={`${source.enabled ? 'Désactiver' : 'Activer'} ${source.name}`}
                onclick={() => settings.toggleConnector(source.id)}
              />
            </div>
            {#if source.lastSuccessLabel}
              <p class="mt-1 text-micro text-text-subtle">{source.lastSuccessLabel}</p>
            {/if}
            {#if source.errorDetail && source.enabled}
              <p
                class="mt-2 text-caption text-status-orange-text"
                role={source.state === 'error' ? 'alert' : 'status'}
              >
                {source.errorDetail}
              </p>
            {/if}
            {#if source.enabled}
              <div class="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  class="soft-ring min-h-10 rounded-lg border border-border-light px-3 text-caption"
                  onclick={() => settings.openSource(source.id)}
                  aria-label={`${source.state === 'reconnect' ? 'Reconnecter' : 'Ouvrir'} ${source.name}`}
                >
                  {source.state === 'reconnect' ? 'Reconnecter' : 'Ouvrir la plateforme'}
                </button>
                <button
                  type="button"
                  class="soft-ring min-h-10 rounded-lg border border-border-light px-3 text-caption"
                  disabled={source.state === 'checking'}
                  onclick={() => settings.verifySource(source.id)}
                  aria-label={`Revérifier ${source.name}`}
                >
                  Revérifier
                </button>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>

    {#if settings.sourcesError}
      <p role="alert" class="text-meta text-status-orange-text">{settings.sourcesError}</p>
    {/if}
    {#if settings.settingsError}
      <p
        class="rounded-lg border border-status-red/20 bg-status-red/5 px-3 py-2 text-meta text-status-red-text"
        role="alert"
      >
        {settings.settingsError}. La dernière configuration confirmée reste active.
      </p>
    {:else if settings.isSavingSettings}
      <p class="px-1 text-caption text-text-muted" role="status">Enregistrement…</p>
    {/if}
  {/snippet}

  {#snippet alertsPanel()}
    {#if !alertPreferencesReady}
      <p role="alert" class="text-meta text-status-red-text">
        Les alertes enregistrées sont indisponibles. <button
          type="button"
          class="underline"
          onclick={() => void refreshPageData().catch(() => {})}
        >
          Réessayer
        </button>
      </p>
    {/if}
    <AlertBuilderCard
      preferences={alertPreferences}
      availableStacks={settings.profileKeywords}
      previewMissions={alertPreviewMissions}
      seenMissionIds={alertPreviewSeenIds}
      notifiedMissionIds={alertPreviewNotifiedIds}
      history={alertHistory}
      isSaving={isSavingAlertPreferences || !alertPreferencesReady}
      onSave={handleSaveAlertPreferences}
    />
  {/snippet}

  {#snippet accountPanel()}
    {#if features.isFeatureEnabled('connected')}
      <div class="section-card rounded-xl p-5 space-y-4">
        <div class="flex items-start gap-3">
          <div
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blueprint-blue/6"
          >
            <Icon name="database" size={14} class="text-blueprint-blue" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-body-lg font-medium text-text-primary">
                  Compte et synchronisation
                </h3>
                <p class="mt-1 text-meta leading-5 text-text-subtle">
                  Le scan reste local. Le compte MissionPulse sert à synchroniser les données vers
                  le dashboard connecté.
                </p>
              </div>
              <span
                class="rounded-md border px-2 py-1 text-micro font-medium {settings.isConnectedAccount
                  ? 'border-blueprint-blue/25 bg-blueprint-blue/8 text-blueprint-blue'
                  : 'border-border-light bg-page-canvas text-text-subtle'}"
              >
                {settings.accountStatusLabel}
              </span>
            </div>
          </div>
        </div>

        <div class="grid gap-2 sm:grid-cols-2">
          <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
            <p class="eyebrow">Compte</p>
            <p class="mt-1 text-meta font-medium text-text-primary">
              {settings.connectedAccountEmail ?? 'Non connecté'}
            </p>
          </div>
          <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
            <p class="eyebrow">Plan</p>
            <p class="mt-1 text-meta font-medium text-text-primary">
              {settings.premiumEnabled ? 'Premium — 10 € TTC/an' : 'Gratuit'}
            </p>
          </div>
          <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
            <p class="eyebrow">Appareil</p>
            <p class="mt-1 text-meta font-medium text-text-primary">
              {settings.connectedDeviceLabel}
            </p>
          </div>
          <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
            <p class="eyebrow">File</p>
            <p class="mt-1 text-meta font-medium text-text-primary">
              {settings.connectedPendingUploads} envoi · {settings.connectedPendingDownloads}
              réception
            </p>
          </div>
        </div>

        <p
          class="rounded-lg border border-border-light bg-surface-white px-3 py-2 text-meta leading-5 text-text-subtle"
        >
          {settings.syncStatusText}
        </p>

        {#if settings.isConnectedAccount}
          <PlatformAccountsPanel />
        {/if}

        <div class="flex flex-wrap gap-2">
          <button
            class="inline-flex items-center gap-2 rounded-lg bg-blueprint-blue-strong px-3 py-2 text-meta font-medium text-white transition-colors hover:bg-blueprint-blue-strong/90"
            onclick={() => settings.openAccountCenter()}
          >
            <Icon name="user" size={13} />
            {settings.isConnectedAccount
              ? 'Gérer mon compte'
              : settings.extensionAccountState === 'awaiting_user_approval'
                ? 'Vérifier la connexion'
                : 'Connecter mon compte'}
          </button>
          {#if settings.isConnectedAccount}
            <button
              class="inline-flex items-center gap-2 rounded-lg border border-border-light bg-surface-white px-3 py-2 text-xs font-medium text-text-primary transition-colors hover:bg-subtle-gray"
              onclick={() => settings.disconnectExtensionAccount()}
            >
              <Icon name="log-out" size={13} />
              Déconnecter cette extension
            </button>
          {/if}
          <button
            class="inline-flex items-center gap-2 rounded-lg border border-border-light bg-surface-white px-3 py-2 text-meta font-medium text-text-primary transition-colors hover:bg-subtle-gray"
            onclick={() => settings.openConnectedDashboard()}
          >
            <Icon name="external-link" size={13} />
            Ouvrir le dashboard connecté
          </button>
        </div>

        <p class="text-caption leading-5 text-text-muted">
          Les sessions Free-Work, LeHibou, Hiway, Collective et Cherry Pick restent dans Chrome;
          seuls les résultats normalisés, les candidatures, le CV et les préférences peuvent être
          synchronisés.
        </p>
      </div>
    {/if}

    <div class="section-card rounded-xl p-5 space-y-3" bind:this={aiSettingsSection} tabindex="-1">
      <div class="flex items-start gap-3">
        <div
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blueprint-blue/6"
        >
          <Icon name="cpu" size={14} class="text-blueprint-blue" />
        </div>
        <div>
          <h3 class="text-body-lg font-medium text-text-primary">Dans votre navigateur</h3>
          <p class="mt-1 text-meta text-text-subtle">
            L’analyse locale utilise Gemini Nano via la Prompt API de Chrome, sans clé API externe.
          </p>
        </div>
      </div>
      <OperationalStoryCard
        eyebrow="Analyse locale"
        variant="compact"
        title={aiStory.title}
        description={aiStory.description}
        severity={aiStory.severity}
        statusLabel={aiStory.statusLabel}
        primaryActionLabel={aiStory.primaryActionLabel}
        primaryActionIcon={aiStory.primaryActionIcon as IconName}
        onPrimaryAction={() => settings.openAiHelp()}
      />
      <div class="grid gap-2 min-[400px]:grid-cols-2">
        <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
          <p class="eyebrow">Statut</p>
          <p class="mt-1 text-meta font-medium text-text-primary">
            {settings.aiAvailability === 'available'
              ? 'Disponible'
              : settings.aiAvailability === 'after-download'
                ? 'Téléchargement requis'
                : 'Indisponible'}
          </p>
        </div>
        <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
          <p class="eyebrow">Missions / scan</p>
          <p class="mt-1 text-meta font-medium text-text-primary">
            {settings.maxSemanticPerScan}
          </p>
        </div>
      </div>
      <div class="rounded-lg border border-blueprint-blue/15 bg-blueprint-blue/5 px-3 py-3">
        <div class="flex items-start gap-2">
          <Icon name="shield-check" size={14} class="mt-0.5 shrink-0 text-blueprint-blue" />
          <div class="min-w-0">
            <p class="text-meta font-medium text-text-primary">Données utilisées par l'IA locale</p>
            <p class="mt-1 text-caption leading-5 text-text-subtle">
              Gemini Nano reçoit uniquement le contexte utile au score de mission. Le résultat reste
              local avec le score et une raison courte.
            </p>
          </div>
        </div>
        <div class="mt-3 grid gap-2 sm:grid-cols-2">
          {#each aiTransparencyItems as item, i (i)}
            <div class="rounded-md bg-surface-white px-2.5 py-2">
              <div class="flex items-center gap-1.5">
                <Icon name={item.icon} size={12} class="text-blueprint-blue" />
                <p class="eyebrow eyebrow--strong">
                  {item.label}
                </p>
              </div>
              <p class="mt-1 text-caption leading-4 text-text-secondary">{item.value}</p>
            </div>
          {/each}
        </div>
      </div>

      <!-- Classification cloud (Jev — DAO #202/#204) -->
      <div
        class="rounded-lg border border-border-light px-3 py-3 {settings.classificationEnabled
          ? ''
          : 'opacity-60'}"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-start gap-3">
            <div
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blueprint-blue/6"
            >
              <Icon name="scan-line" size={14} class="text-blueprint-blue" />
            </div>
            <div>
              <p class="text-body-lg font-medium text-text-primary">Service cloud facultatif</p>
            </div>
          </div>
          <Toggle
            checked={settings.classificationEnabled}
            disabled={settings.isSavingSettings || !settings.settingsLoaded}
            aria-label="Activer la classification des missions"
            onclick={() => settings.toggleClassification()}
          />
        </div>

        <p class="mt-3 text-meta text-text-subtle">
          Catégorise les missions via Vercel AI Gateway avec une clé personnelle. Titre,
          technologies, mode de travail et description sont transmis (texte limité). Votre profil
          utilisateur et les champs structurés TJM/localisation ne sont pas ajoutés. Le titre et la
          description peuvent contenir un tarif, un lieu ou d’autres données de l’annonce. Les
          sessions et cookies ne sont pas ajoutés à l’envoi. La conservation des données est
          désactivée dans la requête.
        </p>

        <p class="mt-2 text-caption text-text-subtle">
          L’interrupteur enregistre votre autorisation. Sans clé configurée, le service reste
          inactif.
        </p>

        <div class="mt-2 flex items-center justify-between gap-2">
          <span class="text-micro font-medium text-text-subtle">État du service</span>
          <span
            class="text-micro font-medium {settings.classificationEnabled &&
            settings.aiGatewayKeyConfigured
              ? 'text-[var(--color-grade-a-ink)]'
              : 'text-text-subtle'}"
          >
            {#if !settings.settingsLoaded}
              État inconnu — réglages indisponibles
            {:else if !settings.aiGatewayKeyStatusKnown}
              État inconnu — clé non vérifiée
            {:else if !settings.classificationEnabled}
              Désactivée
            {:else if settings.maxClassificationPerScan === 0}
              Inactive — aucune mission autorisée
            {:else if settings.cloudClassificationActive}
              Activée — clé configurée
            {:else}
              Inactive — clé manquante
            {/if}
          </span>
        </div>

        {#if settings.classificationEnabled}
          <div class="mt-3 grid gap-2 min-[400px]:grid-cols-2">
            <label class="rounded-lg border border-border-light bg-page-canvas px-3 py-2">
              <span class="eyebrow">Classifiées / scan</span>
              <select
                class="soft-ring mt-1 h-8 w-full appearance-none rounded-lg border border-border-light bg-surface-white px-2 text-caption text-text-primary"
                aria-label="Missions classifiées par scan"
                value={settings.maxClassificationPerScan}
                onchange={(event) =>
                  settings.updateMaxClassificationPerScan(Number(event.currentTarget.value))}
              >
                {#each [0, 10, 25, 50, 100] as budget (budget)}
                  <option value={budget}>{budget}</option>
                {/each}
              </select>
            </label>
            <label class="rounded-lg border border-border-light bg-page-canvas px-3 py-2">
              <span class="eyebrow">Seuil de confiance</span>
              <select
                class="soft-ring mt-1 h-8 w-full appearance-none rounded-lg border border-border-light bg-surface-white px-2 text-caption text-text-primary"
                aria-label="Seuil de confiance minimal"
                value={settings.classificationConfidenceThreshold}
                onchange={(event) =>
                  settings.updateClassificationConfidenceThreshold(
                    Number(event.currentTarget.value)
                  )}
              >
                {#each [0.5, 0.6, 0.7, 0.8, 0.9] as threshold (threshold)}
                  <option value={threshold}>{Math.round(threshold * 100)} %</option>
                {/each}
              </select>
            </label>
          </div>
        {:else}
          <p
            class="mt-3 rounded-lg border border-border-light bg-surface-white px-3 py-2 text-meta text-text-subtle"
          >
            Activez la classification pour catégoriser les nouvelles missions.
          </p>
        {/if}

        <div class="mt-3 border-t border-border-light pt-3">
          <div class="flex items-center justify-between gap-2">
            <p class="text-caption font-medium text-text-primary">Clé Vercel AI Gateway</p>
            <span
              class="text-micro font-medium {settings.aiGatewayKeyConfigured
                ? 'text-[var(--color-grade-a-ink)]'
                : 'text-text-subtle'}"
            >
              {!settings.aiGatewayKeyStatusKnown
                ? 'État inconnu'
                : settings.aiGatewayKeyConfigured
                  ? 'Configurée'
                  : 'Absente'}
            </span>
          </div>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="password"
              class="soft-ring h-9 min-w-0 flex-1 rounded-lg border border-border-light bg-surface-white px-3 text-caption text-text-primary placeholder:text-text-subtle"
              placeholder={settings.aiGatewayKeyConfigured
                ? '•••••••• (saisir pour remplacer)'
                : 'Clé AI Gateway'}
              aria-label="Clé Vercel AI Gateway"
              autocomplete="off"
              bind:value={settings.aiGatewayKeyDraft}
            />
            <Button
              variant="primary"
              size="sm"
              disabled={settings.aiGatewayKeySaving ||
                settings.aiGatewayKeyDraft.trim().length === 0}
              onclick={() => settings.saveAiGatewayKey()}
            >
              Enregistrer
            </Button>
            {#if settings.aiGatewayKeyConfigured}
              <Button
                variant="ghost"
                size="sm"
                disabled={settings.aiGatewayKeySaving}
                onclick={() => settings.removeAiGatewayKey()}
              >
                Supprimer
              </Button>
            {/if}
          </div>
          {#if settings.aiGatewayKeyError}
            <p class="mt-1.5 text-micro font-medium text-status-red" role="alert">
              {settings.aiGatewayKeyError}
              <button
                type="button"
                class="mt-1 block min-h-10 underline"
                disabled={settings.aiGatewayKeySaving}
                onclick={() => settings.loadAiGatewayKeyStatus()}
              >
                Vérifier la clé enregistrée
              </button>
            </p>
          {/if}
          <p class="mt-2 text-micro leading-4 text-text-subtle">
            La clé reste dans le stockage local de l'extension et n'est jamais exportée. Sans clé,
            la classification reste inactive et le score local suffit.
          </p>
        </div>
      </div>
    </div>

    <!-- Form Assistant (Machine D — src/models/form-assistant.model.md) -->
    <div class="section-card rounded-xl p-5 space-y-3">
      <div class="flex items-start gap-3">
        <div
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blueprint-blue/6"
        >
          <Icon name="file-text" size={14} class="text-blueprint-blue" />
        </div>
        <div class="min-w-0 flex-1">
          <h3 class="text-body-lg font-medium text-text-primary">Assistant de candidature</h3>
          <p class="mt-1 text-meta text-text-subtle">
            Au focus sur un champ d'un formulaire de candidature, propose une valeur issue de votre
            profil. Vous restez seul à valider l'insertion (rien n'est jamais rempli
            automatiquement).
          </p>
        </div>
        <Toggle
          checked={settings.formAssistEnabled}
          disabled={settings.formAssistStatus === 'loading'}
          aria-label="Activer l'assistant de candidature"
          onclick={() => settings.toggleFormAssist()}
        />
      </div>
      <div class="rounded-lg border border-blueprint-blue/15 bg-blueprint-blue/5 px-3 py-3">
        <div class="flex items-start gap-2">
          <Icon name="shield-check" size={14} class="mt-0.5 shrink-0 text-blueprint-blue" />
          <div class="min-w-0">
            <p class="text-meta font-medium text-text-primary">Périmètre et confidentialité</p>
            <p class="mt-1 text-caption leading-5 text-text-subtle">
              Actif uniquement sur les plateformes connecteurs compatibles (Free-Work pour la phase
              pilote). La génération utilise Gemini Nano en local ; aucune donnée de page n'est
              envoyée à un serveur.
            </p>
          </div>
        </div>
      </div>
    </div>
  {/snippet}

  {#snippet dataPanel()}
    <div class="section-card rounded-xl p-5 space-y-4">
      <div>
        <h3 class="text-body-lg font-medium text-text-primary">Apparence</h3>
        <p class="mt-1 text-meta text-text-subtle">Choisir le thème de l'interface.</p>
      </div>
      <ThemeSelector
        theme={settings.theme}
        busy={settings.isSavingSettings}
        onSelect={(theme) => void settings.updateTheme(theme)}
      />
    </div>

    <div class="section-card rounded-xl p-5 space-y-4">
      <div>
        <h3 class="text-body-lg font-medium text-text-primary">Export</h3>
        <p class="mt-1 text-meta text-text-subtle">
          Préparer une shortlist partageable ou sortir les données brutes.
        </p>
      </div>
      <OperationalStoryCard
        eyebrow="Décision"
        variant="compact"
        title={exportStory.title}
        description={exportStory.description}
        severity={exportStory.severity}
        statusLabel={exportStory.statusLabel}
        evidence={exportStory.evidence}
        primaryActionLabel={exportStory.primaryActionLabel}
        primaryActionIcon={exportStory.primaryActionIcon as IconName}
        onPrimaryAction={handleExportStoryAction}
      />
      <div class="rounded-lg border border-blueprint-blue/15 bg-blueprint-blue/5 px-3 py-3">
        <div class="flex items-start gap-2">
          <Icon name="file-text" size={14} class="mt-0.5 shrink-0 text-blueprint-blue" />
          <div class="min-w-0">
            <p class="text-meta font-medium text-text-primary">Rapport shortlist</p>
            <p class="mt-1 text-caption leading-5 text-text-subtle">
              Le Markdown inclut synthèse, critères visibles, signaux de score, liens sources et
              rappel de confidentialité locale.
            </p>
          </div>
        </div>
        <div class="mt-3 grid grid-cols-3 gap-2 text-center">
          <div class="rounded-md bg-surface-white px-2 py-2">
            <p class="font-mono text-body-lg font-semibold tabular-nums text-text-primary">
              {favoriteExportCount}
            </p>
            <p class="mt-0.5 eyebrow">Favoris</p>
          </div>
          <div class="rounded-md bg-surface-white px-2 py-2">
            <p class="text-body-lg font-semibold text-text-primary">MD</p>
            <p class="mt-0.5 eyebrow">Rapport</p>
          </div>
          <div class="rounded-md bg-surface-white px-2 py-2">
            <p class="text-body-lg font-semibold text-text-primary">Local</p>
            <p class="mt-0.5 eyebrow">Sessions</p>
          </div>
        </div>
      </div>
      <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-3">
        <p class="eyebrow eyebrow--strong">Formats secondaires</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <button
            class="inline-flex items-center gap-2 rounded-lg border border-border-light bg-surface-white px-3 py-2 text-meta font-medium text-text-primary transition-colors hover:bg-subtle-gray disabled:opacity-50"
            onclick={() => handleExportFavorites('json')}
            disabled={settings.isExporting}
          >
            <Icon name="file-json" size={14} class="text-blueprint-blue" />
            JSON
          </button>
          <button
            class="inline-flex items-center gap-2 rounded-lg border border-border-light bg-surface-white px-3 py-2 text-meta font-medium text-text-primary transition-colors hover:bg-subtle-gray disabled:opacity-50"
            onclick={() => handleExportFavorites('csv')}
            disabled={settings.isExporting}
          >
            <Icon name="file-spreadsheet" size={14} class="text-blueprint-blue" />
            CSV
          </button>
          <button
            class="inline-flex items-center gap-2 rounded-lg border border-border-light bg-surface-white px-3 py-2 text-meta font-medium text-text-primary transition-colors hover:bg-subtle-gray disabled:opacity-50"
            onclick={() => handleExportFavorites('markdown')}
            disabled={settings.isExporting}
          >
            <Icon name="file-text" size={14} class="text-blueprint-blue" />
            Markdown
          </button>
        </div>
      </div>
      {#if settings.exportSuccess && settings.lastExportSummary}
        <div
          class="rounded-lg border border-blueprint-blue/20 bg-blueprint-blue/6 px-3 py-2"
          role="status"
          aria-live="polite"
        >
          <div class="flex items-start gap-2">
            <Icon name="check-circle" size={14} class="mt-0.5 shrink-0 text-blueprint-blue" />
            <div class="min-w-0">
              <p class="text-meta font-medium text-text-primary">Export prêt à partager</p>
              <p class="mt-0.5 text-caption leading-4 text-text-subtle">
                {settings.lastExportSummary}
              </p>
            </div>
          </div>
        </div>
      {/if}
    </div>

    <div class="section-card rounded-xl p-5 space-y-4">
      <div>
        <h3 class="text-body-lg font-medium text-text-primary">Sauvegarde</h3>
        <p class="mt-1 text-meta text-text-subtle">
          Exporter une archive de vos données (profil, paramètres, favoris).
        </p>
      </div>
      <OperationalStoryCard
        eyebrow="Continuité"
        variant="compact"
        title={backupStory.title}
        description={backupStory.description}
        severity={backupStory.severity}
        statusLabel={backupStory.statusLabel}
        evidence={backupStory.evidence}
        primaryActionLabel={null}
        primaryActionIcon={backupStory.primaryActionIcon as IconName}
      />
      <div class="flex flex-wrap gap-2">
        <Button variant="secondary" onclick={handleCreateBackup}>
          <Icon name="download" size={14} class="mr-1" />
          Créer une sauvegarde
        </Button>
      </div>
    </div>

    <!-- Diagnostics IA (DAO #207) -->
    <div class="section-card rounded-xl p-5 space-y-4">
      <div>
        <h3 class="text-body-lg font-medium text-text-primary">Diagnostics IA</h3>
        <p class="mt-1 text-meta text-text-subtle">
          État des trois moteurs et activité de classification des 30 derniers jours. Compteurs
          locaux uniquement, aucun contenu de mission.
        </p>
      </div>

      <div class="grid gap-2 sm:grid-cols-3">
        <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
          <p class="eyebrow">Gemini Nano</p>
          <p class="mt-1 text-meta font-medium text-text-primary">
            {settings.aiAvailability === 'available'
              ? 'Disponible'
              : settings.aiAvailability === 'after-download'
                ? 'Téléchargement requis'
                : 'Indisponible'}
          </p>
        </div>
        <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
          <p class="eyebrow">Service cloud</p>
          <p class="mt-1 text-meta font-medium text-text-primary">
            {#if !settings.settingsLoaded || !settings.aiGatewayKeyStatusKnown}
              État inconnu
            {:else if !settings.classificationEnabled}
              Désactivée
            {:else if settings.cloudClassificationActive}
              Activée
            {:else}
              Inactif — clé ou quota manquant
            {/if}
          </p>
        </div>
        <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-2.5">
          <p class="eyebrow">Assistant de candidature</p>
          <p class="mt-1 text-meta font-medium text-text-primary">
            {settings.formAssistEnabled ? 'Activé' : 'Désactivé'}
          </p>
        </div>
      </div>

      <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-3">
        <div class="flex items-center justify-between gap-2">
          <p class="text-meta font-medium text-text-primary">Classification — 30 derniers jours</p>
          <span class="text-micro text-text-subtle">
            {settings.aiDiagnosticsSummary.scans} scans
          </span>
        </div>
        {#if settings.aiDiagnosticsSummary.scans === 0}
          <p class="mt-2 text-caption text-text-subtle">
            Aucune classification enregistrée pour le moment.
          </p>
        {:else}
          <div class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div class="rounded-md bg-surface-white px-2.5 py-2">
              <p class="eyebrow">Classifiées</p>
              <p class="mt-1 text-caption font-semibold text-text-primary">
                {settings.aiDiagnosticsSummary.classified}
              </p>
            </div>
            <div class="rounded-md bg-surface-white px-2.5 py-2">
              <p class="eyebrow">Rejetées (confiance)</p>
              <p class="mt-1 text-caption font-semibold text-text-primary">
                {settings.aiDiagnosticsSummary.rejectedLowConfidence}
              </p>
            </div>
            <div class="rounded-md bg-surface-white px-2.5 py-2">
              <p class="eyebrow">Échecs du service cloud</p>
              <p class="mt-1 text-caption font-semibold text-text-primary">
                {settings.aiDiagnosticsSummary.failures}
              </p>
            </div>
            <div class="rounded-md bg-surface-white px-2.5 py-2">
              <p class="eyebrow">Confiance moyenne</p>
              <p class="mt-1 text-caption font-semibold text-text-primary">
                {settings.aiDiagnosticsSummary.averageConfidence === null
                  ? '—'
                  : `${Math.round(settings.aiDiagnosticsSummary.averageConfidence * 100)} %`}
              </p>
            </div>
          </div>
        {/if}
      </div>
    </div>

    <div class="section-card rounded-xl p-5 space-y-4">
      <div>
        <h3 class="text-body-lg font-medium text-text-primary">Diagnostic</h3>
        <p class="mt-1 text-meta text-text-subtle">
          Exportez un rapport local pour signaler un problème de connecteur ou de scan. Aucune
          session ni cookie n'est inclus.
        </p>
      </div>
      <div class="rounded-lg border border-border-light bg-page-canvas px-3 py-3">
        <div class="flex items-start gap-2">
          <Icon name="activity" size={14} class="mt-0.5 shrink-0 text-blueprint-blue" />
          <div class="min-w-0">
            <p class="text-meta font-medium text-text-primary">Rapport technique</p>
            <p class="mt-1 text-caption leading-5 text-text-subtle">
              Erreurs récentes, état des connecteurs et version Chrome. À joindre aux issues GitHub
              si un scan échoue de façon répétée.
            </p>
          </div>
        </div>
        <div class="mt-3">
          <button
            class="inline-flex items-center gap-2 rounded-lg border border-border-light bg-surface-white px-3 py-2 text-meta font-medium text-text-primary transition-colors hover:bg-subtle-gray"
            onclick={handleExportDiagnostic}
          >
            <Icon name="file-json" size={14} class="text-blueprint-blue" />
            Exporter le diagnostic
          </button>
        </div>
      </div>
    </div>

    <div class="section-card rounded-xl p-5 space-y-4">
      <div>
        <h3 class="text-body-lg font-medium text-text-primary">Onboarding</h3>
        <p class="mt-1 text-meta text-text-subtle">
          Rejouer l'accompagnement initial ou relancer le tour du feed.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button variant="secondary" onclick={() => settings.restartOnboarding()}>
          <Icon name="star" size={14} class="mr-1" />
          Rejouer l'onboarding
        </Button>
        <Button variant="ghost" onclick={() => settings.replayFeedTour()}>
          <Icon name="play" size={14} class="mr-1" />
          Revoir le tour du feed
        </Button>
      </div>
    </div>

    {#if settings.localDataResetAvailability.status === 'available'}
      <DangerZone
        showResetConfirm={settings.showResetConfirm}
        resetAvailability={settings.localDataResetAvailability}
        resetError={settings.resetError}
        onShowConfirm={() => {
          settings.showResetConfirm = true;
        }}
        onCancelConfirm={() => {
          settings.showResetConfirm = false;
        }}
        onConfirmReset={() => settings.resetAll()}
        onCreateBackup={handleCreateBackup}
      />
    {/if}
  {/snippet}

  <section class="section-card overflow-hidden rounded-xl" aria-label="Sections de réglages">
    {#each settingsSections as section, sectionIndex (section.id)}
      <div
        id="settings-{section.id}"
        class="scroll-mt-4 {sectionIndex > 0 ? 'border-t border-border-light' : ''}"
      >
        <h2>
          <button
            type="button"
            id="settings-trigger-{section.id}"
            class="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-subtle-gray/40"
            onclick={() => toggleSettingsSection(section.id)}
            aria-expanded={openSettingsSection === section.id}
            aria-controls="settings-panel-{section.id}"
          >
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blueprint-blue/6 text-blueprint-blue"
            >
              <Icon name={section.icon} size={14} />
            </span>
            <span class="min-w-0 flex-1">
              <span class="eyebrow block">{section.label}</span>
              <span class="mt-0.5 block text-body-lg font-semibold leading-5 text-text-primary">
                {section.title}
              </span>
            </span>
            <Icon
              name="chevron-down"
              size={14}
              class="shrink-0 text-text-muted transition-transform duration-200 {openSettingsSection ===
              section.id
                ? 'rotate-180'
                : ''}"
            />
          </button>
        </h2>
        {#if openSettingsSection === section.id}
          <div
            id="settings-panel-{section.id}"
            role="region"
            aria-labelledby="settings-trigger-{section.id}"
            class="space-y-4 border-t border-border-light bg-page-canvas/50 px-4 py-4"
          >
            {#if section.id === 'sources'}
              {@render sourcesPanel()}
            {:else if section.id === 'alerts'}
              {@render alertsPanel()}
            {:else if section.id === 'account'}
              {@render accountPanel()}
            {:else}
              {@render dataPanel()}
            {/if}
          </div>
        {/if}
      </div>
    {/each}
  </section>
</PageShell>
