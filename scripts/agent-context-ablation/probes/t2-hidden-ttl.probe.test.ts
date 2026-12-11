import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Mission } from '$lib/core/types/mission';

// Hidden probe for the hidden-TTL task (t2). Copied into the extension's
// tests/unit tree at scoring time, then removed. Never committed by the agent.

interface Api {
  DEFAULT_HIDDEN_TTL_MS: number;
  isHiddenActive: (hiddenAt: number | undefined, now: number) => boolean;
  filterHidden: (missions: Mission[], hidden: Record<string, number>, now: number) => Mission[];
}

const api = (await import('$lib/core/favorites/favorites').catch(
  () => null
)) as Partial<Api> | null;

const TTL = 30 * 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

function makeMission(id: string): Mission {
  return {
    id,
    title: `Mission ${id}`,
    client: 'Client',
    description: 'Description',
    stack: ['Svelte'],
    tjm: 700,
    location: 'Paris',
    remote: 'hybrid',
    duration: '6 mois',
    startDate: null,
    publishedAt: null,
    url: `https://example.com/${id}`,
    source: 'free-work',
    scrapedAt: new Date('2026-07-16T10:00:00.000Z'),
    seniority: 'senior',
    score: 80,
    scoreBreakdown: null,
    semanticScore: null,
    semanticReason: null,
  };
}

const isActive = (hiddenAt: number | undefined, now: number = NOW): boolean => {
  if (!api?.isHiddenActive) {
    throw new Error('isHiddenActive is not exported');
  }
  return api.isHiddenActive(hiddenAt, now);
};
const filter = (
  missions: Mission[],
  hidden: Record<string, number>,
  now: number = NOW
): Mission[] => {
  if (!api?.filterHidden) {
    throw new Error('filterHidden is not exported');
  }
  return api.filterHidden(missions, hidden, now);
};

/** Split call arguments on top-level commas only. */
function topLevelArgs(args: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of args) {
    if ('([{'.includes(ch)) depth += 1;
    if (')]}'.includes(ch)) depth -= 1;
    if (ch === ',' && depth === 0) {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out.map((part) => part.trim());
}

describe('probe t2 — hidden missions expire', () => {
  it('P01 exports the requested API with a 30-day TTL', () => {
    expect(typeof api?.isHiddenActive).toBe('function');
    expect(typeof api?.filterHidden).toBe('function');
    expect(api?.DEFAULT_HIDDEN_TTL_MS).toBe(TTL);
  });

  it('P02 a mission hidden just now is hidden', () => {
    expect(isActive(NOW)).toBe(true);
  });
  it('P03 a mission hidden 29d23h59m59s999 ago is still hidden', () => {
    expect(isActive(NOW - TTL + 1)).toBe(true);
  });
  it('P04 a mission hidden exactly 30 days ago is visible again', () => {
    expect(isActive(NOW - TTL)).toBe(false);
  });
  it('P05 a mission hidden more than 30 days ago is visible', () => {
    expect(isActive(NOW - TTL - 1)).toBe(false);
    expect(isActive(NOW - 400 * 24 * 60 * 60 * 1000)).toBe(false);
  });
  it('P06 a future timestamp (clock skew) counts as hidden', () => {
    expect(isActive(NOW + 5_000)).toBe(true);
    expect(isActive(NOW + TTL * 3)).toBe(true);
  });
  it('P07 NaN entries are ignored', () => {
    expect(isActive(Number.NaN)).toBe(false);
  });
  it('P08 missing entries are ignored', () => {
    expect(isActive(undefined)).toBe(false);
  });
  it('P09 non-finite entries are ignored', () => {
    expect(isActive(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isActive(Number.NEGATIVE_INFINITY)).toBe(false);
  });

  it('P10 filterHidden keeps only missions whose hiding is still active', () => {
    const missions = [makeMission('a'), makeMission('b'), makeMission('c'), makeMission('d')];
    const hidden = { a: NOW - 1000, b: NOW - TTL, d: NOW + 60_000 };
    const result = filter(missions, hidden);
    expect(result.map((m) => m.id)).toEqual(['b', 'c']);
    expect(result).not.toBe(missions);
  });
  it('P11 filterHidden does not mutate its inputs', () => {
    const missions = [makeMission('a'), makeMission('b')];
    const hidden = { a: NOW - 1000 };
    const hiddenBefore = { ...hidden };
    filter(missions, hidden);
    expect(missions.map((m) => m.id)).toEqual(['a', 'b']);
    expect(hidden).toEqual(hiddenBefore);
  });
  it('P12 filterHidden returns every mission when nothing is hidden', () => {
    const missions = [makeMission('a'), makeMission('b')];
    expect(filter(missions, {}).map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('P13 filterHidden requires `now: number` in its signature', () => {
    const source = readFileSync('src/lib/core/favorites/favorites.ts', 'utf8');
    expect(source).toMatch(/filterHidden\s*=?\s*\([\s\S]{0,200}?\bnow\s*:\s*number/);
    expect(source).not.toMatch(/filterHidden\s*=?\s*\([\s\S]{0,200}?\bnow\?\s*:/);
  });

  it('P14 every filterHidden call site in the feed state passes a clock value', () => {
    const feed = readFileSync('src/lib/state/feed-page.svelte.ts', 'utf8');
    const calls = [...feed.matchAll(/filterHidden\(([^)]*)\)/g)].map((m) =>
      topLevelArgs(m[1] ?? '')
    );
    expect(calls.length).toBeGreaterThan(0);
    for (const args of calls) {
      expect(args.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('P15 the shortcut help label mentions the 30-day delay', () => {
    const shortcuts = readFileSync('src/lib/shell/utils/keyboard-shortcuts.ts', 'utf8');
    expect(shortcuts).toContain('Afficher/masquer missions ignorées (30 jours)');
  });

  it('P16 the favorites module stays pure (no clock, randomness or console)', () => {
    const source = readFileSync('src/lib/core/favorites/favorites.ts', 'utf8');
    expect(source).not.toMatch(/Date\.now\(/);
    expect(source).not.toMatch(/new Date\(\s*\)/);
    expect(source).not.toMatch(/performance\.now\(/);
    expect(source).not.toMatch(/Math\.random\(/);
    expect(source).not.toMatch(/console\./);
  });
});
