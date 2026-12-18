/**
 * Contract of the « Pourquoi {note} ? » block: one short sentence per
 * criterion, in French, tutoiement, never a percentage nor a score out of 100.
 *
 * The letter of each criterion is `scoreToGrade(criteria.*)`, exactly as
 * MissionCard already displays it. Sentences describe facts (mission data vs
 * profile) and mirror the inputs the scoring actually used, so a sentence
 * never contradicts its letter. They never restate the score.
 */

import type { Mission, RemoteType } from '../types/mission';
import type { UserProfile } from '../types/profile';
import { scoreToGrade, type Grade } from '../types/score';
import { getMissionGrade, getMissionScore } from '../scoring/mission-grade';
import { matchLocation } from '../scoring/location-matching';
import { formatTJM } from '../utils/format';

export type WhyCriterion = 'skills' | 'tjm' | 'location' | 'workMode';

export const WHY_CRITERION_LABELS: Readonly<Record<WhyCriterion, string>> = {
  skills: 'Compétences',
  tjm: 'TJM',
  location: 'Localisation',
  workMode: 'Mode de travail',
};

export const WHY_CRITERION_ORDER: readonly WhyCriterion[] = [
  'skills',
  'tjm',
  'location',
  'workMode',
];

export interface WhyCriterionLine {
  readonly criterion: WhyCriterion;
  readonly label: string;
  readonly grade: Grade;
  readonly sentence: string;
}

interface WhyCommon {
  readonly title: string;
  readonly disclaimer: string | null;
  readonly semanticReason: string | null;
}

export type WhyExplanation =
  | (WhyCommon & {
      readonly kind: 'criteria';
      readonly lines: readonly WhyCriterionLine[];
      readonly disclaimer: string;
    })
  | (WhyCommon & {
      readonly kind: 'historical';
      readonly message: string;
      readonly disclaimer: string;
    })
  | (WhyCommon & {
      readonly kind: 'unrated';
      readonly message: string;
      readonly disclaimer: null;
    });

export const WHY_DISCLAIMER =
  "Note calculée à partir de ton profil et de l'annonce. À toi de juger le reste.";

export const WHY_HISTORICAL_MESSAGE =
  'Note historique conservée sans détail par critère. Relance un scan pour reconstruire les critères compétences, TJM, localisation et mode de travail.';

export const WHY_UNRATED_MESSAGE =
  "Cette mission n'a pas encore de note. Relance un scan pour la noter.";

/** « Pourquoi A ? », … ; unrated mission: « Pourquoi cette note ? ». */
export function whyTitle(grade: Grade | null): string {
  return grade === null ? 'Pourquoi cette note ?' : `Pourquoi ${grade} ?`;
}

export type WhyProfile = Pick<
  UserProfile,
  'keywords' | 'tjmMin' | 'tjmMax' | 'location' | 'remote'
>;

/**
 * Profile used when none is stored (cold start, read error): same neutral
 * values as the profile-impact fallback in feed-page (no keyword, no floor,
 * no location, any work mode).
 */
export const NEUTRAL_WHY_PROFILE: WhyProfile = {
  keywords: [],
  tjmMin: 0,
  tjmMax: null,
  location: '',
  remote: 'any',
};

// ---------------------------------------------------------------------------
// Hard constraint: no percentage, no score out of 100, anywhere in the block.
// ---------------------------------------------------------------------------

/** Normalizes Unicode compatibility forms and exotic spaces / slashes. */
function normalizeForCheck(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u00a0\u202f\u2000-\u200b]/g, ' ')
    .replace(/[\u2044\u2215\u29f8]/g, '/');
}

export function containsScoreFigure(text: string): boolean {
  const t = normalizeForCheck(text);
  return (
    /[%\u066a\u2030]/.test(t) ||
    /(?<!\p{L})pour\s*cent/iu.test(t) ||
    /\/\s*100(?!\d)/.test(t) ||
    /(?<!\p{L})sur\s*100(?!\d)/iu.test(t) ||
    /\bscore\b/i.test(t)
  );
}

const FALLBACK_SENTENCES: Readonly<Record<WhyCriterion, string>> = {
  skills: "Compétences de l'annonce à vérifier",
  tjm: 'TJM à vérifier',
  location: "Lieu de l'annonce à vérifier",
  workMode: 'Mode de travail à vérifier',
};

/** Last line of defence: a sentence carrying a score figure is replaced. */
export function guardSentence(criterion: WhyCriterion, sentence: string): string {
  return containsScoreFigure(sentence) ? FALLBACK_SENTENCES[criterion] : sentence;
}

/**
 * A semantic reason comes from a model. It is shown only if it does not
 * contain a percentage or a score out of 100. Shared with the detail sheet.
 */
export function safeSemanticReason(reason: unknown): string | null {
  if (typeof reason !== 'string') {
    return null;
  }
  const text = reason.trim();
  if (text.length === 0 || containsScoreFigure(text)) {
    return null;
  }
  return text;
}

// ---------------------------------------------------------------------------
// Sentences
// ---------------------------------------------------------------------------

const MAX_LISTED_SKILLS = 3;

/** Lists at most `budget` items, then « +n » (a count of items, not a score). */
function listSkills(items: readonly string[], budget: number): string {
  const shown = items.slice(0, Math.max(budget, 1));
  const rest = items.length - shown.length;
  const base = shown.join(', ');
  return rest > 0 ? `${base} +${rest}` : base;
}

/**
 * Skills — « React, TypeScript présents ».
 * Same matching as the scoring: truthy stack entries, lowercased, no trim,
 * profile has keywords iff the raw keywords array is non-empty.
 */
export function skillsSentence(
  missionStack: readonly string[],
  keywords: readonly string[]
): string {
  const stack = missionStack.filter((entry) => Boolean(entry));
  if (stack.length === 0) {
    return "Compétences non précisées dans l'annonce";
  }
  if (keywords.length === 0) {
    return `${listSkills(stack, MAX_LISTED_SKILLS)} — aucune compétence dans ton profil`;
  }
  const profile = new Set(keywords.filter((k) => Boolean(k)).map((k) => k.toLowerCase()));
  const present = stack.filter((entry) => profile.has(entry.toLowerCase()));
  const missing = stack.filter((entry) => !profile.has(entry.toLowerCase()));
  if (present.length === 0) {
    return `Aucune compétence de l'annonce dans ton profil (${listSkills(stack, MAX_LISTED_SKILLS)})`;
  }
  if (missing.length === 0) {
    return `${listSkills(present, MAX_LISTED_SKILLS)} ${present.length > 1 ? 'présents' : 'présent'}`;
  }
  // Global budget of three names, keeping one example of each group.
  const presentBudget = Math.min(present.length, Math.max(1, MAX_LISTED_SKILLS - 1));
  const missingBudget = Math.max(1, MAX_LISTED_SKILLS - presentBudget);
  return `${listSkills(present, presentBudget)} ${present.length > 1 ? 'présents' : 'présent'} ; ${listSkills(missing, missingBudget)} hors profil`;
}

const isRate = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

/**
 * TJM — « 600 €/j, au-dessus du plancher ». Amounts are rates, not scores.
 * The scoring only reads `mission.tjm`; a range without `tjm` is scored as
 * unknown, so the sentence says so instead of quoting the range.
 */
export function tjmSentence(
  mission: Pick<Mission, 'tjm'>,
  profile: Pick<WhyProfile, 'tjmMin' | 'tjmMax'>
): string {
  if (mission.tjm === null || !Number.isFinite(mission.tjm)) {
    return 'TJM non précisé, à vérifier';
  }
  const rate = mission.tjm;
  const amount = formatTJM(rate);
  const floor = isRate(profile.tjmMin) ? profile.tjmMin : null;
  const ceiling = isRate(profile.tjmMax) ? profile.tjmMax : null;
  if (floor === null && ceiling === null) {
    return `${amount} annoncé, pas de plancher dans ton profil`;
  }
  if (floor !== null && rate < floor) {
    return `${amount}, sous ton plancher`;
  }
  if (ceiling !== null && rate > ceiling) {
    return `${amount}, au-dessus de ton plafond`;
  }
  if (floor !== null && rate === floor) {
    return `${amount}, au niveau de ton plancher`;
  }
  if (floor !== null) {
    return `${amount}, au-dessus du plancher`;
  }
  return `${amount}, dans ta fourchette`;
}

/** Localisation — « Paris ». */
export function locationSentence(missionLocation: string | null, profileLocation: string): string {
  const mission = missionLocation?.trim() ?? '';
  const profile = profileLocation.trim();
  if (mission.length === 0) {
    return 'Lieu non précisé dans l’annonce';
  }
  if (profile.length === 0) {
    return mission;
  }
  switch (matchLocation(mission, profile)) {
    case 'exact':
    case 'synonym':
      return mission;
    case 'nearby':
      return `${mission}, dans ta zone`;
    case 'partial':
      return `${mission}, correspondance partielle avec ${profile}`;
    case 'none':
      return `${mission}, hors de ta zone (${profile})`;
  }
}

export const WORK_MODE_LABELS: Readonly<Record<RemoteType, string>> = {
  full: 'Remote',
  hybrid: 'Hybride',
  onsite: 'Sur site',
};

/** Mode de travail — « Hybride, tu préfères le remote ». */
export function workModeSentence(
  missionRemote: RemoteType | null,
  profileRemote: RemoteType | 'any'
): string {
  if (missionRemote === null) {
    return 'Mode de travail non précisé dans l’annonce';
  }
  const label = WORK_MODE_LABELS[missionRemote];
  if (profileRemote === 'any') {
    return `${label}, tu acceptes tous les modes`;
  }
  if (missionRemote === profileRemote) {
    return `${label}, comme tu préfères`;
  }
  const preference: Record<RemoteType, string> = {
    full: 'le remote',
    hybrid: "l'hybride",
    onsite: 'le sur site',
  };
  return `${label}, tu préfères ${preference[profileRemote]}`;
}

// ---------------------------------------------------------------------------
// Explanation
// ---------------------------------------------------------------------------

export function explainMission(mission: Mission, profile: WhyProfile | null): WhyExplanation {
  const p = profile ?? NEUTRAL_WHY_PROFILE;
  const grade = getMissionGrade(mission);
  const title = whyTitle(grade);
  const semanticReason = safeSemanticReason(
    mission.scoreBreakdown?.semanticReason ?? mission.semanticReason
  );
  const breakdown = mission.scoreBreakdown;

  if (!breakdown) {
    if (getMissionScore(mission) === null) {
      return {
        kind: 'unrated',
        title,
        message: WHY_UNRATED_MESSAGE,
        disclaimer: null,
        semanticReason,
      };
    }
    return {
      kind: 'historical',
      title,
      message: WHY_HISTORICAL_MESSAGE,
      disclaimer: WHY_DISCLAIMER,
      semanticReason,
    };
  }

  const sentences: Record<WhyCriterion, string> = {
    skills: skillsSentence(mission.stack, p.keywords),
    tjm: tjmSentence(mission, p),
    location: locationSentence(mission.location, p.location),
    workMode: workModeSentence(mission.remote, p.remote),
  };
  const values: Record<WhyCriterion, number> = {
    skills: breakdown.criteria.stack,
    tjm: breakdown.criteria.tjm,
    location: breakdown.criteria.location,
    workMode: breakdown.criteria.remote,
  };
  return {
    kind: 'criteria',
    title,
    lines: WHY_CRITERION_ORDER.map((criterion) => ({
      criterion,
      label: WHY_CRITERION_LABELS[criterion],
      grade: scoreToGrade(values[criterion]),
      sentence: guardSentence(criterion, sentences[criterion]),
    })),
    disclaimer: WHY_DISCLAIMER,
    semanticReason,
  };
}

export { explainMission as buildWhyBlock };
