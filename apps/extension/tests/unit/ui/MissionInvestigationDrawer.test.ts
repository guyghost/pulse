import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import MissionInvestigationDrawer from '../../../src/ui/organisms/MissionInvestigationDrawer.svelte';
import type { Mission } from '$lib/core/types/mission';
import { computeFinalBreakdown } from '$lib/core/scoring/final-score';

const mission: Mission = {
  id: 'mission-investigation',
  title: 'Lead Svelte',
  client: 'MissionPulse',
  description: 'Une mission de test.',
  stack: ['Svelte', 'TypeScript'],
  tjm: 750,
  location: 'Paris',
  remote: 'hybrid',
  duration: '6 mois',
  startDate: null,
  publishedAt: null,
  url: 'https://example.com/mission',
  source: 'free-work',
  scrapedAt: new Date('2026-07-16T10:00:00.000Z'),
  seniority: 'senior',
  score: 90,
  scoreBreakdown: null,
  semanticScore: null,
  semanticReason: null,
};

describe('MissionInvestigationDrawer modal focus', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('focuses close, traps backwards Tab, closes on Escape and restores the trigger', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Analyser';
    document.body.appendChild(trigger);
    trigger.focus();

    const target = document.createElement('div');
    document.body.appendChild(target);
    let component: ReturnType<typeof mount> | null = null;
    const onClose = vi.fn(() => {
      if (component) {
        void unmount(component);
      }
    });
    component = mount(MissionInvestigationDrawer, {
      target,
      props: { mission, onClose },
    });
    await tick();
    await Promise.resolve();

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const close = document.querySelector<HTMLButtonElement>(
      '[aria-label="Fermer l\'investigation"]'
    );
    const focusables = [...dialog!.querySelectorAll<HTMLElement>('*')].filter(
      (element) =>
        element.matches(
          'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]'
        ) && element.tabIndex >= 0
    );
    const last = focusables.at(-1);

    expect(document.activeElement).toBe(close);
    expect(dialog?.getAttribute('aria-modal')).toBe('true');

    close!.focus();
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      })
    );
    expect(document.activeElement).toBe(last);

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    await tick();
    await Promise.resolve();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });

  it('returns focus to the menu trigger and reserves a second Escape for the drawer', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const onClose = vi.fn();
    const onToggleCompare = vi.fn();
    const onHide = vi.fn();
    const component = mount(MissionInvestigationDrawer, {
      target,
      props: { mission, onClose, onToggleCompare, onHide },
    });
    await tick();
    const trigger = document.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    const escape = () =>
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      );

    for (const action of ['escape', 'Comparer', 'Masquer']) {
      trigger.click();
      await tick();
      expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
      if (action === 'escape') {
        escape();
      } else {
        const items = document.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]');
        [...items].find((item) => item.textContent?.includes(action))!.click();
      }
      await tick();
      expect(document.querySelector('[role="menu"]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
      expect(onClose).not.toHaveBeenCalled();
    }
    expect(onToggleCompare).toHaveBeenCalledOnce();
    expect(onHide).toHaveBeenCalledOnce();
    escape();
    expect(onClose).toHaveBeenCalledOnce();
    await unmount(component);
  });

  it('présente la mission avec une note alphabétique sans score brut', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    mount(MissionInvestigationDrawer, {
      target,
      props: { mission, onClose: () => {} },
    });
    await tick();

    expect(document.body.textContent).toContain('Note');
    expect(document.body.textContent).toContain('A');
    expect(document.body.textContent).not.toMatch(/\b90\b/);
    expect(document.body.textContent).not.toContain('/100');
  });

  it.each([
    ['Compétences à 90 %', null],
    ['Compatibilité 90/100', null],
    ['Svelte présent dans le profil', 'Svelte présent dans le profil'],
    [null, 'TypeScript dans le profil'],
  ])('filters the semantic explanation before display (%s)', async (reason, expected) => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const scoreBreakdown = computeFinalBreakdown(
      90,
      { stack: 90, tjm: 90, location: 90, remote: 90, seniorityBonus: 0, startDateBonus: 0 },
      90,
      reason
    );
    const instance = mount(MissionInvestigationDrawer, {
      target,
      props: {
        mission: { ...mission, scoreBreakdown, semanticReason: 'TypeScript dans le profil' },
      },
    });
    await tick();

    const details = document.querySelector('[role="dialog"] details')?.textContent;
    expect(details).toContain('Pourquoi cette note');
    expect(details).not.toMatch(/%|\/100/);
    if (expected) {
      expect(details).toContain(expected);
    } else {
      expect(details).not.toContain('TypeScript dans le profil');
    }
    await unmount(instance);
  });

  it('garantit que durée, début et description complète vivent dans le drawer', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    mount(MissionInvestigationDrawer, {
      target,
      props: {
        mission: {
          ...mission,
          startDate: '2026-09-01',
          description: 'SLA 99,9 % · 0% télétravail · 90/100 tests réussis',
        },
        onClose: () => {},
      },
    });
    await tick();

    expect(document.body.textContent).toContain('Durée');
    expect(document.body.textContent).toContain('6 mois');
    expect(document.body.textContent).toContain('Début');
    expect(document.body.textContent).toContain('Détails techniques');
    expect(document.body.textContent).toContain(
      'SLA 99,9 % · 0% télétravail · 90/100 tests réussis'
    );
  });

  it('expose les actions secondaires comme cases à cocher de menu (menuitemcheckbox)', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    mount(MissionInvestigationDrawer, {
      target,
      props: { mission, onClose: () => {} },
    });
    await tick();

    const kebab = document.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
    kebab!.click();
    await tick();

    const items = document.querySelectorAll('[role="menu"] button');
    expect(items.length).toBe(3);
    const [pitch, compare, hide] = items;
    expect(pitch.getAttribute('role')).toBe('menuitem');
    expect(pitch.textContent).toContain('Copier l’accroche');
    expect(compare.getAttribute('role')).toBe('menuitemcheckbox');
    expect(compare.getAttribute('aria-checked')).toBe('false');
    expect(compare.getAttribute('aria-pressed')).toBeNull();
    expect(hide.getAttribute('role')).toBe('menuitemcheckbox');
    expect(hide.getAttribute('aria-checked')).toBe('false');
    expect(hide.getAttribute('aria-pressed')).toBeNull();
  });

  it('appelle onCopyPitch lors du clic sur le bouton Copier l’accroche (DAO #211)', async () => {
    const onCopyPitch = vi.fn();
    const target = document.createElement('div');
    document.body.appendChild(target);
    mount(MissionInvestigationDrawer, {
      target,
      props: { mission, onClose: () => {}, onCopyPitch },
    });
    await tick();

    const pitchBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="drawer-copy-pitch-btn"]'
    );
    expect(pitchBtn).not.toBeNull();
    pitchBtn!.click();
    expect(onCopyPitch).toHaveBeenCalledTimes(1);
  });

  it('appelle onFastApply lors du clic sur le bouton Postuler & Suivre (DAO #211)', async () => {
    const onFastApply = vi.fn();
    const target = document.createElement('div');
    document.body.appendChild(target);
    mount(MissionInvestigationDrawer, {
      target,
      props: { mission, onClose: () => {}, onFastApply },
    });
    await tick();

    const applyBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="drawer-fast-apply-btn"]'
    );
    expect(applyBtn).not.toBeNull();
    expect(applyBtn!.textContent).toContain('Ouvrir pour postuler');
    applyBtn!.click();
    expect(onFastApply).toHaveBeenCalledTimes(1);
  });
});

describe('MissionInvestigationDrawer actions', () => {
  it.each([true, false])('reflects the favorite state (%s) and toggles it', async (isFavorite) => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const onToggleFavorite = vi.fn();
    const component = mount(MissionInvestigationDrawer, {
      target,
      props: { mission, isFavorite, onToggleFavorite },
    });
    const label = isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris';
    const button = target.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
    expect(button.getAttribute('aria-pressed')).toBe(String(isFavorite));
    button.click();
    expect(onToggleFavorite).toHaveBeenCalledOnce();
    await unmount(component);
    target.remove();
  });

  it.each([true, false])(
    'reports link copy success only after a successful write (%s)',
    async (success) => {
      const target = document.createElement('div');
      document.body.appendChild(target);
      const onCopyLink = vi.fn();
      const writeText = vi.fn(async () => {
        if (!success) {
          throw new Error('denied');
        }
      });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      const component = mount(MissionInvestigationDrawer, {
        target,
        props: { mission, onCopyLink },
      });
      try {
        const copy = [...target.querySelectorAll('button')].find((button) =>
          button.textContent.includes('Copier le lien')
        )!;
        copy.click();
        expect(writeText).toHaveBeenCalledWith(mission.url);
        await vi.waitFor(() =>
          expect(copy.textContent).toContain(success ? 'Lien copié' : 'Copie impossible')
        );
        expect(onCopyLink).toHaveBeenCalledTimes(success ? 1 : 0);
      } finally {
        await unmount(component);
        target.remove();
        Reflect.deleteProperty(navigator, 'clipboard');
      }
    }
  );
});
