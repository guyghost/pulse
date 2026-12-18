import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from 'svelte/server';
import Home from '../src/routes/+page.svelte';

const testDir = dirname(fileURLToPath(import.meta.url));
const landingDir = resolve(testDir, '..');
const repoDir = resolve(landingDir, '..', '..');

const { body: homePage, head } = render(Home);
const copy = homePage.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const privacyPage = readFileSync(resolve(landingDir, 'src/routes/privacy/+page.svelte'), 'utf8');
const storeListing = readFileSync(resolve(repoDir, 'docs/store-listing.md'), 'utf8');

describe('P0 launch copy (Comex / Tor)', () => {
  it('renders the approved hero without fabricated scan results or a TJM range', () => {
    expect(copy).toContain('Extension Chrome gratuite · Freelance tech');
    expect(copy).toContain('4 plateformes. 1 seul feed.');
    expect(copy).toContain(
      'Free-Work, LeHibou, Hiway et Cherry Pick réunis dans un feed classé selon ta stack, ton TJM et ton mode de travail. Sans compte.'
    );
    expect(copy).toContain('Par défaut, tes données restent dans ton navigateur.');
    expect(copy).not.toMatch(/450\s*[-–]\s*900|42 missions|8 à contacter maintenant/);
  });

  it('explains letter grades, Chrome alerts and the free installation', () => {
    expect(copy).toContain('Le score explique. Tu décides.');
    expect(copy).toContain(
      'Chaque mission reçoit une note de A à F selon ta stack, ton TJM et ton mode de travail.'
    );
    expect(copy).toContain('« Pourquoi cette note ? » détaille les critères qui pèsent.');
    expect(copy).toContain('Ton profil, ton classement.');
    expect(copy).toContain('Tes alertes, tes critères.');
    expect(copy).toContain('Résumé quotidien à 9 h en notification Chrome');
    expect(copy).toContain("Oui. L'extension est gratuite et ne demande ni compte ni paiement.");
    expect(copy).toContain('Google Chrome (version 114 ou ultérieure).');
    expect(copy).toContain('Open source · Licence MIT');
    expect(copy).not.toMatch(/\b(?:92|87|84)\b|\d+\s*(?:\/|sur)\s*100\b/);
    expect(copy).not.toContain('Recevoir la shortlist');
    expect(copy).not.toMatch(/shortlist quotidienne|Démarrer en 3 minutes|Ce que vous obtenez/i);
    expect(homePage.match(/mailto:[^"]+/g)).toEqual(['mailto:contact@missionpulse.app']);
  });

  it('labels real screenshots and removes the old illustrative scanner counters', () => {
    expect(copy.match(/Capture réelle · Données d'exemple/g)).toHaveLength(4);
    expect(copy).not.toMatch(/\b(?:42|31|8)\b/);
    expect(homePage).not.toContain('role="tablist"');
  });

  it('uses the approved 0.2.6 short Store listing', () => {
    expect(storeListing).toContain(
      '4 plateformes freelance, 1 seul feed dans Chrome. Missions notées de A à F selon ton profil. Gratuit, sans compte, local par défaut.'
    );
    expect(storeListing).not.toContain(
      'Radar freelance tech : 4 plateformes, 1 feed scoré, dashboard connecté optionnel. Exécution navigateur.'
    );
  });

  it('keeps the launch surfaces free of connected, Premium, or paid promises', () => {
    const forbidden = [
      'Premium',
      '10 €',
      '10€',
      'Dashboard connecté',
      'dashboard connecté',
      'Crédits IA',
      'générer le pitch',
      'Créer mon compte',
      'Gérer mon compte',
      '/register',
      '/dashboard',
      'checkout',
    ];

    for (const claim of forbidden) {
      expect(head).not.toContain(claim);
      expect(homePage).not.toContain(claim);
      expect(copy).not.toContain(claim);
      expect(storeListing).not.toContain(claim);
    }
  });

  it('aligns the live privacy page date with docs/privacy-policy.md', () => {
    expect(privacyPage).toContain('2026-10-06');
    expect(privacyPage).toContain('datetime="2026-10-06"');
    expect(privacyPage).not.toContain('Mai 2026');
  });
});
