/**
 * Fictional application-tracking demo data for the launch-site capture.
 * Missions are clones of the parser-regression demo catalogue (same shape the
 * product stores), rewritten with invented titles and generic client labels.
 */
import type { Mission } from '../../apps/extension/src/lib/core/types/mission';
import type { ApplicationStatus } from '../../apps/extension/src/lib/core/types/tracking';

export interface DemoApplication {
  readonly mission: Mission;
  readonly path: readonly { status: ApplicationStatus; note?: string }[];
  /** Days from capture time for the next follow-up; null = none. */
  readonly followUpInDays: number | null;
}

const HOUR = 3_600_000;

export function loadDemoApplications(missions: Mission[]): DemoApplication[] {
  const template = (source: string): Mission => {
    const found = missions.find((mission) => mission.source === source);
    if (!found) throw new Error(`No demo mission for ${source}`);
    return found;
  };
  const now = new Date().setHours(9, 15, 0, 0);
  const make = (
    base: Mission,
    index: number,
    patch: Partial<Mission> & { title: string; client: string }
  ): Mission => ({
    ...base,
    ...patch,
    description: patch.title,
    tjmMin: patch.tjm,
    tjmMax: patch.tjm,
    publishedAt: new Date(now - (index + 2) * 24 * HOUR).toISOString(),
    id: `demo-suivi-${index}`,
    externalId: `demo-suivi-${index}`,
    url: `https://example.invalid/mission/demo-suivi-${index}`,
    scrapedAt: new Date(now - (index + 2) * 24 * HOUR),
  });

  const applications: DemoApplication[] = [
    {
      mission: make(template('free-work'), 1, {
        title: 'Lead Java / Spring Boot',
        client: 'Banque mutualiste',
        stack: ['Java', 'Spring Boot', 'Kafka'],
        tjm: 620,
        location: 'Paris',
        remote: 'hybrid',
      }),
      path: [
        { status: 'selected' },
        { status: 'applied', note: 'CV envoyé via la plateforme, TJM proposé 620 €/j.' },
        { status: 'interview', note: 'Entretien technique jeudi, préparer le cas Kafka.' },
      ],
      followUpInDays: 1,
    },
    {
      mission: make(template('hiway'), 2, {
        title: 'Développeur Frontend Senior React',
        client: 'Scale-up SaaS',
        stack: ['React', 'TypeScript', 'Next.js'],
        tjm: 580,
        location: 'Paris',
        remote: 'hybrid',
      }),
      path: [
        { status: 'selected' },
        { status: 'applied', note: 'Message recruteur envoyé, portfolio joint.' },
      ],
      followUpInDays: -1,
    },
    {
      mission: make(template('cherry-pick'), 3, {
        title: 'Architecte Java microservices',
        client: 'Assureur',
        stack: ['Java', 'Spring Cloud', 'Kubernetes'],
        tjm: 700,
        location: 'Lyon',
        remote: 'hybrid',
      }),
      path: [
        { status: 'selected' },
        { status: 'applied' },
        { status: 'interview', note: 'Entretien client passé, retour attendu.' },
        { status: 'offer', note: 'Proposition à 680 €/j, réponse avant vendredi.' },
      ],
      followUpInDays: 2,
    },
    {
      mission: make(template('lehibou'), 4, {
        title: 'Dev Angular',
        client: 'Client confidentiel',
        stack: ['Java', 'Angular', 'PostgreSQL'],
        tjm: 560,
        location: 'Nantes',
        remote: 'full',
      }),
      path: [
        { status: 'selected' },
        { status: 'application_prepared', note: 'Pitch et résumé CV prêts, à relire.' },
      ],
      followUpInDays: 3,
    },
    {
      mission: make(template('free-work'), 5, {
        title: 'Lead Kotlin',
        client: 'Éditeur logiciel',
        stack: ['Kotlin', 'Spring Boot', 'AWS'],
        tjm: 650,
        location: 'Paris',
        remote: 'hybrid',
      }),
      path: [{ status: 'selected', note: 'Mission intéressante, vérifier la durée.' }],
      followUpInDays: null,
    },
  ];
  return applications;
}
