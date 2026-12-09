jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
import AsyncStorage from '@react-native-async-storage/async-storage';
import { equipmentRepository } from '../equipment/asyncStorageRepositories';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import { deriveStats, hasMowInCurrentWeek } from '../stats/deriveStats';
import { isLeafCleanup } from '../mow/job';
import { seedSmokeData, smokeSeedRequested } from './smokeSeed';

const repos = {
  mows: mowRepository,
  properties: propertyRepository,
  equipment: equipmentRepository,
};
// A Wednesday afternoon.
const NOW = new Date(2026, 11, 9, 15, 0, 0).getTime();

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('smokeSeedRequested', () => {
  it('only in a development bundle with the flag set to 1', () => {
    expect(smokeSeedRequested(true, '1')).toBe(true);
    expect(smokeSeedRequested(false, '1')).toBe(false);
    expect(smokeSeedRequested(true, undefined)).toBe(false);
    expect(smokeSeedRequested(true, 'true')).toBe(false);
  });
});

describe('seedSmokeData', () => {
  it('writes a two-zone lawn, a garage, and a log through the repositories', async () => {
    expect(await seedSmokeData(repos, NOW)).toBe(true);

    const property = await propertyRepository.getOrCreateDefault();
    expect(property.zones.map((z) => z.name)).toEqual(['Front', 'Back']);
    expect(property.zones.every((z) => z.areaSqFt > 0)).toBe(true);

    const garage = await equipmentRepository.list();
    expect(garage.map((e) => e.type).sort()).toEqual(['blower', 'mower', 'trimmer']);

    const log = await mowRepository.listMows();
    expect(log).toHaveLength(11);
    expect(log.filter(isLeafCleanup)).toHaveLength(1);
    expect(log.filter(isLeafCleanup)[0].clippingBags).toBe(4);
    // Every mow carries weather and activity, as a captured mow would.
    for (const m of log.filter((x) => !isLeafCleanup(x))) {
      expect(m.weather?.tempF).toEqual(expect.any(Number));
      expect(m.activity?.distanceMi).toEqual(expect.any(Number));
    }
    // Nothing is in the future, and the screens get a live streak to show.
    expect(log.every((m) => m.endedAt <= NOW)).toBe(true);
    const stats = deriveStats(log, { now: NOW });
    expect(stats.currentStreakWeeks).toBeGreaterThanOrEqual(2);
    expect(stats.mostUsedTool?.type).toBe('mower');
  });

  it('never writes a session in the future, even on a Saturday morning', async () => {
    const saturday = new Date(2026, 11, 12, 8, 0, 0).getTime();
    await seedSmokeData(repos, saturday);
    const log = await mowRepository.listMows();
    expect(log.every((m) => m.endedAt <= saturday)).toBe(true);
  });

  it('puts a session in the current week even just after Monday 00:00 UTC', async () => {
    const earlyMonday = Date.UTC(2026, 11, 14, 0, 40);
    await seedSmokeData(repos, earlyMonday);
    const log = await mowRepository.listMows();
    expect(log.every((m) => m.endedAt <= earlyMonday)).toBe(true);
    expect(deriveStats(log, { now: earlyMonday }).currentStreakWeeks).toBeGreaterThanOrEqual(1);
    expect(hasMowInCurrentWeek(log, earlyMonday)).toBe(true);
  });

  it('leaves a log that already has a session alone', async () => {
    await seedSmokeData(repos, NOW);
    const before = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    expect(await seedSmokeData(repos, NOW)).toBe(false);
    expect(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys())).toEqual(before);
  });
});
