import type { JobRecord } from '../mow/job';
import type { ReminderService } from './ReminderService';
import { reminderFireAt } from './window';

/** The notification copy (spec section 3), with the zone as saved. */
export function reminderContent(zone: string): { title: string; body: string } {
  return {
    title: 'Pre-emergent window is open',
    body: `Zone ${zone} soil usually nears 55F in the next few weeks. Get it down before crabgrass sprouts.`,
  };
}

/**
 * Brings the one scheduled reminder in line with the zone, the permission, and
 * the log: scheduled for the next open date when allowed, removed otherwise.
 * Run on Home focus, after the zone is saved, and after the prompt is answered,
 * so a zone change or a new opener reschedules it. Never prompts. Failures are
 * dev-logged and never thrown: a missed reschedule must not break a screen.
 */
export async function syncReminder(
  service: ReminderService,
  zone: string | undefined,
  sessions: (JobRecord & { id?: string; startedAt: number })[],
  now: number,
): Promise<number | null> {
  try {
    const fireAt =
      zone !== undefined && (await service.getPermission()) === 'granted'
        ? reminderFireAt(zone, sessions, now)
        : null;
    if (fireAt === null || zone === undefined) {
      await service.cancel();
      return null;
    }
    await service.schedule(fireAt, reminderContent(zone));
    return fireAt;
  } catch (e) {
    if (__DEV__) console.warn(`[reminder] sync failed: ${String(e)}`);
    return null;
  }
}
