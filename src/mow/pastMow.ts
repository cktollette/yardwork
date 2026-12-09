import { formatDateField, formatTimeField, parseDateTimeField } from './datetimeField';
import type { DraftMow } from './timer';

/**
 * Logging a session by hand: "Log a past mow" on Home, and an unfinished mow
 * recovered at launch. Both open Save mow with editable date, start time, and
 * duration instead of the timer's read-only summary.
 */

/** Longest session a hand entry accepts: a day. Guards a typo like 4000. */
export const MAX_MANUAL_MINUTES = 24 * 60;

/** Slack for "ends before now": the clock moves while the form is open. */
const FUTURE_SLACK_MS = 60 * 1000;

const FIVE_MINUTES_MS = 5 * 60 * 1000;

/** The form's three fields, as strings, the way the screen holds them. */
export interface ManualWhenFields {
  dateField: string;
  timeField: string;
  minutesField: string;
}

/**
 * The fields the form opens with for a draft. A zero duration (a new past mow,
 * or a recovered mow with no intact segment) leaves the minutes empty so the
 * user must type one: a guessed default would be saved unread.
 */
export function fieldsFromDraft(draft: DraftMow): ManualWhenFields {
  const minutes = Math.round(draft.durationSeconds / 60);
  return {
    dateField: formatDateField(draft.startedAt),
    timeField: formatTimeField(draft.startedAt),
    minutesField: minutes > 0 ? String(minutes) : '',
  };
}

/** The draft "Log a past mow" opens with: today, starting an hour ago on a five-minute mark. */
export function newPastMowDraft(now: number): DraftMow {
  const startedAt = Math.floor((now - 60 * 60 * 1000) / FIVE_MINUTES_MS) * FIVE_MINUTES_MS;
  return { startedAt, endedAt: startedAt, durationSeconds: 0 };
}

export type ManualDraftResult =
  | { ok: true; draft: DraftMow }
  | { ok: false; title: string; message: string };

/**
 * Validate the hand-entered fields and build the draft to save. The session is
 * taken as unpaused: it ends `minutes` after it starts. It must end by now.
 */
export function buildManualDraft(fields: ManualWhenFields, now: number): ManualDraftResult {
  const startedAt = parseDateTimeField(fields.dateField.trim(), fields.timeField.trim());
  if (startedAt === null) {
    return { ok: false, title: 'Check the date', message: 'Pick a date and a start time.' };
  }
  const raw = fields.minutesField.trim();
  const minutes = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > MAX_MANUAL_MINUTES) {
    return {
      ok: false,
      title: 'Check the duration',
      message: `Enter the minutes it took, from 1 to ${MAX_MANUAL_MINUTES}.`,
    };
  }
  const durationSeconds = minutes * 60;
  const endedAt = startedAt + durationSeconds * 1000;
  if (endedAt > now + FUTURE_SLACK_MS) {
    return {
      ok: false,
      title: 'Check the time',
      message: 'A past session has to end before now. Move the start time or the date back.',
    };
  }
  return { ok: true, draft: { startedAt, endedAt, durationSeconds } };
}

/**
 * Weather is the conditions at save time (the endpoint has no history), so a
 * hand-logged session gets it only when it ended within the capture window.
 * A timer session always tries (its own guard covers a slow save).
 */
export function shouldCaptureWeather(
  manual: boolean,
  endedAt: number,
  now: number,
  windowMs: number,
): boolean {
  if (!manual) return true;
  return now - endedAt <= windowMs;
}
