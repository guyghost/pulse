import { mount, unmount } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import ConnectorAlertBar from '../../../src/ui/molecules/ConnectorAlertBar.svelte';

describe('ConnectorAlertBar', () => {
  it.each([
    ['network timeout', 'Source indisponible', true],
    ['parser failure', 'Source modifiée', true],
    ['expired session', 'Connexion à vérifier', true],
    ['fetch', 'Source indisponible', false],
  ] as const)('uses safe source copy and recovery for %s', async (message, label, isEnabled) => {
    const target = document.createElement('div');
    const onRecheck = vi.fn();
    const onEnableAndScan = vi.fn();
    const onShowSources = vi.fn();
    const component = mount(ConnectorAlertBar, {
      target,
      props: {
        brokenConnectors: [
          { connectorId: 'hiway', connectorName: 'Hiway', isEnabled, error: { message } },
        ],
        onRecheck,
        onEnableAndScan,
        onShowSources,
      },
    });
    const status = target.querySelector('[role=status]')!;
    expect(status.textContent).toContain(`Hiway · ${label}`);
    expect(status.textContent).not.toContain(message);
    const [retry, details] = status.querySelectorAll('button');
    expect(retry.textContent?.trim()).toBe(isEnabled ? 'Réessayer Hiway' : 'Activer et scanner');
    expect(details.textContent?.trim()).toBe("Voir l'état des sources");
    retry.click();
    details.click();
    expect(isEnabled ? onRecheck : onEnableAndScan).toHaveBeenCalledWith('hiway');
    expect(isEnabled ? onEnableAndScan : onRecheck).not.toHaveBeenCalled();
    expect(onShowSources).toHaveBeenCalledOnce();
    await unmount(component);
  });
});
