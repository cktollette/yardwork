import type { Mow } from '../mow/models';
import type { MowRepository } from '../mow/repositories';
import { MIN_WINDOW_MS, type ActivityService } from './ActivityService';

/**
 * Late activity backfill. Steps and distance from an Apple Watch or another
 * wearable often reach Health hours after the mow, long after the save-time
 * capture (save, +2 min, +5 min) has given up, and a killed app drops those
 * retries too. So when the app opens or comes back to the foreground, the
 * recent mows that still have no activity are read again and filled in.
 *
 * - Only mows that ended between BACKFILL_SETTLE_MS and BACKFILL_LOOKBACK_MS
 *   ago, at least MIN_WINDOW_MS long (the same gate as capture), newest
 *   first, at most BACKFILL_MAX_MOWS per run.
 * - Never shows the Health permission sheet (`askPermission: false`): a user
 *   who was never asked, or a simulator, is skipped.
 * - Never replaces activity a mow already has (attachActivityIfMissing).
 * - Never throws. Each mow is read on its own, so one failure skips one mow.
 * - Persists nothing: a mow that never gets data is simply asked about again
 *   on later opens until it ages out of the lookback.
 */

export const BACKFILL_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * A mow that ended less than this long ago is left alone: the save-time
 * capture is still on it, and a watch that has synced only part of the
 * session would lock in an undercount (activity is never replaced).
 */
export const BACKFILL_SETTLE_MS = 30 * 60 * 1000;
export const BACKFILL_MAX_MOWS = 10;
/** Foreground returns closer together than this do not run it again. */
export const BACKFILL_MIN_INTERVAL_MS = 15 * 60 * 1000;

type Deps = { repository: MowRepository; service: ActivityService };

function warn(message: string): void {
  if (__DEV__) console.warn(`[activity-backfill] ${message}`);
}

/** The mows worth asking Health about again, newest end first. Pure. */
export function backfillCandidates(mows: readonly Mow[], now: number): Mow[] {
  return mows
    .filter(
      (m) =>
        m != null &&
        m.activity == null &&
        Number.isFinite(m.startedAt) &&
        Number.isFinite(m.endedAt) &&
        now - m.endedAt >= BACKFILL_SETTLE_MS &&
        now - m.endedAt <= BACKFILL_LOOKBACK_MS &&
        m.endedAt - m.startedAt >= MIN_WINDOW_MS,
    )
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, BACKFILL_MAX_MOWS);
}

/** One backfill pass. Resolves how many mows got activity; never rejects. */
export async function backfillMissingActivity(deps: Deps, now = Date.now()): Promise<number> {
  let attached = 0;
  try {
    const candidates = backfillCandidates(await deps.repository.listMows(), now);
    for (const mow of candidates) {
      try {
        const activity = await deps.service.getActivityForWindow(mow.startedAt, mow.endedAt, {
          askPermission: false,
        });
        if (activity && (await deps.repository.attachActivityIfMissing(mow.id, activity))) {
          attached += 1;
        }
      } catch (error) {
        warn(`one mow threw, skipping it: ${String(error)}`);
      }
    }
    if (candidates.length > 0) warn(`${attached} of ${candidates.length} mows filled in`);
  } catch (error) {
    warn(`could not read the mow log, skipping this pass: ${String(error)}`);
  }
  return attached;
}

/**
 * Runs a pass unless one is running or one started under
 * BACKFILL_MIN_INTERVAL_MS ago. Resolves the pass's count, or 0 when skipped.
 * (If the clock is set back, passes wait until it passes the last start plus
 * the interval; acceptable for a best-effort fill-in.)
 */
export function createBackfillRunner(deps: Deps, clock: () => number = Date.now) {
  let running = false;
  let lastStart = -Infinity;
  return async function run(): Promise<number> {
    const now = clock();
    if (running || now - lastStart < BACKFILL_MIN_INTERVAL_MS) return 0;
    running = true;
    lastStart = now;
    try {
      return await backfillMissingActivity(deps, now);
    } finally {
      running = false;
    }
  };
}
