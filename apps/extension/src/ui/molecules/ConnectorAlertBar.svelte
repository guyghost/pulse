<script lang="ts">
  import { Icon } from '@pulse/ui';
  import { getConnectorErrorCopy } from '../copy/connector-error-copy';

  interface BrokenConnectorAlert {
    connectorId: string;
    connectorName: string;
    isEnabled: boolean;
    error?: unknown;
  }

  const {
    brokenConnectors,
    onRecheck,
    onEnableAndScan,
    onShowSources,
  }: {
    brokenConnectors: readonly BrokenConnectorAlert[];
    onRecheck: (connectorId: string) => void;
    onEnableAndScan: (connectorId: string) => void;
    onShowSources: () => void;
  } = $props();
</script>

{#each brokenConnectors as connector (connector.connectorId)}
  {@const copy = getConnectorErrorCopy(connector)}
  <div
    role="status"
    class="mx-4 mt-2.5 flex items-start gap-2.5 rounded-[10px] border border-panel-warn-border bg-panel-warn-bg px-3 py-2.5 text-panel-min text-panel-ink-secondary"
  >
    <Icon name="triangle-alert" size={18} class="mt-px shrink-0 text-panel-warn" />
    <div class="min-w-0">
      <p class="text-body font-[650] text-text-primary">{connector.connectorName} · {copy.label}</p>
      <p class="mt-0.5 leading-[17px]">
        {#if !connector.isEnabled}
          Cette source est désactivée. Active-la pour retrouver ses missions dans ton feed.
        {:else if copy.reconnectRecommended}
          Vérifie ta connexion sur {connector.connectorName}, puis réessaie. Tes missions déjà
          chargées restent disponibles.
        {:else}
          Le dernier scan de {connector.connectorName} a échoué. Tu peux toujours consulter les missions
          déjà chargées.
        {/if}
      </p>
      <div class="mt-1 flex flex-wrap gap-x-3 font-semibold">
        <button
          type="button"
          class="min-h-6 text-[var(--color-panel-blue-text)] hover:underline"
          onclick={() =>
            connector.isEnabled
              ? onRecheck(connector.connectorId)
              : onEnableAndScan(connector.connectorId)}
        >
          {connector.isEnabled ? `Réessayer ${connector.connectorName}` : 'Activer et scanner'}
        </button>
        <button type="button" class="min-h-6 hover:underline" onclick={onShowSources}>
          Voir l'état des sources
        </button>
      </div>
    </div>
  </div>
{/each}
