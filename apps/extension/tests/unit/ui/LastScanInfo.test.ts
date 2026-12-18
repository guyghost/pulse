import { describe, it, expect } from 'vitest';
import { mount, unmount } from 'svelte';
import LastScanInfo from '../../../src/ui/molecules/LastScanInfo.svelte';

describe('LastScanInfo', () => {
  it('does not expose the ticking scan age as a live region', async () => {
    const target = document.createElement('div');
    const component = mount(LastScanInfo, {
      target,
      props: { lastScanAt: Date.now() - 5 * 60_000, isScanning: false },
    });
    expect(target.textContent).toContain('Dernier scan');
    expect(target.querySelector('[role="status"], [aria-live], output')).toBeNull();
    await unmount(component);
  });
});
