import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('landing account dashboard operational UI', () => {
  const source = readFileSync('src/routes/dashboard/+page.svelte', 'utf8');
  const homeSource = readFileSync('src/routes/+page.svelte', 'utf8');

  it('opens with a business diagnosis and a recommended next action', () => {
    expect(source).toContain('type AccountTone');
    expect(source).toContain('interface AccountDecision');
    expect(source).toContain('function getAccountDecision');
    expect(source).toContain('État opérationnel');
    expect(source).toContain('Prochaine action:');
    expect(source).toContain('Impact');
    expect(source).toContain('accountDecision.primaryAction');
  });

  it('keeps credit purchase details behind progressive disclosure', () => {
    expect(source).toContain('<details class="credit-drawer"');
    expect(source).toContain('Crédits de génération séparés');
    expect(source).toContain('Recommandation: {recommendedPack.label}');
    expect(source).toContain('credit-pack--recommended');
    expect(source).not.toContain('<table');
  });

  it('keeps the public proof decision-oriented instead of raw stats', () => {
    expect(homeSource).toContain('« Pourquoi cette note ? » détaille les critères qui pèsent.');
    expect(homeSource).toContain('La décision reste la tienne.');
    expect(homeSource).not.toContain('stat-item__value');
    expect(homeSource).not.toContain('Crédits Premium / mois');
  });

  it('implements the freelance acquisition wedge on the public landing', () => {
    expect(homeSource).toContain('4 plateformes');
    expect(homeSource).toContain('1 seul feed.');
    expect(homeSource).toContain('Tu décides.');
    expect(homeSource).toContain('Extension Chrome gratuite · Freelance tech');
    expect(homeSource).not.toContain('TJM 450-900€');
    expect(homeSource).not.toContain('Développeurs 3+ ans');
    expect(homeSource).not.toContain('Shortlist quotidienne');
    expect(homeSource).toContain('Résumé quotidien à 9 h en notification Chrome');
    expect(homeSource).toContain('Par défaut, tes données restent dans ton navigateur.');
    expect(homeSource).toContain('Ajouter à Chrome — gratuit');
    expect(homeSource).not.toContain('Créer mon compte Premium');
    expect(homeSource).not.toContain('10€<small> TTC/an</small>');
    expect(homeSource).not.toContain('Plusieurs comptes par plateforme');
    expect(homeSource).not.toContain('/mois');
  });
});
