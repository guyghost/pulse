import type { Mission, MissionSource } from '../types/mission';
import type { UserProfile } from '../types/profile';
import { WORK_MODE_LABELS } from './panel-why';

const PLATFORMS: Record<MissionSource, string> = {
  'free-work': 'Free-Work',
  lehibou: 'LeHibou',
  hiway: 'Hiway',
  collective: 'Collective',
  'cherry-pick': 'Cherry Pick',
  malt: 'Malt',
};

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

// Only for compact fields. The original job description must remain verbatim.
export function panelText(text: string): string {
  if (!/[%٪‰％﹪/⁄∕⧸／]/u.test(text)) {
    return text.trim();
  }
  return (
    text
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
      )
      .replace(/(?:\d{1,4}(?:[.,]\d{1,3})?\s*)?(?:[%٪‰]|[/⁄∕⧸]\s*100(?!\d))/gu, '')
      .replace(/\s{2,}/gu, ' ')
      .trim()
  );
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
