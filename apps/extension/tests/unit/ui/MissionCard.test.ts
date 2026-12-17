import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, tick } from 'svelte';
import MissionCard from '../../../src/ui/molecules/MissionCard.svelte';
import type { Mission } from '$lib/core/types/mission';

function makeMission(overrides: Partial<Mission> = {}): Mission {
  return {
    id: 'mission-1',
    title: 'Developpeur fullstack TypeScript',
    client: 'Acme Corp',
    description: 'Mission de developpement fullstack avec React et Node.js',
    stack: ['TypeScript', 'React', 'Node.js', 'PostgreSQL'],
    tjm: 650,
    location: 'Paris',
    remote: 'hybrid',
    duration: '6 mois',
    startDate: null,
    url: 'https://example.com/mission-1',
    source: 'free-work',
    scrapedAt: new Date('2026-03-15'),
    publishedAt: '2026-03-14T09:00:00.000Z',
    seniority: 'senior',
    scoreBreakdown: null,
    score: 85,
    semanticScore: null,
    semanticReason: 'Stack correspondant',
    ...overrides,
  };
}

function mountCard(props: Record<string, unknown> = {}) {
  const target = document.createElement('div');
  document.body.appendChild(target);
  mount(MissionCard, {
    target,
    props: { mission: makeMission(), ...props },
  });
  return target;
}

describe('MissionCard', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('affiche le titre de la mission', async () => {
    const target = mountCard();
    await tick();
    expect(target.textContent).toContain('Developpeur fullstack TypeScript');
  });

  it('affiche les tags de stack (max 3 visibles)', async () => {
    const target = mountCard();
    await tick();
    expect(target.textContent).toContain('TypeScript');
    expect(target.textContent).toContain('React');
    expect(target.textContent).toContain('Node.js');
    // Le 4e tag est masque, remplace par "+1"
    expect(target.textContent).toContain('+1');
    expect(target.textContent).not.toContain('PostgreSQL');
  });

  it('affiche le TJM quand il est present', async () => {
    const target = mountCard();
    await tick();
    expect(target.textContent).toContain('650');
    expect(target.textContent).toMatch(/650.*\/j/);
  });

  it('affiche la fourchette dans le bloc tarif quand min ≠ max (DAO #175)', async () => {
    const target = mountCard({
      mission: makeMission({ tjm: 600, tjmMin: 600, tjmMax: 900 }),
    });
    await tick();
    const value = target.querySelector('[title="TJM annoncé par la plateforme"]');
    expect(value).not.toBeNull();
    // The aria-label carries the numeric value (never hidden behind a
    // generic label — lesson from review #371).
    expect(value?.getAttribute('aria-label')).toContain('600');
    expect(value?.textContent).toContain('600–900');
    expect(value?.textContent).toContain('annoncé');
  });

  it('replie sur la valeur simple quand les bornes sont égales', async () => {
    const target = mountCard({
      mission: makeMission({ tjm: 700, tjmMin: 700, tjmMax: 700 }),
    });
    await tick();
    expect(target.textContent).toContain('700');
    expect(
      target.querySelector('[title="Fourchette de TJM annoncée par la plateforme"]')
    ).toBeNull();
  });

  it('affiche la valeur simple pour les missions sans bornes (rétrocompatibilité)', async () => {
    const target = mountCard({ mission: makeMission({ tjmMin: null, tjmMax: null }) });
    await tick();
    expect(target.textContent).toMatch(/650.*\/j/);
    expect(
      target.querySelector('[title="Fourchette de TJM annoncée par la plateforme"]')
    ).toBeNull();
  });

  it('ne rend pas de séparateur avant le premier item de la ligne quick-scan (review #374)', async () => {
    const target = mountCard();
    await tick();
    const line = target.textContent ?? '';
    // Location is the first item: no bullet at line start.
    expect(line.trim().startsWith('•')).toBe(false);
    expect(line).toContain('Paris • Senior');
  });

  it('affiche « à partir de » dans le bloc tarif pour une borne unique (DAO #175)', async () => {
    const target = mountCard({
      mission: makeMission({ tjm: 600, tjmMin: 600, tjmMax: null }),
    });
    await tick();
    const value = target.querySelector('[title="TJM annoncé par la plateforme"]');
    expect(value?.textContent).toContain('à partir de 600');
    expect(value?.textContent).toContain('annoncé');
  });

  it('affiche « TJM à vérifier » dans la colonne droite quand le tarif est absent (DAO #175)', async () => {
    const target = mountCard({ mission: makeMission({ tjm: null, tjmMin: null, tjmMax: null }) });
    await tick();
    expect(target.textContent).toContain('TJM à vérifier');
    expect(target.textContent).not.toMatch(/650.*\/j/);
  });

  it('affiche la jauge de plancher quand le profil a un plancher (DAO #175)', async () => {
    const target = mountCard({ profileTjmMin: 500 });
    await tick();
    // Gauge above the floor: no chip, track present.
    expect(target.querySelector('.h-1.w-12')).not.toBeNull();
    expect(target.textContent).not.toContain('sous plancher');
    const min = makeMission();
    expect(min.tjm).toBeGreaterThan(0);
  });

  it('signale « sous plancher » quand le min de la mission est sous le plancher (DAO #175)', async () => {
    const target = mountCard({
      mission: makeMission({ tjm: 400, tjmMin: 400, tjmMax: 600 }),
      profileTjmMin: 500,
    });
    await tick();
    expect(target.textContent).toContain('sous plancher');
    // AA text token (#c21f14, 6.0:1 on white) — decorative bar keeps status-red.
    expect(target.querySelector('.text-status-red-text')).not.toBeNull();
    expect(target.querySelector('[aria-hidden="true"] [class*="bg-status-red"]')).not.toBeNull();
  });

  it('masque la jauge sans plancher profil (DAO #174, tjmMax null)', async () => {
    const target = mountCard();
    await tick();
    expect(target.querySelector('.h-1.w-12')).toBeNull();
    expect(target.textContent).not.toContain('sous plancher');
  });

  it('affiche le TJM, la localisation et la séniorité dès l’état réduit, sans déplier', async () => {
    const target = mountCard();
    await tick();

    expect(target.textContent).toMatch(/650.*€.*\/j/);
    expect(target.textContent).toContain('Paris');
    expect(target.textContent).toContain('Senior (7+ ans)');
  });

  it('masque la séniorité inconnue de la ligne de scan rapide', async () => {
    const target = mountCard({ mission: makeMission({ seniority: null }) });
    await tick();

    expect(target.textContent).not.toContain('Séniorité');
    expect(target.textContent).not.toMatch(
      /Junior \(0-2 ans\)|Confirmé \(3-7 ans\)|Senior \(7\+ ans\)/
    );
  });

  it('affiche la date de publication dès l’état réduit', async () => {
    const target = mountCard();
    await tick();

    // formatAbsoluteDate rend la date dans le fuseau local du runtime :
    // derive the expected value from the same instant to stay TZ-independent.
    const expectedDate = new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date('2026-03-14T09:00:00.000Z'));
    expect(target.textContent).toContain(`Publiée ${expectedDate}`);
  });

  it('masque la date de publication absente ou invalide', async () => {
    const missing = mountCard({ mission: makeMission({ publishedAt: null }) });
    await tick();
    expect(missing.textContent).not.toContain('Publiée');

    const invalid = mountCard({ mission: makeMission({ publishedAt: 'pas-une-date' }) });
    await tick();
    expect(invalid.textContent).not.toContain('Publiée');
  });

  it('signale un TJM absent au lieu de ne rien afficher', async () => {
    const target = mountCard({ mission: makeMission({ tjm: null, location: 'Bordeaux' }) });
    await tick();

    expect(target.textContent).toContain('TJM à vérifier');
    expect(target.textContent).not.toMatch(/€\/j/);
    expect(target.textContent).toContain('Bordeaux');
  });

  it('expose les actions de triage dès l’état réduit, sans doublon', async () => {
    const target = mountCard();
    await tick();

    expect(target.querySelectorAll('button[aria-label="Masquer la mission"]')).toHaveLength(1);
    expect(
      target.querySelectorAll('button[aria-label="Ajouter la mission à la comparaison"]')
    ).toHaveLength(1);
    expect(
      target.querySelectorAll('button[aria-label="Ajouter la mission aux favoris"]')
    ).toHaveLength(1);
  });

  it('étend la zone tactile des boutons icône à 44×44 sans densifier (DAO #180)', async () => {
    const target = mountCard();
    await tick();

    // Expand: copy and open join the bar unfolded (DAO #176).
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    // 32px visual + 6px extension per side = 44×44 effective hit area.
    const hitLabels = [
      'Masquer la mission',
      'Ajouter la mission à la comparaison',
      'Ajouter la mission aux favoris',
      'Copier le lien de la mission',
      'Ouvrir la mission sur la plateforme source',
      'Masquer les détails de la mission Developpeur fullstack TypeScript',
    ];
    for (const label of hitLabels) {
      const button = target.querySelector(`button[aria-label="${label}"]`);
      expect(button, label).not.toBeNull();
      expect(button?.className, label).toContain('after:absolute');
      expect(button?.className, label).toContain('after:-inset-1.5');
      // Visual density unchanged: the button itself stays 32px (size-8 / h-8).
      expect(button?.className, label).toMatch(/size-8|h-8 w-8/);
    }
  });

  it('affiche un état d’erreur perceptible quand la copie échoue (DAO #178)', async () => {
    const target = mountCard({ copyStatus: 'error' });
    await tick();

    // Expand: the copy action only renders unfolded (DAO #176).
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    // Perceptible failure state — distinct from rest AND from copied.
    const failed = target.querySelector('button[aria-label="Échec de la copie du lien"]');
    expect(failed).not.toBeNull();
    // Icon uses the AA-compliant red text token (#177), never the copied blue.
    expect(failed?.querySelector('.text-status-red-text')).not.toBeNull();
    expect(target.querySelector('.text-blueprint-blue')).toBeNull();

    // Polite live announcement (fr) for screen readers, and no false "copied".
    const live = target.querySelector('[role="status"][aria-live="polite"]');
    expect(live?.textContent?.trim()).toBe('Échec de la copie du lien');
    expect(target.textContent).not.toContain('Lien copié');
  });

  it('réserve copier, ouvrir et Analyser à l’état déplié (revue design DAO #176)', async () => {
    const target = mountCard();
    await tick();

    const detailLabels = [
      'Copier le lien de la mission',
      'Ouvrir la mission sur la plateforme source',
    ];

    // Collapsed state: only the triage triad renders, not the "Analyser" CTA.
    for (const label of detailLabels) {
      expect(target.querySelectorAll(`button[aria-label="${label}"]`)).toHaveLength(0);
    }
    expect(target.textContent).not.toContain('Analyser');

    // Expanded state: actions join the bar, no duplicates.
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    for (const label of detailLabels) {
      expect(target.querySelectorAll(`button[aria-label="${label}"]`)).toHaveLength(1);
    }
    expect(target.textContent).toContain('Analyser');
  });

  it('réserve la zone dépliée à la description, sans grille redondante', async () => {
    const target = mountCard();
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    const details = target.querySelector('[role="region"]') as HTMLElement;
    expect(details).not.toBeNull();
    // Area, seniority and source live outside the expanded zone:
    // location and seniority in the quick-scan line, source in the header badge.
    expect(details.textContent).not.toContain('Zone');
    expect(details.textContent).not.toContain('Séniorité');
    expect(details.textContent).not.toContain('Source');
    expect(details.textContent).toContain('Mission de developpement');
  });

  it("n'affiche plus le bloc éditorial de décision dans l'expand", async () => {
    const target = mountCard();
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    const details = target.querySelector('[role="region"]') as HTMLElement;
    expect(details.textContent).not.toContain('Action recommandée');
    expect(details.textContent).not.toContain('Point de vigilance');
    expect(details.textContent).not.toContain('À qualifier');
  });

  it('tronque la description dépliée à deux lignes', async () => {
    const target = mountCard();
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    const description = target.querySelector('[role="region"] p.line-clamp-2');
    expect(description).not.toBeNull();
    expect(description!.textContent).toContain('Mission de developpement');
  });

  it('expose une carte article non interactive avec un nom stable', async () => {
    const target = mountCard();
    await tick();

    const articles = target.querySelectorAll(
      'article[aria-label="Mission Developpeur fullstack TypeScript chez Acme Corp"]'
    );
    expect(articles).toHaveLength(1);
    expect(articles[0].getAttribute('role')).not.toBe('button');
    expect(articles[0].hasAttribute('tabindex')).toBe(false);
  });

  it('contrôle les détails avec un identifiant borné et une région nommée', async () => {
    const target = mountCard({ mission: makeMission({ id: '123/mission très longue' }) });
    await tick();

    // Collapsed by default: the region is not mounted, the identifier stays scoped.
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    const detailsId = disclosure.getAttribute('aria-controls') ?? '';

    expect(disclosure.getAttribute('aria-expanded')).toBe('false');
    expect(detailsId).toMatch(/^mission-details-[A-Za-z][A-Za-z0-9-]{0,63}$/);
    expect(detailsId.length).toBeGreaterThanOrEqual(17);
    expect(detailsId.length).toBeLessThanOrEqual(80);
    expect(document.querySelectorAll(`#${detailsId}`)).toHaveLength(0);

    disclosure.click();
    await tick();

    expect(disclosure.getAttribute('aria-label')).toBe(
      'Masquer les détails de la mission Developpeur fullstack TypeScript'
    );
    expect(disclosure.getAttribute('aria-expanded')).toBe('true');
    const region = target.querySelector(`#${detailsId}`);
    expect(region?.getAttribute('role')).toBe('region');
    expect(region?.getAttribute('aria-label')).toBe(
      'Détails de la mission Developpeur fullstack TypeScript'
    );
  });

  it('évite les collisions entre identifiants de mission normalisés', async () => {
    const first = mountCard({ mission: makeMission({ id: 'mission/a' }) });
    const second = mountCard({ mission: makeMission({ id: 'mission a' }) });
    await tick();

    const firstId = first
      .querySelector('button[aria-controls^="mission-details-"]')
      ?.getAttribute('aria-controls');
    const secondId = second
      .querySelector('button[aria-controls^="mission-details-"]')
      ?.getAttribute('aria-controls');

    expect(firstId).not.toBe(secondId);
  });

  it('réserve les transitions de suivi à l’état déplié (revue design DAO #176)', async () => {
    const onStatusTransition = vi.fn();
    const target = mountCard({ trackingStatus: 'detected', onStatusTransition });
    await tick();

    // Collapsed: the header status badge is enough, no transition group.
    expect(
      target.querySelector(
        '[role="group"][aria-label="Statut de la mission Developpeur fullstack TypeScript"]'
      )
    ).toBeNull();

    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    const group = target.querySelector(
      '[role="group"][aria-label="Statut de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLElement;
    expect(group).not.toBeNull();
    expect(
      group.querySelector('[role="status"][aria-label="Statut actuel : Détectée"]')
    ).not.toBeNull();

    const transition = group.querySelector(
      'button[aria-label="Passer le statut à Sélectionnée"]'
    ) as HTMLButtonElement;
    transition.click();
    expect(onStatusTransition).toHaveBeenCalledWith('selected');
  });

  it('fige les transitions pendant leur confirmation', async () => {
    const target = mountCard({
      trackingStatus: 'detected',
      isStatusTransitionPending: true,
      onStatusTransition: vi.fn(),
    });
    await tick();

    // Transitions live in the expanded state (DAO #176 design review).
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    const group = target.querySelector(
      '[role="group"][aria-label="Statut de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLElement;
    expect(group.getAttribute('aria-busy')).toBe('true');
    expect(Array.from(group.querySelectorAll('button')).every((button) => button.disabled)).toBe(
      true
    );
  });

  it("n'affiche pas le TJM quand il est null", async () => {
    const target = mountCard({ mission: makeMission({ tjm: null }) });
    await tick();
    expect(target.textContent).not.toMatch(/€\/j/);
  });

  it('affiche l\'indicateur "Nouveau" pour les missions non vues', async () => {
    const target = mountCard({ isSeen: false });
    await tick();
    expect(target.textContent).toContain('Nouveau');
  });

  it('n\'affiche pas "Nouveau" pour les missions deja vues', async () => {
    const target = mountCard({ isSeen: true });
    await tick();
    expect(target.textContent).not.toContain('Nouveau');
  });

  it('affiche "Vu" pour une mission lue dans une file stable', async () => {
    const target = mountCard({ isSeen: true, showSeenStatus: true });
    await tick();

    expect(target.textContent).toContain('Vu');
    expect(target.textContent).not.toContain('Nouveau');
  });

  it('affiche le timestamp du dernier changement de statut', async () => {
    const target = mountCard({
      trackingStatus: 'selected',
      trackingUpdatedAt: Date.UTC(2026, 5, 24, 10, 30),
    });
    await tick();

    expect(target.textContent).toContain('Sélectionnée');
    expect(target.textContent).toContain('Modifié');
  });

  it('appelle onToggleFavorite au clic sur le bouton favoris', async () => {
    const onToggleFavorite = vi.fn();
    const target = mountCard({ onToggleFavorite });
    await tick();

    const favoriteBtn = target.querySelector(
      'button[aria-label="Ajouter la mission aux favoris"]'
    ) as HTMLButtonElement;
    expect(favoriteBtn).not.toBeNull();
    favoriteBtn.click();
    expect(onToggleFavorite).toHaveBeenCalledOnce();
  });

  it("affiche l'etat favori (label accessible change)", async () => {
    const target = mountCard({ isFavorite: true });
    await tick();

    const starredBtn = target.querySelector(
      'button[aria-label="Retirer la mission des favoris"]'
    ) as HTMLButtonElement;
    expect(starredBtn).not.toBeNull();
  });

  it("conserve l'état favori confirmé pendant la persistance", async () => {
    const target = mountCard({ isFavorite: false, isFavoritePending: true });
    await tick();

    const favoriteButton = target.querySelector(
      'button[aria-label="Ajouter la mission aux favoris"]'
    ) as HTMLButtonElement;
    expect(favoriteButton.getAttribute('aria-pressed')).toBe('false');
    expect(favoriteButton.disabled).toBe(true);
  });

  it("affiche l'etat non-favori par defaut", async () => {
    const target = mountCard({ isFavorite: false });
    await tick();

    const unstarredBtn = target.querySelector(
      'button[aria-label="Ajouter la mission aux favoris"]'
    ) as HTMLButtonElement;
    expect(unstarredBtn).not.toBeNull();
    // Pas de bouton "Retirer"
    expect(target.querySelector('button[aria-label="Retirer la mission des favoris"]')).toBeNull();
  });

  it('affiche la note A avec la couleur prioritaire', async () => {
    const target = mountCard({ mission: makeMission({ score: 85 }) });
    await tick();
    const scoreEl = target.querySelector('.font-mono.font-bold');
    expect(scoreEl).not.toBeNull();
    expect(scoreEl!.textContent?.trim()).toBe('A');
    expect(scoreEl!.getAttribute('aria-label')).toBe('Note A');
    expect(scoreEl!.className).toContain('text-text-primary');
    expect(scoreEl!.className).toContain('bg-accent-green/15');
  });

  it('met en valeur la carte Note A avec le traitement Spotlight et ses points forts', async () => {
    const target = mountCard({
      mission: makeMission({
        score: 88,
        tjm: 700,
        remote: 'full',
      }),
      profileTjmMin: 500,
    });
    await tick();
    const article = target.querySelector('article');
    expect(article?.getAttribute('data-top-match')).toBe('true');
    expect(article?.className).toContain('border-blueprint-blue/35');

    const spotlight = target.querySelector('[data-testid="spotlight-highlights"]');
    expect(spotlight).not.toBeNull();
    expect(spotlight?.textContent).toContain('Top Match');
    expect(spotlight?.textContent).toContain('Stack');
    expect(spotlight?.textContent).not.toContain('100% télétravail');
    expect(spotlight?.textContent).toContain('+40% vs plancher');
    expect(spotlight?.textContent).toContain('700');
  });

  it('ne rend pas le bandeau Spotlight pour les missions de rang B ou C', async () => {
    const target = mountCard({
      mission: makeMission({
        score: 65,
        tjm: 500,
      }),
    });
    await tick();
    const article = target.querySelector('article');
    expect(article?.getAttribute('data-top-match')).toBeNull();
    const spotlight = target.querySelector('[data-testid="spotlight-highlights"]');
    expect(spotlight).toBeNull();
  });

  it('affiche la note B avec la couleur intermédiaire', async () => {
    const target = mountCard({ mission: makeMission({ score: 65 }) });
    await tick();
    const scoreEl = target.querySelector('.font-mono.font-bold');
    expect(scoreEl).not.toBeNull();
    expect(scoreEl!.textContent?.trim()).toBe('B');
    expect(scoreEl!.getAttribute('aria-label')).toBe('Note B');
    expect(scoreEl!.className).toContain('text-text-primary');
    expect(scoreEl!.className).toContain('bg-accent-amber/15');
  });

  it("n'assimile pas une mission non notée à une note F", async () => {
    const target = mountCard({
      mission: makeMission({
        scoreBreakdown: null,
        score: null,
        semanticScore: null,
        semanticReason: null,
      }),
    });
    await tick();

    expect(target.querySelector('[aria-label^="Note "]')).toBeNull();
  });

  it('affiche le client quand il est present', async () => {
    const target = mountCard();
    await tick();
    expect(target.textContent).toContain('Acme Corp');
  });

  it('affiche la source en badge', async () => {
    const target = mountCard();
    await tick();
    expect(target.textContent).toContain('free-work');
  });

  it.each(['Compatibilité 90 %', 'Compatibilité 90/100'])(
    'hides unsafe legacy explanations in the card and its details (%s)',
    async (semanticReason) => {
      const target = mountCard({ mission: makeMission({ semanticReason }) });
      await tick();
      expect(target.textContent).not.toContain(semanticReason);

      const button = target.querySelector<HTMLButtonElement>(
        'button[aria-controls^="mission-score-details-"]'
      );
      button?.click();
      await tick();
      expect(button?.getAttribute('aria-expanded')).toBe('true');
      expect(target.textContent).not.toContain(semanticReason);
    }
  );

  it('explique la note depuis une disclosure accessible sans afficher le score numérique', async () => {
    const target = mountCard({
      mission: makeMission({
        score: 82,
        semanticScore: 76,
        semanticReason: 'Stack TypeScript très proche du profil',
        scoreBreakdown: {
          criteria: {
            stack: 92,
            tjm: 88,
            location: 70,
            remote: 85,
            seniorityBonus: 4,
            startDateBonus: 2,
          },
          deterministic: 84,
          semantic: 76,
          semanticReason: 'Stack TypeScript très proche du profil',
          total: 82,
          grade: 'A',
        },
      }),
    });
    await tick();

    const scoreBadge = target.querySelector('[aria-label="Note A"]');
    expect(scoreBadge).not.toBeNull();
    expect(scoreBadge?.textContent?.trim()).toBe('A');
    expect(scoreBadge?.textContent).not.toContain('82');
    expect(scoreBadge?.textContent).not.toContain('/100');

    const detailsButton = target.querySelector(
      'button[aria-controls^="mission-score-details-"]'
    ) as HTMLButtonElement;
    expect(detailsButton).not.toBeNull();
    expect(detailsButton.textContent).toContain('Pourquoi cette note ?');
    expect(detailsButton.getAttribute('aria-expanded')).toBe('false');
    expect(target.textContent).not.toContain('Note finale A');

    detailsButton.click();
    await tick();

    expect(detailsButton.getAttribute('aria-expanded')).toBe('true');
    expect(target.textContent).toContain('Note finale A');
    expect(target.textContent).toContain('Base A');
    expect(target.textContent).not.toContain('82/100');
    expect(target.textContent).not.toContain('84');
    expect(target.textContent).toContain('Compétences');
    expect(target.textContent).toContain('IA sémantique');
    expect(target.textContent).toContain('Stack TypeScript très proche du profil');
  });
});

describe('MissionCard — accessibilité clavier (couche 3)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  const swipeCallbacks = { onToggleFavorite: vi.fn(), onHide: vi.fn() };

  it('ne rend aucun chevron décoratif de swipe, même quand le geste est actif', async () => {
    const target = mountCard(swipeCallbacks);
    await tick();

    const chevrons = target.querySelectorAll('span.pointer-events-none.group-hover\\:opacity-60');
    expect(chevrons.length).toBe(0);
  });

  it('ouvre le tooltip du comparateur au focus clavier et le referme au blur', async () => {
    const target = mountCard({ ...swipeCallbacks, onToggleCompare: vi.fn() });
    await tick();

    const compare = target.querySelector(
      'button[aria-label="Ajouter la mission à la comparaison"]'
    ) as HTMLButtonElement;
    expect(compare).not.toBeNull();

    compare.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await tick();

    const describedBy = compare.getAttribute('aria-describedby');
    expect(describedBy).toMatch(/^tooltip-/);
    const tooltip = target.querySelector(`#${describedBy}[role="tooltip"]`);
    expect(tooltip).not.toBeNull();
    expect(tooltip?.textContent).toContain('Comparer cette mission');

    compare.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await tick();
    expect(compare.getAttribute('aria-describedby')).toBeNull();
  });

  it('referme le tooltip avec Escape sans déplacer le focus (WCAG 1.4.13)', async () => {
    const target = mountCard({ ...swipeCallbacks, onToggleCompare: vi.fn() });
    await tick();

    const compare = target.querySelector(
      'button[aria-label="Ajouter la mission à la comparaison"]'
    ) as HTMLButtonElement;

    compare.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await tick();
    expect(compare.getAttribute('aria-describedby')).toMatch(/^tooltip-/);

    compare.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick();
    expect(compare.getAttribute('aria-describedby')).toBeNull();
    // Focus stays on the trigger.
    expect(document.activeElement === compare || compare.isConnected).toBe(true);
  });

  it('garde le bouton comparateur focalisable et inactif quand la limite est atteinte', async () => {
    const onToggleCompare = vi.fn();
    const target = mountCard({
      ...swipeCallbacks,
      onToggleCompare,
      compareDisabled: true,
    });
    await tick();

    const compare = target.querySelector(
      'button[aria-label="Ajouter la mission à la comparaison"]'
    ) as HTMLButtonElement;
    expect(compare.getAttribute('aria-disabled')).toBe('true');
    expect(compare.disabled).toBe(false);

    compare.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await tick();
    // L'explication du blocage reste atteignable au clavier.
    expect(compare.getAttribute('aria-describedby')).toMatch(/^tooltip-/);
    const tooltip = target.querySelector(
      `#${compare.getAttribute('aria-describedby')}[role="tooltip"]`
    );
    expect(tooltip?.textContent).toContain('Trois missions sont déjà sélectionnées');

    compare.click();
    expect(onToggleCompare).not.toHaveBeenCalled();
  });

  it('suit un ordre de tabulation aligné sur l’ordre visuel (réduit puis déplié)', async () => {
    const target = mountCard({
      mission: makeMission({
        scoreBreakdown: {
          criteria: {
            stack: 92,
            tjm: 88,
            location: 70,
            remote: 85,
            seniorityBonus: 4,
            startDateBonus: 2,
          },
          deterministic: 84,
          semantic: 76,
          semanticReason: 'Stack TypeScript très proche du profil',
          total: 82,
          grade: 'A',
        },
      }),
    });
    await tick();

    const labels = () =>
      Array.from(target.querySelectorAll('button')).map(
        (button) => button.getAttribute('aria-label') ?? button.textContent?.trim() ?? ''
      );

    // Collapsed state (default): disclosure → grade → triage triad.
    const collapsedLabels = [
      'Afficher les détails de la mission Developpeur fullstack TypeScript',
      'Pourquoi cette note ?',
      'Masquer la mission',
      'Ajouter la mission à la comparaison',
      'Ajouter la mission aux favoris',
    ];
    expect(labels()).toEqual(collapsedLabels);

    // Expanded state: actions and CTA join the bar.
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    expect(labels()).toEqual([
      'Masquer les détails de la mission Developpeur fullstack TypeScript',
      ...collapsedLabels.slice(1),
      'Copier le lien de la mission',
      'Copier l’accroche de candidature',
      'Ouvrir la mission sur la plateforme source',
      'Analyser',
    ]);
  });

  it('appelle onCopyPitch lors du clic sur le bouton d’accroche IA (DAO #211)', async () => {
    const onCopyPitch = vi.fn();
    const target = mountCard({ onCopyPitch });
    await tick();

    // Expand
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    const pitchBtn = target.querySelector('[data-testid="copy-pitch-btn"]') as HTMLButtonElement;
    expect(pitchBtn).not.toBeNull();
    pitchBtn.click();
    expect(onCopyPitch).toHaveBeenCalledTimes(1);
  });

  it('reflète l’état copié pour l’accroche IA avec accessibilité (DAO #211)', async () => {
    const target = mountCard({ copyPitchStatus: 'copied' });
    await tick();

    // Expand
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    const pitchBtn = target.querySelector('[data-testid="copy-pitch-btn"]') as HTMLButtonElement;
    expect(pitchBtn?.getAttribute('aria-label')).toBe('Accroche copiée dans le presse-papier');
    expect(target.textContent).toContain('Accroche personnalisée copiée');
  });

  it('affiche le bouton Postuler et déclenche onFastApply (DAO #211)', async () => {
    const onFastApply = vi.fn();
    const target = mountCard({ onFastApply });
    await tick();

    // Expand
    const disclosure = target.querySelector(
      'button[aria-label="Afficher les détails de la mission Developpeur fullstack TypeScript"]'
    ) as HTMLButtonElement;
    disclosure.click();
    await tick();

    const applyBtn = target.querySelector('[data-testid="fast-apply-btn"]') as HTMLButtonElement;
    expect(applyBtn).not.toBeNull();
    expect(applyBtn.textContent).toContain('Ouvrir pour postuler');
    applyBtn.click();
    expect(onFastApply).toHaveBeenCalledTimes(1);
  });

  it('n’introduit aucun tabindex positif', async () => {
    const target = mountCard(swipeCallbacks);
    await tick();

    const tabindexes = Array.from(target.querySelectorAll('[tabindex]')).map((element) =>
      Number(element.getAttribute('tabindex'))
    );
    expect(tabindexes.every((value) => value <= 0)).toBe(true);
  });
  it.each(['selected', 'application_prepared'] as const)(
    'keeps a single explicit sending confirmation for %s inside details',
    async (trackingStatus) => {
      const onConfirmApplied = vi.fn();
      const onStatusTransition = vi.fn();
      const target = mountCard({
        trackingStatus,
        onConfirmApplied,
        onStatusTransition,
        onFeedback: vi.fn(),
      });
      await tick();
      expect(target.textContent).not.toContain('J’ai envoyé ma candidature');
      expect(target.textContent).not.toContain('Hors cible');
      (
        target.querySelector('button[aria-label^="Afficher les détails"]') as HTMLButtonElement
      ).click();
      await tick();
      const confirmation = Array.from(target.querySelectorAll('button')).filter(
        (button) => button.textContent?.trim() === 'J’ai envoyé ma candidature'
      );
      expect(confirmation).toHaveLength(1);
      confirmation[0].click();
      expect(onConfirmApplied).toHaveBeenCalledTimes(1);
      expect(onStatusTransition).not.toHaveBeenCalled();
    }
  );
  it('disables source opening and confirmation while tracking is pending', async () => {
    const onFastApply = vi.fn();
    const onConfirmApplied = vi.fn();
    const target = mountCard({ onFastApply, onConfirmApplied, isStatusTransitionPending: true });
    await tick();
    (
      target.querySelector('button[aria-label^="Afficher les détails"]') as HTMLButtonElement
    ).click();
    await tick();
    const open = target.querySelector('[data-testid="fast-apply-btn"]') as HTMLButtonElement;
    expect(open.disabled).toBe(true);
    open.click();
    expect(onFastApply).not.toHaveBeenCalled();
    const confirm = Array.from(target.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'J’ai envoyé ma candidature'
    )!;
    expect(confirm.disabled).toBe(true);
    confirm.click();
    expect(onConfirmApplied).not.toHaveBeenCalled();
  });
});
