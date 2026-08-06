import { OltsService } from '../src/modules/olts/olts.service';

describe('sync guard handling', () => {
  it('returns an in-progress response when another sync is already running', async () => {
    const service = new OltsService({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    (service as any).syncLocks.set('org-1:olt-1', Promise.resolve({ ok: true }));

    const result = await (service as any).sync('org-1', 'olt-1');

    expect(result).toEqual({
      status: 'in_progress',
      code: 'OLT_SYNC_IN_PROGRESS',
      message: 'An OLT sync is already in progress. Please wait for the current sync to finish.',
      organizationId: 'org-1',
      oltId: 'olt-1',
    });
  });
});
