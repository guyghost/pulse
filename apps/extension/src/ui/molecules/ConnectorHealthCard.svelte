<script lang="ts">
  import type { ConnectorHealthSnapshot } from '$lib/core/types/health';
  import { computeHealthMetrics } from '$lib/core/health/health-metrics';
  import { formatRelativeTime } from '$lib/core/utils/format';
  import CircuitBadge from '../atoms/CircuitBadge.svelte';

  const {
    snapshot,
    connectorName,
    now = Date.now(),
  }: {
    snapshot: ConnectorHealthSnapshot;
    connectorName: string;
    /** Current timestamp injected (default: Date.now() — acceptable in a UI leaf) */
    now?: number;
  } = $props();

  const metrics = $derived(computeHealthMetrics(snapshot, now));

  const isHealthy = $derived(snapshot.circuitState === 'closed');
  const isOpen = $derived(snapshot.circuitState === 'open');

  type ConnectorDiagnosis = {
    statusLabel: string;
    hint: string;
    tone: 'success' | 'attention' | 'incident';
  };

  function formatLatency(ms: number | null): string {
    if (ms === null) {
      return '—';
    }
    if (ms < 1000) {
      return `${Math.round(ms)}ms`;
    }
    return `${(ms / 1000).toFixed(1)}s`;
  }

  const lastSuccessText = $derived(formatRelativeTime(snapshot.lastSuccessAt, now) ?? 'jamais');
  const p95Text = $derived(formatLatency(metrics.p95LatencyMs));
  const failureSummary = $derived(
    `${snapshot.totalFailures} échec${snapshot.totalFailures > 1 ? 's' : ''} sur ${metrics.totalCalls} appels`
  );
  const failureRatePct = $derived(Math.round(metrics.failureRate * 100));

  const diagnosis = $derived.by<ConnectorDiagnosis>(() => {
    if (isOpen) {
      return {
        statusLabel: 'Collecte suspendue',
        hint: 'Source isolée pour éviter des scans répétés en échec.',
        tone: 'incident',
      };
    }

    if (snapshot.circuitState === 'half-open') {
      return {
        statusLabel: 'Sonde en cours',
        hint: 'Pulse teste si la source peut réintégrer le scan.',
        tone: 'attention',
      };
    }

    if (snapshot.consecutiveFailures > 0) {
      return {
        statusLabel: 'Instable',
        hint: `${snapshot.consecutiveFailures} échec${snapshot.consecutiveFailures > 1 ? 's' : ''} consécutif${snapshot.consecutiveFailures > 1 ? 's' : ''}; surveillez le prochain scan.`,
        tone: 'attention',
      };
    }

    if (metrics.totalCalls === 0) {
      return {
        statusLabel: 'Pas encore sondée',
        hint: 'Aucun historique disponible pour qualifier la fiabilité.',
        tone: 'attention',
      };
    }

    if (failureRatePct >= 30) {
      return {
        statusLabel: 'Fiabilité dégradée',
        hint: failureSummary,
        tone: 'attention',
      };
    }

    return {
      statusLabel: 'Collecte fiable',
      hint: `Dernier succès ${lastSuccessText}; latence p95 ${p95Text}.`,
      tone: 'success',
    };
  });
</script>

<div
  class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-caption
    {isOpen
    ? 'border-status-red/20 bg-status-red/8'
    : isHealthy
      ? 'border-border-light bg-page-canvas'
      : 'border-blueprint-blue/20 bg-blueprint-blue/[0.06]'}"
>
  <div class="flex min-w-0 items-center gap-2">
    <CircuitBadge state={snapshot.circuitState} size="md" />
    <div class="min-w-0">
      <span class="block truncate font-medium text-text-primary">{connectorName}</span>
      <span class="mt-0.5 block truncate text-micro text-text-subtle">{diagnosis.hint}</span>
    </div>
  </div>

  <div
    class="flex shrink-0 flex-col items-end gap-0.5 text-micro"
    title={`Dernier succès : ${lastSuccessText}. Latence p95 : ${p95Text}. ${failureSummary}.`}
  >
    <span
      class={diagnosis.tone === 'incident'
        ? 'font-medium text-status-red-text'
        : diagnosis.tone === 'attention'
          ? 'font-medium text-status-orange-text'
          : 'font-medium text-blueprint-blue'}
    >
      {diagnosis.statusLabel}
    </span>
    <span class="font-mono tabular-nums text-text-muted">{lastSuccessText}</span>
  </div>
</div>
