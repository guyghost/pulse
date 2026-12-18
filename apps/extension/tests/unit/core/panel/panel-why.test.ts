import { describe, expect, it } from 'vitest';
import {
  containsScoreFigure,
  explainMission,
  locationSentence,
  safeSemanticReason,
  skillsSentence,
  tjmSentence,
  whyTitle,
  workModeSentence,
  type WhyProfile,
} from '$lib/core/panel';
import type { Mission } from '$lib/core/types/mission';
import type { ScoreBreakdown } from '$lib/core/types/score';

const profile: WhyProfile = {
  keywords: ['React', 'TypeScript'],
  tjmMin: 500,
  tjmMax: null,
  location: 'Paris',
  remote: 'full',
};

function breakdown(overrides: Partial<ScoreBreakdown['criteria']> = {}): ScoreBreakdown {
  return {
    criteria: {
      stack: 100,
      location: 100,
      tjm: 100,
      remote: 60,
      seniorityBonus: 0,
      startDateBonus: 0,
      ...overrides,
    },
    deterministic: 85,
    semantic: null,
    semanticReason: null,
    total: 85,
    grade: 'A',
  };
}

function mission(overrides: Partial<Mission> = {}): Mission {
  return {
    id: 'm1',
    title: 'Dev React Senior',
    client: null,
    description: '',
    stack: ['React', 'TypeScript'],
    tjm: 600,
    location: 'Paris',
    remote: 'hybrid',
    duration: null,
    startDate: null,
    publishedAt: null,
    url: 'https://example.com/m1',
    source: 'hiway',
    scrapedAt: new Date('2026-12-17T10:00:00Z'),
    seniority: null,
    scoreBreakdown: breakdown(),
    score: 85,
    semanticScore: null,
    semanticReason: null,
    ...overrides,
  };
}

describe('« Pourquoi A ? » — mockup 02', () => {
  it('reproduces the four sentences of the mockup', () => {
    const explanation = explainMission(mission(), profile);
    expect(explanation.kind).toBe('criteria');
    if (explanation.kind !== 'criteria') {
      return;
    }
    expect(explanation.title).toBe('Pourquoi A ?');
    expect(explanation.lines.map((l) => [l.label, l.grade, l.sentence])).toEqual([
      ['Compétences', 'A', 'React, TypeScript présents'],
      ['TJM', 'A', '600 €/j, au-dessus du plancher'],
      ['Localisation', 'A', 'Paris'],
      ['Mode de travail', 'B', 'Hybride, tu préfères le remote'],
    ]);
    expect(explanation.disclaimer).toBe(
      "Note calculée à partir de ton profil et de l'annonce. À toi de juger le reste."
    );
  });

  it('titles follow the letter, unrated missions get a neutral title', () => {
    expect(whyTitle('B')).toBe('Pourquoi B ?');
    expect(whyTitle(null)).toBe('Pourquoi cette note ?');
  });

  it('historical note without breakdown', () => {
    const explanation = explainMission(mission({ scoreBreakdown: null }), profile);
    expect(explanation.kind).toBe('historical');
    if (explanation.kind !== 'historical') {
      return;
    }
    expect(explanation.message).toMatch(
      /^Note historique conservée sans détail par critère\. Relance un scan/
    );
  });
});

describe('skills sentences', () => {
  it('handles partial, none, empty announcement and empty profile', () => {
    expect(skillsSentence(['React', 'Angular'], ['React'])).toBe(
      'React présent ; Angular hors profil'
    );
    expect(skillsSentence(['Java'], ['React'])).toBe(
      "Aucune compétence de l'annonce dans ton profil (Java)"
    );
    expect(skillsSentence([], ['React'])).toBe("Compétences non précisées dans l'annonce");
    expect(skillsSentence(['React'], [])).toBe('React — aucune compétence dans ton profil');
  });

  it('caps long lists without a percentage', () => {
    expect(skillsSentence(['A1', 'B2', 'C3', 'D4', 'E5'], ['a1', 'b2', 'c3', 'd4', 'e5'])).toBe(
      'A1, B2, C3 +2 présents'
    );
  });

  it('matches case-insensitively like the scoring', () => {
    expect(skillsSentence(['react'], ['React'])).toBe('react présent');
  });
});

describe('TJM sentences', () => {
  const p = { tjmMin: 500, tjmMax: null };
  it('covers floor positions', () => {
    expect(tjmSentence({ tjm: 480 }, p)).toBe('480 €/j, sous ton plancher');
    expect(tjmSentence({ tjm: 500 }, p)).toBe('500 €/j, au niveau de ton plancher');
    expect(tjmSentence({ tjm: null }, p)).toBe('TJM non précisé, à vérifier');
  });
  it('covers missing rate, missing floor and ceiling', () => {
    expect(tjmSentence({ tjm: null }, p)).toBe('TJM non précisé, à vérifier');
    expect(tjmSentence({ tjm: 600 }, { tjmMin: 0, tjmMax: null })).toBe(
      '600 €/j annoncé, pas de plancher dans ton profil'
    );
    expect(tjmSentence({ tjm: 900 }, { tjmMin: 500, tjmMax: 800 })).toBe(
      '900 €/j, au-dessus de ton plafond'
    );
  });
});

describe('location and work mode sentences', () => {
  it('location', () => {
    expect(locationSentence(null, 'Paris')).toBe('Lieu non précisé dans l’annonce');
    expect(locationSentence('Lyon', '')).toBe('Lyon');
    expect(locationSentence('Nanterre', 'Paris')).toBe('Nanterre, dans ta zone');
    expect(locationSentence('Lyon', 'Paris')).toBe('Lyon, hors de ta zone (Paris)');
  });
  it('work mode', () => {
    expect(workModeSentence(null, 'full')).toBe('Mode de travail non précisé dans l’annonce');
    expect(workModeSentence('full', 'any')).toBe('Remote, tu acceptes tous les modes');
    expect(workModeSentence('hybrid', 'hybrid')).toBe('Hybride, comme tu préfères');
    expect(workModeSentence('onsite', 'hybrid')).toBe("Sur site, tu préfères l'hybride");
  });
});

describe('hard constraint: no percentage, no score out of 100', () => {
  it('detects score figures', () => {
    expect(containsScoreFigure('+12% vs plancher')).toBe(true);
    expect(containsScoreFigure('score 85/100')).toBe(true);
    expect(containsScoreFigure('85 sur 100')).toBe(true);
    expect(containsScoreFigure('90/1000')).toBe(false);
    expect(containsScoreFigure('90 sur 1000')).toBe(false);
    expect(containsScoreFigure('600 €/j, au-dessus du plancher')).toBe(false);
  });

  it.each([
    '90sur100',
    '90 sur100',
    'Compatibilité (sur 100)',
    'Compatibilité (sur100)',
    'Compatibilité (pour cent)',
    'Compatibilité : « sur 100 »',
  ])('detects the compact or punctuated figure %s', (figure) => {
    expect(containsScoreFigure(figure)).toBe(true);
  });

  it.each(['mesuresur 100', 'mesuresur100', 'rapportpour cent'])(
    'ignores « sur 100 » or « pour cent » glued to a preceding letter (%s)',
    (text) => {
      expect(containsScoreFigure(text)).toBe(false);
    }
  );

  it.each(['90/100pts', '90/100points', '90sur 100', '90pour cent', '90sur100'])(
    'drops a semantic reason containing the compact figure %s',
    (figure) => {
      expect(safeSemanticReason(`Bonne adéquation, ${figure}`)).toBeNull();
    }
  );

  it('ignores malformed historical reasons', () => {
    expect(safeSemanticReason(90 as unknown as string)).toBeNull();
    expect(safeSemanticReason({ text: 'Bonne adéquation' } as unknown as string)).toBeNull();
  });

  it('drops a semantic reason that carries a figure', () => {
    expect(safeSemanticReason('Bonne adéquation, 90 % de correspondance')).toBeNull();
    expect(safeSemanticReason('  ')).toBeNull();
    expect(safeSemanticReason('Stack alignée avec ton profil')).toBe(
      'Stack alignée avec ton profil'
    );
  });

  it('never produces a percentage or /100 across generated explanations', () => {
    const stacks = [[], ['React'], ['React', 'Java', 'Go', 'Rust', 'C']];
    const rates = [null, 300, 500, 600, 1200];
    const locations = [null, 'Paris', 'Nanterre', 'Lyon'];
    const modes = [null, 'full', 'hybrid', 'onsite'] as const;
    const profiles: WhyProfile[] = [
      profile,
      { ...profile, keywords: [], tjmMin: 0, location: '', remote: 'any' },
      { ...profile, tjmMax: 800, remote: 'onsite' },
    ];
    for (const stack of stacks) {
      for (const tjm of rates) {
        for (const location of locations) {
          for (const remote of modes) {
            for (const p of profiles) {
              const e = explainMission(
                mission({ stack, tjm, location, remote, semanticReason: 'Texte 42%' }),
                p
              );
              const texts =
                e.kind === 'criteria'
                  ? [e.title, ...e.lines.map((l) => l.sentence), e.disclaimer]
                  : [e.title, e.message, e.disclaimer];
              for (const text of texts) {
                expect(text).not.toMatch(/%|\/\s*100|\bsur\s+100\b/);
              }
              expect(e.semanticReason).toBeNull();
              if (e.kind === 'criteria') {
                for (const line of e.lines) {
                  expect(['A', 'B', 'C', 'D', 'F']).toContain(line.grade);
                }
              }
            }
          }
        }
      }
    }
  });
});
