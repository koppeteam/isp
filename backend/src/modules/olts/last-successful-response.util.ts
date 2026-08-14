export type SuccessfulResponsePayload = {
  OnuState: Record<string, unknown>;
  onuInfo: Array<Record<string, unknown>>;
  onuDetails: Array<Record<string, unknown>>;
  lastSync: string;
};

export function now(): string {
  return new Date().toISOString();
}

function normalizeItems(items: unknown[]): Array<Record<string, unknown>> {
  return (Array.isArray(items) ? items : []).filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null) as Array<Record<string, unknown>>;
}

export function cacheSuccesfulResponse(
  OnuState: Record<string, unknown>,
  onuInfo: unknown[],
  onuDetails: unknown[],
  lastSync: string,
): SuccessfulResponsePayload | null {
  const payload: SuccessfulResponsePayload = {
    OnuState,
    onuInfo: normalizeItems(onuInfo),
    onuDetails: normalizeItems(onuDetails),
    lastSync,
  };

  return isValidSuccessfulResponsePayload(payload) ? payload : null;
}

export function isValidSuccessfulResponsePayload(value: unknown): value is SuccessfulResponsePayload {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<SuccessfulResponsePayload>;
  if (typeof candidate.lastSync !== 'string' || candidate.lastSync.trim() === '') return false;
  if (typeof candidate.OnuState !== 'object' || candidate.OnuState === null) return false;
  if (!Array.isArray(candidate.onuInfo) || !Array.isArray(candidate.onuDetails)) return false;
  if (Object.keys(candidate.OnuState).length === 0) return false;
  if (candidate.onuInfo.length === 0 && candidate.onuDetails.length === 0) return false;
  return !('error' in candidate);
}
