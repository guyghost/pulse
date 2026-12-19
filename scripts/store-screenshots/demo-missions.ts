/**
 * Demo catalogue for store captures.
 *
 * Missions come from the extension's existing parser-regression fixtures
 * (tests/fixtures/regression, the basic fixture of each platform), parsed by the same pure parsers the
 * product uses. The nine demo listings reuse these records with distinct
 * identities, dates, roles and rates. Only the extension assigns grades.
 *
 * Fixture client labels are rewritten here, after parsing, so the captures
 * never show company-shaped names or contact details. The shared fixtures and
 * the extension stay untouched.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { parseCherryPickMissions } from '../../apps/extension/src/lib/core/connectors/cherrypick-parser';
import { parseFreeWorkAPI } from '../../apps/extension/src/lib/core/connectors/freework-parser';
import { parseHiwayJSON } from '../../apps/extension/src/lib/core/connectors/hiway-json-parser';
import { parseLeHibouHTML } from '../../apps/extension/src/lib/core/connectors/lehibou-parser';
import type { Mission } from '../../apps/extension/src/lib/core/types/mission';
import type { UserProfile } from '../../apps/extension/src/lib/core/types/profile';

// The parser fixtures only need these two browser globals from jsdom.
const {
  JSDOM,
}: {
  JSDOM: new (html: string) => { window: Pick<typeof globalThis, 'DOMParser' | 'Node'> };
} = createRequire(import.meta.url)('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.DOMParser = dom.window.DOMParser;
globalThis.Node = dom.window.Node;

const FIXTURES = resolve(import.meta.dirname, '../../apps/extension/tests/fixtures/regression');

const HIWAY_BASE_URL = 'https://hiway-missions.fr';

export const DEMO_PLATFORMS = ['free-work', 'lehibou', 'hiway', 'cherry-pick'] as const;

export interface FieldAudit {
  readonly source: string;
  readonly field: 'title' | 'client' | 'description' | 'location';
  readonly found: string;
  readonly replaced: string | null;
}

export interface DemoCatalogue {
  readonly missions: Mission[];
  readonly profile: UserProfile;
  readonly audit: readonly FieldAudit[];
}

const CLIENT_PLACEHOLDERS: Record<string, string> = {
  'Société ABC': 'Client confidentiel',
  'Acme Corp': 'Scale-up fintech',
  'Tech SA': 'Client confidentiel',
};

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_PATTERN = /(?:\+33|0)[1-9](?:[\s.-]?\d{2}){4}/g;

function rewriteContacts(value: string): { value: string; replaced: boolean } {
  const next = value
    .replace(EMAIL_PATTERN, '[contact retiré]')
    .replace(PHONE_PATTERN, '[contact retiré]');
  return { value: next, replaced: next !== value };
}

const REDACTED_CONTACT = '[contact retiré]';

function approvedClient(found: string): string {
  const mapped = CLIENT_PLACEHOLDERS[found];
  if (mapped) {
    return mapped;
  }
  const redacted = rewriteContacts(found).value.trim();
  const leftover = redacted.split(REDACTED_CONTACT).join('').trim();
  if (redacted && !leftover) {
    return REDACTED_CONTACT;
  }
  throw new Error(
    `Fixture client ${JSON.stringify(found)} has no approved placeholder. Add one in the capture script before it can appear on a Store screenshot.`
  );
}

function sanitizeMission(mission: Mission, audit: FieldAudit[]): Mission {
  const next: Mission = { ...mission };
  const client = mission.client?.trim() ?? '';
  const approved = client ? approvedClient(client) : null;
  if (approved) {
    next.client = approved;
  }
  audit.push({
    source: mission.source,
    field: 'client',
    found: client,
    replaced: approved,
  });

  for (const field of ['title', 'description', 'location'] as const) {
    const found = mission[field] ?? '';
    if (!found) {
      audit.push({ source: mission.source, field, found: '', replaced: null });
      continue;
    }
    let value = found;
    let replaced = false;
    if (approved && client && value.includes(client)) {
      value = value.split(client).join(approved);
      replaced = true;
    }
    const contacts = rewriteContacts(value);
    value = contacts.value;
    replaced = replaced || contacts.replaced;
    if (field === 'title') {
      next.title = value;
    } else if (field === 'description') {
      next.description = value;
    } else {
      next.location = value;
    }
    audit.push({
      source: mission.source,
      field,
      found,
      replaced: replaced ? value : null,
    });
  }

  return next;
}

function readText(relativePath: string): string {
  return readFileSync(resolve(FIXTURES, relativePath), 'utf8');
}

function firstMission(missions: Mission[], source: string): Mission {
  const mission = missions[0];
  if (!mission) {
    throw new Error(`Regression fixture produced no ${source} mission.`);
  }
  return mission;
}

export function loadDemoCatalogue(): DemoCatalogue {
  const freeWork = firstMission(
    parseFreeWorkAPI(
      JSON.parse(readText('free-work/basic.json')),
      new Date('2026-03-11T12:00:00Z')
    ),
    'free-work'
  );
  const lehibou = firstMission(
    parseLeHibouHTML(readText('lehibou/basic.html'), new Date('2026-03-13T12:00:00Z')),
    'lehibou'
  );
  const hiway = firstMission(
    parseHiwayJSON(
      JSON.parse(readText('hiway/basic.json')),
      new Date('2026-03-15T12:00:00Z'),
      HIWAY_BASE_URL
    ),
    'hiway'
  );
  const cherryPickMissions = parseCherryPickMissions(
    JSON.parse(readText('cherry-pick/basic.json')),
    new Date('2026-03-15T12:00:00Z')
  );
  const cherryPick = firstMission(cherryPickMissions, 'cherry-pick');
  const audit: FieldAudit[] = [];
  const templates = new Map(
    [freeWork, lehibou, hiway, cherryPick].map(
      (mission) => [mission.source, sanitizeMission(mission, audit)] as const
    )
  );

  // The three freshest listings are unseen and eligible for the digest.
  const now = Date.now();
  function listing(
    source: Mission['source'],
    hoursAgo: number,
    title: string,
    stack: string[],
    tjm: number,
    location: string,
    remote: Mission['remote']
  ): Mission {
    const base = templates.get(source);
    if (!base) throw new Error(`Missing template for ${source}`);
    const id = `demo-${source}-${hoursAgo}`;
    const publishedAt = new Date(now - hoursAgo * 3_600_000).toISOString();
    return {
      ...base,
      id,
      externalId: id,
      url: `https://example.invalid/mission/${id}`,
      title,
      client: base.client ?? 'Client confidentiel',
      description: `${title} — ${stack.join(', ')}.`,
      stack,
      location,
      remote,
      tjm,
      tjmMin: tjm,
      tjmMax: tjm,
      startDate: null,
      publishedAt,
      scrapedAt: new Date(publishedAt),
    };
  }
  const missions = [
    listing(
      'hiway',
      1,
      'Dev React Senior',
      ['React', 'TypeScript', 'Node.js'],
      600,
      'Paris',
      'hybrid'
    ),
    listing('lehibou', 4, 'Expert Splunk', ['Splunk', 'Qualys'], 550, 'Paris', null),
    listing(
      'free-work',
      16,
      'Lead Svelte / TypeScript',
      ['Svelte', 'TypeScript'],
      620,
      'Lyon',
      'full'
    ),
    listing(
      'cherry-pick',
      28,
      'Architecte Frontend',
      ['React', 'GraphQL', 'Apollo'],
      650,
      'Lyon',
      'hybrid'
    ),
    listing(
      'hiway',
      42,
      'Fullstack Node / React',
      ['Node.js', 'React', 'Redis'],
      580,
      'Bordeaux',
      'full'
    ),
    listing(
      'lehibou',
      47,
      'Développeur Vue.js',
      ['Vue.js', 'TypeScript', 'Vite'],
      520,
      'Lille',
      'hybrid'
    ),
    listing(
      'free-work',
      54,
      'Développeur Angular',
      ['Angular', 'TypeScript'],
      480,
      'Nantes',
      'onsite'
    ),
    listing(
      'cherry-pick',
      60,
      'Développeur PHP',
      ['PHP', 'Symfony', 'React'],
      510,
      'Rennes',
      'full'
    ),
    listing('free-work', 70, 'Tech Lead Java / Kotlin', ['Java', 'Kotlin'], 640, 'Paris', 'hybrid'),
  ];
  const profile: UserProfile = {
    firstName: 'Alex',
    keywords: ['React', 'TypeScript', 'Node.js', 'Splunk', 'Qualys', 'Svelte'],
    tjmMin: 500,
    tjmMax: null,
    location: 'Paris',
    remote: 'hybrid',
    seniority: 'senior',
    jobTitle: 'Développeur React Senior',
    experiences: [],
    availability: null,
  };

  return { missions, profile, audit };
}

/** IndexedDB stores dates as strings. The extension deserializes them on read. */
export function serializeMissions(missions: readonly Mission[]) {
  return missions.map((mission) => ({
    ...mission,
    scrapedAt:
      mission.scrapedAt instanceof Date ? mission.scrapedAt.toISOString() : mission.scrapedAt,
  }));
}
