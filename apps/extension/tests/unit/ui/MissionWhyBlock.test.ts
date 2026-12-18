import { mount, unmount } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import {
  WHY_BLOCK_TAB_ORDER,
  WHY_DISCLAIMER,
  WHY_HISTORICAL_MESSAGE,
  WHY_UNRATED_MESSAGE,
} from '$lib/core/panel';
import type { Mission } from '$lib/core/types/mission';
import { generateMockMission } from '../../fixtures/large-dataset';
import MissionWhyBlock from '../../../src/ui/molecules/MissionWhyBlock.svelte';

const mission: Mission = {
  ...generateMockMission(0),
  source: 'free-work',
  stack: ['React', 'TypeScript'],
  tjm: 600,
  location: 'Paris',
  remote: 'hybrid',
  score: 85,
  semanticScore: null,
  semanticReason: null,
  scoreBreakdown: {
    criteria: {
      stack: 100,
      tjm: 60,
      location: 45,
      remote: 0,
      seniorityBonus: 0,
      startDateBonus: 0,
    },
    deterministic: 85,
    total: 85,
    grade: 'A',
    semantic: null,
    semanticReason: 'Un profil adapté.',
  },
};

function render(overrides: Partial<Mission> = {}, followed = false, loaded = true) {
  const target = document.createElement('div');
  const onActivate = vi.fn();
  const component = mount(MissionWhyBlock, {
    target,
    props: {
      id: 'why',
      mission: { ...mission, ...overrides },
      profile: {
        keywords: ['React', 'TypeScript'],
        location: 'Paris',
        tjmMin: 500,
        tjmMax: null,
        remote: 'full',
      },
      canFollow: loaded && !followed,
      followed,
      hidden: true,
      onActivate,
    },
  });
  const controls = [...target.querySelectorAll<HTMLButtonElement>('[data-why-control]')];
  return { target, controls, onActivate, component };
}

describe('MissionWhyBlock', () => {
  it('names the region and renders the four grades and factual explanations', async () => {
    const { target, component } = render();
    expect(target.querySelector('[role=region]')?.getAttribute('aria-labelledby')).toBe(
      'why-title'
    );
    expect(target.querySelector('#why-title')?.textContent).toBe('Pourquoi A ?');
    expect([...target.querySelectorAll('dt')].map((node) => node.textContent)).toEqual([
      'Compétences',
      'TJM',
      'Localisation',
      'Mode de travail',
    ]);
    expect(
      [...target.querySelectorAll('[role=img]')].map((node) => node.textContent?.trim())
    ).toEqual(['A', 'B', 'C', 'F']);
    expect(target.textContent).toContain('React, TypeScript présents');
    expect(target.textContent).toContain('600 €/j, au-dessus du plancher');
    expect(target.textContent).toContain('Hybride, tu préfères le remote');
    expect(target.textContent).toContain('Un profil adapté.');
    expect(target.textContent).toContain(WHY_DISCLAIMER);
    await unmount(component);
  });

  it('preserves tab order, shortcuts and restore wording', async () => {
    const { controls, component, onActivate } = render();
    expect(controls.map((button) => button.dataset.whyControl)).toEqual(WHY_BLOCK_TAB_ORDER);
    expect(controls[0].textContent).toContain('Ouvrir sur Free-Work');
    expect(controls[1].getAttribute('aria-keyshortcuts')).toBe('S');
    expect(controls[2].textContent).toContain('Restaurer');
    expect(controls[2].getAttribute('aria-keyshortcuts')).toBe('X');
    expect(controls[3].textContent).toBe('Voir la fiche');
    expect(controls[3].querySelector('svg')).toBeNull();
    controls.forEach((button) => button.click());
    expect(onActivate.mock.calls.flat()).toEqual(WHY_BLOCK_TAB_ORDER);
    await unmount(component);
  });

  it.each([true, false])(
    'guards follow and filters unsafe text (followed=%s)',
    async (followed) => {
      const { controls, target, component } = render(
        {
          location: '100% remote',
          stack: ['90/100'],
          scoreBreakdown: { ...mission.scoreBreakdown!, semanticReason: 'Score de ９０／１００' },
        },
        followed,
        followed
      );
      expect(target.textContent).not.toMatch(/%|score|\/100|１００/i);
      expect(controls[1].disabled).toBe(true);
      expect(controls[1].textContent).toContain(followed ? 'Suivie' : 'Suivre');
      await unmount(component);
    }
  );

  it.each([
    [85, 'Pourquoi A ?', WHY_HISTORICAL_MESSAGE],
    [null, 'Pourquoi cette note ?', WHY_UNRATED_MESSAGE],
  ] as const)('handles missing criteria with grade source %s', async (score, title, message) => {
    const { target, component } = render({ score, scoreBreakdown: null });
    expect(target.querySelector('h2')?.textContent).toBe(title);
    expect(target.textContent).toContain(message);
    expect(target.querySelector('dl')).toBeNull();
    await unmount(component);
  });
});
