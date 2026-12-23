import { mowRepository } from '../mow/asyncStorageRepositories';
import { reminderService } from '../reminder';
import { syncReport } from './syncReport';

/**
 * Re-reads the log and brings the Yard Report notification in line with it:
 * run after a mow is saved, edited, or deleted (yard-report.md section 6), so
 * the second mow of a month schedules it and a delete under 2 removes it.
 * Fire-and-forget: never throws, never blocks a save.
 */
export async function syncReportFromLog(): Promise<void> {
  try {
    await syncReport(reminderService, await mowRepository.listMows(), Date.now());
  } catch (e) {
    if (__DEV__) console.warn(`[report] could not read the log to sync: ${String(e)}`);
  }
}
