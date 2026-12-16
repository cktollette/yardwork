import { loadChecklist } from './loadChecklist';

jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));
jest.mock('../equipment/asyncStorageRepositories', () => ({
  equipmentRepository: { list: jest.fn() },
}));
jest.mock('../growth/growthCache', () => ({ loadGrowthCache: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository, propertyRepository } = require('../mow/asyncStorageRepositories');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { equipmentRepository } = require('../equipment/asyncStorageRepositories');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { loadGrowthCache } = require('../growth/growthCache');

const NOW = new Date(2026, 5, 15, 12).getTime();
const HOUR = 3600;
const day = (n: number) => NOW - n * 86_400_000;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  propertyRepository.getOrCreateDefault.mockResolvedValue({ id: 'p', zones: [] });
  equipmentRepository.list.mockResolvedValue([{ type: 'mower', powerSource: 'gas' }]);
  loadGrowthCache.mockResolvedValue(null);
});
afterEach(() => jest.restoreAllMocks());

describe('loadChecklist', () => {
  it('reads the log itself, so a mow saved just before Start counts with its checks', async () => {
    mowRepository.listMows.mockResolvedValue([
      // Saved a moment ago, blade sharpened before it: the count restarts here.
      { startedAt: day(0), durationSeconds: HOUR, checks: ['sharpen_blade'] },
      { startedAt: day(1), durationSeconds: 30 * HOUR },
    ]);
    const items = await loadChecklist({ now: NOW, hocInches: 3, max: 3 });
    expect(mowRepository.listMows).toHaveBeenCalledTimes(1);
    expect(items.map((i) => i.id)).toEqual([]);
  });

  it('uses the Garage for the oil rule', async () => {
    mowRepository.listMows.mockResolvedValue([{ startedAt: day(1), durationSeconds: 50 * HOUR }]);
    const items = await loadChecklist({ now: NOW, hocInches: 3, max: 3 });
    expect(items.map((i) => i.id)).toEqual(['sharpen_blade', 'change_oil']);
  });

  it('a failed read keeps only the rules that need it quiet, and never throws', async () => {
    mowRepository.listMows.mockRejectedValue(new Error('disk'));
    propertyRepository.getOrCreateDefault.mockRejectedValue(new Error('disk'));
    equipmentRepository.list.mockRejectedValue(new Error('disk'));
    loadGrowthCache.mockRejectedValue(new Error('disk'));
    await expect(loadChecklist({ now: NOW, hocInches: 3, max: 3 })).resolves.toEqual([]);
  });
});
