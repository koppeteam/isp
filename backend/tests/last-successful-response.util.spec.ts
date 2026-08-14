import { cacheSuccesfulResponse, isValidSuccessfulResponsePayload } from '../src/modules/olts/last-successful-response.util';

describe('last successful response helpers', () => {
  it('builds a valid payload when data is present', () => {
    const payload = cacheSuccesfulResponse(
      { test: { onuIndex: '1', serialNumber: 'SN1' } },
      [{ onuIndex: '1', serialNumber: 'SN1' }],
      [{ onuIndex: '1' }],
      '2026-08-07T00:00:00.000Z',
    );

    expect(payload).not.toBeNull();
    expect(isValidSuccessfulResponsePayload(payload)).toBe(true);
    expect(payload?.lastSync).toBe('2026-08-07T00:00:00.000Z');
  });

  it('accepts payloads with state data even when one of the detail arrays is empty', () => {
    const payload = cacheSuccesfulResponse(
      { '1': { onuIndex: '1', serialNumber: 'SN1', adminState: 'enable', omccState: 'enable', phaseState: 'working' } },
      [{ onuIndex: '1', serialNumber: 'SN1' }],
      [],
      '2026-08-07T00:00:00.000Z',
    );

    expect(payload).not.toBeNull();
    expect(isValidSuccessfulResponsePayload(payload)).toBe(true);
  });

  it('rejects payloads that are empty or contain errors', () => {
    expect(cacheSuccesfulResponse({}, [], [], '2026-08-07T00:00:00.000Z')).toBeNull();
    expect(isValidSuccessfulResponsePayload({ error: 'bad' })).toBe(false);
  });
});
