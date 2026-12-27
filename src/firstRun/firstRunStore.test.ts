import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearPendingGrassType,
  FIRST_RUN_KEY,
  firstRunRecordExists,
  readFirstRunRecord,
  readPendingGrassType,
  writeFirstRunRecord,
} from './firstRunStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let warn: jest.SpyInstance;
beforeEach(async () => {
  await AsyncStorage.clear();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('first-run record (D-129)', () => {
  it('round-trips in a versioned envelope', async () => {
    expect(await firstRunRecordExists()).toBe(false);
    await writeFirstRunRecord({ finishedAt: 5, outcome: 'skipped' });
    expect(JSON.parse((await AsyncStorage.getItem(FIRST_RUN_KEY))!)).toEqual({
      v: 1,
      finishedAt: 5,
      outcome: 'skipped',
    });
    expect(await firstRunRecordExists()).toBe(true);
    expect(await readFirstRunRecord()).toEqual({ finishedAt: 5, outcome: 'skipped' });
  });

  it('a malformed value reads as null but still counts as present for the gate', async () => {
    await AsyncStorage.setItem(FIRST_RUN_KEY, '{not json');
    expect(await readFirstRunRecord()).toBeNull();
    expect(await firstRunRecordExists()).toBe(true);
    await AsyncStorage.setItem(FIRST_RUN_KEY, JSON.stringify({ v: 1, outcome: 'done' }));
    expect(await readFirstRunRecord()).toBeNull();
    expect(await firstRunRecordExists()).toBe(true);
  });

  it('drops an unknown goal and an empty pending grass type', async () => {
    await AsyncStorage.setItem(
      FIRST_RUN_KEY,
      JSON.stringify({ v: 1, finishedAt: 1, outcome: 'done', goal: 'mulch', pendingGrassType: '' }),
    );
    expect(await readFirstRunRecord()).toEqual({ finishedAt: 1, outcome: 'done' });
  });

  it('existence throws on a storage failure so the gate can block', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('io'));
    await expect(firstRunRecordExists()).rejects.toThrow('io');
  });

  it('a failed write is dev-logged, never thrown', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    await expect(writeFirstRunRecord({ finishedAt: 1, outcome: 'done' })).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it('the pending grass type reads, then clears, keeping the rest', async () => {
    expect(await readPendingGrassType()).toBeUndefined();
    await writeFirstRunRecord({ finishedAt: 1, outcome: 'done', pendingGrassType: 'Zoysia' });
    expect(await readPendingGrassType()).toBe('Zoysia');
    await clearPendingGrassType();
    expect(await readPendingGrassType()).toBeUndefined();
    expect(await readFirstRunRecord()).toEqual({ finishedAt: 1, outcome: 'done' });
  });
});
