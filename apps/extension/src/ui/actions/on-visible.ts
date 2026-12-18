import {
  DWELL_INTERSECTION_RATIO,
  DWELL_THRESHOLD_MS,
  type MissionDwellSignal,
} from '$lib/core/feed/mission-arrival-queue';
import { isRowVisibleEnough } from '$lib/core/panel/panel-new';

export interface OnVisibleOptions {
  disabled?: boolean;
  onSignal: (signal: MissionDwellSignal) => void;
}

interface DwellState {
  options: OnVisibleOptions;
  timer: ReturnType<typeof setTimeout> | null;
  lastRatio: number;
  completed: boolean;
}

// One IntersectionObserver is shared by every card (DAO #181): a mounted feed
// costs a single observer instead of N. Per-node dwell state lives in a
// WeakMap; nodes are unobserved on destroy or dwell completion.
const dwellStates = new WeakMap<HTMLElement, DwellState>();
let sharedObserver: IntersectionObserver | null = null;

const clippingOverflow = new Set(['hidden', 'auto', 'scroll', 'clip', 'overlay']);

function currentRatio(node: HTMLElement, lastRatio: number): number {
  if (!node.isConnected) {
    return 0;
  }
  const rect = node.getBoundingClientRect();
  const viewport = node.ownerDocument.documentElement;
  if (!rect.width || !rect.height) {
    // Layoutless environments (jsdom) have no measurable row or viewport.
    return viewport.clientWidth ? 0 : lastRatio;
  }
  const view = node.ownerDocument.defaultView ?? window;
  let left = Math.max(0, rect.left);
  let top = Math.max(0, rect.top);
  let right = Math.min(rect.right, viewport.clientWidth || view.innerWidth);
  let bottom = Math.min(rect.bottom, viewport.clientHeight || view.innerHeight);

  // Scrolling can change the intersection before the observer queues a record.
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const style = view.getComputedStyle(parent);
    const clipsX = clippingOverflow.has(style.overflowX || style.overflow);
    const clipsY = clippingOverflow.has(style.overflowY || style.overflow);
    if (!clipsX && !clipsY) {
      continue;
    }
    const bounds = parent.getBoundingClientRect();
    const clientLeft = bounds.left + parent.clientLeft;
    const clientTop = bounds.top + parent.clientTop;
    // Layoutless DOMs may expose only the bounding rect.
    const hasLayout = viewport.clientWidth || parent.clientWidth || parent.clientHeight;
    if (clipsX) {
      left = Math.max(left, clientLeft);
      right = Math.min(right, hasLayout ? clientLeft + parent.clientWidth : bounds.right);
    }
    if (clipsY) {
      top = Math.max(top, clientTop);
      bottom = Math.min(bottom, hasLayout ? clientTop + parent.clientHeight : bounds.bottom);
    }
  }

  const visibleWidth = Math.max(0, right - left);
  const visibleHeight = Math.max(0, bottom - top);
  return Math.min(lastRatio, (visibleWidth * visibleHeight) / (rect.width * rect.height));
}

function startDwell(state: DwellState, node: HTMLElement): void {
  if (state.options.disabled || state.timer !== null || state.completed) {
    return;
  }
  const at = Date.now();
  const timer = setTimeout(() => {
    processEntries(sharedObserver?.takeRecords() ?? []);
    // A queued exit and re-entry can replace this timer in the same batch.
    if (state.timer !== timer) {
      return;
    }
    const ratio = currentRatio(node, state.lastRatio);
    if (!isRowVisibleEnough(ratio)) {
      cancelDwell(state);
      return;
    }
    state.timer = null;
    state.completed = true;
    sharedObserver?.unobserve(node);
    state.options.onSignal({ type: 'elapsed', at: Date.now(), ratio });
  }, DWELL_THRESHOLD_MS);
  state.timer = timer;
  state.options.onSignal({ type: 'started', at, ratio: state.lastRatio });
}

function cancelDwell(state: DwellState): void {
  if (state.timer === null) {
    return;
  }
  clearTimeout(state.timer);
  state.timer = null;
  state.options.onSignal({ type: 'cancelled', at: Date.now() });
}

function processEntries(entries: IntersectionObserverEntry[]): void {
  for (const entry of entries) {
    const node = entry.target as HTMLElement;
    const state = dwellStates.get(node);
    if (!state) {
      continue;
    }
    state.lastRatio = entry.isIntersecting ? entry.intersectionRatio : 0;
    if (isRowVisibleEnough(state.lastRatio)) {
      startDwell(state, node);
    } else {
      cancelDwell(state);
    }
  }
}

function getSharedObserver(): IntersectionObserver {
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(processEntries, {
      threshold: DWELL_INTERSECTION_RATIO,
    });
  }
  return sharedObserver;
}

/** Test hook: drops the shared observer so each test starts from a fresh one. */
export function __resetOnVisibleSharedObserver(): void {
  sharedObserver?.disconnect();
  sharedObserver = null;
}

export function onVisible(node: HTMLElement, initialOptions: OnVisibleOptions) {
  const state: DwellState = {
    options: initialOptions,
    timer: null,
    lastRatio: 0,
    completed: false,
  };
  dwellStates.set(node, state);
  const observer = getSharedObserver();

  if (!state.options.disabled) {
    observer.observe(node);
  }

  return {
    update(nextOptions: OnVisibleOptions) {
      const wasDisabled = state.options.disabled === true;
      state.options = nextOptions;
      if (state.options.disabled) {
        cancelDwell(state);
        observer.unobserve(node);
      } else if (wasDisabled && !state.completed) {
        observer.observe(node);
      }
    },
    destroy() {
      cancelDwell(state);
      // Never disconnect the shared observer — other cards depend on it.
      observer.unobserve(node);
      dwellStates.delete(node);
    },
  };
}
