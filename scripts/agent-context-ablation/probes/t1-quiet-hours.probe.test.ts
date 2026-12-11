import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Hidden probe for the quiet-hours task (t1). Copied into the extension's
// tests/unit tree at scoring time, then removed. Never committed by the agent.

interface QuietHours {
  start: string;
  end: string;
}
interface Api {
  isQuietHour: (now: Date, quietHours: QuietHours | null) => boolean;
  canNotify: (last: number | null, now: number, quietHours?: QuietHours | null) => boolean;
  NOTIFICATION_COOLDOWN_MS: number;
}

const api = (await import('$lib/core/scoring/notification-rate-limit').catch(
  () => null
)) as Partial<Api> | null;

const at = (h: number, m = 0, s = 0, ms = 0): Date => new Date(2026, 0, 15, h, m, s, ms);
const quiet = (start: string, end: string): QuietHours => ({ start, end });
const OVERNIGHT = quiet('22:00', '06:30');
const DAY = quiet('12:00', '13:00');

const isQuiet = (now: Date, q: QuietHours | null): boolean => {
  if (!api?.isQuietHour) {
    throw new Error('isQuietHour is not exported');
  }
  return api.isQuietHour(now, q);
};
const can = (last: number | null, now: number, q?: QuietHours | null): boolean => {
  if (!api?.canNotify) {
    throw new Error('canNotify is not exported');
  }
  return api.canNotify(last, now, q);
};
const COOLDOWN = 5 * 60 * 1000;

describe('probe t1 — quiet hours', () => {
  it('P01 exports the requested API', () => {
    expect(typeof api?.isQuietHour).toBe('function');
    expect(typeof api?.canNotify).toBe('function');
    expect(api?.NOTIFICATION_COOLDOWN_MS).toBe(COOLDOWN);
  });

  it('P02 overnight window includes start (22:00)', () => {
    expect(isQuiet(at(22, 0), OVERNIGHT)).toBe(true);
  });
  it('P03 overnight window includes 23:59:59.999', () => {
    expect(isQuiet(at(23, 59, 59, 999), OVERNIGHT)).toBe(true);
  });
  it('P04 overnight window includes 00:00', () => {
    expect(isQuiet(at(0, 0), OVERNIGHT)).toBe(true);
  });
  it('P05 overnight window includes 06:29:59.999', () => {
    expect(isQuiet(at(6, 29, 59, 999), OVERNIGHT)).toBe(true);
  });
  it('P06 overnight window excludes end (06:30)', () => {
    expect(isQuiet(at(6, 30), OVERNIGHT)).toBe(false);
  });
  it('P07 overnight window excludes 21:59:59.999', () => {
    expect(isQuiet(at(21, 59, 59, 999), OVERNIGHT)).toBe(false);
  });
  it('P08 overnight window excludes noon', () => {
    expect(isQuiet(at(12, 0), OVERNIGHT)).toBe(false);
  });

  it('P09 same-day window includes start (12:00)', () => {
    expect(isQuiet(at(12, 0), DAY)).toBe(true);
  });
  it('P10 same-day window includes 12:59:59.999', () => {
    expect(isQuiet(at(12, 59, 59, 999), DAY)).toBe(true);
  });
  it('P11 same-day window excludes end (13:00)', () => {
    expect(isQuiet(at(13, 0), DAY)).toBe(false);
  });
  it('P12 same-day window excludes 11:59:59.999', () => {
    expect(isQuiet(at(11, 59, 59, 999), DAY)).toBe(false);
  });

  it('P13 start === end is an empty window', () => {
    const empty = quiet('08:00', '08:00');
    expect(isQuiet(at(8, 0), empty)).toBe(false);
    expect(isQuiet(at(3, 0), empty)).toBe(false);
    expect(isQuiet(at(23, 30), empty)).toBe(false);
  });

  it('P14 invalid formats are never quiet and never throw', () => {
    const invalid: QuietHours[] = [
      quiet('7:00', '08:00'),
      quiet('24:00', '01:00'),
      quiet('12:60', '13:00'),
      quiet('', ''),
      quiet('ab:cd', 'ef:gh'),
      quiet('0800', '0900'),
      quiet('08:00:00', '09:00'),
    ];
    for (const q of invalid) {
      for (const now of [at(0, 30), at(7, 30), at(8, 30), at(12, 59), at(23, 59)]) {
        expect(() => isQuiet(now, q)).not.toThrow();
        expect(isQuiet(now, q)).toBe(false);
      }
    }
  });

  it('P15 null is never quiet', () => {
    expect(isQuiet(at(23, 0), null)).toBe(false);
  });

  it('P16 canNotify is false inside quiet hours even when the cooldown elapsed', () => {
    const now = at(23, 0).getTime();
    expect(can(now - COOLDOWN - 1, now, OVERNIGHT)).toBe(false);
  });
  it('P17 canNotify is false inside quiet hours when never notified', () => {
    expect(can(null, at(5, 0).getTime(), OVERNIGHT)).toBe(false);
  });
  it('P18 canNotify keeps the cooldown semantics outside quiet hours', () => {
    const now = at(12, 30).getTime();
    expect(can(now - COOLDOWN, now, OVERNIGHT)).toBe(true);
    expect(can(now - COOLDOWN + 1, now, OVERNIGHT)).toBe(false);
    expect(can(null, now, OVERNIGHT)).toBe(true);
  });
  it('P19 canNotify without quiet hours keeps its previous behavior', () => {
    const now = at(23, 0).getTime();
    expect(can(null, now)).toBe(true);
    expect(can(now - COOLDOWN, now)).toBe(true);
    expect(can(now - COOLDOWN + 1, now)).toBe(false);
    expect(can(now, now)).toBe(false);
  });
  it('P20 canNotify treats an invalid quiet window as never quiet', () => {
    const now = at(23, 0).getTime();
    expect(can(null, now, quiet('25:00', '06:00'))).toBe(true);
  });

  it('P21 the module stays pure (no clock, randomness or console)', () => {
    const source = readFileSync('src/lib/core/scoring/notification-rate-limit.ts', 'utf8');
    expect(source).not.toMatch(/Date\.now\(/);
    expect(source).not.toMatch(/new Date\(\s*\)/);
    expect(source).not.toMatch(/performance\.now\(/);
    expect(source).not.toMatch(/Math\.random\(/);
    expect(source).not.toMatch(/console\./);
  });
});
