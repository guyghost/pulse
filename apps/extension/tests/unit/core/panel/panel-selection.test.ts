import { describe, expect, it } from 'vitest';
import {
  initialPanelSelection,
  reconcileList,
  reducePanelSelection,
  type FocusZone,
  type PanelSelectionContext,
  type PanelSelectionEvent,
  type PanelSelectionState,
} from '$lib/core/panel';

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

function run(
  state: PanelSelectionState,
  events: PanelSelectionEvent[],
  context: PanelSelectionContext = ctx()
) {
  let current = state;
  const effects = [];
  for (const event of events) {
    const result = reducePanelSelection(current, event, context);
    current = result.state;
    effects.push(...result.effects);
  }
  return { state: current, effects };
}

const start = () => initialPanelSelection(IDS);

describe('panel selection — two-step Enter', () => {
  it('starts browsing on the first row, nothing selected', () => {
    expect(start()).toEqual({
      phase: 'browsing',
      segment: 'toReview',
      activeId: 'a',
      selectedId: null,
    });
    expect(initialPanelSelection([]).activeId).toBeNull();
  });

  it('first Enter selects and opens the block, second Enter opens the announcement', () => {
    const first = run(start(), [{ type: 'KEY_ENTER' }]);
    expect(first.state).toMatchObject({ phase: 'explained', selectedId: 'a', activeId: 'a' });
    expect(first.effects).toEqual([]);

    const second = run(first.state, [{ type: 'KEY_ENTER' }]);
    expect(second.state.phase).toBe('announced');
    expect(second.effects).toEqual([{ type: 'OPEN_ANNOUNCEMENT', id: 'a' }]);

    const third = run(second.state, [{ type: 'KEY_ENTER' }]);
    expect(third.effects).toEqual([{ type: 'OPEN_ANNOUNCEMENT', id: 'a' }]);
  });

  it('ignores auto-repeat on the second Enter so a held key never opens the announcement', () => {
    const first = run(start(), [{ type: 'KEY_ENTER' }]);
    const repeated = run(first.state, [{ type: 'KEY_ENTER', repeat: true }]);
    expect(repeated.state.phase).toBe('explained');
    expect(repeated.effects).toEqual([]);
  });

  it('click selects and opens the block; clicking the selected row keeps it open', () => {
    const clicked = run(start(), [{ type: 'ROW_CLICK', id: 'b' }]);
    expect(clicked.state).toMatchObject({ phase: 'explained', selectedId: 'b', activeId: 'b' });
    const again = run(clicked.state, [{ type: 'ROW_CLICK', id: 'b' }]);
    expect(again.state.phase).toBe('explained');
    const unknown = run(clicked.state, [{ type: 'ROW_CLICK', id: 'zz' }]);
    expect(unknown.state).toEqual(clicked.state);
  });

  it('Enter on a block control activates that control instead of opening the announcement', () => {
    const selected = run(start(), [{ type: 'KEY_ENTER' }]).state;
    const cases: Array<[FocusZone, unknown]> = [
      [
        { kind: 'whyControl', control: 'follow' },
        { type: 'FOLLOW', id: 'a' },
      ],
      [
        { kind: 'whyControl', control: 'dismiss' },
        { type: 'DISMISS', id: 'a' },
      ],
      [
        { kind: 'whyControl', control: 'viewSheet' },
        { type: 'OPEN_DETAIL_SHEET', id: 'a' },
      ],
      [
        { kind: 'whyControl', control: 'openAnnouncement' },
        { type: 'OPEN_ANNOUNCEMENT', id: 'a' },
      ],
    ];
    for (const [focus, effect] of cases) {
      const result = run(selected, [{ type: 'KEY_ENTER' }], ctx({ focus }));
      expect(result.effects).toEqual([effect]);
    }
    const follow = run(
      selected,
      [{ type: 'KEY_ENTER' }],
      ctx({ focus: { kind: 'whyControl', control: 'follow' } })
    );
    expect(follow.state.phase).toBe('explained');
  });

  it('Space toggles the block without ever opening the announcement', () => {
    const opened = run(start(), [{ type: 'KEY_SPACE' }]);
    expect(opened.state.phase).toBe('explained');
    const closed = run(opened.state, [{ type: 'KEY_SPACE' }]);
    expect(closed.state).toMatchObject({ phase: 'browsing', selectedId: null, activeId: 'a' });
    expect([...opened.effects, ...closed.effects]).toEqual([{ type: 'FOCUS_LIST', id: 'a' }]);
  });
});

describe('panel selection — moving', () => {
  it('arrows move the cursor only while browsing', () => {
    const moved = run(start(), [{ type: 'KEY_MOVE', move: 'down' }]);
    expect(moved.state).toMatchObject({ phase: 'browsing', activeId: 'b', selectedId: null });
  });

  it('with the block open, arrows move the selection and reset the two-step Enter', () => {
    const announced = run(start(), [{ type: 'KEY_ENTER' }, { type: 'KEY_ENTER' }]).state;
    const moved = run(announced, [{ type: 'KEY_MOVE', move: 'down' }]);
    expect(moved.state).toMatchObject({ phase: 'explained', selectedId: 'b', activeId: 'b' });
    const enter = run(moved.state, [{ type: 'KEY_ENTER' }]);
    expect(enter.effects).toEqual([{ type: 'OPEN_ANNOUNCEMENT', id: 'b' }]);
  });

  it('does not wrap at the ends; Home and End jump', () => {
    expect(run(start(), [{ type: 'KEY_MOVE', move: 'up' }]).state.activeId).toBe('a');
    expect(run(start(), [{ type: 'KEY_MOVE', move: 'end' }]).state.activeId).toBe('c');
    const end = run(start(), [
      { type: 'KEY_MOVE', move: 'end' },
      { type: 'KEY_MOVE', move: 'down' },
    ]);
    expect(end.state.activeId).toBe('c');
    expect(run(end.state, [{ type: 'KEY_MOVE', move: 'home' }]).state.activeId).toBe('a');
  });

  it('ignores list keys when focus is not on the list', () => {
    const state = start();
    for (const focus of [
      { kind: 'other' },
      { kind: 'editable' },
      { kind: 'modal' },
    ] as FocusZone[]) {
      expect(run(state, [{ type: 'KEY_MOVE', move: 'down' }], ctx({ focus })).state).toEqual(state);
    }
    expect(run(state, [{ type: 'KEY_ENTER' }], ctx({ focus: { kind: 'modal' } })).state).toEqual(
      state
    );
  });
});

describe('panel selection — Escape layers', () => {
  it('closes the block first and returns focus to the row', () => {
    const selected = run(start(), [{ type: 'ROW_CLICK', id: 'b' }]).state;
    const result = run(selected, [{ type: 'KEY_ESCAPE' }], ctx({ searchActive: true }));
    expect(result.state).toMatchObject({ phase: 'browsing', selectedId: null, activeId: 'b' });
    expect(result.effects).toEqual([{ type: 'FOCUS_LIST', id: 'b' }]);
  });

  it('closes the block when Escape is pressed from a block control', () => {
    const selected = run(start(), [{ type: 'KEY_ENTER' }]).state;
    const result = run(
      selected,
      [{ type: 'KEY_ESCAPE' }],
      ctx({ focus: { kind: 'whyControl', control: 'follow' } })
    );
    expect(result.state.phase).toBe('browsing');
  });

  it('then clears the search; modals handle their own Escape', () => {
    const search = run(start(), [{ type: 'KEY_ESCAPE' }], ctx({ searchActive: true }));
    expect(search.effects).toEqual([{ type: 'CLEAR_SEARCH' }]);
    const modal = run(start(), [{ type: 'KEY_ESCAPE' }], ctx({ focus: { kind: 'modal' } }));
    expect(modal.effects).toEqual([]);
    const typing = run(
      run(start(), [{ type: 'KEY_ENTER' }]).state,
      [{ type: 'KEY_ESCAPE' }],
      ctx({ focus: { kind: 'editable' }, searchActive: true })
    );
    expect(typing.effects).toEqual([{ type: 'CLEAR_SEARCH' }]);
    expect(typing.state.phase).toBe('explained');
    const emptySearch = run(
      typing.state,
      [{ type: 'KEY_ESCAPE' }],
      ctx({ focus: { kind: 'editable' }, searchActive: false })
    );
    expect(emptySearch.state.phase).toBe('browsing');
    expect(emptySearch.effects).toEqual([{ type: 'FOCUS_LIST', id: typing.state.activeId }]);
    expect(run(start(), [{ type: 'KEY_ESCAPE' }]).effects).toEqual([]);
  });
});

describe('panel selection — S / X and segments', () => {
  it('S and X act on the active mission, even without selection', () => {
    const moved = run(start(), [{ type: 'KEY_MOVE', move: 'down' }]).state;
    expect(run(moved, [{ type: 'KEY_FOLLOW' }]).effects).toEqual([{ type: 'FOLLOW', id: 'b' }]);
    expect(run(moved, [{ type: 'KEY_DISMISS' }]).effects).toEqual([{ type: 'DISMISS', id: 'b' }]);
    expect(
      run(moved, [{ type: 'KEY_FOLLOW' }], ctx({ focus: { kind: 'editable' } })).effects
    ).toEqual([]);
  });

  it('block buttons emit the same effects as S / X', () => {
    const selected = run(start(), [{ type: 'KEY_ENTER' }]).state;
    expect(run(selected, [{ type: 'WHY_CONTROL_ACTIVATE', control: 'dismiss' }]).effects).toEqual([
      { type: 'DISMISS', id: 'a' },
    ]);
    expect(run(start(), [{ type: 'WHY_CONTROL_ACTIVATE', control: 'dismiss' }]).effects).toEqual(
      []
    );
  });

  it('changing segment keeps the selection if still displayed, closes it otherwise', () => {
    const selected = run(start(), [{ type: 'ROW_CLICK', id: 'b' }]).state;
    const kept = reducePanelSelection(selected, { type: 'SEGMENT_CHANGE', segment: 'all' }, ctx());
    expect(kept.state).toMatchObject({ segment: 'all', phase: 'explained', selectedId: 'b' });
    const lost = reducePanelSelection(
      selected,
      { type: 'SEGMENT_CHANGE', segment: 'all' },
      ctx({ visibleIds: ['a', 'c'] })
    );
    expect(lost.state).toMatchObject({ segment: 'all', phase: 'browsing', selectedId: null });
  });
});

describe('panel selection — list changes', () => {
  it('after dismissing the selected row, the block closes and the cursor takes its place', () => {
    const selected = run(start(), [{ type: 'ROW_CLICK', id: 'b' }]).state;
    const next = reconcileList(selected, IDS, ['a', 'c']);
    expect(next).toMatchObject({ phase: 'browsing', selectedId: null, activeId: 'c' });
  });

  it('dismissing the last row moves the cursor to the new last row', () => {
    const selected = run(start(), [{ type: 'ROW_CLICK', id: 'c' }]).state;
    expect(reconcileList(selected, IDS, ['a', 'b']).activeId).toBe('b');
  });

  it('keeps the selection when the selected mission is still displayed', () => {
    const selected = run(start(), [{ type: 'ROW_CLICK', id: 'b' }]).state;
    expect(reconcileList(selected, IDS, ['x', 'a', 'b', 'c'])).toMatchObject({
      phase: 'explained',
      selectedId: 'b',
      activeId: 'b',
    });
  });

  it('empties cleanly', () => {
    const selected = run(start(), [{ type: 'ROW_CLICK', id: 'b' }]).state;
    expect(reconcileList(selected, IDS, [])).toMatchObject({
      phase: 'browsing',
      selectedId: null,
      activeId: null,
    });
  });

  it('LIST_CHANGED goes through the reducer', () => {
    const selected = run(start(), [{ type: 'ROW_CLICK', id: 'a' }]).state;
    const result = reducePanelSelection(
      selected,
      { type: 'LIST_CHANGED', previousIds: IDS },
      ctx({ visibleIds: ['b', 'c'] })
    );
    expect(result.state).toMatchObject({ phase: 'browsing', activeId: 'b' });
  });
});
