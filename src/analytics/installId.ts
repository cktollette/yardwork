import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The random per-install ID that lets events from one install be counted
 * together. It is the ONLY identifier analytics uses: not a name, an email, an
 * Apple ID, the vendor identifier, or the advertising identifier. It lives in
 * app storage, so deleting the app deletes it and a reinstall makes a new one,
 * as the privacy policy says.
 *
 * Stored in a `{ v, id }` envelope like every other persisted key. A missing,
 * unreadable, or malformed value is replaced with a fresh ID; if storage is
 * unavailable the ID lasts for this launch only. Never throws.
 */
export const INSTALL_ID_KEY = '@yardwork/analytics/install-id';
export const CURRENT_INSTALL_ID_VERSION = 1;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function devLog(message: string): void {
  if (__DEV__) console.warn(`[analytics] ${message}`);
}

/** A random version 4 UUID. Not a secret, so Math.random is enough. */
export function randomUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function parse(raw: string | null): string | null {
  if (raw == null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { v, id } = parsed as { v?: unknown; id?: unknown };
    return v === CURRENT_INSTALL_ID_VERSION && typeof id === 'string' && UUID.test(id) ? id : null;
  } catch {
    return null;
  }
}

let cached: Promise<string> | null = null;
/** Bumped by deleteInstallId, so a create already running cannot write an ID back. */
let generation = 0;

async function loadOrCreate(): Promise<string> {
  const started = generation;
  try {
    const raw = await AsyncStorage.getItem(INSTALL_ID_KEY);
    const existing = parse(raw);
    if (existing) return existing;
    if (raw != null) devLog('stored install id was malformed, replacing it');
  } catch (e) {
    devLog(`install id read failed: ${String(e)}`);
  }
  const id = randomUuid();
  if (generation !== started) return id; // deleted meanwhile: never store it
  try {
    await AsyncStorage.setItem(
      INSTALL_ID_KEY,
      JSON.stringify({ v: CURRENT_INSTALL_ID_VERSION, id }),
    );
  } catch (e) {
    devLog(`install id write failed, using it for this launch only: ${String(e)}`);
  }
  // A delete that ran during the write wins: take the ID back off disk.
  if (generation !== started) await AsyncStorage.removeItem(INSTALL_ID_KEY).catch(() => {});
  return id;
}

/** The install ID, created on first use. One read per launch. */
export function getInstallId(): Promise<string> {
  if (!cached) cached = loadOrCreate();
  return cached;
}

/**
 * Forgets the install ID (the usage data switch was turned off): the next one
 * is new and cannot be joined to earlier events. Never throws.
 */
export async function deleteInstallId(): Promise<void> {
  generation += 1;
  cached = null;
  try {
    await AsyncStorage.removeItem(INSTALL_ID_KEY);
  } catch (e) {
    devLog(`install id delete failed: ${String(e)}`);
  }
}

/** Test seam: forget the in-memory copy so the next call reads storage again. */
export function resetInstallIdCacheForTests(): void {
  cached = null;
}
