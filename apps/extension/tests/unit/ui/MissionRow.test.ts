import { describe, it, expect, vi } from 'vitest';
import { mount, unmount } from 'svelte';
import MissionRow from '../../../src/ui/molecules/MissionRow.svelte';
import type { Mission } from '$lib/core/types/mission';
import { missionRowSummary, panelText } from '$lib/core/panel/panel-row';

const mission: Mission = {
  id: 'dense-row',
  title: 'Lead Svelte',
  client: null,
  description: '',
  stack: ['Svelte', 'TypeScript', 'Node', 'Python'],
  tjm: 650,
  location: 'Paris',
  remote: 'hybrid',
  duration: null,
  startDate: null,
  publishedAt: null,
  url: 'https://example.com/mission',
  source: 'free-work',
  scrapedAt: new Date('2026-12-01'),
  seniority: null,
  score: 85,
  scoreBreakdown: null,
  semanticScore: null,
  semanticReason: null,
};

describe('panelText', () => {
  it.each([
    ['0% télétravail', 'sans télétravail'],
    ['0 % remote', 'sans télétravail'],
    ['０\u202f％ de télétravail', 'sans télétravail'],
    ['Remote : 0٪', 'sans télétravail'],
    ['100% télétravail', 'télétravail complet'],
    ['100% remote', 'télétravail complet'],
    ['Paris · １００\u00a0％ REMOTE', 'Paris · télétravail complet'],
    ['10% télétravail', 'télétravail à 10 pour cent'],
    ['Mission 90/100', 'Mission'],
    ['Mission ９０／１００', 'Mission'],
    ['Mission 90\u202f⁄\u00a0100', 'Mission'],
    ['Mission 90∕100', 'Mission'],
    ['Mission 90⧸100', 'Mission'],
    ['Mission 0% remote 90/100', 'Mission sans télétravail'],
  ])('preserves working conditions and strips ratings from %s', (source, expected) => {
    expect(panelText(source)).toBe(expected);
  });

  it.each([
    ['SLA 99,9 %', 'SLA 99,9 %'],
    ['Disponibilité 50 %', 'Disponibilité 50 %'],
    ['50 % de disponibilité', '50 % de disponibilité'],
    ['Taux de présence 80 %', 'Taux de présence 80 %'],
    ['Temps partiel 80 %', 'Temps partiel 80 %'],
    ['Mission SLA 99,9 % · 90/100', 'Mission SLA 99,9 %'],
  ])('keeps the business percentage in %s', (source, expected) => {
    expect(panelText(source)).toBe(expected);
  });

  it.each([
    ['React 90 %', 'React'],
    ['Score 85 %', ''],
    ['Compatibilité 85 %', ''],
    ['85 % de compatibilité', ''],
    ['Lead 85 sur 100', 'Lead'],
    ['Lead 85sur100', 'Lead'],
  ])('still strips the rating figure in %s', (source, expected) => {
    expect(panelText(source)).toBe(expected);
  });

  it.each([
    ['Mission sur 100 jours', 'Mission sur 100 jours'],
    ['Mission /100', 'Mission /100'],
    ['Taux de conversion 40 %', 'Taux de conversion 40 %'],
    ['SLA garanti 99,9 %', 'SLA garanti 99,9 %'],
    ['Marge brute 30 %', 'Marge brute 30 %'],
  ])('keeps business phrases that are not ratings in %s', (source, expected) => {
    expect(panelText(source)).toBe(expected);
  });

  it.each([
    ['0% présentiel', 'sans présentiel'],
    ['0 % onsite', 'sans présentiel'],
    ['Présentiel 0 %', 'sans présentiel'],
    ['100% présentiel', 'présentiel complet'],
    ['30% présentiel', 'présentiel à 30 pour cent'],
    ['Mission 0% sur site', 'Mission sans présentiel'],
  ])('rewrites the onsite working condition %s', (source, expected) => {
    expect(panelText(source)).toBe(expected);
  });

  it('falls back to a readable title when only a rating remains', () => {
    expect(missionRowSummary({ ...mission, title: '90/100' }, null).title).toBe(
      'Mission sans titre'
    );
  });
});

describe('MissionRow', () => {
  it('selects a single option and limits the stack to three skills', async () => {
    const target = document.createElement('div');
    const onSelect = vi.fn();
    const component = mount(MissionRow, { target, props: { id: mission.id, mission, onSelect } });
    const row = target.querySelector<HTMLElement>('[role="option"]')!;
    expect(row.getAttribute('aria-label')).toBe(
      'Note A Lead Svelte Nouveau 650 €/j Free-Work · Paris · Hybride Svelte · TypeScript · Node'
    );
    expect(row.tabIndex).toBe(-1);
    expect(row.getAttribute('aria-selected')).toBe('false');
    expect(row.hasAttribute('aria-controls')).toBe(false);
    expect(row.textContent).toContain('Nouveau');
    expect(row.textContent).toContain('Free-Work · Paris · Hybride');
    expect(row.textContent).toContain('Svelte · TypeScript · Node');
    expect(row.textContent).not.toContain('Python');
    expect(row.textContent).toContain('650 €/j');
    row.click();
    expect(onSelect).toHaveBeenCalledOnce();
    await unmount(component);
  });

  it.each([
    [84, 'A'],
    [70, 'B'],
    [44, 'C'],
    [30, 'D'],
    [5, 'F'],
    [null, null],
  ] as const)('shows the canonical grade for %s without a numeric score', async (score, grade) => {
    const target = document.createElement('div');
    const component = mount(MissionRow, {
      target,
      props: {
        mission: {
          ...mission,
          score: null,
          semanticScore: score,
          tjm: null,
          location: ' ',
          remote: null,
        },
        isSeen: true,
        id: mission.id,
        onSelect: () => {},
      },
    });
    expect(target.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      grade ? `Note ${grade}` : 'Non notée'
    );
    expect(target.textContent).not.toMatch(/Nouveau|%|\/100|Free-Work ·/);
    expect(target.textContent).toContain('TJM à vérifier');
    await unmount(component);
  });

  it('prioritizes the rate when two warnings apply and omits compatible modes', () => {
    const onsite = { ...mission, remote: 'onsite' as const };
    expect(missionRowSummary(onsite, { tjmMin: 700, remote: 'full' }).warning).toBe(
      'Sous ton plancher'
    );
    expect(missionRowSummary(onsite, { tjmMin: 650, remote: 'full' }).warning).toBe('Sur site');
    expect(missionRowSummary(onsite, { tjmMin: 600, remote: 'any' }).warning).toBeNull();
    expect(missionRowSummary(onsite, null).warning).toBeNull();
  });

  it('removes rating figures from source text and accessible names', () => {
    const summary = missionRowSummary(
      {
        ...mission,
        title: 'Lead ９０／１００',
        location: '100% Remote',
        stack: ['React 90 %', 'Vue'],
      },
      null
    );
    expect(summary.title).toBe('Lead');
    expect(summary.meta).toBe('Free-Work · télétravail complet · Hybride');
    expect(summary.technologies).toBe('React · Vue');
  });
});

describe('MissionRow grade badge', () => {
  it('does not style an unscored mission like a grade C mission', async () => {
    const classes = async (score: number | null) => {
      const target = document.createElement('div');
      const component = mount(MissionRow, {
        target,
        props: {
          mission: { ...mission, score, semanticScore: null, scoreBreakdown: null },
          id: mission.id,
          onSelect: () => {},
        },
      });
      const badge = target.querySelector('[role="img"]')!;
      const result = {
        label: badge.getAttribute('aria-label'),
        className: badge.getAttribute('class') ?? '',
      };
      await unmount(component);
      return result;
    };
    const gradeC = await classes(44);
    const unscored = await classes(null);
    expect(gradeC.label).toBe('Note C');
    expect(unscored.label).toBe('Non notée');
    expect(unscored.className).not.toContain('bg-grade-c-bg');
    expect(unscored.className).toContain('border-dashed');
  });
});
