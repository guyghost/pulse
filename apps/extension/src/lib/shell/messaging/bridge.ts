import type { MissionFeedbackMap } from '../../core/feed/local-feedback';
import type { SourceVerificationResult } from '../connectors/verify-source-session';
import type { Mission } from '../../core/types/mission';
import type { MissionTracking } from '../../core/types/tracking';
import type { ApplicationStatus } from '../../core/types/tracking';
import type { PersistedConnectorStatus } from '../../core/types/connector-status';
import type { AppSettings } from '../../core/types/app-settings';
import type {
  GeneratedAsset,
  GenerationResultPayload,
  GenerationType,
} from '../../core/types/generation';
import type { UserProfile } from '../../core/types/profile';
import type { ProfileSyncField, VerifyProfileResult } from '../../core/profile/profile-sync';
import type { CanonicalCandidateProfileDraft } from '../../core/profile-extractors/types';
import type { ConnectorState } from '../../core/types/connector-status';
import type { ConnectorHealthSnapshot } from '../../core/types/health';
import type { AppError } from '../../core/errors/app-error';
import type { TJMSampleAnalysis, TJMFilters } from '../../core/types/tjm';
import type { SavedFeedView } from '../../core/types/feed-view';
import type { ToastType } from '../../state/toast.svelte';
import type { ConnectedAlertPreferences } from '../../core/types/alert-preferences';
import type { AlertHistoryEntry } from '../../core/types/alert-history';
import type { DeepLinkIntent } from '../../core/deep-link/deep-link-intent';
import type {
  ExtensionAccountProjection,
  StartAccountLinkResult,
} from '../account/account-connection';
import type {
  FormAssistApplyResult,
  FormAssistDecision,
  FormAssistRequestResult,
} from '../ai/form-assist';
import type {
  PlatformAccountConnectorId,
  PlatformAccountOperationResult,
} from '../account/platform-accounts';
import type { PlatformAccountBinding } from '@pulse/domain';
import type { SerializedApplicationTrackingError } from '../../core/tracking/application-tracking-error';
import type {
  SettingsReleaseMutationIntent,
  SettingsReleaseMutationResult,
  SettingsReleaseReadResult,
  SettingsReleaseSnapshot,
} from '../settings-release/settings-release.contract';
import type {
  CopilotCreateCommand,
  CopilotDeleteResultPayload,
  CopilotDossierResultPayload,
  CopilotEntitlementResultPayload,
  CopilotJobResultPayload,
  CopilotLinkResultPayload,
} from '../copilot/contracts';
import type { FieldDescriptor } from '../../core/form-assistant/types';

/**
 * Progression d'un connecteur individuel pendant le scan
 */
export interface ConnectorProgress {
  connectorId: string;
  connectorName: string;
  state: ConnectorState;
  missionsCount: number;
  error: AppError | null;
  retryCount: number;
}

/**
 * Payload du message SCAN_PROGRESS
 */
export interface ScanProgressPayload {
  operationId: string;
  phase: 'connecting' | 'scanning' | 'post-processing' | 'done';
  current: number;
  total: number;
  connectorProgress: ConnectorProgress[];
}

export interface ScanPartialResultPayload {
  operationId: string;
  connectorId: string;
  connectorName: string;
  missions: Mission[];
}

/**
 * Payload du message CONNECTOR_HEALTH_UPDATED
 */
export interface ConnectorHealthPayload {
  snapshot: ConnectorHealthSnapshot;
  /** true when the circuit changed state in this cycle */
  stateChanged: boolean;
}

export type BridgeMessage =
  | {
      type: 'MISSIONS_UPDATED';
      payload: Mission[];
      projection?: 'replace' | 'cold-only';
    }
  | { type: 'GET_FEED_MISSIONS' }
  | { type: 'FEED_MISSIONS_RESULT'; payload: Mission[] }
  | { type: 'FEED_MISSIONS_FAILED'; payload: { code: 'READ_FAILED'; message: string } }
  | { type: 'GET_FEED_MISSIONS_PAGE'; payload: { page: number; pageSize: number } }
  | {
      type: 'FEED_MISSIONS_PAGE_RESULT';
      payload: { missions: Mission[]; total: number; hasMore: boolean };
    }
  | { type: 'GET_MISSION_FEEDBACK' }
  | { type: 'MISSION_FEEDBACK_RESULT'; payload: MissionFeedbackMap }
  | { type: 'MISSION_FEEDBACK_FAILED' }
  | { type: 'SAVE_MISSION_FEEDBACK'; payload: MissionFeedbackMap }
  | { type: 'MISSION_FEEDBACK_SAVED'; payload: { saved: boolean } }
  | { type: 'VERIFY_SOURCE_SESSION'; payload: { sourceId: string } }
  | { type: 'SOURCE_SESSION_RESULT'; payload: SourceVerificationResult }
  | { type: 'CONFIRM_APPLICATION'; payload: { missionId: string } }
  | { type: 'GET_FEED_FAVORITES' }
  | { type: 'FEED_FAVORITES_RESULT'; payload: Record<string, number> }
  | { type: 'SAVE_FEED_FAVORITES'; payload: Record<string, number> }
  | { type: 'FEED_FAVORITES_SAVED'; payload: { saved: boolean } }
  | { type: 'GET_FEED_HIDDEN' }
  | { type: 'FEED_HIDDEN_RESULT'; payload: Record<string, number> }
  | { type: 'SAVE_FEED_HIDDEN'; payload: Record<string, number> }
  | { type: 'FEED_HIDDEN_SAVED'; payload: { saved: boolean } }
  | { type: 'GET_FEED_SORT' }
  | { type: 'FEED_SORT_RESULT'; payload: 'score' | 'date' | 'tjm' | 'personalized' }
  | { type: 'SAVE_FEED_SORT'; payload: 'score' | 'date' | 'tjm' | 'personalized' }
  | { type: 'FEED_SORT_SAVED'; payload: { saved: boolean } }
  | { type: 'GET_FEED_SAVED_VIEWS' }
  | { type: 'FEED_SAVED_VIEWS_RESULT'; payload: SavedFeedView[] }
  | { type: 'FEED_SAVED_VIEWS_FAILED' }
  | { type: 'SAVE_FEED_SAVED_VIEWS'; payload: SavedFeedView[] }
  | { type: 'FEED_SAVED_VIEWS_SAVED'; payload: { saved: boolean } }
  | { type: 'GET_CONNECTED_ALERT_PREFERENCES' }
  | { type: 'CONNECTED_ALERT_PREFERENCES_RESULT'; payload: ConnectedAlertPreferences | null }
  | { type: 'SAVE_CONNECTED_ALERT_PREFERENCES'; payload: ConnectedAlertPreferences }
  | { type: 'CONNECTED_ALERT_PREFERENCES_SAVED'; payload: { saved: boolean } }
  | { type: 'GET_ALERT_HISTORY' }
  | { type: 'ALERT_HISTORY_RESULT'; payload: AlertHistoryEntry[] }
  | {
      type: 'GET_TJM_ANALYSIS';
      payload?: TJMFilters;
    }
  | { type: 'TJM_DATA_UPDATED' }
  | { type: 'TJM_ANALYSIS_RESULT'; payload: { analysis: TJMSampleAnalysis | null } }
  | { type: 'GET_NOTIFIED_MISSIONS' }
  | { type: 'NOTIFIED_MISSIONS_RESULT'; payload: string[] }
  | { type: 'GET_SEEN_MISSIONS' }
  | { type: 'SEEN_MISSIONS_RESULT'; payload: string[] }
  | { type: 'SAVE_SEEN_MISSIONS'; payload: string[] }
  | { type: 'SEEN_MISSIONS_SAVED'; payload: { saved: boolean } }
  | { type: 'RESET_NEW_MISSION_COUNT' }
  | { type: 'NEW_MISSION_COUNT_RESET'; payload: { reset: boolean } }
  | { type: 'CLEAR_EXTENSION_BADGE' }
  | { type: 'EXTENSION_BADGE_CLEARED'; payload: { cleared: boolean } }
  | { type: 'OPEN_EXTERNAL_URL'; payload: { url: string } }
  | { type: 'EXTERNAL_URL_OPENED'; payload: { opened: boolean } }
  | { type: 'GET_FIRST_SCAN_DONE' }
  | { type: 'FIRST_SCAN_DONE_RESULT'; payload: boolean }
  | { type: 'GET_PROFILE_BANNER_DISMISSED' }
  | { type: 'PROFILE_BANNER_DISMISSED_RESULT'; payload: boolean }
  | { type: 'SET_PROFILE_BANNER_DISMISSED' }
  | { type: 'PROFILE_BANNER_DISMISSED_SET'; payload: { saved: boolean } }
  | { type: 'GET_ONBOARDING_COMPLETED' }
  | { type: 'ONBOARDING_COMPLETED_RESULT'; payload: boolean }
  | { type: 'SET_ONBOARDING_COMPLETED' }
  | { type: 'ONBOARDING_COMPLETED_SET'; payload: { saved: boolean } }
  | { type: 'CLEAR_ONBOARDING_COMPLETED' }
  | { type: 'ONBOARDING_COMPLETED_CLEARED'; payload: { cleared: boolean } }
  | { type: 'GET_FEED_TOUR_SEEN' }
  | { type: 'FEED_TOUR_SEEN_RESULT'; payload: boolean }
  | { type: 'SET_FEED_TOUR_SEEN' }
  | { type: 'FEED_TOUR_SEEN_SET'; payload: { saved: boolean } }
  | { type: 'CLEAR_FEED_TOUR_SEEN' }
  | { type: 'FEED_TOUR_SEEN_CLEARED'; payload: { cleared: boolean } }
  | { type: 'GET_KBD_CHEATSHEET_TIP_SEEN' }
  | { type: 'KBD_CHEATSHEET_TIP_SEEN_RESULT'; payload: boolean }
  | { type: 'SET_KBD_CHEATSHEET_TIP_SEEN' }
  | { type: 'KBD_CHEATSHEET_TIP_SEEN_SET'; payload: { saved: boolean } }
  | { type: 'GET_PERSISTED_CONNECTOR_STATUSES' }
  | { type: 'PERSISTED_CONNECTOR_STATUSES_RESULT'; payload: PersistedConnectorStatus[] }
  | { type: 'GET_SETTINGS' }
  | { type: 'SETTINGS_RESULT'; payload: AppSettings }
  | { type: 'SAVE_SETTINGS'; payload: AppSettings }
  | { type: 'SETTINGS_SAVED'; payload: { saved: boolean; settings: AppSettings | null } }
  | { type: 'SETTINGS_UPDATED'; payload: AppSettings }
  | { type: 'GET_SETTINGS_RELEASE' }
  | { type: 'SETTINGS_RELEASE_RESULT'; payload: SettingsReleaseReadResult }
  | { type: 'MUTATE_SETTINGS_RELEASE'; payload: SettingsReleaseMutationIntent }
  | { type: 'SETTINGS_RELEASE_MUTATION_RESULT'; payload: SettingsReleaseMutationResult }
  | { type: 'RETRY_SETTINGS_RELEASE' }
  | {
      type: 'SETTINGS_RELEASE_RETRY_RESULT';
      payload: {
        status: 'retry_accepted' | 'retry_already_queued' | 'retry_not_applicable';
        snapshot: null;
      };
    }
  | {
      type: 'SETTINGS_RELEASE_UPDATED';
      payload: {
        snapshot: SettingsReleaseSnapshot;
        commandId: string;
        broadcastId: string;
      };
    }
  | { type: 'GET_PROFILE' }
  | { type: 'PROFILE_RESULT'; payload: UserProfile | null }
  | { type: 'SAVE_PROFILE'; payload: UserProfile }
  | { type: 'VERIFY_PROFILE_PAGE'; payload: { url: string; fields: ProfileSyncField[] } }
  | { type: 'PROFILE_PAGE_VERIFIED'; payload: VerifyProfileResult }
  | { type: 'PREVIEW_LINKEDIN_PROFILE'; payload?: { tabId?: number } }
  | {
      type: 'LINKEDIN_PROFILE_PREVIEWED';
      payload:
        | { extracted: true; profile: CanonicalCandidateProfileDraft }
        | { extracted: false; errorCode: string; errorMessage: string };
    }
  | { type: 'SYNC_LINKEDIN_PROFILE_IMPORT'; payload: { profile: CanonicalCandidateProfileDraft } }
  | { type: 'IMPORT_LINKEDIN_PROFILE'; payload?: { tabId?: number } }
  | {
      type: 'LINKEDIN_PROFILE_IMPORTED';
      payload:
        | { imported: true; profile: CanonicalCandidateProfileDraft; addedCount?: number }
        | { imported: false; errorCode: string; errorMessage: string };
    }
  // Scan orchestration (panel ↔ service worker)
  | { type: 'SCAN_START'; payload: { operationId: string; trigger: 'manual' } }
  | { type: 'SCAN_STARTED'; payload: { operationId: string } }
  | {
      type: 'SCAN_START_REJECTED';
      payload: { operationId: string; code: string; message: string };
    }
  | { type: 'SCAN_PROGRESS'; payload: ScanProgressPayload }
  | { type: 'SCAN_PARTIAL_RESULT'; payload: ScanPartialResultPayload }
  | { type: 'SCAN_COMPLETE'; payload: { operationId: string; missions: Mission[] } }
  | { type: 'SCAN_ERROR'; payload: { operationId: string; message: string; code: string } }
  | { type: 'SCAN_CANCEL'; payload: { operationId: string } }
  | { type: 'SCAN_CANCEL_REQUESTED'; payload: { operationId: string } }
  | {
      type: 'SCAN_CANCEL_REJECTED';
      payload: { operationId: string; code: string; message: string };
    }
  | { type: 'SCAN_CANCELLED'; payload: { operationId: string } }
  | {
      type: 'SCAN_BUSY';
      payload: { operationId: string; activeOperationId: string };
    }
  // Tracking
  | {
      type: 'UPDATE_TRACKING';
      payload: { missionId: string; status: ApplicationStatus; note?: string };
    }
  | {
      type: 'UPDATE_TRACKING_DETAILS';
      payload: { missionId: string; nextActionAt?: string | null };
    }
  | {
      type: 'RESTORE_TRACKING';
      payload: { missionId: string; tracking: MissionTracking | null };
    }
  | { type: 'TRACKING_UPDATED'; payload: MissionTracking }
  | {
      type: 'TRACKING_RESTORED';
      payload: { missionId: string; tracking: MissionTracking | null };
    }
  | { type: 'TRACKING_FAILED'; payload: SerializedApplicationTrackingError }
  | { type: 'GET_TRACKINGS'; payload?: { status?: ApplicationStatus } }
  | { type: 'TRACKINGS_RESULT'; payload: MissionTracking[] }
  // Generation
  | { type: 'GENERATE_ASSET'; payload: { missionId: string; generationType: GenerationType } }
  | { type: 'GENERATION_RESULT'; payload: GenerationResultPayload }
  | { type: 'GET_GENERATED_ASSETS'; payload: { missionId: string } }
  | { type: 'GENERATED_ASSETS_RESULT'; payload: GeneratedAsset[] }
  // Premium Copilot (remote, distinct from on-device GENERATE_ASSET)
  | { type: 'COPILOT_LINK'; payload: { requestId: string } }
  | { type: 'COPILOT_LINK_RESULT'; payload: CopilotLinkResultPayload }
  | { type: 'COPILOT_SYNC_ENTITLEMENT'; payload: { requestId: string } }
  | { type: 'COPILOT_ENTITLEMENT_RESULT'; payload: CopilotEntitlementResultPayload }
  | { type: 'COPILOT_CREATE_JOB'; payload: CopilotCreateCommand }
  | { type: 'COPILOT_CREATE_JOB_RESULT'; payload: CopilotJobResultPayload }
  | { type: 'COPILOT_GET_DOSSIER'; payload: { requestId: string; missionId: string } }
  | { type: 'COPILOT_GET_DOSSIER_RESULT'; payload: CopilotDossierResultPayload }
  | { type: 'COPILOT_GET_JOB'; payload: { requestId: string; missionId: string } }
  | { type: 'COPILOT_GET_JOB_RESULT'; payload: CopilotJobResultPayload }
  | {
      type: 'COPILOT_CANCEL_JOB';
      payload: { requestId: string; missionId: string; jobId: string };
    }
  | { type: 'COPILOT_CANCEL_JOB_RESULT'; payload: CopilotJobResultPayload }
  | {
      type: 'COPILOT_REVIEW_JOB';
      payload: {
        requestId: string;
        missionId: string;
        jobId: string;
        decision: 'accept' | 'reject';
      };
    }
  | { type: 'COPILOT_REVIEW_JOB_RESULT'; payload: CopilotJobResultPayload }
  | { type: 'COPILOT_DELETE_DOSSIER'; payload: { requestId: string; missionId: string } }
  | { type: 'COPILOT_DELETE_DOSSIER_RESULT'; payload: CopilotDeleteResultPayload }
  // Toast
  | { type: 'SHOW_TOAST'; payload: { message: string; toastType: ToastType; duration?: number } }
  | { type: 'TOAST_SHOWN' }
  // Profile
  | { type: 'PROFILE_UPDATED'; payload: UserProfile }
  | { type: 'RESET_LOCAL_DATA' }
  | { type: 'LOCAL_DATA_RESET'; payload: { reset: boolean; reason?: string } }
  // Connector health (service worker → side panel)
  | { type: 'GET_CONNECTOR_HEALTH' }
  | { type: 'CONNECTOR_HEALTH_RESULT'; payload: ConnectorHealthSnapshot[] }
  | {
      type: 'RECHECK_CONNECTOR_HEALTH';
      payload: { connectorId: string; enable?: boolean };
    }
  | {
      type: 'CONNECTOR_RECHECK_RESULT';
      payload: {
        snapshots: ConnectorHealthSnapshot[];
        scan: 'completed' | 'failed';
        activation: 'not_requested' | 'committed' | 'already_confirmed' | 'failed';
      };
    }
  | { type: 'CONNECTOR_HEALTH_UPDATED'; payload: ConnectorHealthPayload }
  | {
      type: 'CONNECTOR_SKIPPED';
      payload: { connectorId: string; connectorName: string; reason: 'circuit-open' };
    }
  // Connected Pulse account and canonical Premium projection
  | { type: 'GET_EXTENSION_ACCOUNT' }
  | { type: 'EXTENSION_ACCOUNT_RESULT'; payload: ExtensionAccountProjection }
  | { type: 'START_EXTENSION_ACCOUNT_LINK' }
  | { type: 'EXTENSION_ACCOUNT_LINK_STARTED'; payload: StartAccountLinkResult }
  | { type: 'POLL_EXTENSION_ACCOUNT_LINK' }
  | { type: 'EXTENSION_ACCOUNT_LINK_STATUS'; payload: ExtensionAccountProjection }
  | { type: 'REFRESH_EXTENSION_ENTITLEMENT' }
  | { type: 'EXTENSION_ENTITLEMENT_REFRESHED'; payload: ExtensionAccountProjection }
  | { type: 'UNLINK_EXTENSION_ACCOUNT' }
  | { type: 'EXTENSION_ACCOUNT_UNLINKED'; payload: ExtensionAccountProjection }
  | { type: 'GET_PLATFORM_ACCOUNTS' }
  | { type: 'PLATFORM_ACCOUNTS_RESULT'; payload: PlatformAccountBinding[] }
  | {
      type: 'ADD_CURRENT_PLATFORM_ACCOUNT';
      payload: {
        connectorId: PlatformAccountConnectorId;
        displayLabel: string;
        confirmed: boolean;
      };
    }
  | { type: 'PLATFORM_ACCOUNT_ADDED'; payload: PlatformAccountOperationResult }
  | { type: 'SWITCH_CURRENT_PLATFORM_ACCOUNT'; payload: { bindingId: string } }
  | { type: 'PLATFORM_ACCOUNT_SWITCHED'; payload: PlatformAccountOperationResult }
  // Premium form assistance: local capture → local AI suggestions → explicit
  // per-field review → freshness check → DOM write. Never submits the form.
  | { type: 'REQUEST_FORM_ASSIST'; payload: { consentApproved: boolean } }
  | { type: 'FORM_ASSIST_RESULT'; payload: FormAssistRequestResult }
  | {
      type: 'APPLY_FORM_ASSIST';
      payload: { sessionId: string; decisions: FormAssistDecision[] };
    }
  | { type: 'FORM_ASSIST_APPLIED'; payload: FormAssistApplyResult }
  // Read-only compatibility message for existing consumers. Production status
  // is derived from the canonical entitlement; there is no SET_PREMIUM command.
  | { type: 'GET_PREMIUM_STATUS' }
  | { type: 'PREMIUM_STATUS_RESULT'; payload: boolean }
  // Diagnostic export (privacy-first, local only)
  | { type: 'GET_DIAGNOSTIC_EXPORT' }
  | {
      type: 'DIAGNOSTIC_EXPORT_RESULT';
      payload: import('../../core/diagnostics/diagnostic-report').DiagnosticReport;
    }
  // Parser health (mission count anomalies)
  | { type: 'GET_PARSER_HEALTH' }
  | {
      type: 'PARSER_HEALTH_RESULT';
      payload: import('../../core/connectors/parser-health-logic').ConnectorHealthRecord[];
    }
  // DB migration orchestrator (service worker → side panel)
  | { type: 'GET_MIGRATION_STATUS' }
  | {
      type: 'MIGRATION_STATUS_RESULT';
      payload: import('../storage/migration-types').MigrationSnapshot;
    }
  | { type: 'RUN_MIGRATIONS' }
  | {
      type: 'MIGRATION_DONE';
      payload: import('../storage/migration-types').MigrationResult;
    }
  | {
      type: 'MIGRATION_FAILED';
      payload: import('../storage/migration-types').MigrationSnapshot;
    }
  | { type: 'MIGRATION_DOWNGRADE_DETECTED' }
  | { type: 'MIGRATION_QUARANTINED' }
  // Deep-link focus intent (panel ↔ service worker)
  | { type: 'CONSUME_DEEP_LINK_INTENT' }
  | { type: 'DEEP_LINK_INTENT_CONSUMED'; payload: { intent: DeepLinkIntent | null } }
  // Notification click broadcast (SW → already-open panel): tells a live panel
  // to re-consume a freshly-written deep-link intent. sidePanel.open() is a
  // no-op when the panel is already open, so without this the mount effect
  // would not re-fire and the intent would stay pending.
  | { type: 'NOTIFICATION_CLICKED' }
  // Form Assistant (Grammarly-like field fill, content script ↔ service worker).
  // Source of truth: src/models/form-assistant.model.md.
  // Content → SW: is the feature enabled for this origin?
  | { type: 'FORM_ASSIST_STATUS' }
  | {
      type: 'FORM_ASSIST_STATUS_RESULT';
      payload: { enabled: boolean; engine: 'local' | 'remote' };
    }
  // Side panel → SW: enable/disable the feature (persisted).
  | { type: 'FORM_ASSIST_ENABLE'; payload: { enabled: boolean } }
  | { type: 'FORM_ASSIST_ENABLED'; payload: { enabled: boolean; engine: 'local' | 'remote' } }
  // AI Gateway key (side panel ↔ service worker, DAO #204). The value never
  // travels back to the panel: reads only expose whether a key is configured.
  | { type: 'AI_GATEWAY_KEY_STATUS' }
  | { type: 'AI_GATEWAY_KEY_STATUS_RESULT'; payload: { configured: boolean } }
  | { type: 'AI_GATEWAY_KEY_SET'; payload: { key: string } }
  | { type: 'AI_GATEWAY_KEY_SET_RESULT'; payload: { configured: boolean } }
  // Content → SW: request a proposal for a field (Machine B).
  // The field is a canonical FieldDescriptor (sanitized, no DOM PII).
  | { type: 'FORM_ASSIST_REQUEST'; payload: { requestId: string; field: FieldDescriptor } }
  // Content → SW: cancel an in-flight request (field change, widget close).
  | { type: 'FORM_ASSIST_CANCEL'; payload: { requestId: string } }
  // SW → Content: proposal ready (explicit ACCEPT required to apply).
  | {
      type: 'FORM_ASSIST_PROPOSAL';
      payload: { requestId: string; text: string; engine: 'local' | 'remote' };
    }
  // SW → Content: cancellation acknowledged.
  | { type: 'FORM_ASSIST_CANCEL_ACK'; payload: { requestId: string } }
  // SW → Content: failure (engine unavailable, generation error, or cancelled).
  | {
      type: 'FORM_ASSIST_ERROR';
      payload: { requestId: string; code: 'unavailable' | 'failed' | 'cancelled'; message: string };
    };

function devLog(direction: '→' | '←', type: string, payload?: unknown): void {
  if (import.meta.env.DEV) {
    import('../../../dev/bridge-logger')
      .then(({ logBridgeMessage }) => {
        logBridgeMessage(direction, type, payload);
      })
      .catch((err) => console.warn('[Dev] bridge-logger load failed', err));
  }
}

export function sendMessage<T extends BridgeMessage>(message: T): Promise<BridgeMessage> {
  devLog('→', message.type, 'payload' in message ? message.payload : undefined);
  return chrome.runtime.sendMessage(message);
}

export function onMessage(
  handler: (
    message: BridgeMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: BridgeMessage) => void
  ) => boolean | void
): void {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    devLog('←', message.type, 'payload' in message ? message.payload : undefined);
    return handler(message, sender, sendResponse);
  });
}

export function subscribeMessages(
  handler: (message: BridgeMessage, sender: chrome.runtime.MessageSender) => void
): () => void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) {
    return () => {};
  }

  const listener = (
    message: BridgeMessage,
    sender: chrome.runtime.MessageSender,
    _sendResponse: (response: BridgeMessage) => void
  ): void => {
    devLog('←', message.type, 'payload' in message ? message.payload : undefined);
    handler(message, sender);
  };

  chrome.runtime.onMessage.addListener(listener);
  return () => chrome.runtime.onMessage.removeListener(listener);
}
