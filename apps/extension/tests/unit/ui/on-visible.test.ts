import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DWELL_INTERSECTION_RATIO,
  DWELL_THRESHOLD_MS,
} from '../../../src/lib/core/feed/mission-arrival-queue';
import { onVisible, __resetOnVisibleSharedObserver } from '../../../src/ui/actions/on-visible';

class MockObserver {
  static instances: MockObserver[] = [];
  callback: IntersectionObserverCallback;
  elements: Element[] = [];
  pending: IntersectionObserverEntry[] = [];
  options?: IntersectionObserverInit;

  constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = cb;
    this.options = options;
    MockObserver.instances.push(this);
  }

  observe(el: Element) {
    this.elements.push(el);
  }

  unobserve(el: Element) {
    this.elements = this.elements.filter((entry) => entry !== el);
  }

  disconnect() {
    this.elements = [];
  }

  queue(target: Element, intersectionRatio: number) {
    this.pending.push({
      target,
      isIntersecting: intersectionRatio > 0,
      intersectionRatio,
    } as IntersectionObserverEntry);
  }

  takeRecords() {
    return this.pending.splice(0);
  }

  trigger({
    isIntersecting,
    intersectionRatio,
  }: {
    isIntersecting: boolean;
    intersectionRatio: number;
  }) {
    // Shared observer: dispatch one entry per observed element, each with its
    // own target, mirroring the real IntersectionObserver behavior.
    this.callback(
      this.elements.map(
        (target) => ({ isIntersecting, intersectionRatio, target }) as IntersectionObserverEntry
      ),
      this as unknown as IntersectionObserver
    );
  }
}

describe('onVisible', () => {
  beforeEach(() => {
    MockObserver.instances = [];
    __resetOnVisibleSharedObserver();
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    vi.stubGlobal('IntersectionObserver', MockObserver);
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('emits elapsed only after continuous visibility reaches the dwell threshold', () => {
    const el = document.body.appendChild(document.createElement('div'));
    const onSignal = vi.fn();
    const action = onVisible(el, { onSignal });
    const observer = MockObserver.instances[0];

    expect(observer.options?.threshold).toBe(0.5);
    expect(DWELL_THRESHOLD_MS).toBe(1500);

    observer.trigger({ isIntersecting: true, intersectionRatio: DWELL_INTERSECTION_RATIO });
    expect(onSignal).toHaveBeenCalledWith({ type: 'started', at: 1_000, ratio: 0.5 });

    vi.advanceTimersByTime(DWELL_THRESHOLD_MS - 1);
    expect(onSignal).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'elapsed' }));

    vi.advanceTimersByTime(1);
    expect(onSignal).toHaveBeenCalledWith({
      type: 'elapsed',
      at: 1_000 + DWELL_THRESHOLD_MS,
      ratio: 0.5,
    });
    expect(observer.elements).not.toContain(el);

    action.destroy();
  });

  it('drains late intersections for every row before completing a dwell', () => {
    const first = document.body.appendChild(document.createElement('div'));
    const second = document.body.appendChild(document.createElement('div'));
    const firstSignal = vi.fn();
    const secondSignal = vi.fn();
    onVisible(first, { onSignal: firstSignal });
    onVisible(second, { onSignal: secondSignal });
    const observer = MockObserver.instances[0];
    observer.trigger({ isIntersecting: true, intersectionRatio: 0.8 });
    vi.advanceTimersByTime(DWELL_THRESHOLD_MS - 1);
    observer.queue(first, 0.49);
    observer.queue(second, 0.2);
    vi.advanceTimersByTime(1);

    for (const signal of [firstSignal, secondSignal]) {
      expect(signal).toHaveBeenLastCalledWith({ type: 'cancelled', at: 2_500 });
      expect(signal).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'elapsed' }));
    }
  });

  it('requires a fresh dwell after a queued drop and re-entry', () => {
    const el = document.body.appendChild(document.createElement('div'));
    const onSignal = vi.fn();
    onVisible(el, { onSignal });
    const observer = MockObserver.instances[0];
    observer.trigger({ isIntersecting: true, intersectionRatio: 0.8 });
    observer.queue(el, 0.49);
    observer.queue(el, 0.6);

    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);
    expect(onSignal.mock.calls.map(([signal]) => signal.type)).toEqual([
      'started',
      'cancelled',
      'started',
    ]);
    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);
    expect(onSignal).toHaveBeenLastCalledWith({ type: 'elapsed', at: 4_000, ratio: 0.6 });
  });

  it('cancels when a row is disconnected before the timer fires', () => {
    const el = document.body.appendChild(document.createElement('div'));
    const onSignal = vi.fn();
    onVisible(el, { onSignal });
    MockObserver.instances[0].trigger({ isIntersecting: true, intersectionRatio: 0.8 });
    el.remove();
    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);

    expect(onSignal).toHaveBeenLastCalledWith({ type: 'cancelled', at: 2_500 });
    expect(onSignal).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'elapsed' }));
  });

  it('cancels when the current viewport covers less than half the row before an update', () => {
    const el = document.body.appendChild(document.createElement('div'));
    const onSignal = vi.fn();
    onVisible(el, { onSignal });
    MockObserver.instances[0].trigger({ isIntersecting: true, intersectionRatio: 0.8 });
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -51, 100, 100));
    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);

    expect(onSignal).toHaveBeenLastCalledWith({ type: 'cancelled', at: 2_500 });
    expect(onSignal).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'elapsed' }));
  });

  it.each([
    { visible: 49, expected: { type: 'cancelled', at: 2_500 } },
    { visible: 50, expected: { type: 'elapsed', at: 2_500, ratio: 0.5 } },
    { visible: 100, expected: { type: 'elapsed', at: 2_500, ratio: 0.8 } },
  ])(
    'emits $expected.type when the scroller shows $visible% before an observer update',
    ({ visible, expected }) => {
      const scroller = document.body.appendChild(document.createElement('div'));
      scroller.style.overflowY = 'auto';
      vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 100, 200));
      const row = scroller.appendChild(document.createElement('div'));
      const onSignal = vi.fn();
      onVisible(row, { onSignal });
      MockObserver.instances[0].trigger({ isIntersecting: true, intersectionRatio: 0.8 });

      vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, visible, 100, 100));
      vi.advanceTimersByTime(DWELL_THRESHOLD_MS);

      expect(onSignal.mock.calls.map(([signal]) => signal)).toEqual([
        { type: 'started', at: 1_000, ratio: 0.8 },
        expected,
      ]);
    }
  );

  it('combines horizontal clipping at the outer padding box with vertical scrolling', () => {
    const outer = document.body.appendChild(document.createElement('div'));
    outer.style.overflow = 'clip';
    vi.spyOn(outer, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 200));
    Object.defineProperties(outer, {
      clientLeft: { value: 10 },
      clientWidth: { value: 80 },
      clientHeight: { value: 200 },
    });
    const inner = outer.appendChild(document.createElement('div'));
    inner.style.overflowY = 'auto';
    vi.spyOn(inner, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 40, 100, 160));
    const row = inner.appendChild(document.createElement('div'));
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    const onSignal = vi.fn();
    onVisible(row, { onSignal });
    MockObserver.instances[0].trigger({ isIntersecting: true, intersectionRatio: 0.8 });

    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);

    // 80% of the width and 60% of the height leave only 48% visible.
    expect(onSignal).toHaveBeenLastCalledWith({ type: 'cancelled', at: 2_500 });
  });

  it('does not start below the required intersection ratio', () => {
    const el = document.createElement('div');
    const onSignal = vi.fn();
    onVisible(el, { onSignal });

    MockObserver.instances[0].trigger({
      isIntersecting: true,
      intersectionRatio: DWELL_INTERSECTION_RATIO - 0.01,
    });
    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);

    expect(onSignal).not.toHaveBeenCalled();
  });

  it('cancels the dwell when visibility drops before the threshold', () => {
    const el = document.createElement('div');
    const onSignal = vi.fn();
    onVisible(el, { onSignal });
    const observer = MockObserver.instances[0];

    observer.trigger({ isIntersecting: true, intersectionRatio: 0.8 });
    vi.advanceTimersByTime(700);
    observer.trigger({ isIntersecting: true, intersectionRatio: 0.49 });
    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);

    expect(onSignal).toHaveBeenCalledWith({ type: 'cancelled', at: 1_700 });
    expect(onSignal).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'elapsed' }));
  });

  it('clears an active dwell when destroyed', () => {
    const el = document.createElement('div');
    const onSignal = vi.fn();
    const action = onVisible(el, { onSignal });

    MockObserver.instances[0].trigger({ isIntersecting: true, intersectionRatio: 0.8 });
    action.destroy();
    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);

    expect(onSignal).toHaveBeenCalledWith({ type: 'cancelled', at: 1_000 });
    expect(onSignal).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'elapsed' }));
  });

  it('does not observe or signal when disabled', () => {
    const el = document.createElement('div');
    const onSignal = vi.fn();
    onVisible(el, { disabled: true, onSignal });

    expect(MockObserver.instances[0].elements).toEqual([]);
    vi.advanceTimersByTime(DWELL_THRESHOLD_MS);
    expect(onSignal).not.toHaveBeenCalled();
  });

  it('shares a single observer across instances while keeping dwell per node (DAO #181)', () => {
    const elA = document.createElement('div');
    const elB = document.createElement('div');
    const signalA = vi.fn();
    const signalB = vi.fn();
    const actionA = onVisible(elA, { onSignal: signalA });
    const actionB = onVisible(elB, { onSignal: signalB });

    // One observer for the whole feed, both nodes observed.
    expect(MockObserver.instances).toHaveLength(1);
    const observer = MockObserver.instances[0];
    expect(observer.elements).toEqual([elA, elB]);

    observer.trigger({ isIntersecting: true, intersectionRatio: DWELL_INTERSECTION_RATIO });
    expect(signalA).toHaveBeenCalledWith({ type: 'started', at: 1_000, ratio: 0.5 });
    expect(signalB).toHaveBeenCalledWith({ type: 'started', at: 1_000, ratio: 0.5 });

    // Destroying one card only unobserves that card — the observer survives.
    actionA.destroy(); // emits 'cancelled' for A (active dwell), by design.
    expect(observer.elements).toEqual([elB]);
    const aCancelledAfterDestroy = signalA.mock.calls.filter(
      ([signal]) => (signal as { type: string }).type === 'cancelled'
    ).length;

    // The next shared-observer dispatch must not touch the destroyed card.
    observer.trigger({ isIntersecting: false, intersectionRatio: 0 });
    expect(signalB).toHaveBeenCalledWith({ type: 'cancelled', at: 1_000 });
    expect(
      signalA.mock.calls.filter(([signal]) => (signal as { type: string }).type === 'cancelled')
    ).toHaveLength(aCancelledAfterDestroy);

    actionB.destroy();
  });
});
