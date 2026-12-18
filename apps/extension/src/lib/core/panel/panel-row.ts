import type { Mission, MissionSource } from '../types/mission';
import type { UserProfile } from '../types/profile';
import { WORK_MODE_LABELS } from './panel-why';

export const PLATFORMS: Record<MissionSource, string> = {
  'free-work': 'Free-Work',
  lehibou: 'LeHibou',
  hiway: 'Hiway',
  collective: 'Collective',
  'cherry-pick': 'Cherry Pick',
  malt: 'Malt',
};

function onsiteCondition(_match: string, rate: string): string {
  const value = Number(rate.replace(',', '.'));
  if (value === 0) {
    return 'sans présentiel';
  }
  if (value === 100) {
    return 'présentiel complet';
  }
  return `présentiel à ${rate} pour cent`;
}

function remoteCondition(_match: string, rate: string): string {
  const value = Number(rate.replace(',', '.'));
  if (value === 0) {
    return 'sans télétravail';
  }
  if (value === 100) {
    return 'télétravail complet';
  }
  return `télétravail à ${rate} pour cent`;
}

const PERCENT = '[%٪‰]';
const NUMBER = '\\d{1,4}(?:[.,]\\d{1,3})?';

/** Business qualifiers whose percentage is mission information, kept verbatim. */
const BUSINESS_WORDS =
  'sla|disponibilit[ée]s?|availability|taux|charges?|occupation|marge|remise|commissions?|tva|augmentation|inflation|temps\\s+partiel|astreintes?|présence|presence|quotit[ée]|productivit[ée]|croissance|progression';

const RATING_WORDS =
  'scores?|notes?|notation|match(?:ing)?|compatibilité|compatibilite|correspondance|adéquation|adequation|pertinence|similarité|similarite|affinité|affinite|fit';

const RATING_FIGURES: readonly RegExp[] = [
  // « 90/100 », « 90 sur 100 » and their Unicode slash variants.
  new RegExp(
    `(?<![\\d.,])${NUMBER}\\s*(?:[/⁄∕⧸]\\s*100(?!\\d)|(?<!\\p{L})sur\\s*100(?!\\d))`,
    'giu'
  ),
  // A percentage next to a rating word: « score 85 % », « 85 % de compatibilité ».
  new RegExp(
    `(?<![\\d.,])(?<!\\p{L})(?:${RATING_WORDS})(?!\\p{L})\\s*(?:de\\s+|:|=)?\\s*${NUMBER}\\s*${PERCENT}`,
    'giu'
  ),
  new RegExp(
    `(?<![\\d.,])${NUMBER}\\s*${PERCENT}\\s*(?:de\\s+|d[’']\\s*)?(?:${RATING_WORDS})(?!\\p{L})`,
    'giu'
  ),
  // Any other percentage, unless it is a business figure ("SLA 99,9 %",
  // "Disponibilité 50 %", "50 % de disponibilité"…), is treated as a rating.
  new RegExp(
    `(?<!(?<!\\p{L})(?:${BUSINESS_WORDS})(?!\\p{L})(?:\\s+[\\p{L}’'-]+){0,3}\\s*(?:de\\s+|à\\s+|:\\s*)?)(?<![\\d.,])${NUMBER}\\s*${PERCENT}(?!\\s*(?:de\\s+|d[’']\\s*)?(?:${BUSINESS_WORDS})(?!\\p{L}))`,
    'giu'
  ),
];

// Only for compact fields. The original job description must remain verbatim.
//
// Business percentages (SLA, disponibilité, taux…) are kept verbatim: only
// score-like figures are removed, and known working-condition phrases are
// rewritten (« 0% télétravail » → « sans télétravail »).
export function panelText(text: string): string {
  if (!/[%٪‰％﹪/⁄∕⧸／]|sur\s*100/iu.test(text)) {
    return text.trim();
  }
  let result = text
    .normalize('NFKC')
    .replace(/\u200b/gu, ' ')
    // Resolve work conditions before stripping ratings, including "Remote 0 %".
    .replace(
      /(\d{1,3}(?:[.,]\d+)?)\s*[%٪]\s*(?:de\s+)?(?:télétravail|remote)\b/giu,
      remoteCondition
    )
    .replace(
      /\b(?:télétravail|remote)\s*(?:à|:)?\s*(\d{1,3}(?:[.,]\d+)?)\s*[%٪]/giu,
      remoteCondition
    );
  // Onsite shares are working conditions too: resolve them before the rating cleanup.
  result = result
    .replace(
      /(\d{1,3}(?:[.,]\d+)?)\s*[%٪]\s*(?:de\s+)?(?:présentiel|presentiel|onsite|sur\s+site)\b/giu,
      onsiteCondition
    )
    .replace(
      /\b(?:présentiel|presentiel|onsite|sur\s+site)\s*(?:à|:)?\s*(\d{1,3}(?:[.,]\d+)?)\s*[%٪]/giu,
      onsiteCondition
    );
  for (const figure of RATING_FIGURES) {
    result = result.replace(figure, ' ');
  }
  return result
    .replace(/\s+([,.;:])/gu, '$1')
    .replace(/\s{2,}/gu, ' ')
    .replace(/^[\s,;:·-]+|[\s,;:·-]+$/gu, '')
    .trim();
}

export function panelTitle(title: string): string {
  return panelText(title) || 'Mission sans titre';
}

export function missionRowSummary(
  mission: Mission,
  profile: Pick<UserProfile, 'remote' | 'tjmMin'> | null
) {
  const mode = mission.remote ? WORK_MODE_LABELS[mission.remote] : null;
  const meta = [PLATFORMS[mission.source], panelText(mission.location ?? ''), mode]
    .filter(Boolean)
    .join(' · ');
  const technologies = mission.stack.map(panelText).filter(Boolean).slice(0, 3).join(' · ');
  const warning =
    profile && mission.tjm !== null && mission.tjm < profile.tjmMin
      ? 'Sous ton plancher'
      : mission.remote === 'onsite' && (profile?.remote === 'full' || profile?.remote === 'hybrid')
        ? 'Sur site'
        : null;

  return { title: panelTitle(mission.title), meta, technologies, warning };
}
