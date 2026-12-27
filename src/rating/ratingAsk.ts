import AsyncStorage from '@react-native-async-storage/async-storage';
import type { JobRecord } from '../mow/job';
import { sessionJob } from '../mow/job';
import type { RatingService } from './RatingService';

/**
 * The rating ask (item 24): Apple's own prompt, once, on Mow saved after the
 * third saved mow. Never on first launch, after an error, or over the share
 * sheet. Recorded before the request, so it is never asked twice even if the
 * app dies while the prompt is up.
 */

export const RATING_ASKED_KEY = '@yardwork/rating-asked';
const VERSION = 1;
/** Saved mows (not leaf cleanups or pre-emergents) before the ask. */
export const RATING_MIN_MOWS = 3;
/** Let the celebration land before iOS covers it. */
export const RATING_ASK_DELAY_MS = 1500;

function devWarn(message: string): void {
  if (__DEV__) console.warn(`[rating] ${message}`);
}

export function savedMowCount(sessions: JobRecord[]): number {
  return sessions.filter((s) => sessionJob(s) === 'mow').length;
}

export function shouldAskForRating(args: { mowCount: number; asked: boolean }): boolean {
  return !args.asked && args.mowCount >= RATING_MIN_MOWS;
}

/**
 * Whether the ask already happened. Any present value counts (a malformed one
 * is dev-logged), and a failed read counts as asked: never risk a second ask.
 */
export async function readRatingAsked(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(RATING_ASKED_KEY);
    if (raw === null) return false;
    try {
      const parsed = JSON.parse(raw) as { v?: unknown; askedAt?: unknown } | null;
      if (parsed?.v !== VERSION || typeof parsed.askedAt !== 'number') {
        devWarn(`kept a malformed ${RATING_ASKED_KEY} as asked`);
      }
    } catch {
      devWarn(`kept an unparseable ${RATING_ASKED_KEY} as asked`);
    }
    return true;
  } catch (e) {
    devWarn(`could not read ${RATING_ASKED_KEY}, not asking: ${String(e)}`);
    return true;
  }
}

/** Record the ask. Throws on failure, so the caller does not ask unrecorded. */
export async function markRatingAsked(now: number): Promise<void> {
  await AsyncStorage.setItem(RATING_ASKED_KEY, JSON.stringify({ v: VERSION, askedAt: now }));
}

/**
 * Record, then ask. Skipped when the prompt is unavailable or `canProceed`
 * turns false before the record (it stays due), or the record cannot be written. Never throws: a failure is dev-logged.
 */
export async function askForRating(
  service: RatingService,
  now: number,
  canProceed: () => boolean = () => true,
): Promise<boolean> {
  try {
    if (!(await service.isAvailable())) return false;
    // Checked again after each await: a tap in between (Share, Done) wins.
    if (!canProceed()) return false;
    await markRatingAsked(now);
    if (!canProceed()) return false;
    await service.request();
    return true;
  } catch (e) {
    devWarn(`ask failed: ${String(e)}`);
    return false;
  }
}
