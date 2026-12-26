import { Alert } from 'react-native';
import { Camera } from 'expo-camera';
import { File } from 'expo-file-system';
import { mowRepository } from '../mow/asyncStorageRepositories';
import {
  chooseReferencePhoto,
  type CameraSlot,
  type ReferenceContext,
  type ReferencePhoto,
} from './referencePhoto';

/**
 * `takeLawnPhoto` opens Klippa's own camera (D-124) and resolves to the
 * captured temp URI, or undefined when the user closes it or the camera cannot
 * be used: exactly what `pickImage('camera')` returned, so its callers, the
 * Before photo staging, and the PhotoStore re-encode (D-057) are unchanged.
 *
 * The camera screen is a modal mounted once by `LawnCameraHost` in App.tsx;
 * this module hands it one request at a time and waits for its answer.
 */

export interface CameraRequest {
  /** Distinct per request, so each one opens a fresh camera. */
  id: number;
  slot: CameraSlot;
  reference: ReferencePhoto | null;
  resolve: (uri: string | undefined) => void;
}

type Listener = (request: CameraRequest | null) => void;

let listener: Listener | null = null;
let pending: CameraRequest | null = null;
// True while a request checks permission and finds its reference, before it opens.
let opening = false;
let nextId = 1;

function devWarn(message: string): void {
  if (__DEV__) console.warn(`[camera] ${message}`);
}

/** The host registers here. Returns the unsubscribe. */
export function subscribeCameraRequests(next: Listener): () => void {
  listener = next;
  next(pending);
  return () => {
    if (listener !== next) return;
    listener = null;
    // The host is gone: answer an open request so the caller is not left waiting
    // and the next Take photo is not refused.
    if (pending) finishCameraRequest(undefined);
  };
}

/** The host answers the open request (a URI, or undefined for closed). */
export function finishCameraRequest(uri: string | undefined): void {
  const request = pending;
  pending = null;
  listener?.(null);
  request?.resolve(uri);
}

function fileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

/** The ghost for this shot: from the stored sessions, or none when they cannot be read. */
export async function findReferencePhoto(
  slot: CameraSlot,
  context: ReferenceContext,
): Promise<ReferencePhoto | null> {
  let sessions: Awaited<ReturnType<typeof mowRepository.listMows>> = [];
  try {
    sessions = await mowRepository.listMows();
  } catch (e) {
    devWarn(`could not read sessions for the reference photo: ${String(e)}`);
  }
  return chooseReferencePhoto(sessions, slot, context, (uri) => {
    const ok = fileExists(uri);
    if (!ok) devWarn('skipped a reference photo whose file is missing');
    return ok;
  });
}

export async function takeLawnPhoto(
  slot: CameraSlot,
  context: ReferenceContext = {},
): Promise<string | undefined> {
  if (opening || pending) return undefined; // one camera at a time
  opening = true;
  let reference: ReferencePhoto | null;
  try {
    const permission = await Camera.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera access needed', 'Enable access in Settings to add a photo.');
      return undefined;
    }
    if (!listener) {
      devWarn('no camera host is mounted');
      Alert.alert('Camera unavailable', 'Choose a photo from your library instead.');
      return undefined;
    }
    reference = await findReferencePhoto(slot, context);
  } finally {
    opening = false;
  }
  if (!listener) {
    // The host went away while the reference was being found.
    devWarn('the camera host unmounted before the camera opened');
    Alert.alert('Camera unavailable', 'Choose a photo from your library instead.');
    return undefined;
  }
  const open = listener;
  return new Promise<string | undefined>((resolve) => {
    pending = { id: nextId++, slot, reference, resolve };
    open(pending);
  });
}
