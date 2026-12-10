import AsyncStorage from '@react-native-async-storage/async-storage';
import { REMINDER_ASKED_KEY, readAskedYear, writeAskedYear } from './askedStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('the asked-year flag', () => {
  it('round-trips in a versioned envelope', async () => {
    expect(await readAskedYear()).toBeNull();
    await writeAskedYear(2027);
    expect(JSON.parse((await AsyncStorage.getItem(REMINDER_ASKED_KEY))!)).toEqual({
      v: 1,
      askedYear: 2027,
    });
    expect(await readAskedYear()).toBe(2027);
  });

  it('a malformed value reads as never asked', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    for (const raw of ['nope', '{"v":2,"askedYear":2027}', '{"v":1,"askedYear":"2027"}', 'null']) {
      await AsyncStorage.setItem(REMINDER_ASKED_KEY, raw);
      expect(await readAskedYear()).toBeNull();
    }
    warn.mockRestore();
  });
});
