import AsyncStorage from '@react-native-async-storage/async-storage';
import { readShareFormat, SHARE_FORMAT_KEY, writeShareFormat } from './formatStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.restoreAllMocks();
});

describe('share card size preference (D-123)', () => {
  it('reads square when nothing is stored, and round-trips story in an envelope', async () => {
    await expect(readShareFormat()).resolves.toBe('square');
    await writeShareFormat('story');
    await expect(readShareFormat()).resolves.toBe('story');
    expect(JSON.parse((await AsyncStorage.getItem(SHARE_FORMAT_KEY))!)).toEqual({
      v: 1,
      format: 'story',
    });
  });

  it('reads a malformed value, a future version, or a bad size as square', async () => {
    for (const raw of ['not json', 'null', '{"v":2,"format":"story"}', '{"v":1,"format":"wide"}']) {
      await AsyncStorage.setItem(SHARE_FORMAT_KEY, raw);
      await expect(readShareFormat()).resolves.toBe('square');
    }
  });

  it('a failed read is square and a failed write does not throw', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
    await expect(readShareFormat()).resolves.toBe('square');
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
    await expect(writeShareFormat('story')).resolves.toBeUndefined();
  });
});
