import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import type { PanelSelectionEvent } from '$lib/core/panel';
import { generateMockMissions } from '../../fixtures/large-dataset';
import SelectionFeed from './fixtures/SelectionFeed.svelte';

function setup() {
  const data = generateMockMissions(45);
  const options = {
    hidden: () => false,
    searchActive: () => false,
    clearSearch: vi.fn(),
    openAnnouncement: vi.fn(),
    openSheet: vi.fn(),
    follow: vi.fn(),
    toggleHidden: vi.fn(),
    reveal: vi.fn(),
  };
  const target = document.createElement('div');
  document.body.append(target);
  const component = mount(SelectionFeed, { target, props: { initial: data, options } });
  flushSync();
  const list = target.querySelector<HTMLElement>('[role=listbox]')!;
  const rows = () => [...target.querySelectorAll<HTMLElement>('[role=option]')];
  const key = (action: PanelSelectionEvent) => {
    component.selection.keydown(new KeyboardEvent('keydown', { cancelable: true }), action);
    flushSync();
  };
  list.focus();
  return { data, options, component, target, list, rows, key };
}

afterEach(() => document.body.replaceChildren());

describe('VirtualMissionFeed selection', () => {
  it('owns only mounted options and moves a single sibling region between batches', async () => {
    const { component, target, list, rows, key, options } = setup();
    function checkOwnership(index: number, count: number) {
      const mounted = rows();
      expect(mounted).toHaveLength(count);
      expect(list.getAttribute('aria-owns')?.split(' ')).toEqual(mounted.map((el) => el.id));
      expect(list.getAttribute('aria-activedescendant')).toBe(mounted[index].id);
      expect(mounted.every((el) => el.tabIndex === -1)).toBe(true);
    }
    checkOwnership(0, 20);
    rows()[19].click();
    flushSync();
    checkOwnership(19, 20);
    key({ type: 'KEY_MOVE', move: 'down' });
    checkOwnership(20, 40);
    key({ type: 'KEY_MOVE', move: 'end' });
    checkOwnership(44, 45);
    expect(target.querySelectorAll('[aria-selected=true]')).toHaveLength(1);
    expect(target.querySelectorAll('[aria-controls]')).toHaveLength(1);
    const region = target.querySelector('[role=region]')!;
    expect(list.contains(region)).toBe(false);
    expect(region.previousElementSibling).toBe(rows()[44]);
    expect(rows()[44].getAttribute('aria-controls')).toBe(region.id);
    expect(options.openSheet).not.toHaveBeenCalled();
    expect(options.openAnnouncement).not.toHaveBeenCalled();
    key({ type: 'KEY_SPACE' });
    expect(target.querySelector('[role=region], [aria-controls]')).toBeNull();
    await unmount(component);
  });

  it('defers an unfocused cursor beyond the first batch until the list receives focus', async () => {
    const { data, component, list, rows } = setup();
    list.blur();
    component.replace([...data.slice(1), data[0]]);
    flushSync();
    expect(rows()).toHaveLength(20);
    expect(list.hasAttribute('aria-activedescendant')).toBe(false);
    list.focus();
    flushSync();
    expect(rows()).toHaveLength(45);
    expect(list.getAttribute('aria-activedescendant')).toBe(rows()[44].id);
    await unmount(component);
  });

  it('dispatches two-step Enter only for the list and reconciles a disappearing selection', async () => {
    const { data, component, key, options, target } = setup();
    key({ type: 'KEY_MOVE', move: 'down' });
    key({ type: 'KEY_ENTER' });
    key({ type: 'KEY_ENTER', repeat: true });
    expect(options.openAnnouncement).not.toHaveBeenCalled();
    key({ type: 'KEY_ENTER' });
    expect(options.openAnnouncement).toHaveBeenCalledExactlyOnceWith(data[1]);
    expect(component.selection.state.phase).toBe('announced');
    key({ type: 'KEY_MOVE', move: 'down' });
    expect(component.selection.state.phase).toBe('explained');
    const sheet = target.querySelector<HTMLButtonElement>('[role=link]')!;
    sheet.focus();
    key({ type: 'KEY_ENTER' });
    expect(options.openAnnouncement).toHaveBeenCalledTimes(1);
    sheet.click();
    expect(options.openSheet).toHaveBeenCalledExactlyOnceWith(data[2]);
    component.replace(data.filter((_, index) => index !== 2));
    flushSync();
    expect(component.selection.state).toMatchObject({ activeId: data[3].id, selectedId: null });
    expect(options.reveal).toHaveBeenLastCalledWith(true);
    await unmount(component);
  });

  it('shares loaded and planned tracking guards between S and the follow button', async () => {
    const { data, component, key, options, target } = setup();
    component.updateTracking(false);
    key({ type: 'KEY_FOLLOW' });
    key({ type: 'KEY_ENTER' });
    const follow = target.querySelector<HTMLButtonElement>('[data-why-control=follow]')!;
    expect(follow.disabled).toBe(true);
    component.updateTracking(true, {
      missionId: data[0].id,
      currentStatus: 'detected',
      nextActionAt: '2027-01-25',
      history: [],
      generatedAssetIds: [],
      userRating: null,
      notes: '',
    });
    key({ type: 'KEY_FOLLOW' });
    expect(follow.disabled).toBe(true);
    expect(follow.textContent).toContain('Suivie');
    component.updateTracking(true);
    key({ type: 'KEY_FOLLOW', repeat: true });
    expect(options.follow).not.toHaveBeenCalled();
    expect(follow.disabled).toBe(false);
    key({ type: 'KEY_FOLLOW' });
    expect(options.follow).toHaveBeenCalledExactlyOnceWith(data[0].id);
    await unmount(component);
  });
});
