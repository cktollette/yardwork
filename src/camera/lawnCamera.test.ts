import { Alert } from 'react-native';
import {
  finishCameraRequest,
  subscribeCameraRequests,
  takeLawnPhoto,
  type CameraRequest,
} from './lawnCamera';

jest.mock('expo-camera', () => ({
  Camera: { requestCameraPermissionsAsync: jest.fn() },
}));
const mockMissing = new Set<string>();
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => ({ exists: !mockMissing.has(uri) })),
}));
jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Camera } = require('expo-camera');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository } = require('../mow/asyncStorageRepositories');

const NOW = Date.now();
const SESSIONS = [
  { id: 'a', startedAt: NOW - 86_400_000, beforePhotoUri: 'a-b', afterPhotoUri: 'a-a' },
];

let seen: (CameraRequest | null)[] = [];
let unsubscribe: (() => void) | null = null;

beforeEach(() => {
  jest.clearAllMocks();
  mockMissing.clear();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  Camera.requestCameraPermissionsAsync.mockResolvedValue({ granted: true });
  mowRepository.listMows.mockResolvedValue(SESSIONS);
  seen = [];
  unsubscribe = subscribeCameraRequests((r) => seen.push(r));
});

afterEach(() => {
  finishCameraRequest(undefined);
  unsubscribe?.();
});

const flush = () => new Promise<void>((r) => setImmediate(() => r()));
const opened = () => seen.filter((r): r is CameraRequest => r !== null).pop();

describe('takeLawnPhoto (D-124)', () => {
  it('opens the camera with the reference photo and resolves to the URI it answers', async () => {
    const result = takeLawnPhoto('before');
    await flush();
    expect(opened()).toMatchObject({ slot: 'before', reference: { uri: 'a-a', source: 'last' } });
    finishCameraRequest('file:///tmp/shot.jpg');
    await expect(result).resolves.toBe('file:///tmp/shot.jpg');
    expect(seen[seen.length - 1]).toBeNull();
  });

  it('an After shot takes this mow\'s Before as its reference', async () => {
    const result = takeLawnPhoto('after', { before: 'this-b' });
    await flush();
    expect(opened()?.reference).toEqual({ uri: 'this-b', source: 'before' });
    finishCameraRequest(undefined);
    await expect(result).resolves.toBeUndefined();
  });

  it('skips a reference whose file is missing; none left gives no ghost', async () => {
    mockMissing.add('a-a');
    mockMissing.add('a-b');
    const result = takeLawnPhoto('before');
    await flush();
    expect(opened()?.reference).toBeNull();
    finishCameraRequest(undefined);
    await result;
  });

  it('an unreadable log opens the camera with no ghost instead of failing', async () => {
    mowRepository.listMows.mockRejectedValue(new Error('disk'));
    const result = takeLawnPhoto('before');
    await flush();
    expect(opened()?.reference).toBeNull();
    finishCameraRequest(undefined);
    await result;
  });

  it('denied permission shows the existing Alert and opens nothing', async () => {
    Camera.requestCameraPermissionsAsync.mockResolvedValue({ granted: false });
    await expect(takeLawnPhoto('before')).resolves.toBeUndefined();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Camera access needed',
      'Enable access in Settings to add a photo.',
    );
    expect(opened()).toBeUndefined();
  });

  it('a second request while one is open resolves undefined and does not replace it', async () => {
    const first = takeLawnPhoto('before');
    await flush();
    await expect(takeLawnPhoto('after')).resolves.toBeUndefined();
    expect(opened()?.slot).toBe('before');
    finishCameraRequest('file:///tmp/one.jpg');
    await expect(first).resolves.toBe('file:///tmp/one.jpg');
  });

  it('with no camera host mounted it says the camera is unavailable', async () => {
    unsubscribe?.();
    unsubscribe = null;
    await expect(takeLawnPhoto('before')).resolves.toBeUndefined();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Camera unavailable',
      'Choose a photo from your library instead.',
    );
  });
});
