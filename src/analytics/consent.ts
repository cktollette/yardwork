import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The usage data switch (D-107): whether this install shares anonymous usage
 * events and crash reports. `{ v: 1, enabled }`; absent means on. An unreadable
 * or malformed value fails closed (off for this launch) and is dev-logged; a tap
 * on the switch writes a fresh value. Turning it off is never itself reported.
 */
export const CONSENT_KEY = '@yardwork/analytics/consent';
export const CURRENT_CONSENT_VERSION = 1;

function devLog(message: string): void {
  if (__DEV__) console.warn(`[analytics] ${message}`);
}

/** Whether sharing is on. Never throws. */
export async function readConsent(): Promise<boolean> {
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(CONSENT_KEY);
  } catch (e) {
    devLog(`consent read failed, off for this launch: ${String(e)}`);
    return false;
  }
  if (raw === null) return true;
  try {
    const parsed: unknown = JSON.parse(raw);
    const { v, enabled } = (parsed ?? {}) as { v?: unknown; enabled?: unknown };
    if (v === CURRENT_CONSENT_VERSION && typeof enabled === 'boolean') return enabled;
  } catch {
    // fall through
  }
  devLog('stored consent was malformed, off for this launch');
  return false;
}

/** Saves the switch. Rejects on failure so the caller can flip it back and say so. */
export async function writeConsent(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(CONSENT_KEY, JSON.stringify({ v: CURRENT_CONSENT_VERSION, enabled }));
}
