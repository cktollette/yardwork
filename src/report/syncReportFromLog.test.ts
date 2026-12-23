jest.mock('../mow/asyncStorageRepositories', () => ({ mowRepository: { listMows: jest.fn() } }));
jest.mock('../reminder', () => ({ reminderService: { id: 'service' } }));
jest.mock('./syncReport', () => ({ syncReport: jest.fn() }));

import { mowRepository } from '../mow/asyncStorageRepositories';
import { syncReport } from './syncReport';
import { syncReportFromLog } from './syncReportFromLog';

describe('syncReportFromLog', () => {
  it('syncs from a fresh read of the log', async () => {
    (mowRepository.listMows as jest.Mock).mockResolvedValue([{ id: 'a' }]);
    await syncReportFromLog();
    expect(syncReport).toHaveBeenCalledWith({ id: 'service' }, [{ id: 'a' }], expect.any(Number));
  });

  it('a failed read never throws', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    (mowRepository.listMows as jest.Mock).mockRejectedValue(new Error('read failed'));
    await expect(syncReportFromLog()).resolves.toBeUndefined();
  });
});
