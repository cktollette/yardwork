import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The year the user last answered the pre-emergent reminder prompt, so Home
 * asks at most once a year. Versioned envelope `{ v: 1, askedYear }`. A
 * malformed or unreadable value reads as never asked (dev-logged); a failed
 * write is dev-logged and means the row may offer once more, which is harmless.
 */

export const REMINDER_ASKED_KEY = '@yardwork/pre-emergent-reminder-asked';
const VERSION = 1;

function devWarn(message: string): void {
  if (__DEV__) console.warn(`[reminder] ${message}`);
}

export async function readAskedYear(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(REMINDER_ASKED_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as { v?: unknown }).v === VERSION &&
      Number.isInteger((parsed as { askedYear?: unknown }).askedYear)
    ) {
      return (parsed as { askedYear: number }).askedYear;
    }
    devWarn(`dropped a malformed ${REMINDER_ASKED_KEY}`);
    return null;
  } catch (e) {
    devWarn(`could not read ${REMINDER_ASKED_KEY}: ${String(e)}`);
    return null;
  }
}

export async function writeAskedYear(year: number): Promise<void> {
  try {
    await AsyncStorage.setItem(REMINDER_ASKED_KEY, JSON.stringify({ v: VERSION, askedYear: year }));
  } catch (e) {
    devWarn(`could not write ${REMINDER_ASKED_KEY}: ${String(e)}`);
  }
}
