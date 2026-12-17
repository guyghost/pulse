import { describe, expect, it } from 'vitest';
import {
  canFollow,
  containsScoreFigure,
  explainMission,
  initialPanelSelection,
  reducePanelSelection,
  safeSemanticReason,
  skillsSentence,
  type MissionDisposition,
  type PanelSelectionContext,
  type PanelSelectionState,
} from '$lib/core/panel';
import type { Mission } from '$lib/core/types/mission';
import type { UserProfile } from '$lib/core/types/profile';
import { buildScoreBreakdown } from '$lib/core/scoring/final-score';
import { scoreMission } from '$lib/core/scoring/relevance';
import { scoreToGrade } from '$lib/core/types/score';

const IDS = ['a', 'b', 'c'];

function ctx(overrides: Partial<PanelSelectionContext> = {}): PanelSelectionContext {
  return {
    visibleIds: IDS,
    focus: { kind: 'list' },
    searchActive: false,
    trackingLoaded: true,
    ...overrides,
  };
}

const disposition = (
  id: string,
  extra: Partial<MissionDisposition> = {}
): [string, MissionDisposition] => [
  id,
  { id, trackingStatus: null, nextActionAt: null, hidden: false, ...extra },
];

describe('revue — S / X gardés et sans répétition', () => {
  const browsing = initialPanelSelection(IDS);

  it('ignores auto-repeat of S and X', () => {
    expect(
      reducePanelSelection(browsing, { type: 'KEY_DISMISS', repeat: true }, ctx()).effects
    ).toEqual([]);
    expect(
      reducePanelSelection(browsing, { type: 'KEY_FOLLOW', repeat: true }, ctx()).effects
    ).toEqual([]);
  });

  it('X on a dismissed mission restores it instead of toggling blindly', () => {
    const dispositions = new Map([disposition('a', { hidden: true })]);
    expect(
      reducePanelSelection(browsing, { type: 'KEY_DISMISS' }, ctx({ dispositions })).effects
    ).toEqual([{ type: 'RESTORE', id: 'a' }]);
    expect(reducePanelSelection(browsing, { type: 'KEY_DISMISS' }, ctx()).effects).toEqual([
      { type: 'DISMISS', id: 'a' },
    ]);
  });

  it('S does nothing on a followed mission or while tracking is not loaded', () => {
    const dispositions = new Map([disposition('a', { trackingStatus: 'applied' })]);
    expect(
      reducePanelSelection(browsing, { type: 'KEY_FOLLOW' }, ctx({ dispositions })).effects
    ).toEqual([]);
    expect(
      reducePanelSelection(browsing, { type: 'KEY_FOLLOW' }, ctx({ trackingLoaded: false })).effects
    ).toEqual([]);
    expect(canFollow(ctx(), 'a')).toBe(true);
    const scheduled = new Map([
      disposition('a', { trackingStatus: 'detected', nextActionAt: '2026-12-20T09:00:00Z' }),
    ]);
    expect(canFollow(ctx({ dispositions: scheduled }), 'a')).toBe(false);
  });

  it('block buttons use the same guards', () => {
    const selected = reducePanelSelection(browsing, { type: 'KEY_ENTER' }, ctx()).state;
    const dispositions = new Map([disposition('a', { hidden: true, trackingStatus: 'selected' })]);
    expect(
      reducePanelSelection(
        selected,
        { type: 'WHY_CONTROL_ACTIVATE', control: 'dismiss' },
        ctx({ dispositions })
      ).effects
    ).toEqual([{ type: 'RESTORE', id: 'a' }]);
    expect(
      reducePanelSelection(
        selected,
        { type: 'WHY_CONTROL_ACTIVATE', control: 'follow' },
        ctx({ dispositions })
      ).effects
    ).toEqual([]);
  });
});

describe('revue — état périmé et retour du focus', () => {
  const selectedB: PanelSelectionState = {
    phase: 'explained',
    segment: 'toReview',
    activeId: 'b',
    selectedId: 'b',
  };

  it('never opens the announcement of a mission no longer displayed', () => {
    const announced: PanelSelectionState = { ...selectedB, phase: 'announced' };
    const result = reducePanelSelection(
      announced,
      { type: 'KEY_ENTER' },
      ctx({ visibleIds: ['a', 'c'] })
    );
    expect(result.effects.some((e) => e.type === 'OPEN_ANNOUNCEMENT')).toBe(false);
    expect(result.state.selectedId).toBeNull();
  });

  it('never dismisses a mission no longer displayed', () => {
    const result = reducePanelSelection(
      selectedB,
      { type: 'KEY_DISMISS' },
      ctx({ visibleIds: ['a', 'c'] })
    );
    expect(result.effects.some((e) => e.type === 'DISMISS')).toBe(false);
  });

  it('returns focus to the list when the block closes because its mission left', () => {
    const result = reducePanelSelection(
      selectedB,
      { type: 'LIST_CHANGED', previousIds: IDS },
      ctx({ visibleIds: ['a', 'c'], focus: { kind: 'whyControl', control: 'dismiss' } })
    );
    expect(result.effects).toEqual([{ type: 'FOCUS_LIST', id: 'c' }]);
  });

  it('points to the empty-state title (null) when the list becomes empty', () => {
    const result = reducePanelSelection(
      selectedB,
      { type: 'LIST_CHANGED', previousIds: IDS },
      ctx({ visibleIds: [] })
    );
    expect(result.effects).toEqual([{ type: 'FOCUS_LIST', id: null }]);
  });

  it('does not steal focus while the user types a search', () => {
    const result = reducePanelSelection(
      selectedB,
      { type: 'LIST_CHANGED', previousIds: IDS },
      ctx({ visibleIds: ['a', 'c'], focus: { kind: 'editable' } })
    );
    expect(result.effects).toEqual([]);
  });

  it('keeps focus when the selection survives the list change', () => {
    const result = reducePanelSelection(
      selectedB,
      { type: 'LIST_CHANGED', previousIds: IDS },
      ctx({ visibleIds: ['b', 'c'] })
    );
    expect(result.effects).toEqual([]);
  });
});

// ---------------------------------------------------------------------------

const profile: UserProfile = {
  firstName: 'Test',
  keywords: ['React', 'TypeScript'],
  tjmMin: 500,
  tjmMax: null,
  location: 'Paris',
  remote: 'full',
  seniority: 'senior',
  jobTitle: 'Dev',
  experiences: [],
  availability: null,
};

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
    scoreBreakdown: null,
    score: null,
    semanticScore: null,
    semanticReason: null,
    ...overrides,
  };
}

function scored(overrides: Partial<Mission>, p: UserProfile = profile): Mission {
  const base = mission(overrides);
  const result = scoreMission(base, p);
  const breakdown = buildScoreBreakdown(result.score, result.breakdown);
  return { ...base, scoreBreakdown: breakdown };
}

describe('revue — phrases cohérentes avec le scoring réel', () => {
  it('mockup 02 sentences with letters computed by the real scoring engine', () => {
    const e = explainMission(scored({}), profile);
    expect(e.kind).toBe('criteria');
    if (e.kind !== 'criteria') {
      return;
    }
    const byKey = Object.fromEntries(e.lines.map((l) => [l.criterion, l]));
    expect(byKey.skills.sentence).toBe('React, TypeScript présents');
    expect(byKey.skills.grade).toBe('A');
    expect(byKey.tjm.sentence).toBe('600 €/j, au-dessus du plancher');
    expect(byKey.tjm.grade).toBe('A');
    expect(byKey.location.sentence).toBe('Paris');
    expect(byKey.location.grade).toBe('A');
    expect(byKey.workMode.sentence).toBe('Hybride, tu préfères le remote');
    // The engine scores a work-mode mismatch as 0 → F. The mockup shows B:
    // design example, not a scoring result (see doc, open questions).
    expect(byKey.workMode.grade).toBe(scoreToGrade(0));
    expect(byKey.workMode.grade).toBe('F');
  });

  it('does not trim skills differently from the scoring', () => {
    expect(skillsSentence([' React '], ['React'])).toBe(
      "Aucune compétence de l'annonce dans ton profil ( React )"
    );
  });

  it('uses a global budget of three skill names', () => {
    const s = skillsSentence(['React', 'Vue', 'Java', 'Go', 'Rust', 'C'], ['React', 'Vue', 'Java']);
    const names = s.match(/React|Vue|Java|Go|Rust|\bC\b/g) ?? [];
    const plus = [...s.matchAll(/\+(\d+)/g)].reduce((acc, m) => acc + Number(m[1]), 0);
    expect(names.length + plus).toBe(6);
    expect(names.length).toBeLessThanOrEqual(3);
  });
});

describe('revue — contrainte sans pourcentage sur les données interpolées', () => {
  it('detects unicode variants', () => {
    expect(containsScoreFigure('Adéquation 90 pour\u00a0cent')).toBe(true);
    expect(containsScoreFigure('Compatibilité 95／100')).toBe(true);
    expect(containsScoreFigure('Compatibilité 95∕100')).toBe(true);
    expect(containsScoreFigure('100 %')).toBe(true);
    expect(safeSemanticReason('90 pour\u00a0cent')).toBeNull();
  });

  it('replaces a sentence whose mission or profile data carries a percentage', () => {
    const cases: Array<Partial<Mission>> = [
      { location: '100% Remote' },
      { stack: ['React 90%', 'TypeScript'] },
      { stack: ['React', 'Score 80'] },
    ];
    for (const c of cases) {
      const e = explainMission(scored(c), profile);
      if (e.kind !== 'criteria') {
        throw new Error('criteria expected');
      }
      for (const line of e.lines) {
        expect(line.sentence).not.toMatch(/%|\/\s*100|\bsur\s+100\b|\bscore\b/i);
      }
    }
    const loc = explainMission(scored({ location: '100% Remote' }), profile);
    if (loc.kind !== 'criteria') {
      throw new Error('criteria expected');
    }
    expect(loc.lines.find((l) => l.criterion === 'location')?.sentence).toBe(
      "Lieu de l'annonce à vérifier"
    );
  });

  it('guards profile data too', () => {
    const p = { ...profile, location: 'Paris 75%' };
    const e = explainMission(scored({ location: 'Lyon' }, p), p);
    if (e.kind !== 'criteria') {
      throw new Error('criteria expected');
    }
    expect(e.lines.find((l) => l.criterion === 'location')?.sentence).not.toMatch(/%/);
  });
});

describe('revue — note absente, note historique, profil absent', () => {
  it('unrated mission gets an honest message', () => {
    const e = explainMission(mission(), profile);
    expect(e.kind).toBe('unrated');
    if (e.kind !== 'unrated') {
      return;
    }
    expect(e.title).toBe('Pourquoi cette note ?');
    expect(e.message).not.toMatch(/historique/);
    expect(e.disclaimer).toBeNull();
  });

  it('historical score without breakdown', () => {
    expect(explainMission(mission({ score: 70 }), profile).kind).toBe('historical');
    expect(explainMission(mission({ semanticScore: 70 }), profile).kind).toBe('historical');
  });

  it('breakdown wins over historical fields', () => {
    expect(explainMission(scored({ score: 10 }), profile).kind).toBe('criteria');
  });

  it('missing profile uses the neutral profile', () => {
    const e = explainMission(scored({}), null);
    if (e.kind !== 'criteria') {
      throw new Error('criteria expected');
    }
    expect(e.lines.find((l) => l.criterion === 'tjm')?.sentence).toBe(
      '600 €/j annoncé, pas de plancher dans ton profil'
    );
    expect(e.lines.find((l) => l.criterion === 'workMode')?.sentence).toBe(
      'Hybride, tu acceptes tous les modes'
    );
  });
});
