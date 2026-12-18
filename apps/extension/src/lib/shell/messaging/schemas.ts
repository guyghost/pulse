/**
 * Bridge Message Schemas — Zod validation for all BridgeMessage variants.
 *
 * Shell only: validation schemas at the trust boundary.
 * Inferred types are compatible with BridgeMessage (no duplication).
 *
 * Payload limits:
 *   - MISSIONS_UPDATED: ≤ 500 missions
 *   - SAVE_PROFILE     : payload ≤ 10 KB serialized
 *   - URLs             : https:// only, ≤ 2048 chars
 */

import { z } from 'zod';
import { TJMFiltersSchema, TJMSampleAnalysisSchema } from '../storage/tjm-schemas';
import type { MissionTracking } from '../../core/types/tracking';
import {
  TASK5_APPLICATION_TRACKING_ERROR_CODES,
  isSerializedApplicationTrackingError,
} from '../../core/tracking/application-tracking-error';
import { isCanonicalMissionTracking } from '../../core/tracking/application-tracking-contract';
import { CANONICAL_INCLUDED_CONNECTOR_IDS } from '../connectors/build-config';
import {
  CopilotLinkResultPayloadSchema,
  CopilotDeleteResultPayloadSchema,
  CopilotDossierResultPayloadSchema,
  CopilotEntitlementResultPayloadSchema,
  CopilotJobIdSchema,
  CopilotJobResultPayloadSchema,
  CopilotMissionFieldSchema,
  CopilotMissionIdSchema,
  CopilotOperationKindSchema,
  CopilotProfileFieldSchema,
  CopilotRequestIdSchema,
} from '../copilot/validation';
import {
  COPILOT_MISSION_FIELD_ALLOWLIST,
  COPILOT_PROFILE_FIELD_ALLOWLIST,
  MAX_COPILOT_EVIDENCE_ITEMS,
} from '@pulse/domain';

// ============================================================================
// Reusable validation helpers
// ============================================================================

const SafeString = z.string().max(4096);
const ReleaseUuidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

const CanonicalEnabledConnectorIdsSchema = z
  .array(z.string().min(1).max(120))
  .max(50)
  .refine((ids) => {
    if (new Set(ids).size !== ids.length) {
      return false;
    }
    const indexes = ids.map((id) =>
      CANONICAL_INCLUDED_CONNECTOR_IDS.findIndex((connectorId) => connectorId === id)
    );
    return indexes.every(
      (index, position) => index >= 0 && (position === 0 || indexes[position - 1] < index)
    );
  }, 'Enabled connector IDs must be unique and follow the shipped catalogue order');

/** Validates that a serialized object doesn't exceed N bytes */
function maxBytes(maxB: number) {
  return (val: unknown): boolean => {
    try {
      return JSON.stringify(val).length <= maxB;
    } catch {
      return false;
    }
  };
}

// ============================================================================
// Schemas per message type
// ============================================================================

// ── Form Assistant (shared sub-schema) ───────────────────────────────────────

const FieldKindSchema = z.enum([
  'first-name',
  'last-name',
  'full-name',
  'email',
  'phone',
  'linkedin',
  'cover-letter',
  'availability',
  'tjm',
  'skill',
  'address',
  'job-title',
  'free-text',
]);
const FieldInputTypeSchema = z.enum([
  'text',
  'textarea',
  'email',
  'tel',
  'url',
  'search',
  'contenteditable',
]);
const FieldDescriptorSchema = z
  .object({
    kind: FieldKindSchema,
    label: z.string().max(120),
    placeholder: z.string().max(200),
    inputType: FieldInputTypeSchema,
    required: z.boolean(),
  })
  .strict();

// ── Missions ─────────────────────────────────────────────────────────────────

const MissionSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    source: z.string(),
  })
  .passthrough(); // Other Mission fields are accepted

const MissionsPayloadSchema = z.array(MissionSchema).max(500, {
  message: 'MISSIONS_UPDATED payload exceeds 500 items limit',
});

const ScanOperationIdSchema = z.string().min(1).max(128);

const FeedIdTimestampMapSchema = z
  .record(z.string().max(256), z.number().int().min(0))
  .refine(maxBytes(120_000), { message: 'Feed id map payload exceeds 120KB limit' });

const MissionIdsHistorySchema = z
  .array(z.string().min(1).max(256))
  .max(10_000)
  .refine(maxBytes(160_000), { message: 'Mission id history payload exceeds 160KB limit' });

const FeedSortSchema = z.enum(['score', 'date', 'tjm', 'personalized']);

const FeedSavedViewSchema = z
  .object({
    id: z.string().min(1).max(80),
    name: z.string().min(1).max(48),
    filters: z
      .object({
        scoreFilterMode: z.enum(['minimum', 'exact']).default('exact'),
        selectedTjmMin: z.number().positive().nullable().optional(),
        searchQuery: z.string().max(120),
        selectedStacks: z.array(z.string().min(1).max(48)).max(24),
        selectedSource: z
          .enum(['free-work', 'lehibou', 'hiway', 'collective', 'cherry-pick', 'malt'])
          .nullable(),
        selectedRemote: z.enum(['full', 'hybrid', 'onsite']).nullable(),
        selectedCategory: z
          .enum([
            'frontend',
            'backend',
            'fullstack',
            'mobile',
            'data',
            'devops',
            'product',
            'design',
            'other',
          ])
          .nullable()
          .default(null),
        selectedSeniority: z.enum(['junior', 'confirmed', 'senior']).nullable(),
        selectedScoreBucket: z.enum(['strong', 'good', 'weak']).nullable(),
        decisionPreset: z
          .enum(['priority', 'remote-compatible', 'tjm-negotiation', 'new'])
          .nullable()
          .default(null),
        showNewOnly: z.boolean(),
        showFavoritesOnly: z.boolean(),
        showHidden: z.boolean(),
        sortBy: FeedSortSchema,
      })
      .strict(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  })
  .strict();

const FeedSavedViewsSchema = z
  .array(FeedSavedViewSchema)
  .max(12)
  .refine(maxBytes(30_000), { message: 'Feed saved views payload exceeds 30KB limit' });

const ConnectedAlertPreferencesSchema = z
  .object({
    enabled: z.boolean(),
    scoreThreshold: z.number().int().min(0).max(100),
    minDailyRate: z.number().int().min(0).max(5000),
    requiredStacks: z.array(z.string().min(1).max(40)).max(12),
    maxResults: z.number().int().min(1).max(20),
    mutedUntil: z.string().max(40).nullable(),
    revision: z.number().int().min(1),
    updatedAt: z.string().max(40),
  })
  .strict()
  .refine(maxBytes(4_000), { message: 'Alert preferences payload exceeds 4KB limit' });

const AlertHistoryEntrySchema = z
  .object({
    id: z.string().min(1).max(180),
    triggeredAt: z.number().int().min(0),
    missionCount: z.number().int().min(0).max(500),
    missionIds: z.array(z.string().min(1).max(256)).max(20),
    missionTitles: z.array(z.string().min(1).max(180)).max(5),
    scoreThreshold: z.number().int().min(0).max(100),
    minDailyRate: z.number().int().min(0).max(5000),
    requiredStacks: z.array(z.string().min(1).max(40)).max(12),
    maxResults: z.number().int().min(1).max(20),
  })
  .strict();

const AlertHistorySchema = z
  .array(AlertHistoryEntrySchema)
  .max(20)
  .refine(maxBytes(30_000), { message: 'Alert history payload exceeds 30KB limit' });

const PersistedConnectorStatusSchema = z
  .object({
    connectorId: z.string().min(1).max(120),
    connectorName: z.string().min(1).max(120),
    lastState: z.enum(['done', 'error']),
    missionsCount: z.number().int().min(0),
    error: z.record(z.string(), z.unknown()).nullable(),
    lastSyncAt: z.number().int().min(0),
    lastSuccessAt: z.number().int().min(0).nullable(),
  })
  .strict();

const AppSettingsSchema = z
  .object({
    scanIntervalMinutes: z.number().int().min(1).max(1440),
    enabledConnectors: CanonicalEnabledConnectorIdsSchema,
    notifications: z.boolean(),
    autoScan: z.boolean(),
    maxSemanticPerScan: z.number().int().min(0).max(100),
    notificationScoreThreshold: z.number().int().min(0).max(100),
    respectRateLimits: z.boolean(),
    customDelayMs: z.number().int().min(0).max(60000),
    theme: z.enum(['light', 'dark', 'system']),
    // Classification fields back-fill snapshots emitted by older builds.
    classificationEnabled: z.boolean().default(true),
    maxClassificationPerScan: z.number().int().min(0).max(100).default(25),
    classificationConfidenceThreshold: z.number().min(0).max(1).default(0.7),
  })
  .strict();

const SettingsReleaseSnapshotSchema = z
  .object({
    settings: AppSettingsSchema,
    onboardingCompleted: z.boolean(),
    revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    generation: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  })
  .strict();

const SettingsReleaseReadResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('confirmed'), snapshot: SettingsReleaseSnapshotSchema }).strict(),
  z
    .object({
      status: z.literal('unavailable'),
      reason: z.enum(['actor_blocked', 'storage_ambiguous']),
      snapshot: z.null(),
    })
    .strict(),
  z
    .object({
      status: z.literal('transport_rejected'),
      reason: z.literal('queue_full'),
      commandType: z.literal('read'),
      correlationId: z.null(),
      snapshot: z.null(),
    })
    .strict(),
]);

const SettingsReleaseIntentSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('save_settings'),
      requestId: ReleaseUuidSchema,
      baseRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
      settings: AppSettingsSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('set_consent'),
      requestId: ReleaseUuidSchema,
      baseRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
      targetConsent: z.literal(true),
    })
    .strict(),
  z
    .object({
      kind: z.literal('clear_consent'),
      requestId: ReleaseUuidSchema,
      baseRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
      targetConsent: z.literal(false),
    })
    .strict(),
]);

const SettingsReleaseOutcomeBaseSchema = z.object({
  commandId: z.string().min(1).max(180),
  requestId: ReleaseUuidSchema,
  intentDigest: z.string().regex(/^[0-9a-f]{64}$/),
  kind: z.enum(['save_settings', 'set_consent', 'clear_consent']),
  settledRevision: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  settledGeneration: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  snapshot: SettingsReleaseSnapshotSchema,
});

const SettingsReleaseOutcomeSchema = z.discriminatedUnion('status', [
  SettingsReleaseOutcomeBaseSchema.extend({
    status: z.literal('committed'),
    reason: z.enum(['committed', 'recovered_candidate']),
  }).strict(),
  SettingsReleaseOutcomeBaseSchema.extend({
    status: z.literal('not_committed'),
    reason: z.enum([
      'permission_missing',
      'permission_unknown',
      'storage_failed',
      'recovered_previous',
    ]),
  }).strict(),
  SettingsReleaseOutcomeBaseSchema.extend({
    status: z.literal('compensated'),
    reason: z.enum(['permission_lost', 'effect_compensated']),
  }).strict(),
]);

const SettingsReleaseMutationResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('settled'), outcome: SettingsReleaseOutcomeSchema }).strict(),
  z
    .object({
      status: z.literal('not_admitted'),
      requestId: ReleaseUuidSchema,
      commandId: z.null(),
      reason: z.enum([
        'already_confirmed',
        'conflict',
        'permission_missing',
        'permission_unknown',
        'storage_failed',
      ]),
      snapshot: SettingsReleaseSnapshotSchema,
    })
    .strict(),
  z
    .object({
      status: z.literal('blocked'),
      requestId: ReleaseUuidSchema,
      commandId: z.string().min(1).max(180).nullable(),
      reason: z.enum([
        'identity_exhausted',
        'request_identity_conflict',
        'actor_blocked',
        'storage_ambiguous',
        'effect_ambiguous',
        'broadcast_ambiguous',
        'scan_admission_unknown',
      ]),
      snapshot: z.null(),
    })
    .strict(),
  z
    .object({
      status: z.literal('transport_rejected'),
      reason: z.literal('queue_full'),
      commandType: z.literal('mutation'),
      correlationId: ReleaseUuidSchema,
      snapshot: z.null(),
    })
    .strict(),
]);

// ── Profile ──────────────────────────────────────────────────────────────────

const ProfilePayloadSchema = z
  .object({
    skills: z.array(z.string()).optional(),
    location: z.string().optional(),
    tjmMin: z.number().optional(),
    tjmMax: z.number().nullable().optional(),
  })
  .passthrough()
  .refine(maxBytes(80_000), { message: 'SAVE_PROFILE payload exceeds 80KB limit' });

const LinkedInTabPayloadSchema = z.object({ tabId: z.number().int().positive().optional() });

const ProfileSyncFieldSchema = z.object({
  id: z.string().min(1).max(120),
  label: z.string().min(1).max(120),
  value: z.string().max(4096),
});

const ProfileFieldComparisonSchema = z.object({
  fieldId: z.string().max(120),
  label: z.string().max(120),
  expected: z.string().max(4096),
  status: z.enum(['match', 'mismatch', 'missing', 'unknown']),
});

const ProfilePageReadResultSchema = z.union([
  z
    .object({
      status: z.literal('available'),
      finalUrl: z.string().min(1).max(2048),
    })
    .strict(),
  z
    .object({
      status: z.literal('auth-required'),
      finalUrl: z.string().min(1).max(2048),
    })
    .strict(),
  z
    .object({
      status: z.literal('blocked'),
      finalUrl: z.string().min(1).max(2048),
      reason: z.string().max(4096),
    })
    .strict(),
]);

const VerifyProfileResultSchema = z.object({
  read: ProfilePageReadResultSchema,
  comparisons: z.array(ProfileFieldComparisonSchema).max(50),
  summary: z.object({
    matches: z.number().int().min(0),
    mismatches: z.number().int().min(0),
    missing: z.number().int().min(0),
  }),
});

const ProfileExtractorSourceSchema = z.enum(['linkedin', 'malt', 'other']);

const CandidateExperienceDraftSchema = z.object({
  title: SafeString,
  company: SafeString.nullable(),
  employmentType: SafeString.nullable().default(null),
  location: SafeString.nullable(),
  startDate: z.string().max(32).nullable(),
  endDate: z.string().max(32).nullable(),
  isCurrent: z.boolean(),
  description: SafeString,
  skills: z.array(z.string().max(120)).max(100),
  source: ProfileExtractorSourceSchema,
  sourceExternalId: SafeString.nullable(),
  positionIndex: z.number().int().min(0).max(500),
});

const CandidateEducationDraftSchema = z.object({
  school: SafeString,
  degree: SafeString.nullable(),
  field: SafeString.nullable(),
  startDate: z.string().max(32).nullable(),
  endDate: z.string().max(32).nullable(),
  description: SafeString,
  source: ProfileExtractorSourceSchema,
  positionIndex: z.number().int().min(0).max(500),
});

const CandidateSkillDraftSchema = z.object({
  skill: z.string().min(1).max(120),
  source: ProfileExtractorSourceSchema,
  confidence: z.number().min(0).max(1),
});

const CandidateLinkDraftSchema = z.object({
  label: z.string().min(1).max(120),
  url: z.string().min(1).max(2048),
  source: ProfileExtractorSourceSchema,
});

const CanonicalCandidateProfileDraftSchema = z
  .object({
    title: SafeString,
    summary: SafeString,
    experiences: z.array(CandidateExperienceDraftSchema).max(200),
    skills: z.array(CandidateSkillDraftSchema).max(300),
    education: z.array(CandidateEducationDraftSchema).max(100),
    links: z.array(CandidateLinkDraftSchema).max(100),
    source: ProfileExtractorSourceSchema,
    confidence: z.number().min(0).max(1),
    capturedAt: z.string().min(1).max(64),
    profileUrl: z.string().min(1).max(2048),
  })
  .refine(
    (draft) =>
      draft.experiences.every((experience) => experience.source === draft.source) &&
      draft.skills.every((skill) => skill.source === draft.source) &&
      draft.education.every((education) => education.source === draft.source) &&
      draft.links.every((link) => link.source === draft.source),
    { message: 'Profile draft child sources must match the root source' }
  )
  .refine(maxBytes(80_000), { message: 'Platform profile draft exceeds 80KB limit' });

// ── Scan ─────────────────────────────────────────────────────────────────────

const ScanProgressPhaseSchema = z.enum(['connecting', 'scanning', 'post-processing', 'done']);

const ConnectorProgressSchema = z.object({
  connectorId: z.string(),
  connectorName: z.string(),
  state: z.enum(['pending', 'detecting', 'fetching', 'retrying', 'done', 'error']),
  missionsCount: z.number().int().min(0),
  error: z.unknown().nullable(),
  retryCount: z.number().int().min(0),
});

// ── Tracking ─────────────────────────────────────────────────────────────────

const ApplicationStatusSchema = z.enum([
  'detected',
  'selected',
  'application_prepared',
  'applied',
  'interview',
  'offer',
  'accepted',
  'rejected',
  'archived',
]);
const StatusTransitionSchema = z.object({
  from: ApplicationStatusSchema.nullable(),
  to: ApplicationStatusSchema,
  timestamp: z.number().int().min(0),
  note: z.string().max(2048).nullable(),
});
const IsoDateTimeOrNullSchema = z
  .string()
  .max(64)
  .refine((value) => Number.isFinite(Date.parse(value)), {
    message: 'Expected an ISO-parseable date string',
  })
  .nullable();
const MissionTrackingSchema = z
  .object({
    missionId: z.string().min(1).max(256),
    currentStatus: ApplicationStatusSchema,
    history: z.array(StatusTransitionSchema).min(1).max(200),
    generatedAssetIds: z.array(z.string().max(256)).max(100),
    userRating: z.number().int().min(1).max(5).nullable(),
    notes: z.string().max(10_000),
    nextActionAt: IsoDateTimeOrNullSchema.optional(),
  })
  .refine(maxBytes(40_000), { message: 'Mission tracking payload exceeds 40KB limit' })
  .refine(isCanonicalMissionTracking, {
    message: 'Mission tracking payload violates the Task 5 canonical contract',
  });

export function isMissionTrackingPayload(value: unknown): value is MissionTracking {
  return MissionTrackingSchema.safeParse(value).success;
}

const SerializedApplicationTrackingErrorSchema = z
  .object({
    version: z.literal(1),
    code: z.enum(TASK5_APPLICATION_TRACKING_ERROR_CODES),
    intent: z.enum(['load', 'transition', 'details', 'restore']),
    missionId: z.string().min(1).max(256).nullable(),
    mutationId: z.null(),
    message: z.string(),
    recoverable: z.boolean(),
  })
  .strict()
  .refine(isSerializedApplicationTrackingError, {
    message: 'Tracking failure fields do not match the v1 contract',
  });

// ── Generation ───────────────────────────────────────────────────────────────

const GenerationTypeSchema = z.enum(['cover-message', 'cv-summary', 'pitch']);

// ── Toast ────────────────────────────────────────────────────────────────────

const ToastTypeSchema = z.enum(['info', 'success', 'warning', 'error']);

// ── Health ───────────────────────────────────────────────────────────────────

const CircuitStateSchema = z.enum(['closed', 'open', 'half-open']);

const ConnectorHealthSnapshotSchema = z.object({
  connectorId: z.string(),
  circuitState: CircuitStateSchema,
  consecutiveFailures: z.number().int().min(0),
  totalFailures: z.number().int().min(0),
  totalSuccesses: z.number().int().min(0),
  lastSuccessAt: z.number().nullable(),
  lastFailureAt: z.number().nullable(),
  lastStateChangeAt: z.number(),
  recentLatenciesMs: z.array(z.number()).max(200),
});

const EntitlementSnapshotSchema = z
  .object({
    accountId: z.string().min(1),
    planId: z.enum(['free', 'premium_yearly']),
    status: z.enum([
      'free',
      'premium_active',
      'premium_cancel_at_period_end',
      'premium_past_due',
      'premium_expired',
      'premium_revoked',
    ]),
    validFromMs: z.number().nullable(),
    validUntilMs: z.number().nullable(),
    features: z.array(z.enum(['multi_account', 'application_form_ai_assistance'])),
    sourceSubscriptionId: z.string().nullable(),
    sourceVersion: z.object({
      providerUpdatedAt: z.string(),
      eventPriority: z.number().int(),
      providerEventId: z.string(),
    }),
    revision: z.number().int().positive(),
    issuedAtMs: z.number(),
    cacheExpiresAtMs: z.number(),
  })
  .strict();

const ExtensionAccountProjectionSchema = z
  .object({
    state: z.enum([
      'unlinked',
      'creating_link',
      'awaiting_user_approval',
      'linked',
      'refused',
      'expired',
      'cancelled',
      'error',
    ]),
    accountId: z.string().nullable(),
    entitlement: EntitlementSnapshotSchema.nullable(),
    premiumMaxBindingsPerConnector: z.number().int().min(2).max(20),
    lastError: z.string().nullable(),
  })
  .strict();

const PlatformAccountBindingSchema = z
  .object({
    id: z.string().uuid(),
    accountId: z.string(),
    connectorId: z.string(),
    externalAccountKeyHash: z.string().regex(/^[a-f0-9]{64}$/),
    displayLabel: z.string(),
    status: z.enum([
      'ready',
      'locked_by_entitlement',
      'needs_session',
      'needs_permission',
      'error',
      'removed',
    ]),
    isActive: z.boolean(),
    createdAtMs: z.number(),
    revision: z.number().int().positive(),
  })
  .strict();

const PlatformAccountOperationResultSchema = z.union([
  z.object({ ok: z.literal(true), binding: PlatformAccountBindingSchema }).strict(),
  z
    .object({
      ok: z.literal(false),
      error: z.enum([
        'ACCOUNT_REQUIRED',
        'PREMIUM_REQUIRED',
        'LIMIT_REACHED',
        'SESSION_REQUIRED',
        'CONFIRMATION_REQUIRED',
        'SESSION_MISMATCH',
        'BINDING_NOT_FOUND',
        'SERVER_ERROR',
      ]),
      state: z.string(),
    })
    .strict(),
]);

// ============================================================================
// Registry of schemas per message type
// ============================================================================

/**
 * Validation schema for each incoming message type.
 * Messages without payload use z.undefined() or z.unknown().
 */
export const MessageSchemas = {
  VERIFY_SOURCE_SESSION: z.object({
    type: z.literal('VERIFY_SOURCE_SESSION'),
    payload: z.object({ sourceId: z.string().min(1).max(128) }),
  }),
  SOURCE_SESSION_RESULT: z.object({
    type: z.literal('SOURCE_SESSION_RESULT'),
    payload: z.object({
      sourceId: z.string().min(1).max(128),
      status: z.enum(['ready', 'session-missing', 'unavailable']),
    }),
  }),
  GET_MISSION_FEEDBACK: z.object({ type: z.literal('GET_MISSION_FEEDBACK') }),
  MISSION_FEEDBACK_RESULT: z.object({
    type: z.literal('MISSION_FEEDBACK_RESULT'),
    payload: z
      .record(z.string().min(1).max(256), z.enum(['relevant', 'off-target']))
      .refine(maxBytes(120_000)),
  }),
  MISSION_FEEDBACK_FAILED: z.object({ type: z.literal('MISSION_FEEDBACK_FAILED') }),
  SAVE_MISSION_FEEDBACK: z.object({
    type: z.literal('SAVE_MISSION_FEEDBACK'),
    payload: z
      .record(z.string().min(1).max(256), z.enum(['relevant', 'off-target']))
      .refine(maxBytes(120_000)),
  }),
  MISSION_FEEDBACK_SAVED: z.object({
    type: z.literal('MISSION_FEEDBACK_SAVED'),
    payload: z.object({ saved: z.boolean() }),
  }),
  CONFIRM_APPLICATION: z.object({
    type: z.literal('CONFIRM_APPLICATION'),
    payload: z.object({ missionId: z.string().min(1).max(256) }),
  }),
  // Feed local data
  GET_FEED_MISSIONS: z.object({ type: z.literal('GET_FEED_MISSIONS') }),
  FEED_MISSIONS_RESULT: z.object({
    type: z.literal('FEED_MISSIONS_RESULT'),
    payload: MissionsPayloadSchema,
  }),
  FEED_MISSIONS_FAILED: z.object({
    type: z.literal('FEED_MISSIONS_FAILED'),
    payload: z.object({ code: z.literal('READ_FAILED'), message: z.string().min(1).max(500) }),
  }),
  GET_FEED_MISSIONS_PAGE: z.object({
    type: z.literal('GET_FEED_MISSIONS_PAGE'),
    payload: z.object({
      page: z.number().int().nonnegative(),
      pageSize: z.number().int().positive(),
    }),
  }),
  FEED_MISSIONS_PAGE_RESULT: z.object({
    type: z.literal('FEED_MISSIONS_PAGE_RESULT'),
    payload: z.object({
      missions: MissionsPayloadSchema,
      total: z.number().int().nonnegative(),
      hasMore: z.boolean(),
    }),
  }),
  GET_FEED_FAVORITES: z.object({ type: z.literal('GET_FEED_FAVORITES') }),
  FEED_FAVORITES_RESULT: z.object({
    type: z.literal('FEED_FAVORITES_RESULT'),
    payload: FeedIdTimestampMapSchema,
  }),
  SAVE_FEED_FAVORITES: z.object({
    type: z.literal('SAVE_FEED_FAVORITES'),
    payload: FeedIdTimestampMapSchema,
  }),
  FEED_FAVORITES_SAVED: z.object({
    type: z.literal('FEED_FAVORITES_SAVED'),
    payload: z.object({ saved: z.boolean() }),
  }),
  GET_FEED_HIDDEN: z.object({ type: z.literal('GET_FEED_HIDDEN') }),
  FEED_HIDDEN_RESULT: z.object({
    type: z.literal('FEED_HIDDEN_RESULT'),
    payload: FeedIdTimestampMapSchema,
  }),
  SAVE_FEED_HIDDEN: z.object({
    type: z.literal('SAVE_FEED_HIDDEN'),
    payload: FeedIdTimestampMapSchema,
  }),
  FEED_HIDDEN_SAVED: z.object({
    type: z.literal('FEED_HIDDEN_SAVED'),
    payload: z.object({ saved: z.boolean() }),
  }),
  GET_FEED_SORT: z.object({ type: z.literal('GET_FEED_SORT') }),
  FEED_SORT_RESULT: z.object({
    type: z.literal('FEED_SORT_RESULT'),
    payload: FeedSortSchema,
  }),
  SAVE_FEED_SORT: z.object({
    type: z.literal('SAVE_FEED_SORT'),
    payload: FeedSortSchema,
  }),
  FEED_SORT_SAVED: z.object({
    type: z.literal('FEED_SORT_SAVED'),
    payload: z.object({ saved: z.boolean() }),
  }),
  FEED_SAVED_VIEWS_FAILED: z.object({ type: z.literal('FEED_SAVED_VIEWS_FAILED') }),
  GET_FEED_SAVED_VIEWS: z.object({ type: z.literal('GET_FEED_SAVED_VIEWS') }),
  FEED_SAVED_VIEWS_RESULT: z.object({
    type: z.literal('FEED_SAVED_VIEWS_RESULT'),
    payload: FeedSavedViewsSchema,
  }),
  SAVE_FEED_SAVED_VIEWS: z.object({
    type: z.literal('SAVE_FEED_SAVED_VIEWS'),
    payload: FeedSavedViewsSchema,
  }),
  FEED_SAVED_VIEWS_SAVED: z.object({
    type: z.literal('FEED_SAVED_VIEWS_SAVED'),
    payload: z.object({ saved: z.boolean() }),
  }),
  GET_CONNECTED_ALERT_PREFERENCES: z.object({
    type: z.literal('GET_CONNECTED_ALERT_PREFERENCES'),
  }),
  CONNECTED_ALERT_PREFERENCES_RESULT: z.object({
    type: z.literal('CONNECTED_ALERT_PREFERENCES_RESULT'),
    payload: ConnectedAlertPreferencesSchema.nullable(),
  }),
  SAVE_CONNECTED_ALERT_PREFERENCES: z.object({
    type: z.literal('SAVE_CONNECTED_ALERT_PREFERENCES'),
    payload: ConnectedAlertPreferencesSchema,
  }),
  CONNECTED_ALERT_PREFERENCES_SAVED: z.object({
    type: z.literal('CONNECTED_ALERT_PREFERENCES_SAVED'),
    payload: z.object({ saved: z.boolean() }),
  }),
  GET_ALERT_HISTORY: z.object({
    type: z.literal('GET_ALERT_HISTORY'),
  }),
  ALERT_HISTORY_RESULT: z.object({
    type: z.literal('ALERT_HISTORY_RESULT'),
    payload: AlertHistorySchema,
  }),
  GET_TJM_ANALYSIS: z.object({
    type: z.literal('GET_TJM_ANALYSIS'),
    payload: TJMFiltersSchema.optional(),
  }),
  TJM_DATA_UPDATED: z.object({ type: z.literal('TJM_DATA_UPDATED') }),
  TJM_ANALYSIS_RESULT: z.object({
    type: z.literal('TJM_ANALYSIS_RESULT'),
    payload: z.object({ analysis: TJMSampleAnalysisSchema.nullable() }).strict(),
  }),
  GET_NOTIFIED_MISSIONS: z.object({ type: z.literal('GET_NOTIFIED_MISSIONS') }),
  NOTIFIED_MISSIONS_RESULT: z.object({
    type: z.literal('NOTIFIED_MISSIONS_RESULT'),
    payload: MissionIdsHistorySchema,
  }),
  GET_SEEN_MISSIONS: z.object({ type: z.literal('GET_SEEN_MISSIONS') }),
  SEEN_MISSIONS_RESULT: z.object({
    type: z.literal('SEEN_MISSIONS_RESULT'),
    payload: MissionIdsHistorySchema,
  }),
  SAVE_SEEN_MISSIONS: z.object({
    type: z.literal('SAVE_SEEN_MISSIONS'),
    payload: MissionIdsHistorySchema,
  }),
  SEEN_MISSIONS_SAVED: z.object({
    type: z.literal('SEEN_MISSIONS_SAVED'),
    payload: z.object({ saved: z.boolean() }),
  }),
  RESET_NEW_MISSION_COUNT: z.object({ type: z.literal('RESET_NEW_MISSION_COUNT') }),
  NEW_MISSION_COUNT_RESET: z.object({
    type: z.literal('NEW_MISSION_COUNT_RESET'),
    payload: z.object({ reset: z.boolean() }),
  }),
  CLEAR_EXTENSION_BADGE: z.object({ type: z.literal('CLEAR_EXTENSION_BADGE') }),
  EXTENSION_BADGE_CLEARED: z.object({
    type: z.literal('EXTENSION_BADGE_CLEARED'),
    payload: z.object({ cleared: z.boolean() }),
  }),
  OPEN_EXTERNAL_URL: z.object({
    type: z.literal('OPEN_EXTERNAL_URL'),
    payload: z.object({
      url: z
        .string()
        .url()
        .max(2048)
        .refine((value) => value.startsWith('https://'), {
          message: 'External URLs must use HTTPS',
        }),
    }),
  }),
  EXTERNAL_URL_OPENED: z.object({
    type: z.literal('EXTERNAL_URL_OPENED'),
    payload: z.object({ opened: z.boolean() }),
  }),
  GET_FIRST_SCAN_DONE: z.object({ type: z.literal('GET_FIRST_SCAN_DONE') }),
  FIRST_SCAN_DONE_RESULT: z.object({
    type: z.literal('FIRST_SCAN_DONE_RESULT'),
    payload: z.boolean(),
  }),
  GET_PROFILE_BANNER_DISMISSED: z.object({ type: z.literal('GET_PROFILE_BANNER_DISMISSED') }),
  PROFILE_BANNER_DISMISSED_RESULT: z.object({
    type: z.literal('PROFILE_BANNER_DISMISSED_RESULT'),
    payload: z.boolean(),
  }),
  SET_PROFILE_BANNER_DISMISSED: z.object({ type: z.literal('SET_PROFILE_BANNER_DISMISSED') }),
  PROFILE_BANNER_DISMISSED_SET: z.object({
    type: z.literal('PROFILE_BANNER_DISMISSED_SET'),
    payload: z.object({ saved: z.boolean() }),
  }),
  GET_ONBOARDING_COMPLETED: z.object({ type: z.literal('GET_ONBOARDING_COMPLETED') }),
  ONBOARDING_COMPLETED_RESULT: z.object({
    type: z.literal('ONBOARDING_COMPLETED_RESULT'),
    payload: z.boolean(),
  }),
  SET_ONBOARDING_COMPLETED: z.object({ type: z.literal('SET_ONBOARDING_COMPLETED') }),
  ONBOARDING_COMPLETED_SET: z.object({
    type: z.literal('ONBOARDING_COMPLETED_SET'),
    payload: z.object({ saved: z.boolean() }),
  }),
  CLEAR_ONBOARDING_COMPLETED: z.object({ type: z.literal('CLEAR_ONBOARDING_COMPLETED') }),
  ONBOARDING_COMPLETED_CLEARED: z.object({
    type: z.literal('ONBOARDING_COMPLETED_CLEARED'),
    payload: z.object({ cleared: z.boolean() }),
  }),
  GET_FEED_TOUR_SEEN: z.object({ type: z.literal('GET_FEED_TOUR_SEEN') }),
  FEED_TOUR_SEEN_RESULT: z.object({
    type: z.literal('FEED_TOUR_SEEN_RESULT'),
    payload: z.boolean(),
  }),
  SET_FEED_TOUR_SEEN: z.object({ type: z.literal('SET_FEED_TOUR_SEEN') }),
  FEED_TOUR_SEEN_SET: z.object({
    type: z.literal('FEED_TOUR_SEEN_SET'),
    payload: z.object({ saved: z.boolean() }),
  }),
  CLEAR_FEED_TOUR_SEEN: z.object({ type: z.literal('CLEAR_FEED_TOUR_SEEN') }),
  FEED_TOUR_SEEN_CLEARED: z.object({
    type: z.literal('FEED_TOUR_SEEN_CLEARED'),
    payload: z.object({ cleared: z.boolean() }),
  }),
  GET_PERSISTED_CONNECTOR_STATUSES: z.object({
    type: z.literal('GET_PERSISTED_CONNECTOR_STATUSES'),
  }),
  PERSISTED_CONNECTOR_STATUSES_RESULT: z.object({
    type: z.literal('PERSISTED_CONNECTOR_STATUSES_RESULT'),
    payload: z.array(PersistedConnectorStatusSchema).max(50),
  }),
  GET_SETTINGS: z.object({ type: z.literal('GET_SETTINGS') }),
  SETTINGS_RESULT: z.object({
    type: z.literal('SETTINGS_RESULT'),
    payload: AppSettingsSchema,
  }),
  SAVE_SETTINGS: z.object({
    type: z.literal('SAVE_SETTINGS'),
    payload: AppSettingsSchema,
  }),
  SETTINGS_SAVED: z.object({
    type: z.literal('SETTINGS_SAVED'),
    payload: z.object({
      saved: z.boolean(),
      settings: AppSettingsSchema.nullable(),
    }),
  }),
  SETTINGS_UPDATED: z.object({
    type: z.literal('SETTINGS_UPDATED'),
    payload: AppSettingsSchema,
  }),
  GET_SETTINGS_RELEASE: z.object({ type: z.literal('GET_SETTINGS_RELEASE') }).strict(),
  SETTINGS_RELEASE_RESULT: z
    .object({
      type: z.literal('SETTINGS_RELEASE_RESULT'),
      payload: SettingsReleaseReadResultSchema,
    })
    .strict(),
  MUTATE_SETTINGS_RELEASE: z
    .object({
      type: z.literal('MUTATE_SETTINGS_RELEASE'),
      payload: SettingsReleaseIntentSchema,
    })
    .strict(),
  SETTINGS_RELEASE_MUTATION_RESULT: z
    .object({
      type: z.literal('SETTINGS_RELEASE_MUTATION_RESULT'),
      payload: SettingsReleaseMutationResultSchema,
    })
    .strict(),
  RETRY_SETTINGS_RELEASE: z.object({ type: z.literal('RETRY_SETTINGS_RELEASE') }).strict(),
  SETTINGS_RELEASE_RETRY_RESULT: z
    .object({
      type: z.literal('SETTINGS_RELEASE_RETRY_RESULT'),
      payload: z
        .object({
          status: z.enum(['retry_accepted', 'retry_already_queued', 'retry_not_applicable']),
          snapshot: z.null(),
        })
        .strict(),
    })
    .strict(),
  SETTINGS_RELEASE_UPDATED: z
    .object({
      type: z.literal('SETTINGS_RELEASE_UPDATED'),
      payload: z
        .object({
          snapshot: SettingsReleaseSnapshotSchema,
          commandId: z.string().min(1).max(180),
          broadcastId: z.string().min(1).max(220),
        })
        .strict(),
    })
    .strict(),
  // Profile
  GET_PROFILE: z.object({ type: z.literal('GET_PROFILE') }),
  PROFILE_RESULT: z.object({ type: z.literal('PROFILE_RESULT'), payload: z.unknown() }),
  SAVE_PROFILE: z.object({ type: z.literal('SAVE_PROFILE'), payload: ProfilePayloadSchema }),
  VERIFY_PROFILE_PAGE: z.object({
    type: z.literal('VERIFY_PROFILE_PAGE'),
    payload: z
      .object({
        url: z
          .string()
          .url()
          .max(2048)
          .refine((value) => value.startsWith('https://'), {
            message: 'Profile verification URL must use HTTPS',
          }),
        fields: z.array(ProfileSyncFieldSchema).max(20),
      })
      .refine(maxBytes(40_000), { message: 'VERIFY_PROFILE_PAGE payload exceeds 40KB limit' }),
  }),
  PROFILE_PAGE_VERIFIED: z.object({
    type: z.literal('PROFILE_PAGE_VERIFIED'),
    payload: VerifyProfileResultSchema,
  }),
  PREVIEW_LINKEDIN_PROFILE: z.object({
    type: z.literal('PREVIEW_LINKEDIN_PROFILE'),
    payload: LinkedInTabPayloadSchema.optional(),
  }),
  LINKEDIN_PROFILE_PREVIEWED: z.object({
    type: z.literal('LINKEDIN_PROFILE_PREVIEWED'),
    payload: z.union([
      z.object({ extracted: z.literal(true), profile: CanonicalCandidateProfileDraftSchema }),
      z.object({
        extracted: z.literal(false),
        errorCode: SafeString,
        errorMessage: SafeString,
      }),
    ]),
  }),
  SYNC_LINKEDIN_PROFILE_IMPORT: z.object({
    type: z.literal('SYNC_LINKEDIN_PROFILE_IMPORT'),
    payload: z.object({ profile: CanonicalCandidateProfileDraftSchema }),
  }),
  IMPORT_LINKEDIN_PROFILE: z.object({
    type: z.literal('IMPORT_LINKEDIN_PROFILE'),
    payload: LinkedInTabPayloadSchema.optional(),
  }),
  LINKEDIN_PROFILE_IMPORTED: z.object({
    type: z.literal('LINKEDIN_PROFILE_IMPORTED'),
    payload: z.union([
      z.object({
        imported: z.literal(true),
        profile: CanonicalCandidateProfileDraftSchema,
        addedCount: z.number().int().nonnegative().optional(),
      }),
      z.object({
        imported: z.literal(false),
        errorCode: SafeString,
        errorMessage: SafeString,
      }),
    ]),
  }),

  // Scan
  SCAN_START: z.object({
    type: z.literal('SCAN_START'),
    payload: z.object({ operationId: ScanOperationIdSchema, trigger: z.literal('manual') }),
  }),
  SCAN_STARTED: z.object({
    type: z.literal('SCAN_STARTED'),
    payload: z.object({ operationId: ScanOperationIdSchema }),
  }),
  SCAN_START_REJECTED: z.object({
    type: z.literal('SCAN_START_REJECTED'),
    payload: z.object({
      operationId: ScanOperationIdSchema,
      code: SafeString,
      message: SafeString,
    }),
  }),
  SCAN_PROGRESS: z.object({
    type: z.literal('SCAN_PROGRESS'),
    payload: z.object({
      operationId: ScanOperationIdSchema,
      phase: ScanProgressPhaseSchema,
      current: z.number().int().min(0),
      total: z.number().int().min(0),
      connectorProgress: z.array(ConnectorProgressSchema),
    }),
  }),
  SCAN_PARTIAL_RESULT: z.object({
    type: z.literal('SCAN_PARTIAL_RESULT'),
    payload: z.object({
      operationId: ScanOperationIdSchema,
      connectorId: SafeString,
      connectorName: SafeString,
      missions: MissionsPayloadSchema,
    }),
  }),
  SCAN_COMPLETE: z.object({
    type: z.literal('SCAN_COMPLETE'),
    payload: z.object({ operationId: ScanOperationIdSchema, missions: MissionsPayloadSchema }),
  }),
  SCAN_ERROR: z.object({
    type: z.literal('SCAN_ERROR'),
    payload: z.object({
      operationId: ScanOperationIdSchema,
      message: SafeString,
      code: SafeString,
    }),
  }),
  SCAN_CANCEL: z.object({
    type: z.literal('SCAN_CANCEL'),
    payload: z.object({ operationId: ScanOperationIdSchema }),
  }),
  SCAN_CANCEL_REQUESTED: z.object({
    type: z.literal('SCAN_CANCEL_REQUESTED'),
    payload: z.object({ operationId: ScanOperationIdSchema }),
  }),
  SCAN_CANCEL_REJECTED: z.object({
    type: z.literal('SCAN_CANCEL_REJECTED'),
    payload: z.object({
      operationId: ScanOperationIdSchema,
      code: SafeString,
      message: SafeString,
    }),
  }),
  SCAN_CANCELLED: z.object({
    type: z.literal('SCAN_CANCELLED'),
    payload: z.object({ operationId: ScanOperationIdSchema }),
  }),
  SCAN_BUSY: z.object({
    type: z.literal('SCAN_BUSY'),
    payload: z.object({
      operationId: ScanOperationIdSchema,
      activeOperationId: ScanOperationIdSchema,
    }),
  }),

  // Missions
  MISSIONS_UPDATED: z.object({
    type: z.literal('MISSIONS_UPDATED'),
    payload: MissionsPayloadSchema,
    projection: z.enum(['replace', 'cold-only']).optional(),
  }),

  // Tracking
  UPDATE_TRACKING: z.object({
    type: z.literal('UPDATE_TRACKING'),
    payload: z.object({
      missionId: z.string().min(1).max(256),
      status: ApplicationStatusSchema,
      note: z.string().max(2048).optional(),
    }),
  }),
  UPDATE_TRACKING_DETAILS: z.object({
    type: z.literal('UPDATE_TRACKING_DETAILS'),
    payload: z.object({
      missionId: z.string().min(1).max(256),
      nextActionAt: z.string().max(64).nullable().optional(),
    }),
  }),
  RESTORE_TRACKING: z.object({
    type: z.literal('RESTORE_TRACKING'),
    payload: z.object({
      missionId: z.string().min(1).max(256),
      tracking: z.unknown().refine(maxBytes(40_000)).nullable(),
    }),
  }),
  TRACKING_UPDATED: z.object({
    type: z.literal('TRACKING_UPDATED'),
    payload: MissionTrackingSchema,
  }),
  TRACKING_RESTORED: z.object({
    type: z.literal('TRACKING_RESTORED'),
    payload: z
      .object({
        missionId: z.string().min(1).max(256),
        tracking: MissionTrackingSchema.nullable(),
      })
      .strict()
      .refine(({ missionId, tracking }) => tracking === null || tracking.missionId === missionId, {
        message: 'Restored tracking identity mismatch',
      }),
  }),
  TRACKING_FAILED: z.object({
    type: z.literal('TRACKING_FAILED'),
    payload: SerializedApplicationTrackingErrorSchema,
  }),
  GET_TRACKINGS: z.object({
    type: z.literal('GET_TRACKINGS'),
    payload: z.object({ status: ApplicationStatusSchema.optional() }).optional(),
  }),
  TRACKINGS_RESULT: z.object({
    type: z.literal('TRACKINGS_RESULT'),
    payload: z.array(MissionTrackingSchema).max(10_000),
  }),

  // Generation
  GENERATE_ASSET: z.object({
    type: z.literal('GENERATE_ASSET'),
    payload: z.object({
      missionId: z.string().max(256),
      generationType: GenerationTypeSchema,
    }),
  }),
  GENERATION_RESULT: z.object({ type: z.literal('GENERATION_RESULT'), payload: z.unknown() }),
  GET_GENERATED_ASSETS: z.object({
    type: z.literal('GET_GENERATED_ASSETS'),
    payload: z.object({ missionId: z.string().max(256) }),
  }),
  GENERATED_ASSETS_RESULT: z.object({
    type: z.literal('GENERATED_ASSETS_RESULT'),
    payload: z.unknown(),
  }),

  // Premium Copilot — every command and result is fail-closed and strict.
  COPILOT_LINK: z
    .object({
      type: z.literal('COPILOT_LINK'),
      payload: z.object({ requestId: CopilotRequestIdSchema }).strict(),
    })
    .strict(),
  COPILOT_LINK_RESULT: z
    .object({
      type: z.literal('COPILOT_LINK_RESULT'),
      payload: CopilotLinkResultPayloadSchema,
    })
    .strict(),
  COPILOT_SYNC_ENTITLEMENT: z
    .object({
      type: z.literal('COPILOT_SYNC_ENTITLEMENT'),
      payload: z.object({ requestId: CopilotRequestIdSchema }).strict(),
    })
    .strict(),
  COPILOT_ENTITLEMENT_RESULT: z
    .object({
      type: z.literal('COPILOT_ENTITLEMENT_RESULT'),
      payload: CopilotEntitlementResultPayloadSchema,
    })
    .strict(),
  COPILOT_CREATE_JOB: z
    .object({
      type: z.literal('COPILOT_CREATE_JOB'),
      payload: z
        .object({
          requestId: CopilotRequestIdSchema,
          missionId: CopilotMissionIdSchema,
          kind: CopilotOperationKindSchema,
          missionFields: z
            .array(CopilotMissionFieldSchema)
            .max(COPILOT_MISSION_FIELD_ALLOWLIST.length)
            .refine((items) => new Set(items).size === items.length),
          profileFields: z
            .array(CopilotProfileFieldSchema)
            .max(COPILOT_PROFILE_FIELD_ALLOWLIST.length)
            .refine((items) => new Set(items).size === items.length),
          evidenceIds: z
            .array(z.string().trim().min(1).max(256))
            .max(MAX_COPILOT_EVIDENCE_ITEMS)
            .refine((items) => new Set(items).size === items.length),
        })
        .strict()
        .refine(
          ({ missionFields, profileFields, evidenceIds }) =>
            missionFields.length + profileFields.length + evidenceIds.length > 0,
          'Consent selection must not be empty'
        ),
    })
    .strict(),
  COPILOT_CREATE_JOB_RESULT: z
    .object({
      type: z.literal('COPILOT_CREATE_JOB_RESULT'),
      payload: CopilotJobResultPayloadSchema,
    })
    .strict(),
  COPILOT_GET_DOSSIER: z
    .object({
      type: z.literal('COPILOT_GET_DOSSIER'),
      payload: z
        .object({ requestId: CopilotRequestIdSchema, missionId: CopilotMissionIdSchema })
        .strict(),
    })
    .strict(),
  COPILOT_GET_DOSSIER_RESULT: z
    .object({
      type: z.literal('COPILOT_GET_DOSSIER_RESULT'),
      payload: CopilotDossierResultPayloadSchema,
    })
    .strict(),
  COPILOT_GET_JOB: z
    .object({
      type: z.literal('COPILOT_GET_JOB'),
      payload: z
        .object({ requestId: CopilotRequestIdSchema, missionId: CopilotMissionIdSchema })
        .strict(),
    })
    .strict(),
  COPILOT_GET_JOB_RESULT: z
    .object({
      type: z.literal('COPILOT_GET_JOB_RESULT'),
      payload: CopilotJobResultPayloadSchema,
    })
    .strict(),
  COPILOT_CANCEL_JOB: z
    .object({
      type: z.literal('COPILOT_CANCEL_JOB'),
      payload: z
        .object({
          requestId: CopilotRequestIdSchema,
          missionId: CopilotMissionIdSchema,
          jobId: CopilotJobIdSchema,
        })
        .strict(),
    })
    .strict(),
  COPILOT_CANCEL_JOB_RESULT: z
    .object({
      type: z.literal('COPILOT_CANCEL_JOB_RESULT'),
      payload: CopilotJobResultPayloadSchema,
    })
    .strict(),
  COPILOT_REVIEW_JOB: z
    .object({
      type: z.literal('COPILOT_REVIEW_JOB'),
      payload: z
        .object({
          requestId: CopilotRequestIdSchema,
          missionId: CopilotMissionIdSchema,
          jobId: CopilotJobIdSchema,
          decision: z.enum(['accept', 'reject']),
        })
        .strict(),
    })
    .strict(),
  COPILOT_REVIEW_JOB_RESULT: z
    .object({
      type: z.literal('COPILOT_REVIEW_JOB_RESULT'),
      payload: CopilotJobResultPayloadSchema,
    })
    .strict(),
  COPILOT_DELETE_DOSSIER: z
    .object({
      type: z.literal('COPILOT_DELETE_DOSSIER'),
      payload: z
        .object({ requestId: CopilotRequestIdSchema, missionId: CopilotMissionIdSchema })
        .strict(),
    })
    .strict(),
  COPILOT_DELETE_DOSSIER_RESULT: z
    .object({
      type: z.literal('COPILOT_DELETE_DOSSIER_RESULT'),
      payload: CopilotDeleteResultPayloadSchema,
    })
    .strict(),

  // Toast
  SHOW_TOAST: z.object({
    type: z.literal('SHOW_TOAST'),
    payload: z.object({
      message: z.string().max(512),
      toastType: ToastTypeSchema,
      duration: z.number().int().min(0).max(30_000).optional(),
    }),
  }),
  TOAST_SHOWN: z.object({ type: z.literal('TOAST_SHOWN') }),

  // Profile events
  PROFILE_UPDATED: z.object({ type: z.literal('PROFILE_UPDATED'), payload: ProfilePayloadSchema }),
  RESET_LOCAL_DATA: z.object({ type: z.literal('RESET_LOCAL_DATA') }),
  LOCAL_DATA_RESET: z.object({
    type: z.literal('LOCAL_DATA_RESET'),
    payload: z.object({
      reset: z.boolean(),
      reason: SafeString.optional(),
    }),
  }),

  // Connector health
  GET_CONNECTOR_HEALTH: z.object({ type: z.literal('GET_CONNECTOR_HEALTH') }),
  CONNECTOR_HEALTH_RESULT: z.object({
    type: z.literal('CONNECTOR_HEALTH_RESULT'),
    payload: z.array(ConnectorHealthSnapshotSchema),
  }),
  RECHECK_CONNECTOR_HEALTH: z.object({
    type: z.literal('RECHECK_CONNECTOR_HEALTH'),
    payload: z.object({
      connectorId: z.string(),
      enable: z.boolean().optional(),
    }),
  }),
  CONNECTOR_RECHECK_RESULT: z.object({
    type: z.literal('CONNECTOR_RECHECK_RESULT'),
    payload: z.object({
      snapshots: z.array(ConnectorHealthSnapshotSchema),
      scan: z.enum(['completed', 'failed']),
      activation: z.enum(['not_requested', 'committed', 'already_confirmed', 'failed']),
    }),
  }),
  CONNECTOR_HEALTH_UPDATED: z.object({
    type: z.literal('CONNECTOR_HEALTH_UPDATED'),
    payload: z.object({
      snapshot: ConnectorHealthSnapshotSchema,
      stateChanged: z.boolean(),
    }),
  }),
  CONNECTOR_SKIPPED: z.object({
    type: z.literal('CONNECTOR_SKIPPED'),
    payload: z.object({
      connectorId: z.string(),
      connectorName: z.string(),
      reason: z.literal('circuit-open'),
    }),
  }),

  // Connected Pulse account and canonical Premium projection
  GET_EXTENSION_ACCOUNT: z.object({ type: z.literal('GET_EXTENSION_ACCOUNT') }),
  EXTENSION_ACCOUNT_RESULT: z.object({
    type: z.literal('EXTENSION_ACCOUNT_RESULT'),
    payload: ExtensionAccountProjectionSchema,
  }),
  START_EXTENSION_ACCOUNT_LINK: z.object({ type: z.literal('START_EXTENSION_ACCOUNT_LINK') }),
  EXTENSION_ACCOUNT_LINK_STARTED: z.object({
    type: z.literal('EXTENSION_ACCOUNT_LINK_STARTED'),
    payload: z.object({
      projection: ExtensionAccountProjectionSchema,
      approvalUrl: z.string().url().nullable(),
    }),
  }),
  POLL_EXTENSION_ACCOUNT_LINK: z.object({ type: z.literal('POLL_EXTENSION_ACCOUNT_LINK') }),
  EXTENSION_ACCOUNT_LINK_STATUS: z.object({
    type: z.literal('EXTENSION_ACCOUNT_LINK_STATUS'),
    payload: ExtensionAccountProjectionSchema,
  }),
  REFRESH_EXTENSION_ENTITLEMENT: z.object({
    type: z.literal('REFRESH_EXTENSION_ENTITLEMENT'),
  }),
  EXTENSION_ENTITLEMENT_REFRESHED: z.object({
    type: z.literal('EXTENSION_ENTITLEMENT_REFRESHED'),
    payload: ExtensionAccountProjectionSchema,
  }),
  UNLINK_EXTENSION_ACCOUNT: z.object({ type: z.literal('UNLINK_EXTENSION_ACCOUNT') }),
  EXTENSION_ACCOUNT_UNLINKED: z.object({
    type: z.literal('EXTENSION_ACCOUNT_UNLINKED'),
    payload: ExtensionAccountProjectionSchema,
  }),
  GET_PLATFORM_ACCOUNTS: z.object({ type: z.literal('GET_PLATFORM_ACCOUNTS') }),
  PLATFORM_ACCOUNTS_RESULT: z.object({
    type: z.literal('PLATFORM_ACCOUNTS_RESULT'),
    payload: z.array(PlatformAccountBindingSchema).max(120),
  }),
  ADD_CURRENT_PLATFORM_ACCOUNT: z.object({
    type: z.literal('ADD_CURRENT_PLATFORM_ACCOUNT'),
    payload: z
      .object({
        connectorId: z.enum(['free-work', 'lehibou', 'hiway', 'collective', 'cherry-pick', 'malt']),
        displayLabel: z.string().trim().min(1).max(80),
        confirmed: z.boolean(),
      })
      .strict(),
  }),
  PLATFORM_ACCOUNT_ADDED: z.object({
    type: z.literal('PLATFORM_ACCOUNT_ADDED'),
    payload: PlatformAccountOperationResultSchema,
  }),
  SWITCH_CURRENT_PLATFORM_ACCOUNT: z.object({
    type: z.literal('SWITCH_CURRENT_PLATFORM_ACCOUNT'),
    payload: z.object({ bindingId: z.string().uuid() }).strict(),
  }),
  PLATFORM_ACCOUNT_SWITCHED: z.object({
    type: z.literal('PLATFORM_ACCOUNT_SWITCHED'),
    payload: PlatformAccountOperationResultSchema,
  }),
  REQUEST_FORM_ASSIST: z.object({
    type: z.literal('REQUEST_FORM_ASSIST'),
    payload: z.object({ consentApproved: z.boolean() }).strict(),
  }),
  FORM_ASSIST_RESULT: z.object({
    type: z.literal('FORM_ASSIST_RESULT'),
    payload: z.union([
      z
        .object({
          ok: z.literal(true),
          state: z.literal('reviewing'),
          sessionId: z.string().uuid(),
          origin: z.string().url(),
          fields: z.array(
            z
              .object({
                fieldId: z.string(),
                kind: z.enum(['text', 'textarea', 'email', 'tel', 'url', 'select']),
                label: z.string(),
                value: z.string(),
                autocomplete: z.string().nullable(),
              })
              .strict()
          ),
          suggestions: z.array(
            z
              .object({
                suggestionId: z.string(),
                fieldId: z.string(),
                proposedValue: z.string(),
                confidence: z.number().min(0).max(1),
                rationale: z.string(),
                sourceRefs: z.array(z.string()),
              })
              .strict()
          ),
        })
        .strict(),
      z
        .object({
          ok: z.literal(false),
          state: z.string(),
          error: z.enum([
            'CONSENT_REQUIRED',
            'ACCOUNT_REQUIRED',
            'PREMIUM_REQUIRED',
            'UNSUPPORTED_ORIGIN',
            'PERMISSION_DENIED',
            'NO_ACTIVE_TAB',
            'NO_PROFILE',
            'NO_SUPPORTED_FIELDS',
            'CAPTURE_FAILED',
            'AI_UNAVAILABLE',
            'AI_FAILED',
            'AI_OUTPUT_INVALID',
            'SESSION_EXPIRED',
            'FORM_CHANGED',
            'APPLY_FAILED',
            'MANUAL_REVIEW_REQUIRED',
          ]),
        })
        .strict(),
    ]),
  }),
  APPLY_FORM_ASSIST: z.object({
    type: z.literal('APPLY_FORM_ASSIST'),
    payload: z
      .object({
        sessionId: z.string().uuid(),
        decisions: z
          .array(
            z
              .object({
                suggestionId: z.string().min(1).max(120),
                decision: z.enum(['pending', 'approved', 'approved_edited', 'refused']),
                editedValue: z.string().max(4_000).optional(),
              })
              .strict()
          )
          .max(40),
      })
      .strict(),
  }),
  FORM_ASSIST_APPLIED: z.object({
    type: z.literal('FORM_ASSIST_APPLIED'),
    payload: z.union([
      z
        .object({
          ok: z.literal(true),
          state: z.enum(['applied', 'refused']),
          appliedCount: z.number().int().nonnegative(),
        })
        .strict(),
      z
        .object({
          ok: z.literal(false),
          state: z.string(),
          error: z.enum([
            'CONSENT_REQUIRED',
            'ACCOUNT_REQUIRED',
            'PREMIUM_REQUIRED',
            'UNSUPPORTED_ORIGIN',
            'PERMISSION_DENIED',
            'NO_ACTIVE_TAB',
            'NO_PROFILE',
            'NO_SUPPORTED_FIELDS',
            'CAPTURE_FAILED',
            'AI_UNAVAILABLE',
            'AI_FAILED',
            'AI_OUTPUT_INVALID',
            'SESSION_EXPIRED',
            'FORM_CHANGED',
            'APPLY_FAILED',
            'MANUAL_REVIEW_REQUIRED',
          ]),
        })
        .strict(),
    ]),
  }),

  // Read-only compatibility status
  GET_PREMIUM_STATUS: z.object({ type: z.literal('GET_PREMIUM_STATUS') }),
  PREMIUM_STATUS_RESULT: z.object({
    type: z.literal('PREMIUM_STATUS_RESULT'),
    payload: z.boolean(),
  }),

  // Diagnostic export
  GET_DIAGNOSTIC_EXPORT: z.object({ type: z.literal('GET_DIAGNOSTIC_EXPORT') }),
  DIAGNOSTIC_EXPORT_RESULT: z.object({
    type: z.literal('DIAGNOSTIC_EXPORT_RESULT'),
    payload: z.object({
      version: z.literal('1'),
      exportedAt: z.string(),
      extensionVersion: z.string(),
      errors: z.object({
        summary: z.object({
          total: z.number(),
          byType: z.record(z.string(), z.number()),
          last24h: z.number(),
        }),
        recent: z.array(
          z.object({
            type: z.string(),
            message: z.string(),
            timestamp: z.number(),
            connectorId: z.string().optional(),
          })
        ),
      }),
      connectors: z.array(
        z.object({
          connectorId: z.string(),
          circuitState: z.enum(['closed', 'open', 'half-open']),
          consecutiveFailures: z.number(),
          totalFailures: z.number(),
          totalSuccesses: z.number(),
          lastSuccessAt: z.number().nullable(),
          lastFailureAt: z.number().nullable(),
        })
      ),
      environment: z.object({
        userAgent: z.string().optional(),
        chromeVersion: z.string().optional(),
      }),
    }),
  }),

  // Parser health
  GET_PARSER_HEALTH: z.object({ type: z.literal('GET_PARSER_HEALTH') }),
  PARSER_HEALTH_RESULT: z.object({
    type: z.literal('PARSER_HEALTH_RESULT'),
    payload: z.array(
      z.object({
        connectorId: z.string(),
        lastMissionCount: z.number(),
        lastSuccessAt: z.number().nullable(),
        consecutiveZeros: z.number(),
      })
    ),
  }),

  // Deep-link focus intent
  CONSUME_DEEP_LINK_INTENT: z.object({ type: z.literal('CONSUME_DEEP_LINK_INTENT') }),
  DEEP_LINK_INTENT_CONSUMED: z.object({
    type: z.literal('DEEP_LINK_INTENT_CONSUMED'),
    payload: z.object({
      intent: z
        .object({
          focusMissionIds: z.array(z.string().min(1).max(200)).min(1).max(20),
          source: z.enum(['notification', 'digest']),
          triggeredAt: z.number().finite(),
        })
        .nullable(),
    }),
  }),
  // SW → live panel broadcast: re-consume a pending deep-link intent after a
  // notification click on an already-open panel. No payload needed.
  NOTIFICATION_CLICKED: z.object({ type: z.literal('NOTIFICATION_CLICKED') }),

  // ── Form Assistant (content script ↔ service worker) ───────────────────────
  // Source of truth: src/models/form-assistant.model.md.
  FORM_ASSIST_STATUS: z.object({ type: z.literal('FORM_ASSIST_STATUS') }),
  FORM_ASSIST_STATUS_RESULT: z.object({
    type: z.literal('FORM_ASSIST_STATUS_RESULT'),
    payload: z.object({
      enabled: z.boolean(),
      engine: z.enum(['local', 'remote']),
    }),
  }),
  FORM_ASSIST_ENABLE: z.object({
    type: z.literal('FORM_ASSIST_ENABLE'),
    payload: z.object({ enabled: z.boolean() }),
  }),
  FORM_ASSIST_ENABLED: z.object({
    type: z.literal('FORM_ASSIST_ENABLED'),
    payload: z.object({
      enabled: z.boolean(),
      engine: z.enum(['local', 'remote']),
    }),
  }),
  AI_GATEWAY_KEY_STATUS: z.object({ type: z.literal('AI_GATEWAY_KEY_STATUS') }),
  AI_GATEWAY_KEY_STATUS_RESULT: z.object({
    type: z.literal('AI_GATEWAY_KEY_STATUS_RESULT'),
    payload: z.object({ configured: z.boolean() }),
  }),
  AI_GATEWAY_KEY_SET: z.object({
    type: z.literal('AI_GATEWAY_KEY_SET'),
    payload: z.object({ key: z.string().min(1).max(400) }),
  }),
  AI_GATEWAY_KEY_SET_RESULT: z.object({
    type: z.literal('AI_GATEWAY_KEY_SET_RESULT'),
    payload: z.object({ configured: z.boolean() }),
  }),
  FORM_ASSIST_REQUEST: z.object({
    type: z.literal('FORM_ASSIST_REQUEST'),
    payload: z.object({
      requestId: z.string().min(1).max(128),
      field: FieldDescriptorSchema,
    }),
  }),
  // Content → SW: cancels an in-flight generation (`requesting CANCEL` transition).
  FORM_ASSIST_CANCEL: z.object({
    type: z.literal('FORM_ASSIST_CANCEL'),
    payload: z.object({
      requestId: z.string().min(1).max(128),
    }),
  }),
  FORM_ASSIST_PROPOSAL: z.object({
    type: z.literal('FORM_ASSIST_PROPOSAL'),
    payload: z.object({
      requestId: z.string().min(1).max(128),
      text: z.string().min(1).max(4000),
      engine: z.enum(['local', 'remote']),
    }),
  }),
  // SW → Content: acknowledges the cancellation (`cancelling → idle` transition).
  FORM_ASSIST_CANCEL_ACK: z.object({
    type: z.literal('FORM_ASSIST_CANCEL_ACK'),
    payload: z.object({
      requestId: z.string().min(1).max(128),
    }),
  }),
  FORM_ASSIST_ERROR: z.object({
    type: z.literal('FORM_ASSIST_ERROR'),
    payload: z.object({
      requestId: z.string().min(1).max(128),
      code: z.enum(['unavailable', 'failed', 'cancelled']),
      message: z.string().min(1).max(280),
    }),
  }),
} as const;

export type MessageType = keyof typeof MessageSchemas;

/**
 * Validates an incoming message against its schema.
 * Returns the typed message if valid, or a structured error.
 */
export function validateMessage(raw: unknown):
  | {
      valid: true;
      message: { type: string; payload?: unknown };
    }
  | {
      valid: false;
      messageType: string | undefined;
      errors: string[];
    } {
  // 1. The message must be an object with a `type` field
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('type' in raw) ||
    typeof (raw as Record<string, unknown>).type !== 'string'
  ) {
    return {
      valid: false,
      messageType: undefined,
      errors: ['Message must be an object with a string `type` field'],
    };
  }

  const messageType = (raw as Record<string, unknown>).type as string;
  const schema = MessageSchemas[messageType as MessageType];

  // 2. Type inconnu → on laisse passer sans validation (backward compat pour futures extensions)
  if (!schema) {
    return { valid: true, message: raw as { type: string } };
  }

  // 3. Valider avec Zod
  const result = schema.safeParse(raw);
  if (result.success) {
    return { valid: true, message: result.data as { type: string } };
  }

  return {
    valid: false,
    messageType,
    errors: result.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`),
  };
}
