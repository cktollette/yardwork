import AsyncStorage from '@react-native-async-storage/async-storage';
import { PATTERN_PLAN_KEY, readPatternPlan, writePatternPlan } from './planStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('the pattern plan key', () => {
  it('round-trips in a versioned envelope, keeping only the two fields', async () => {
    expect(await readPatternPlan()).toBeNull();
    await writePatternPlan({ kind: 'checkerboard', heading: 45, extra: 1 } as never);
    expect(JSON.parse((await AsyncStorage.getItem(PATTERN_PLAN_KEY))!)).toEqual({
      version: 1,
      plan: { kind: 'checkerboard', heading: 45 },
    });
    expect(await readPatternPlan()).toEqual({ kind: 'checkerboard', heading: 45 });
  });

  it('drops a malformed value to no plan, and says so in dev', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    for (const raw of [
      'nope',
      'null',
      '{"version":2,"plan":{"kind":"stripes","heading":0}}',
      '{"version":1,"plan":{"kind":"plaid","heading":0}}',
      '{"version":1,"plan":{"kind":"stripes","heading":10}}',
      '{"version":1}',
    ]) {
      await AsyncStorage.setItem(PATTERN_PLAN_KEY, raw);
      expect(await readPatternPlan()).toBeNull();
    }
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('a failed write throws, so the planner can say so', async () => {
    const spy = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
    await expect(writePatternPlan({ kind: 'stripes', heading: 0 })).rejects.toThrow('disk');
    spy.mockRestore();
  });
});
