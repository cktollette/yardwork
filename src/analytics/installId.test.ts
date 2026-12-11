import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CURRENT_INSTALL_ID_VERSION,
  deleteInstallId,
  getInstallId,
  INSTALL_ID_KEY,
  randomUuid,
  resetInstallIdCacheForTests,
} from './installId';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

beforeEach(async () => {
  await AsyncStorage.clear();
  resetInstallIdCacheForTests();
  jest.restoreAllMocks();
});

describe('randomUuid', () => {
  it('makes distinct version 4 UUIDs', () => {
    const ids = new Set(Array.from({ length: 200 }, randomUuid));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(UUID_V4);
  });
});

describe('getInstallId', () => {
  it('creates a random id on first use and stores it in a versioned envelope', async () => {
    const id = await getInstallId();
    expect(id).toMatch(UUID_V4);
    const stored = JSON.parse((await AsyncStorage.getItem(INSTALL_ID_KEY)) as string);
    expect(stored).toEqual({ v: CURRENT_INSTALL_ID_VERSION, id });
  });

  it('returns the same id across launches', async () => {
    const first = await getInstallId();
    resetInstallIdCacheForTests();
    expect(await getInstallId()).toBe(first);
  });

  it('reads storage once per launch', async () => {
    const spy = jest.spyOn(AsyncStorage, 'getItem');
    spy.mockClear();
    const [a, b] = await Promise.all([getInstallId(), getInstallId()]);
    expect(a).toBe(b);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['unparseable', '{not json'],
    ['a bare string', JSON.stringify('3f2b')],
    ['a wrong version', JSON.stringify({ v: 99, id: '11111111-1111-4111-8111-111111111111' })],
    ['a non-uuid id', JSON.stringify({ v: 1, id: 'kent@example.com' })],
    ['null', 'null'],
  ])('replaces %s with a fresh id', async (_label, raw) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await AsyncStorage.setItem(INSTALL_ID_KEY, raw);
    const id = await getInstallId();
    expect(id).toMatch(UUID_V4);
    expect(JSON.parse((await AsyncStorage.getItem(INSTALL_ID_KEY)) as string).id).toBe(id);
    expect(warn).toHaveBeenCalled();
  });

  it('still returns an id when storage fails, without throwing', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
    await expect(getInstallId()).resolves.toMatch(UUID_V4);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

describe('deleteInstallId (the usage data switch)', () => {
  it('removes the stored ID, and the next one is new', async () => {
    const first = await getInstallId();
    await deleteInstallId();
    expect(await AsyncStorage.getItem(INSTALL_ID_KEY)).toBeNull();
    expect(await getInstallId()).not.toBe(first);
  });

  it('a create already running when the ID is deleted never leaves it on disk', async () => {
    const realSet = AsyncStorage.setItem;
    let release!: () => void;
    jest.spyOn(AsyncStorage, 'getItem').mockResolvedValueOnce(null);
    jest.spyOn(AsyncStorage, 'setItem').mockImplementationOnce(
      (key: string, value: string) =>
        new Promise<void>((resolve) => {
          release = () => void realSet(key, value).then(resolve);
        }),
    );
    const pending = getInstallId();
    await Promise.resolve();
    await Promise.resolve();
    await deleteInstallId();
    release();
    await pending;
    expect(await AsyncStorage.getItem(INSTALL_ID_KEY)).toBeNull();
  });
});
