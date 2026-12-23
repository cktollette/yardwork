import type { ReminderService } from '../reminder/ReminderService';
import { REMINDER_HOUR } from '../reminder/window';
import { monthOf, mowsInMonth, REPORT_MIN_MOWS, type ReportSession } from './yardReport';

/** The notification copy (spec section 6). No numbers: a later mow would make them stale. */
export function reportContent(monthLabel: string): {
  title: string;
  body: string;
} {
  return {
    title: `Your ${monthLabel} yard report`,
    body: `See how ${monthLabel} stacked up: mows, gaps, and height of cut.`,
  };
}

/** 9:00 local on the 1st of the month after `now`'s. */
export function reportFireAt(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth() + 1, 1, REMINDER_HOUR, 0, 0, 0).getTime();
}

/**
 * Brings the one Yard Report notification in line with this month's log:
 * scheduled for the 1st of next month once this month has 2 mows and
 * notifications are granted, removed otherwise. Run on Home focus and after a
 * mow is saved, edited, or deleted. Never prompts. Failures are dev-logged and
 * never thrown.
 */
export async function syncReport(
  service: ReminderService,
  sessions: readonly ReportSession[],
  now: number,
): Promise<number | null> {
  try {
    // On the 1st before 9:00, last month's notification is still to come
    // today: keep it rather than judge the new, empty month.
    const current = monthOf(now);
    const previous = monthOf(current.start - 1);
    const dueToday = reportFireAt(previous.start);
    const month = now < dueToday ? previous : current;
    const qualifies = mowsInMonth(sessions, month).length >= REPORT_MIN_MOWS;
    if (!qualifies || (await service.getPermission()) !== 'granted') {
      await service.cancelReport();
      return null;
    }
    const at = reportFireAt(month.start);
    await service.scheduleReport(at, reportContent(month.label));
    return at;
  } catch (e) {
    if (__DEV__) console.warn(`[report] sync failed: ${String(e)}`);
    return null;
  }
}
