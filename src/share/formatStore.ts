import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The share card size last picked on the share sheet (D-123), so the sheet
 * opens on it next time. Versioned envelope `{ v: 1, format }`. It is a
 * preference, not data: a missing, malformed, or unreadable value reads as
 * `square` (dev-logged), and a failed write is dev-logged and ignored.
 */

export type ShareFormat = 'square' | 'story';

export const SHARE_FORMAT_KEY = '@yardwork/share-format';
const VERSION = 1;

function devWarn(message: string): void {
  if (__DEV__) console.warn(`[share] ${message}`);
}

export async function readShareFormat(): Promise<ShareFormat> {
  try {
    const raw = await AsyncStorage.getItem(SHARE_FORMAT_KEY);
    if (raw === null) return 'square';
    const parsed: unknown = JSON.parse(raw);
    const format = (parsed as { format?: unknown } | null)?.format;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as { v?: unknown }).v === VERSION &&
      (format === 'square' || format === 'story')
    ) {
      return format;
    }
    devWarn(`dropped a malformed ${SHARE_FORMAT_KEY}`);
    return 'square';
  } catch (e) {
    devWarn(`could not read ${SHARE_FORMAT_KEY}: ${String(e)}`);
    return 'square';
  }
}

export async function writeShareFormat(format: ShareFormat): Promise<void> {
  try {
    await AsyncStorage.setItem(SHARE_FORMAT_KEY, JSON.stringify({ v: VERSION, format }));
  } catch (e) {
    devWarn(`could not write ${SHARE_FORMAT_KEY}: ${String(e)}`);
  }
}
