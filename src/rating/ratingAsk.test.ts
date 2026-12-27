import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  askForRating,
  RATING_ASKED_KEY,
  readRatingAsked,
  savedMowCount,
  shouldAskForRating,
} from './ratingAsk';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let warn: jest.SpyInstance;
beforeEach(async () => {
  await AsyncStorage.clear();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const service = () => ({
  isAvailable: jest.fn().mockResolvedValue(true),
  request: jest.fn().mockResolvedValue(undefined),
});

describe('rating ask rule (item 24)', () => {
  it('asks from the third saved mow, once', () => {
    expect(shouldAskForRating({ mowCount: 2, asked: false })).toBe(false);
    expect(shouldAskForRating({ mowCount: 3, asked: false })).toBe(true);
    expect(shouldAskForRating({ mowCount: 9, asked: true })).toBe(false);
  });

  it('counts mows only', () => {
    expect(savedMowCount([{}, { job: 'leaf_cleanup' }, { job: 'pre_emergent' }, {}])).toBe(2);
  });
});

describe('rating ask store', () => {
  it('absent reads as not asked; any present value as asked', async () => {
    expect(await readRatingAsked()).toBe(false);
    await AsyncStorage.setItem(RATING_ASKED_KEY, 'junk');
    expect(await readRatingAsked()).toBe(true);
    expect(warn).toHaveBeenCalled();
  });

  it('a failed read counts as asked (dev-logged)', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('io'));
    expect(await readRatingAsked()).toBe(true);
    expect(warn).toHaveBeenCalled();
  });

  it('records in a versioned envelope before requesting', async () => {
    const s = service();
    s.request.mockImplementation(async () => {
      expect(await AsyncStorage.getItem(RATING_ASKED_KEY)).not.toBeNull();
    });
    expect(await askForRating(s, 42)).toBe(true);
    expect(JSON.parse((await AsyncStorage.getItem(RATING_ASKED_KEY))!)).toEqual({
      v: 1,
      askedAt: 42,
    });
    expect(await readRatingAsked()).toBe(true);
  });

  it('a failed record write does not ask; a failed request never throws', async () => {
    const s = service();
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    expect(await askForRating(s, 1)).toBe(false);
    expect(s.request).not.toHaveBeenCalled();
    s.request.mockRejectedValue(new Error('native'));
    await expect(askForRating(s, 1)).resolves.toBe(false);
  });
});
