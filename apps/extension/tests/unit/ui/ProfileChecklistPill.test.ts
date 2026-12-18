import { it, expect, vi } from 'vitest';
import { mount, unmount } from 'svelte';
import ProfileChecklistPill from '../../../src/ui/molecules/ProfileChecklistPill.svelte';

it.each([
  [65, 'Profil à compléter'],
  [100, 'Profil complet'],
] as const)('shows profile steps without a numeric badge at %i', async (completion, label) => {
  const target = document.createElement('div');
  const onOpenProfile = vi.fn();
  const onDismiss = vi.fn();
  const component = mount(ProfileChecklistPill, {
    target,
    props: { completion, onOpenProfile, onDismiss },
  });
  expect(target.textContent).toContain(label);
  expect(target.textContent).not.toMatch(/[0-9%]/);
  expect(target.querySelectorAll('[title]')).toHaveLength(3);
  const [open, dismiss] = target.querySelectorAll('button');
  open.click();
  dismiss.click();
  expect(onOpenProfile).toHaveBeenCalledOnce();
  expect(onDismiss).toHaveBeenCalledOnce();
  await unmount(component);
});
