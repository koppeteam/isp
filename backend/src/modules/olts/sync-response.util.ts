export interface SyncStatusResponse {
  status: 'in_progress' | 'error';
  code: 'OLT_SYNC_IN_PROGRESS' | 'OLT_SYNC_UNAVAILABLE' | 'OLT_SYNC_FAILED';
  message: string;
  organizationId: string;
  oltId: string;
}

const TRANSIENT_SYNC_ERROR_PATTERNS = [
  /ECONNREFUSED/i,
  /ETIMEDOUT/i,
  /EHOSTUNREACH/i,
  /socket hang up/i,
  /channel open failure/i,
  /open failed/i,
  /timed out/i,
  /connection refused/i,
  /ssh/i,
];

export function buildSyncLockKey(organizationId: string, oltId: string) {
  return `${organizationId}:${oltId}`;
}

export function buildInProgressSyncResponse(organizationId: string, oltId: string): SyncStatusResponse {
  return {
    status: 'in_progress',
    code: 'OLT_SYNC_IN_PROGRESS',
    message: 'An OLT sync is already in progress. Please wait for the current sync to finish.',
    organizationId,
    oltId,
  };
}

export function buildUnavailableSyncResponse(organizationId: string, oltId: string, error: unknown): SyncStatusResponse {
  return {
    status: 'error',
    code: 'OLT_SYNC_UNAVAILABLE',
    message: getSyncErrorMessage(error, `The OLT at ${oltId} could not be reached. Please verify the SSH endpoint and try again.`),
    organizationId,
    oltId,
  };
}

export function buildFailedSyncResponse(organizationId: string, oltId: string, message: string): SyncStatusResponse {
  return {
    status: 'error',
    code: 'OLT_SYNC_FAILED',
    message,
    organizationId,
    oltId,
  };
}

export function getSyncErrorMessage(error: unknown, fallback = 'OLT sync failed.') {
  if (error instanceof Error && error.message) {
    return error.message.trim().replace(/^Error:\s*/i, '').replace(/\s+/g, ' ');
  }
  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }
  return fallback;
}

export function isTransientSyncError(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return TRANSIENT_SYNC_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}
