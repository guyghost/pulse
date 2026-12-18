import { it, expect, vi } from 'vitest';
import { mount, unmount } from 'svelte';
import ProfileRefinementBanner from '../../../src/ui/molecules/ProfileRefinementBanner.svelte';

it('summarizes missing fields without a percentage and opens profile setup', async () => {
  const target = document.createElement('div');
  const onSetupProfile = vi.fn();
  const onDismiss = vi.fn();
  const component = mount(ProfileRefinementBanner, {
    target,
    props: {
      completion: 50,
      missingItems: ['TJM', 'Ville', 'Compétences'],
      onSetupProfile,
      onDismiss,
    },
  });
  expect(target.textContent).toContain('Profil incomplet · affine tes résultats');
  expect(target.textContent).toContain('TJM, Ville + 1 autre');
  expect(target.textContent).not.toMatch(/50|%|\/100/);
  target.querySelector('button')!.click();
  expect(onSetupProfile).toHaveBeenCalledOnce();
  target.querySelector<HTMLButtonElement>('[aria-label="Ignorer"]')!.click();
  expect(onDismiss).toHaveBeenCalledOnce();
  await unmount(component);
});
