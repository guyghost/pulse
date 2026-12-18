import { describe, it, expect } from 'vitest';
import { validateMessage } from '../../../src/lib/shell/messaging/schemas';

const linkedinDraft = {
  title: 'Consultant Svelte senior',
  summary: 'Résumé LinkedIn normalisé.',
  experiences: [
    {
      title: 'Lead Frontend',
      company: 'Atelier Nova',
      employmentType: 'Freelance',
      location: 'Paris',
      startDate: '2024-01-01',
      endDate: null,
      isCurrent: true,
      description: 'Pilotage produit Svelte.',
      skills: ['Svelte', 'TypeScript'],
      source: 'linkedin',
      sourceExternalId: 'linkedin-experience-0',
      positionIndex: 0,
    },
  ],
  skills: [
    {
      skill: 'Svelte',
      source: 'linkedin',
      confidence: 0.8,
    },
  ],
  education: [
    {
      school: 'Université Paris',
      degree: 'Master',
      field: 'Informatique',
      startDate: '2014-01-01',
      endDate: '2016-01-01',
      description: '',
      source: 'linkedin',
      positionIndex: 0,
    },
  ],
  links: [
    {
      label: 'LinkedIn',
      url: 'https://www.linkedin.com/in/example/',
      source: 'linkedin',
    },
  ],
  source: 'linkedin',
  confidence: 0.85,
  capturedAt: '2026-05-22T10:00:00.000Z',
  profileUrl: 'https://www.linkedin.com/in/example/',
};

const validSettings = {
  scanIntervalMinutes: 30,
  enabledConnectors: ['free-work', 'lehibou'],
  notifications: true,
  autoScan: true,
  maxSemanticPerScan: 10,
  notificationScoreThreshold: 70,
  respectRateLimits: true,
  customDelayMs: 0,
  theme: 'system',
};

// ============================================================================
// validateMessage — structure de base
// ============================================================================

describe('validateMessage — structure de base', () => {
  it('validates the explicit catalogue read failure contract', () => {
    expect(
      validateMessage({
        type: 'FEED_MISSIONS_FAILED',
        payload: { code: 'READ_FAILED', message: 'Catalogue indisponible.' },
      }).valid
    ).toBe(true);
    expect(validateMessage({ type: 'FEED_MISSIONS_FAILED', payload: [] }).valid).toBe(false);
    expect(
      validateMessage({ type: 'FEED_MISSIONS_FAILED', payload: { code: 'UNKNOWN', message: '' } })
        .valid
    ).toBe(false);
    expect(validateMessage({ type: 'FEED_MISSIONS_RESULT', payload: [] }).valid).toBe(true);
  });

  it('accepts the committed TJM population invalidation', () => {
    expect(validateMessage({ type: 'TJM_DATA_UPDATED' }).valid).toBe(true);
  });

  it('rejette null', () => {
    const r = validateMessage(null);
    expect(r.valid).toBe(false);
    if (!r.valid) {
      expect(r.messageType).toBeUndefined();
    }
  });

  it('rejette une string', () => {
    const r = validateMessage('SCAN_START');
    expect(r.valid).toBe(false);
  });

  it('rejette un objet sans champ type', () => {
    const r = validateMessage({ payload: {} });
    expect(r.valid).toBe(false);
  });

  it('accepte un type inconnu (backward compat)', () => {
    const r = validateMessage({ type: 'FUTURE_MESSAGE', payload: {} });
    expect(r.valid).toBe(true);
  });
});

// ============================================================================
// Messages sans payload
// ============================================================================

describe('validateMessage — messages sans payload', () => {
  it('accepte GET_PROFILE', () => {
    expect(validateMessage({ type: 'GET_PROFILE' }).valid).toBe(true);
  });

  it('accepte RESET_LOCAL_DATA', () => {
    expect(validateMessage({ type: 'RESET_LOCAL_DATA' }).valid).toBe(true);
  });

  it('accepte GET_ALERT_HISTORY', () => {
    expect(validateMessage({ type: 'GET_ALERT_HISTORY' }).valid).toBe(true);
  });

  it('accepte les messages de flags side panel sans payload', () => {
    for (const type of [
      'GET_FIRST_SCAN_DONE',
      'GET_PROFILE_BANNER_DISMISSED',
      'SET_PROFILE_BANNER_DISMISSED',
      'GET_ONBOARDING_COMPLETED',
      'SET_ONBOARDING_COMPLETED',
      'CLEAR_ONBOARDING_COMPLETED',
      'GET_FEED_TOUR_SEEN',
      'SET_FEED_TOUR_SEEN',
      'CLEAR_FEED_TOUR_SEEN',
    ]) {
      expect(validateMessage({ type }).valid).toBe(true);
    }
  });
});

describe('validateMessage — scan progressif', () => {
  it('exige un operationId pour démarrer et annuler un scan', () => {
    expect(
      validateMessage({
        type: 'SCAN_START',
        payload: { operationId: 'operation-1', trigger: 'manual' },
      }).valid
    ).toBe(true);
    expect(
      validateMessage({ type: 'SCAN_CANCEL', payload: { operationId: 'operation-1' } }).valid
    ).toBe(true);
    expect(validateMessage({ type: 'SCAN_START' }).valid).toBe(false);
    expect(validateMessage({ type: 'SCAN_CANCEL' }).valid).toBe(false);
  });

  it('valide les ACK non terminaux avec le même operationId', () => {
    expect(
      validateMessage({ type: 'SCAN_STARTED', payload: { operationId: 'operation-1' } }).valid
    ).toBe(true);
    expect(
      validateMessage({
        type: 'SCAN_CANCEL_REQUESTED',
        payload: { operationId: 'operation-1' },
      }).valid
    ).toBe(true);
    expect(validateMessage({ type: 'SCAN_STARTED' }).valid).toBe(false);
    expect(validateMessage({ type: 'SCAN_CANCEL_REQUESTED' }).valid).toBe(false);
  });

  it('valide les rejets de commande non terminaux avec une erreur typée', () => {
    expect(
      validateMessage({
        type: 'SCAN_START_REJECTED',
        payload: {
          operationId: 'operation-1',
          code: 'CHECKPOINT_STORAGE',
          message: 'Session storage indisponible.',
        },
      }).valid
    ).toBe(true);
    expect(
      validateMessage({
        type: 'SCAN_CANCEL_REJECTED',
        payload: {
          operationId: 'operation-1',
          code: 'STALE_OPERATION',
          message: 'Aucun scan actif ne correspond à cette opération.',
        },
      }).valid
    ).toBe(true);
    expect(
      validateMessage({
        type: 'SCAN_START_REJECTED',
        payload: { operationId: 'operation-1', code: 'CHECKPOINT_STORAGE' },
      }).valid
    ).toBe(false);
    expect(
      validateMessage({
        type: 'SCAN_CANCEL_REJECTED',
        payload: { operationId: 'operation-1', message: 'Erreur' },
      }).valid
    ).toBe(false);
  });

  it('accepte SCAN_PARTIAL_RESULT avec missions par connecteur', () => {
    expect(
      validateMessage({
        type: 'SCAN_PARTIAL_RESULT',
        payload: {
          operationId: 'operation-1',
          connectorId: 'free-work',
          connectorName: 'Free-Work',
          missions: [{ id: 'mission-1', title: 'Lead Svelte', source: 'free-work' }],
        },
      }).valid
    ).toBe(true);
  });

  it('rejette SCAN_PARTIAL_RESULT sans connectorId', () => {
    expect(
      validateMessage({
        type: 'SCAN_PARTIAL_RESULT',
        payload: {
          operationId: 'operation-1',
          connectorName: 'Free-Work',
          missions: [{ id: 'mission-1', title: 'Lead Svelte', source: 'free-work' }],
        },
      }).valid
    ).toBe(false);
  });
});

// ============================================================================
// SAVE_PROFILE — limite 10 Ko
// ============================================================================

describe('validateMessage — SAVE_PROFILE', () => {
  it('accepte un payload valide', () => {
    const r = validateMessage({
      type: 'SAVE_PROFILE',
      payload: { skills: ['React'], tjmMin: 500 },
    });
    expect(r.valid).toBe(true);
  });

  it('rejette un payload dépassant 80 Ko', () => {
    const huge = { type: 'SAVE_PROFILE', payload: { bio: 'x'.repeat(81_000) } };
    const r = validateMessage(huge);
    expect(r.valid).toBe(false);
    if (!r.valid) {
      expect(r.errors.some((e) => e.includes('80KB'))).toBe(true);
    }
  });
});

describe('validateMessage — settings bridge', () => {
  it('accepte les messages de lecture et sauvegarde settings', () => {
    expect(validateMessage({ type: 'GET_SETTINGS' }).valid).toBe(true);
    expect(validateMessage({ type: 'SETTINGS_RESULT', payload: validSettings }).valid).toBe(true);
    expect(validateMessage({ type: 'SAVE_SETTINGS', payload: validSettings }).valid).toBe(true);
    expect(validateMessage({ type: 'SETTINGS_UPDATED', payload: validSettings }).valid).toBe(true);
    expect(
      validateMessage({
        type: 'SETTINGS_SAVED',
        payload: { saved: true, settings: validSettings },
      }).valid
    ).toBe(true);
  });

  it('rejette des settings invalides', () => {
    expect(
      validateMessage({
        type: 'SAVE_SETTINGS',
        payload: { ...validSettings, scanIntervalMinutes: 0 },
      }).valid
    ).toBe(false);
  });
});

describe('validateMessage — settings release protocol', () => {
  const releaseSnapshot = {
    settings: validSettings,
    onboardingCompleted: true,
    revision: 4,
    generation: 7,
  };
  const requestId = '93000000-0000-4000-8000-000000000001';
  const commandId = 'settings-release:92000000-0000-4000-8000-000000000001:5:command';

  it('requires lower-case RFC 4122 v4 request IDs', () => {
    for (const invalidRequestId of [
      'A3000000-0000-4000-8000-000000000001',
      '93000000-0000-1000-8000-000000000001',
      '93000000-0000-4000-7000-000000000001',
    ]) {
      expect(
        validateMessage({
          type: 'MUTATE_SETTINGS_RELEASE',
          payload: {
            kind: 'set_consent',
            requestId: invalidRequestId,
            baseRevision: 4,
            targetConsent: true,
          },
        }).valid
      ).toBe(false);
    }
  });

  it('requires strict catalogue-ordered unique connector IDs in intents and snapshots', () => {
    for (const enabledConnectors of [
      ['lehibou', 'free-work'],
      ['free-work', 'free-work'],
      ['unknown-source'],
    ]) {
      expect(
        validateMessage({
          type: 'MUTATE_SETTINGS_RELEASE',
          payload: {
            kind: 'save_settings',
            requestId,
            baseRevision: 4,
            settings: { ...validSettings, enabledConnectors },
          },
        }).valid
      ).toBe(false);
      expect(
        validateMessage({
          type: 'SETTINGS_RELEASE_RESULT',
          payload: {
            status: 'confirmed',
            snapshot: {
              ...releaseSnapshot,
              settings: { ...validSettings, enabledConnectors },
            },
          },
        }).valid
      ).toBe(false);
    }
  });

  it('valide les lectures confirmées, indisponibles et rejetées par la file', () => {
    expect(validateMessage({ type: 'GET_SETTINGS_RELEASE' }).valid).toBe(true);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_RESULT',
        payload: { status: 'confirmed', snapshot: releaseSnapshot },
      }).valid
    ).toBe(true);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_RESULT',
        payload: { status: 'unavailable', reason: 'actor_blocked', snapshot: null },
      }).valid
    ).toBe(true);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_RESULT',
        payload: {
          status: 'transport_rejected',
          reason: 'queue_full',
          commandType: 'read',
          correlationId: null,
          snapshot: null,
        },
      }).valid
    ).toBe(true);
  });

  it('rejette les champs supplémentaires et les métadonnées de lecture manquantes', () => {
    expect(validateMessage({ type: 'GET_SETTINGS_RELEASE', payload: {} }).valid).toBe(false);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_RESULT',
        payload: {
          status: 'confirmed',
          snapshot: { ...releaseSnapshot, source: 'legacy' },
        },
      }).valid
    ).toBe(false);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_RESULT',
        payload: {
          status: 'transport_rejected',
          reason: 'queue_full',
          commandType: 'read',
          snapshot: null,
        },
      }).valid
    ).toBe(false);
  });

  it('valide une intention et son règlement corrélé', () => {
    expect(
      validateMessage({
        type: 'MUTATE_SETTINGS_RELEASE',
        payload: {
          kind: 'set_consent',
          requestId,
          baseRevision: 4,
          targetConsent: true,
        },
      }).valid
    ).toBe(true);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_MUTATION_RESULT',
        payload: {
          status: 'settled',
          outcome: {
            commandId,
            requestId,
            intentDigest: 'a'.repeat(64),
            kind: 'set_consent',
            settledRevision: 4,
            settledGeneration: 7,
            snapshot: releaseSnapshot,
            status: 'committed',
            reason: 'committed',
          },
        },
      }).valid
    ).toBe(true);
  });

  it('rejette une intention enrichie et un rejet de file non corrélé', () => {
    expect(
      validateMessage({
        type: 'MUTATE_SETTINGS_RELEASE',
        payload: {
          kind: 'clear_consent',
          requestId,
          baseRevision: 4,
          targetConsent: false,
          origin: 'sidepanel',
        },
      }).valid
    ).toBe(false);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_MUTATION_RESULT',
        payload: {
          status: 'transport_rejected',
          reason: 'queue_full',
          commandType: 'mutation',
          snapshot: null,
        },
      }).valid
    ).toBe(false);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_MUTATION_RESULT',
        payload: {
          status: 'transport_rejected',
          reason: 'queue_full',
          commandType: 'mutation',
          correlationId: requestId,
          snapshot: null,
        },
      }).valid
    ).toBe(true);
  });

  it('valide le contrôle de reprise et refuse tout payload implicite', () => {
    expect(validateMessage({ type: 'RETRY_SETTINGS_RELEASE' }).valid).toBe(true);
    expect(validateMessage({ type: 'RETRY_SETTINGS_RELEASE', payload: null }).valid).toBe(false);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_RETRY_RESULT',
        payload: { status: 'retry_accepted', snapshot: null },
      }).valid
    ).toBe(true);
    expect(
      validateMessage({
        type: 'SETTINGS_RELEASE_RETRY_RESULT',
        payload: { status: 'retry_accepted', snapshot: null, retryAfterMs: 100 },
      }).valid
    ).toBe(false);
  });

  it('valide un broadcast strict et rejette les métadonnées étrangères', () => {
    const broadcast = {
      type: 'SETTINGS_RELEASE_UPDATED',
      payload: {
        snapshot: releaseSnapshot,
        commandId,
        broadcastId: `${commandId}:broadcast`,
      },
    };
    expect(validateMessage(broadcast).valid).toBe(true);
    expect(
      validateMessage({
        ...broadcast,
        payload: { ...broadcast.payload, revision: releaseSnapshot.revision },
      }).valid
    ).toBe(false);
  });
});

// ============================================================================
// IMPORT_LINKEDIN_PROFILE
// ============================================================================

describe('validateMessage — IMPORT_LINKEDIN_PROFILE', () => {
  it('accepte une demande sans payload depuis le side panel', () => {
    expect(validateMessage({ type: 'IMPORT_LINKEDIN_PROFILE' }).valid).toBe(true);
  });

  it("accepte une demande ciblant l'onglet actif connu", () => {
    expect(validateMessage({ type: 'IMPORT_LINKEDIN_PROFILE', payload: { tabId: 42 } }).valid).toBe(
      true
    );
  });

  it('rejette un tabId invalide', () => {
    expect(validateMessage({ type: 'IMPORT_LINKEDIN_PROFILE', payload: { tabId: -1 } }).valid).toBe(
      false
    );
  });
});

describe('validateMessage — LinkedIn preview and sync import', () => {
  it('accepte une demande de preview sans payload depuis le side panel', () => {
    expect(validateMessage({ type: 'PREVIEW_LINKEDIN_PROFILE' }).valid).toBe(true);
  });

  it("accepte une demande de preview ciblant l'onglet actif connu", () => {
    expect(
      validateMessage({ type: 'PREVIEW_LINKEDIN_PROFILE', payload: { tabId: 42 } }).valid
    ).toBe(true);
  });

  it('rejette un tabId de preview invalide', () => {
    expect(
      validateMessage({ type: 'PREVIEW_LINKEDIN_PROFILE', payload: { tabId: -1 } }).valid
    ).toBe(false);
  });

  it('accepte une preview LinkedIn extraite', () => {
    const result = validateMessage({
      type: 'LINKEDIN_PROFILE_PREVIEWED',
      payload: { extracted: true, profile: linkedinDraft },
    });

    expect(result).toMatchObject({
      valid: true,
      message: {
        payload: {
          profile: { experiences: [{ employmentType: 'Freelance' }] },
        },
      },
    });
  });

  it('accepte une erreur de preview LinkedIn typée', () => {
    expect(
      validateMessage({
        type: 'LINKEDIN_PROFILE_PREVIEWED',
        payload: {
          extracted: false,
          errorCode: 'session_required',
          errorMessage: 'Session LinkedIn requise.',
        },
      }).valid
    ).toBe(true);
  });

  it('accepte une demande de sync du draft LinkedIn confirmé', () => {
    expect(
      validateMessage({
        type: 'SYNC_LINKEDIN_PROFILE_IMPORT',
        payload: { profile: linkedinDraft },
      }).valid
    ).toBe(true);
  });

  it("applique un type d'emploi nul au draft d'un ancien contexte d'extension", () => {
    const legacyDraft = {
      ...linkedinDraft,
      experiences: linkedinDraft.experiences.map(
        ({ employmentType: _employmentType, ...experience }) => experience
      ),
    };
    const result = validateMessage({
      type: 'SYNC_LINKEDIN_PROFILE_IMPORT',
      payload: { profile: legacyDraft },
    });

    expect(result).toMatchObject({
      valid: true,
      message: {
        payload: {
          profile: { experiences: [{ employmentType: null }] },
        },
      },
    });
  });

  it('accepte un draft de profil canonique venant d’une autre plateforme enregistrable', () => {
    const maltDraft = {
      ...linkedinDraft,
      source: 'malt',
      profileUrl: 'https://www.malt.fr/profile/example',
      experiences: linkedinDraft.experiences.map((experience) => ({
        ...experience,
        source: 'malt',
      })),
      skills: linkedinDraft.skills.map((skill) => ({ ...skill, source: 'malt' })),
      education: linkedinDraft.education.map((education) => ({ ...education, source: 'malt' })),
      links: linkedinDraft.links.map((link) => ({ ...link, source: 'malt' })),
    };

    expect(
      validateMessage({
        type: 'SYNC_LINKEDIN_PROFILE_IMPORT',
        payload: { profile: maltDraft },
      }).valid
    ).toBe(true);
  });

  it('rejette un draft de profil dont les sources enfants ne correspondent pas à la source racine', () => {
    expect(
      validateMessage({
        type: 'SYNC_LINKEDIN_PROFILE_IMPORT',
        payload: { profile: { ...linkedinDraft, source: 'malt' } },
      }).valid
    ).toBe(false);
  });

  it('rejette une source mission-only pour un draft de profil canonique', () => {
    const freeWorkDraft = {
      ...linkedinDraft,
      source: 'free-work',
      experiences: linkedinDraft.experiences.map((experience) => ({
        ...experience,
        source: 'free-work',
      })),
      skills: linkedinDraft.skills.map((skill) => ({ ...skill, source: 'free-work' })),
      education: linkedinDraft.education.map((education) => ({
        ...education,
        source: 'free-work',
      })),
      links: linkedinDraft.links.map((link) => ({ ...link, source: 'free-work' })),
    };

    expect(
      validateMessage({
        type: 'SYNC_LINKEDIN_PROFILE_IMPORT',
        payload: { profile: freeWorkDraft },
      }).valid
    ).toBe(false);
  });
});

describe('validateMessage — VERIFY_PROFILE_PAGE', () => {
  it('accepte une vérification de profil avec champs attendus', () => {
    expect(
      validateMessage({
        type: 'VERIFY_PROFILE_PAGE',
        payload: {
          url: 'https://www.linkedin.com/in/example/',
          fields: [{ id: 'title', label: 'Titre', value: 'Lead Svelte' }],
        },
      }).valid
    ).toBe(true);
  });

  it('rejette une URL de vérification invalide', () => {
    expect(
      validateMessage({
        type: 'VERIFY_PROFILE_PAGE',
        payload: {
          url: 'not-a-url',
          fields: [{ id: 'title', label: 'Titre', value: 'Lead Svelte' }],
        },
      }).valid
    ).toBe(false);
  });

  it('accepte un résultat de vérification sans texte de page brut', () => {
    expect(
      validateMessage({
        type: 'PROFILE_PAGE_VERIFIED',
        payload: {
          read: { status: 'available', finalUrl: 'https://www.linkedin.com/in/example/' },
          comparisons: [
            { fieldId: 'title', label: 'Titre', expected: 'Lead Svelte', status: 'match' },
          ],
          summary: { matches: 1, mismatches: 0, missing: 0 },
        },
      }).valid
    ).toBe(true);
  });

  it('rejette un résultat qui renvoie le texte brut de la page au side panel', () => {
    expect(
      validateMessage({
        type: 'PROFILE_PAGE_VERIFIED',
        payload: {
          read: {
            status: 'available',
            finalUrl: 'https://www.linkedin.com/in/example/',
            text: 'raw page',
          },
          comparisons: [],
          summary: { matches: 0, mismatches: 0, missing: 0 },
        },
      }).valid
    ).toBe(false);
  });
});

describe('validateMessage — LOCAL_DATA_RESET', () => {
  it('accepte un reset local réussi', () => {
    expect(
      validateMessage({
        type: 'LOCAL_DATA_RESET',
        payload: { reset: true },
      }).valid
    ).toBe(true);
  });

  it('accepte un reset local échoué avec raison typée', () => {
    expect(
      validateMessage({
        type: 'LOCAL_DATA_RESET',
        payload: { reset: false, reason: 'IndexedDB deletion is blocked.' },
      }).valid
    ).toBe(true);
  });
});

// ============================================================================
// MISSIONS_UPDATED — limite 500 items
// ============================================================================

describe('validateMessage — MISSIONS_UPDATED', () => {
  const validMission = { id: 'm1', title: 'Dev React', source: 'freework' };

  it("accepte jusqu'à 500 missions", () => {
    const missions = Array.from({ length: 500 }, (_, i) => ({ ...validMission, id: `m${i}` }));
    const r = validateMessage({ type: 'MISSIONS_UPDATED', payload: missions });
    expect(r.valid).toBe(true);
  });

  it('rejette plus de 500 missions', () => {
    const missions = Array.from({ length: 501 }, (_, i) => ({ ...validMission, id: `m${i}` }));
    const r = validateMessage({ type: 'MISSIONS_UPDATED', payload: missions });
    expect(r.valid).toBe(false);
    if (!r.valid) {
      expect(r.errors.some((e) => e.includes('500'))).toBe(true);
    }
  });

  it("rejette un payload qui n'est pas un array", () => {
    const r = validateMessage({ type: 'MISSIONS_UPDATED', payload: 'not-an-array' });
    expect(r.valid).toBe(false);
  });
});

describe('validateMessage — feed local data bridge', () => {
  it('accepte les demandes de lecture feed sans payload', () => {
    expect(validateMessage({ type: 'GET_FEED_MISSIONS' }).valid).toBe(true);
    expect(validateMessage({ type: 'GET_FEED_FAVORITES' }).valid).toBe(true);
    expect(validateMessage({ type: 'GET_FEED_HIDDEN' }).valid).toBe(true);
    expect(validateMessage({ type: 'GET_FEED_SORT' }).valid).toBe(true);
    expect(validateMessage({ type: 'GET_FEED_SAVED_VIEWS' }).valid).toBe(true);
    expect(validateMessage({ type: 'GET_SEEN_MISSIONS' }).valid).toBe(true);
    expect(validateMessage({ type: 'GET_NOTIFIED_MISSIONS' }).valid).toBe(true);
    expect(validateMessage({ type: 'NOTIFIED_MISSIONS_RESULT', payload: ['a'] }).valid).toBe(true);
    expect(validateMessage({ type: 'NOTIFIED_MISSIONS_RESULT', payload: [42] }).valid).toBe(false);
    expect(validateMessage({ type: 'GET_PERSISTED_CONNECTOR_STATUSES' }).valid).toBe(true);
  });

  it('accepte les écritures feed locales bornées', () => {
    expect(
      validateMessage({ type: 'SAVE_FEED_FAVORITES', payload: { 'mission-1': 1779436800000 } })
        .valid
    ).toBe(true);
    expect(
      validateMessage({ type: 'SAVE_FEED_HIDDEN', payload: { 'mission-2': 1779436800000 } }).valid
    ).toBe(true);
    expect(validateMessage({ type: 'SAVE_SEEN_MISSIONS', payload: ['mission-1'] }).valid).toBe(
      true
    );
    expect(validateMessage({ type: 'SAVE_FEED_SORT', payload: 'date' }).valid).toBe(true);
    expect(
      validateMessage({
        type: 'SAVE_FEED_SAVED_VIEWS',
        payload: [
          {
            id: 'view-1',
            name: 'Prioritaires',
            filters: {
              searchQuery: '',
              selectedStacks: ['Svelte'],
              selectedSource: null,
              selectedRemote: 'full',
              selectedSeniority: 'senior',
              selectedScoreBucket: 'strong',
              decisionPreset: null,
              showNewOnly: false,
              showFavoritesOnly: false,
              showHidden: false,
              sortBy: 'score',
            },
            createdAt: 1779436800000,
            updatedAt: 1779436800000,
          },
        ],
      }).valid
    ).toBe(true);
    expect(validateMessage({ type: 'RESET_NEW_MISSION_COUNT' }).valid).toBe(true);
    expect(validateMessage({ type: 'CLEAR_EXTENSION_BADGE' }).valid).toBe(true);
    expect(
      validateMessage({ type: 'OPEN_EXTERNAL_URL', payload: { url: 'https://www.free-work.com/' } })
        .valid
    ).toBe(true);
  });

  it('rejette les timestamps feed négatifs', () => {
    expect(
      validateMessage({ type: 'SAVE_FEED_FAVORITES', payload: { 'mission-1': -1 } }).valid
    ).toBe(false);
  });

  it('rejette trop de vues feed sauvegardées', () => {
    const views = Array.from({ length: 13 }, (_, index) => ({
      id: `view-${index}`,
      name: `Vue ${index}`,
      filters: {
        searchQuery: '',
        selectedStacks: [],
        selectedSource: null,
        selectedRemote: null,
        selectedSeniority: null,
        selectedScoreBucket: null,
        decisionPreset: null,
        showNewOnly: false,
        showFavoritesOnly: false,
        showHidden: false,
        sortBy: 'score',
      },
      createdAt: 1779436800000,
      updatedAt: 1779436800000,
    }));

    expect(validateMessage({ type: 'SAVE_FEED_SAVED_VIEWS', payload: views }).valid).toBe(false);
  });

  it('rejette les URLs externes non HTTPS', () => {
    expect(
      validateMessage({ type: 'OPEN_EXTERNAL_URL', payload: { url: 'http://example.com/' } }).valid
    ).toBe(false);
  });

  it('accepte les statuts connecteurs persistés', () => {
    expect(
      validateMessage({
        type: 'PERSISTED_CONNECTOR_STATUSES_RESULT',
        payload: [
          {
            connectorId: 'free-work',
            connectorName: 'Free-Work',
            lastState: 'done',
            missionsCount: 2,
            error: null,
            lastSyncAt: 1779436800000,
            lastSuccessAt: 1779436800000,
          },
        ],
      }).valid
    ).toBe(true);
  });
});

describe('validateMessage — connector recheck settlement', () => {
  it('accepte les axes scan et activation distincts', () => {
    expect(
      validateMessage({
        type: 'CONNECTOR_RECHECK_RESULT',
        payload: {
          snapshots: [],
          scan: 'failed',
          activation: 'already_confirmed',
        },
      }).valid
    ).toBe(true);
  });

  it("rejette l'ancien résultat ambigu de santé", () => {
    expect(
      validateMessage({
        type: 'CONNECTOR_RECHECK_RESULT',
        payload: [],
      }).valid
    ).toBe(false);
  });
});

// ============================================================================
// UPDATE_TRACKING — statuts valides
// ============================================================================

describe('validateMessage — UPDATE_TRACKING', () => {
  it('accepte un payload valide', () => {
    const r = validateMessage({
      type: 'UPDATE_TRACKING',
      payload: { missionId: 'm1', status: 'applied' },
    });
    expect(r.valid).toBe(true);
  });

  it('accepte un note optionnelle', () => {
    const r = validateMessage({
      type: 'UPDATE_TRACKING',
      payload: { missionId: 'm1', status: 'interview', note: 'Rappel lundi' },
    });
    expect(r.valid).toBe(true);
  });

  it('rejette un statut invalide', () => {
    const r = validateMessage({
      type: 'UPDATE_TRACKING',
      payload: { missionId: 'm1', status: 'hacked' },
    });
    expect(r.valid).toBe(false);
  });

  it('rejette une note dépassant 2048 chars', () => {
    const r = validateMessage({
      type: 'UPDATE_TRACKING',
      payload: { missionId: 'm1', status: 'applied', note: 'x'.repeat(2049) },
    });
    expect(r.valid).toBe(false);
  });
});

// ============================================================================
// UPDATE_TRACKING_DETAILS — champs de suivi synchronises
// ============================================================================

describe('validateMessage — UPDATE_TRACKING_DETAILS', () => {
  it('accepte une prochaine action ISO', () => {
    const r = validateMessage({
      type: 'UPDATE_TRACKING_DETAILS',
      payload: { missionId: 'm1', nextActionAt: '2026-05-24T09:00:00.000Z' },
    });
    expect(r.valid).toBe(true);
  });

  it('accepte la suppression de prochaine action', () => {
    const r = validateMessage({
      type: 'UPDATE_TRACKING_DETAILS',
      payload: { missionId: 'm1', nextActionAt: null },
    });
    expect(r.valid).toBe(true);
  });

  it('laisse une date bornée au handler pour une erreur métier typée', () => {
    const r = validateMessage({
      type: 'UPDATE_TRACKING_DETAILS',
      payload: { missionId: 'm1', nextActionAt: 'demain' },
    });
    expect(r.valid).toBe(true);
  });
});

// ============================================================================
// TRACKING_UPDATED — payload canonique
// ============================================================================

describe('validateMessage — TRACKING_UPDATED', () => {
  it('accepte un tracking canonique complet', () => {
    const r = validateMessage({
      type: 'TRACKING_UPDATED',
      payload: {
        missionId: 'm1',
        currentStatus: 'application_prepared',
        history: [
          { from: null, to: 'detected', timestamp: 1779436800000, note: null },
          { from: 'detected', to: 'selected', timestamp: 1779436900000, note: null },
          {
            from: 'selected',
            to: 'application_prepared',
            timestamp: 1779437000000,
            note: 'Pitch prêt',
          },
        ],
        generatedAssetIds: ['asset-1'],
        userRating: 4,
        notes: 'Bon fit Svelte',
        nextActionAt: '2026-05-24T09:00:00.000Z',
      },
    });

    expect(r.valid).toBe(true);
  });

  it('rejette un tracking contenant un statut legacy', () => {
    const r = validateMessage({
      type: 'TRACKING_UPDATED',
      payload: {
        missionId: 'm1',
        currentStatus: 'interested',
        history: [{ from: null, to: 'new', timestamp: 1779436800000, note: null }],
        generatedAssetIds: [],
        userRating: null,
        notes: '',
        nextActionAt: null,
      },
    });

    expect(r.valid).toBe(false);
  });
});

// ============================================================================
// RESTORE_TRACKING — undo de suivi
// ============================================================================

describe('validateMessage — RESTORE_TRACKING', () => {
  it('accepte un snapshot précédent', () => {
    const r = validateMessage({
      type: 'RESTORE_TRACKING',
      payload: {
        missionId: 'm1',
        tracking: {
          missionId: 'm1',
          currentStatus: 'selected',
          history: [
            { from: null, to: 'detected', timestamp: 1779436800000, note: null },
            { from: 'detected', to: 'selected', timestamp: 1779436900000, note: null },
          ],
          generatedAssetIds: [],
          userRating: null,
          notes: '',
          nextActionAt: null,
        },
      },
    });

    expect(r.valid).toBe(true);
  });

  it('accepte une restauration vers mission non suivie', () => {
    const r = validateMessage({
      type: 'RESTORE_TRACKING',
      payload: { missionId: 'm1', tracking: null },
    });

    expect(r.valid).toBe(true);
  });

  it('laisse un snapshot borné au handler pour une erreur métier typée', () => {
    const r = validateMessage({
      type: 'RESTORE_TRACKING',
      payload: {
        missionId: 'm1',
        tracking: {
          missionId: 'm1',
          currentStatus: 'selected',
          history: [],
          generatedAssetIds: [],
          userRating: null,
          notes: '',
          nextActionAt: null,
        },
      },
    });

    expect(r.valid).toBe(true);
  });
});

// ============================================================================
// TRACKING_FAILED / TRACKING_RESTORED — truthful v1 settlement contract
// ============================================================================

describe('validateMessage — tracking settlement v1', () => {
  const loadFailure = {
    type: 'TRACKING_FAILED',
    payload: {
      version: 1,
      code: 'LOAD_FAILED',
      intent: 'load',
      missionId: null,
      mutationId: null,
      message: 'Impossible de charger le suivi des candidatures.',
      recoverable: true,
    },
  } as const;

  it('accepts the exact structured-clone-safe load failure', () => {
    expect(validateMessage(loadFailure).valid).toBe(true);
  });

  it.each([
    ['transition', 'Impossible d’enregistrer le nouveau statut.'],
    ['details', 'Impossible d’enregistrer les détails de suivi.'],
    ['restore', 'Impossible d’annuler la modification.'],
  ] as const)('accepts PERSIST_FAILED for %s with exact identity', (intent, message) => {
    expect(
      validateMessage({
        type: 'TRACKING_FAILED',
        payload: {
          version: 1,
          code: 'PERSIST_FAILED',
          intent,
          missionId: 'mission-1',
          mutationId: null,
          message,
          recoverable: true,
        },
      }).valid
    ).toBe(true);
  });

  it.each([
    ['STALE_UNDO', 'restore'],
    ['APPLICATION_BUSY', 'transition'],
    ['CANCELLED', 'details'],
    ['WORKER_RESTARTED', 'restore'],
  ])('rejects reserved wire-v1 code %s', (code, intent) => {
    expect(
      validateMessage({
        type: 'TRACKING_FAILED',
        payload: {
          ...loadFailure.payload,
          code,
          intent,
          missionId: 'mission-1',
        },
      }).valid
    ).toBe(false);
  });

  it.each([
    { payload: { ...loadFailure.payload, version: 2 } },
    { payload: { ...loadFailure.payload, missionId: 'mission-1' } },
    { payload: { ...loadFailure.payload, mutationId: 'mutation-1' } },
    { payload: { ...loadFailure.payload, recoverable: false } },
    { payload: { ...loadFailure.payload, message: 'storage down' } },
    {
      payload: {
        ...loadFailure.payload,
        code: 'INVALID_TRANSITION',
        intent: 'load',
        recoverable: false,
        message: 'Ce changement de statut n’est pas autorisé.',
      },
    },
  ])('rejects invalid failure fields %#', ({ payload }) => {
    expect(validateMessage({ type: 'TRACKING_FAILED', payload }).valid).toBe(false);
  });

  it('requires restore success identity even when the confirmed tracking is null', () => {
    expect(
      validateMessage({
        type: 'TRACKING_RESTORED',
        payload: { missionId: 'mission-1', tracking: null },
      }).valid
    ).toBe(true);
    expect(validateMessage({ type: 'TRACKING_RESTORED', payload: null }).valid).toBe(false);
  });

  it('rejects a restore success whose nested identity differs', () => {
    expect(
      validateMessage({
        type: 'TRACKING_RESTORED',
        payload: {
          missionId: 'mission-1',
          tracking: {
            missionId: 'mission-2',
            currentStatus: 'selected',
            history: [{ from: null, to: 'detected', timestamp: 1, note: null }],
            generatedAssetIds: [],
            userRating: null,
            notes: '',
            nextActionAt: null,
          },
        },
      }).valid
    ).toBe(false);
  });

  it('validates TRACKINGS_RESULT as canonical records instead of unknown', () => {
    expect(validateMessage({ type: 'TRACKINGS_RESULT', payload: {} }).valid).toBe(false);
    expect(validateMessage({ type: 'TRACKINGS_RESULT', payload: [] }).valid).toBe(true);
  });

  it('rejects an empty mission identity before the tracking handler runs', () => {
    expect(
      validateMessage({
        type: 'UPDATE_TRACKING',
        payload: { missionId: '', status: 'selected' },
      }).valid
    ).toBe(false);
  });

  it.each(['TRACKING_UPDATED', 'TRACKINGS_RESULT', 'TRACKING_RESTORED'] as const)(
    'rejects a %s record whose current status disagrees with its history',
    (type) => {
      const inconsistent = {
        missionId: 'mission-1',
        currentStatus: 'applied',
        history: [{ from: null, to: 'selected', timestamp: 1, note: null }],
        generatedAssetIds: [],
        userRating: null,
        notes: '',
        nextActionAt: null,
      };
      const payload =
        type === 'TRACKINGS_RESULT'
          ? [inconsistent]
          : type === 'TRACKING_RESTORED'
            ? { missionId: 'mission-1', tracking: inconsistent }
            : inconsistent;

      expect(validateMessage({ type, payload }).valid).toBe(false);
    }
  );

  it.each(['TRACKING_UPDATED', 'TRACKINGS_RESULT', 'TRACKING_RESTORED'] as const)(
    'rejects a %s terminal record with a scheduled follow-up',
    (type) => {
      const inconsistent = {
        missionId: 'mission-1',
        currentStatus: 'accepted',
        history: [{ from: 'offer', to: 'accepted', timestamp: 1, note: null }],
        generatedAssetIds: [],
        userRating: null,
        notes: '',
        nextActionAt: '2026-07-30T09:00:00.000Z',
      };
      const payload =
        type === 'TRACKINGS_RESULT'
          ? [inconsistent]
          : type === 'TRACKING_RESTORED'
            ? { missionId: 'mission-1', tracking: inconsistent }
            : inconsistent;

      expect(validateMessage({ type, payload }).valid).toBe(false);
    }
  );
});

// ============================================================================
// ALERT_HISTORY_RESULT — historique d'alertes
// ============================================================================

describe('validateMessage — ALERT_HISTORY_RESULT', () => {
  it('accepte un historique borne', () => {
    const r = validateMessage({
      type: 'ALERT_HISTORY_RESULT',
      payload: [
        {
          id: 'alert-1',
          triggeredAt: 1779436800000,
          missionCount: 2,
          missionIds: ['m1', 'm2'],
          missionTitles: ['Mission Svelte', 'Mission React'],
          scoreThreshold: 80,
          minDailyRate: 650,
          requiredStacks: ['Svelte'],
          maxResults: 5,
        },
      ],
    });

    expect(r.valid).toBe(true);
  });

  it('rejette un historique trop volumineux', () => {
    const r = validateMessage({
      type: 'ALERT_HISTORY_RESULT',
      payload: Array.from({ length: 21 }, (_, index) => ({
        id: `alert-${index}`,
        triggeredAt: 1779436800000 + index,
        missionCount: 1,
        missionIds: [`m${index}`],
        missionTitles: [`Mission ${index}`],
        scoreThreshold: 80,
        minDailyRate: 0,
        requiredStacks: [],
        maxResults: 5,
      })),
    });

    expect(r.valid).toBe(false);
  });
});

// ============================================================================
// TJM analysis
// ============================================================================

describe('validateMessage — TJM analysis', () => {
  it('accepte une demande d’analyse TJM filtrée', () => {
    const r = validateMessage({
      type: 'GET_TJM_ANALYSIS',
      payload: { profileStacks: ['Svelte', 'TypeScript'], region: 'remote' },
    });
    expect(r.valid).toBe(true);
  });

  it('accepte un résultat d’analyse TJM nullable', () => {
    expect(
      validateMessage({
        type: 'TJM_ANALYSIS_RESULT',
        payload: { analysis: null },
      }).valid
    ).toBe(true);
  });

  it('rejette une région TJM inconnue', () => {
    const r = validateMessage({
      type: 'GET_TJM_ANALYSIS',
      payload: { region: 'moon' },
    });
    expect(r.valid).toBe(false);
  });
});

// ============================================================================
// SHOW_TOAST
// ============================================================================

describe('validateMessage — SHOW_TOAST', () => {
  it('accepte un toast valide', () => {
    const r = validateMessage({
      type: 'SHOW_TOAST',
      payload: { message: 'Hello', toastType: 'success', duration: 3000 },
    });
    expect(r.valid).toBe(true);
  });

  it('rejette un toastType invalide', () => {
    const r = validateMessage({
      type: 'SHOW_TOAST',
      payload: { message: 'Hello', toastType: 'critical' },
    });
    expect(r.valid).toBe(false);
  });

  it('rejette un duration hors limites', () => {
    const r = validateMessage({
      type: 'SHOW_TOAST',
      payload: { message: 'Hello', toastType: 'info', duration: 999_999 },
    });
    expect(r.valid).toBe(false);
  });
});

// ============================================================================
// GENERATE_ASSET
// ============================================================================

describe('validateMessage — GENERATE_ASSET', () => {
  it('accepte un payload valide', () => {
    const r = validateMessage({
      type: 'GENERATE_ASSET',
      payload: { missionId: 'm1', generationType: 'cover-message' },
    });
    expect(r.valid).toBe(true);
  });

  it('rejette un generationType invalide', () => {
    const r = validateMessage({
      type: 'GENERATE_ASSET',
      payload: { missionId: 'm1', generationType: 'magic' },
    });
    expect(r.valid).toBe(false);
  });
});

it('accepts an explicit failed saved-search read separately from an empty catalogue', () => {
  expect(validateMessage({ type: 'FEED_SAVED_VIEWS_FAILED' }).valid).toBe(true);
  expect(validateMessage({ type: 'FEED_SAVED_VIEWS_RESULT', payload: [] }).valid).toBe(true);
});
