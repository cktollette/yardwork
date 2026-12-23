import AsyncStorage from '@react-native-async-storage/async-storage';
import { readDismissedMonth, REPORT_DISMISSED_KEY, writeDismissedMonth } from './dismissedStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('Yard Report dismissed month', () => {
  it('reads null when nothing is stored, and round-trips a month key in an envelope', async () => {
    await expect(readDismissedMonth()).resolves.toBeNull();
    await writeDismissedMonth('2026-11');
    await expect(readDismissedMonth()).resolves.toBe('2026-11');
    expect(JSON.parse((await AsyncStorage.getItem(REPORT_DISMISSED_KEY))!)).toEqual({
      v: 1,
      month: '2026-11',
    });
  });

  it('drops a malformed value or a future version instead of throwing', async () => {
    for (const raw of [
      'not json',
      '{"v":2,"month":"2026-11"}',
      '{"v":1,"month":"Nov"}',
      '{"v":1}',
    ]) {
      await AsyncStorage.setItem(REPORT_DISMISSED_KEY, raw);
      await expect(readDismissedMonth()).resolves.toBeNull();
    }
  });
});
