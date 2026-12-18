import { mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import OnboardingWelcome from '../../../src/ui/organisms/OnboardingWelcome.svelte';

it('introduces letter grades and existing platform sessions without changing the welcome actions', async () => {
  const target = document.createElement('div');
  const onStart = vi.fn();
  const onSkip = vi.fn();
  const component = mount(OnboardingWelcome, { target, props: { onStart, onSkip } });
  expect(target.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
    'Toutes tes missions freelance, centralisées et notées.'
  );
  expect(target.querySelector('h1 + p')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
    'Reste connecté à tes plateformes habituelles. MissionPulse récupère et classe les missions pour que tu repères vite celles qui te correspondent.'
  );
  expect(target.textContent).toContain('Tes sources freelance, un seul feed.');
  expect(target.querySelectorAll('li')[1].textContent).toContain('Noté');
  target.querySelectorAll('button').forEach((button) => button.click());
  expect(onStart).toHaveBeenCalledOnce();
  expect(onSkip).toHaveBeenCalledOnce();
  await unmount(component);
});
