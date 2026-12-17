import { describe, expect, it } from 'vitest';
import {
  EMPTY_STATE_CONTENT,
  SEEN_DWELL_MIN_RATIO,
  SEEN_DWELL_MS,
  VIEW_SHEET_LINK,
  WHY_BLOCK_TAB_ORDER,
  initialDwellState,
  isNewMission,
  reduceDwell,
  type DwellContext,
  type DwellEvent,
  type DwellState,
  type FeedMode,
} from '$lib/core/panel';

function run(events: DwellEvent[], context: DwellContext, start: DwellState = initialDwellState) {
  let state = start;
  const marked: string[] = [];
  for (const event of events) {
    const result = reduceDwell(state, event, context);
    state = result.state;
    marked.push(...result.markSeen);
  }
  return { state, marked };
}

const ctx = (mode: FeedMode, seen: string[] = []): DwellContext => ({
  mode,
  seenIds: new Set(seen),
});

describe('règle des 1,5 s de visibilité', () => {
  it('uses 1.5 s and a visibility threshold of 0.5', () => {
    expect(SEEN_DWELL_MS).toBe(1500);
    expect(SEEN_DWELL_MIN_RATIO).toBe(0.5);
  });

  for (const mode of ['default', 'arrivalQueue'] as const) {
    it(`marks a row seen after 1.5 s at ≥ 50 % visibility in ${mode} mode`, () => {
      const result = run(
        [
          { type: 'VISIBILITY', id: 'a', ratio: 0.5, at: 0 },
          { type: 'DWELL_ELAPSED', id: 'a', ratio: 0.8, at: 1500 },
        ],
        ctx(mode)
      );
      expect(result.marked).toEqual(['a']);
      expect(isNewMission('a', new Set(result.marked))).toBe(false);
    });

    it(`does not mark a row less than half visible in ${mode} mode`, () => {
      const result = run(
        [
          { type: 'VISIBILITY', id: 'a', ratio: 0.49, at: 0 },
          { type: 'DWELL_ELAPSED', id: 'a', ratio: 0.49, at: 3000 },
        ],
        ctx(mode)
      );
      expect(result.marked).toEqual([]);
      expect(result.state.visibleSince).toEqual({});
    });
  }

  it('does not mark before 1.5 s', () => {
    const result = run(
      [
        { type: 'VISIBILITY', id: 'a', ratio: 1, at: 0 },
        { type: 'DWELL_ELAPSED', id: 'a', ratio: 1, at: 1499 },
      ],
      ctx('default')
    );
    expect(result.marked).toEqual([]);
  });

  it('restarts the dwell when visibility drops below half', () => {
    const result = run(
      [
        { type: 'VISIBILITY', id: 'a', ratio: 1, at: 0 },
        { type: 'VISIBILITY', id: 'a', ratio: 0.2, at: 1000 },
        { type: 'VISIBILITY', id: 'a', ratio: 1, at: 1200 },
        { type: 'DWELL_ELAPSED', id: 'a', ratio: 1, at: 2000 },
      ],
      ctx('default')
    );
    expect(result.marked).toEqual([]);
    const later = run(
      [{ type: 'DWELL_ELAPSED', id: 'a', ratio: 1, at: 2700 }],
      ctx('default'),
      result.state
    );
    expect(later.marked).toEqual(['a']);
  });

  it('does not mark if the row dropped below half when the timer fires', () => {
    const result = run(
      [
        { type: 'VISIBILITY', id: 'a', ratio: 1, at: 0 },
        { type: 'DWELL_ELAPSED', id: 'a', ratio: 0.3, at: 1600 },
      ],
      ctx('default')
    );
    expect(result.marked).toEqual([]);
  });

  it('cancels when the row leaves the list', () => {
    const result = run(
      [
        { type: 'VISIBILITY', id: 'a', ratio: 1, at: 0 },
        { type: 'ROW_LEFT_LIST', id: 'a' },
        { type: 'DWELL_ELAPSED', id: 'a', ratio: 1, at: 2000 },
      ],
      ctx('default')
    );
    expect(result.marked).toEqual([]);
  });

  it('selecting never marks seen, even after a long selection', () => {
    const result = run(
      [
        { type: 'SELECT', id: 'a' },
        { type: 'DWELL_ELAPSED', id: 'a', ratio: 0, at: 10000 },
      ],
      ctx('default')
    );
    expect(result.marked).toEqual([]);
  });

  it('opening the announcement or the sheet marks seen, without duplicates', () => {
    expect(run([{ type: 'OPEN_ANNOUNCEMENT', id: 'a' }], ctx('default')).marked).toEqual(['a']);
    expect(run([{ type: 'OPEN_SHEET', id: 'a' }], ctx('default')).marked).toEqual(['a']);
    expect(run([{ type: 'OPEN_SHEET', id: 'a' }], ctx('default', ['a'])).marked).toEqual([]);
  });

  it('tracks rows independently', () => {
    const result = run(
      [
        { type: 'VISIBILITY', id: 'a', ratio: 1, at: 0 },
        { type: 'VISIBILITY', id: 'b', ratio: 1, at: 1000 },
        { type: 'DWELL_ELAPSED', id: 'a', ratio: 1, at: 1500 },
        { type: 'DWELL_ELAPSED', id: 'b', ratio: 1, at: 2000 },
      ],
      ctx('default')
    );
    expect(result.marked).toEqual(['a']);
  });
});

describe('état « aucune mission » et lien « Voir la fiche »', () => {
  it('uses the design copy for « Aucune mission trouvée »', () => {
    expect(EMPTY_STATE_CONTENT.emptyAll).toEqual({
      title: 'Aucune mission trouvée',
      text: "Le dernier scan n'a trouvé aucune mission qui correspond à tes critères. Ajuste-les, ou relance un scan plus tard.",
      primaryAction: 'Vérifier mes critères',
      secondaryAction: 'Relancer le scan',
      showsLastScanHeader: true,
    });
  });

  it('never contains a percentage or a score out of 100', () => {
    for (const content of Object.values(EMPTY_STATE_CONTENT)) {
      for (const text of Object.values(content)) {
        if (typeof text === 'string') {
          expect(text).not.toMatch(/%|\/\s*100/);
        }
      }
    }
  });

  it('places « Voir la fiche » after S and X in the tab order', () => {
    expect(WHY_BLOCK_TAB_ORDER).toEqual(['openAnnouncement', 'follow', 'dismiss', 'viewSheet']);
    expect(VIEW_SHEET_LINK).toMatchObject({
      label: 'Voir la fiche',
      placement: 'afterDismiss',
      align: 'right',
      color: '#0a56c9',
      icon: false,
      minTargetPx: 24,
    });
  });
});
