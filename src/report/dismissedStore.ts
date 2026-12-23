import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The month whose Yard Report card the user dismissed on Home (D-120), so the
 * card never returns for that month. Versioned envelope `{ v: 1, month }`
 * holding one `YYYY-MM` key. A malformed or unreadable value reads as nothing
 * dismissed (dev-logged); a failed write is dev-logged and thrown so the card
 * can say so.
 */

export const REPORT_DISMISSED_KEY = '@yardwork/yard-report-dismissed';
const VERSION = 1;
const MONTH_KEY = /^\d{4}-\d{2}$/;

function devWarn(message: string): void {
  if (__DEV__) console.warn(`[report] ${message}`);
}

export async function readDismissedMonth(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(REPORT_DISMISSED_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    const month = (parsed as { month?: unknown } | null)?.month;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as { v?: unknown }).v === VERSION &&
      typeof month === 'string' &&
      MONTH_KEY.test(month)
    ) {
      return month;
    }
    devWarn(`dropped a malformed ${REPORT_DISMISSED_KEY}`);
    return null;
  } catch (e) {
    devWarn(`could not read ${REPORT_DISMISSED_KEY}: ${String(e)}`);
    return null;
  }
}

export async function writeDismissedMonth(month: string): Promise<void> {
  try {
    await AsyncStorage.setItem(REPORT_DISMISSED_KEY, JSON.stringify({ v: VERSION, month }));
  } catch (e) {
    devWarn(`could not write ${REPORT_DISMISSED_KEY}: ${String(e)}`);
    throw e;
  }
}
