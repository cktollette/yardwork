import AsyncStorage from '@react-native-async-storage/async-storage';
import { isChecklistId } from '../checklist/checklist';
import type { DraftMow } from './timer';
import { HOC_MAX, HOC_MIN } from './hoc';
import {
  beforeFields,
  buildDraftFromSegments,
  type Segment,
  type TimerChecklistItem,
  type TimerState,
} from './mowSegments';

/**
 * Persistence for an in-progress (possibly paused) mow timer.
 *
 * We persist the whole TimerState — the closed segments plus `runningSince` —
 * because a paused mow has no single "started" instant. Active time is still
 * derived from timestamps (D-011), never stored as an accumulated count, so a
 * crash/force-quit loses nothing: a running timer restores its open interval, a
 * paused timer restores frozen.
 *
 * The blob is VERSIONED (an `{ v, state }` envelope) so the shape can migrate
 * forward safely. Two legacy shapes predate the envelope and both migrate on
 * read:
 *   - v1: a bare `startedAt` number (the pre-pause start/stop build) restores as
 *     a running, single-open-segment timer.
 *   - v2 (unversioned): a bare `{ segments, runningSince }` object (the first
 *     pause/resume build, #50) is accepted as-is and re-wrapped on next write.
 * v3 (D-113) adds three optional Before you mow fields (`beforePhotoUri`,
 * `hocInches`, `beforeSkipped`). Additive: v1 and v2 blobs read as having none,
 * and a malformed one of the three is dropped (dev-logged), never a reason to
 * quarantine the timer itself.
 * v4 (D-117) adds the optional Smart checklists list (`checklist`), additively:
 * older blobs read as not computed yet, and a malformed item is dropped
 * (dev-logged) without touching the rest.
 *
 * A blob that survives parsing but fails structural validation is NEVER dropped
 * silently: it is copied to `UNRECOVERABLE_TIMER_KEY` (and only then removed from
 * the running key) so a launch-time recovery prompt can offer to log it manually.
 * Every failure path is dev-logged; a bad value must not crash startup.
 */
export const RUNNING_TIMER_KEY = '@yardwork/mow-timer/running';

/** Where an unrestorable blob is quarantined for manual recovery (never deleted). */
export const UNRECOVERABLE_TIMER_KEY = '@yardwork/mow-timer/unrecoverable';

/** Current on-disk envelope version. */
export const CURRENT_TIMER_VERSION = 4;

interface TimerEnvelope {
  v: number;
  state: TimerState;
}

/** `__DEV__`-gated diagnostic, matching the per-domain `[tag]` convention (D-056). */
function devLog(message: string): void {
  if (__DEV__) console.warn(`[timer] ${message}`);
}

/** Persist the current timer state under the current envelope version. */
export async function saveTimerState(state: TimerState): Promise<void> {
  const envelope: TimerEnvelope = { v: CURRENT_TIMER_VERSION, state };
  try {
    await AsyncStorage.setItem(RUNNING_TIMER_KEY, JSON.stringify(envelope));
  } catch (e) {
    // A dropped write means a transition won't survive a kill — surface it in dev
    // rather than fail the (fire-and-forget) call and lose the reason.
    devLog(`save failed, timer transition not persisted: ${String(e)}`);
  }
}

/**
 * Load a persisted timer state, or `null` when there is no timer, the value is a
 * degenerate no-timer marker, or it was unrestorable (in which case it has been
 * quarantined). Never throws.
 */
export async function loadTimerState(): Promise<TimerState | null> {
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(RUNNING_TIMER_KEY);
  } catch (e) {
    devLog(`read failed: ${String(e)}`);
    return null;
  }
  if (raw == null || raw.trim() === '') return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    await quarantine(raw, 'unparseable');
    return null;
  }

  // v1 legacy: a bare startedAt number = a running timer with one open interval.
  if (typeof parsed === 'number') {
    // A degenerate number (0/NaN/negative) is "no timer", not corrupt data — keep
    // the old contract and don't quarantine it.
    return Number.isFinite(parsed) && parsed > 0
      ? { segments: [], runningSince: parsed }
      : null;
  }

  // v2 envelope, or the unversioned v2 object — unwrap then validate.
  const candidate = unwrap(parsed);
  if (isValidTimerState(candidate)) return sanitizeTimerState(candidate);

  await quarantine(raw, 'invalid-shape');
  return null;
}

/** Clear the persisted running timer (called on Finalize). */
export async function clearTimerState(): Promise<void> {
  await AsyncStorage.removeItem(RUNNING_TIMER_KEY);
}

/** The quarantined raw blob, if one is awaiting manual recovery. */
export async function loadUnrecoverableRaw(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(UNRECOVERABLE_TIMER_KEY);
  } catch (e) {
    devLog(`unrecoverable read failed: ${String(e)}`);
    return null;
  }
}

/** Clear the quarantine slot (after the user logs it manually or dismisses). */
export async function clearUnrecoverable(): Promise<void> {
  await AsyncStorage.removeItem(UNRECOVERABLE_TIMER_KEY);
}

/**
 * Best-effort salvage of a draft from an unrestorable raw blob, for the recovery
 * prompt. Extracts a start time (and, when any closed segments survived, an
 * active duration + end) so the manual-log flow can be pre-filled. Returns `null`
 * when nothing usable — not even a plausible start timestamp — can be recovered.
 */
export function salvageDraft(raw: string): DraftMow | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed === 'number') {
    return Number.isFinite(parsed) && parsed > 0
      ? { startedAt: parsed, endedAt: parsed, durationSeconds: 0 }
      : null;
  }
  const state = unwrap(parsed);
  if (state === null || typeof state !== 'object') return null;
  const s = state as { segments?: unknown; runningSince?: unknown };

  const validSegments: Segment[] = Array.isArray(s.segments)
    ? s.segments.filter(isValidSegment)
    : [];
  // The Before you mow values ride along into the recovery form when intact.
  const before = beforeFields(sanitizeBeforeFields(state as Record<string, unknown>, false));
  if (validSegments.length > 0) {
    // Reuse the finalize-time collapse (active sum, first start → last end).
    return {
      ...buildDraftFromSegments([...validSegments].sort((a, b) => a.startedAt - b.startedAt)),
      ...before,
    };
  }

  // No usable segments — salvage a lone running-since start, if present.
  const start = s.runningSince;
  return typeof start === 'number' && Number.isFinite(start) && start > 0
    ? { startedAt: start, endedAt: start, durationSeconds: 0, ...before }
    : null;
}

/**
 * The quarantined blob's staged Before photo, if it names one, so a dismissed
 * recovery can release the file (nothing else references it).
 */
export function salvageStagedPhoto(raw: string): string | undefined {
  try {
    const state = unwrap(JSON.parse(raw));
    if (state === null || typeof state !== 'object') return undefined;
    return sanitizeBeforeFields(state as Record<string, unknown>, false).beforePhotoUri;
  } catch {
    return undefined;
  }
}

type BeforeValues = Pick<
  TimerState,
  'beforePhotoUri' | 'hocInches' | 'beforeSkipped' | 'checklist'
>;

const isHoc = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= HOC_MIN && v <= HOC_MAX;

/** One checklist item when well formed (known id, copy, flags), else null. */
function sanitizeChecklistItem(value: unknown): TimerChecklistItem | null {
  if (value === null || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (!isChecklistId(v.id) || typeof v.checked !== 'boolean') return null;
  if (typeof v.title !== 'string' || !v.title || typeof v.reason !== 'string') return null;
  if (v.hocTo !== undefined && !isHoc(v.hocTo)) return null;
  if (v.hocFrom !== undefined && v.hocFrom !== null && !isHoc(v.hocFrom)) return null;
  return {
    id: v.id,
    checked: v.checked,
    title: v.title,
    reason: v.reason,
    ...(v.hocTo !== undefined ? { hocTo: v.hocTo as number } : {}),
    ...(v.hocFrom !== undefined ? { hocFrom: v.hocFrom as number | null } : {}),
  };
}

/** The stored list with malformed and repeated items dropped, or undefined. */
function sanitizeChecklist(value: unknown, log: boolean): TimerChecklistItem[] | undefined {
  if (!Array.isArray(value)) {
    if (log) devLog('dropped a malformed checklist');
    return undefined;
  }
  const out: TimerChecklistItem[] = [];
  for (const raw of value) {
    const item = sanitizeChecklistItem(raw);
    if (!item) {
      if (log) devLog('dropped a malformed checklist item');
    } else if (out.some((i) => i.id === item.id)) {
      if (log) devLog('dropped a duplicate checklist item');
    } else {
      out.push(item);
    }
  }
  return out;
}

/**
 * Keep each Before you mow field only when it is well formed: a non-empty
 * `file:` URI, a finite height of cut in the stepper's range (or null for
 * cleared), a boolean. A bad
 * one is dropped (and dev-logged when `log`), the rest of the state is kept.
 */
function sanitizeBeforeFields(s: Record<string, unknown>, log: boolean): BeforeValues {
  const out: BeforeValues = {};
  const { beforePhotoUri, hocInches, beforeSkipped, checklist } = s;
  if (beforePhotoUri !== undefined) {
    if (typeof beforePhotoUri === 'string' && beforePhotoUri.startsWith('file:')) {
      out.beforePhotoUri = beforePhotoUri;
    } else if (log) devLog('dropped a malformed beforePhotoUri');
  }
  if (hocInches !== undefined) {
    if (hocInches === null) {
      out.hocInches = null; // cleared on the card
    } else if (isHoc(hocInches)) {
      out.hocInches = hocInches;
    } else if (log) devLog('dropped a malformed hocInches');
  }
  if (beforeSkipped !== undefined) {
    if (typeof beforeSkipped === 'boolean') out.beforeSkipped = beforeSkipped;
    else if (log) devLog('dropped a malformed beforeSkipped');
  }
  if (checklist !== undefined) {
    const items = sanitizeChecklist(checklist, log);
    if (items) out.checklist = items;
  }
  return out;
}

/** A valid timer state with only the fields the app knows, each well formed. */
function sanitizeTimerState(state: TimerState): TimerState {
  return {
    segments: state.segments.map((seg) => ({ startedAt: seg.startedAt, endedAt: seg.endedAt })),
    runningSince: state.runningSince,
    ...sanitizeBeforeFields(state as unknown as Record<string, unknown>, true),
  };
}

/**
 * Move an unrestorable blob to the quarantine slot. Copies FIRST and only removes
 * the running key once the copy is safely stored, so a failure here can never
 * destroy the blob (the never-delete invariant).
 */
async function quarantine(raw: string, reason: string): Promise<void> {
  try {
    await AsyncStorage.setItem(UNRECOVERABLE_TIMER_KEY, raw);
    await AsyncStorage.removeItem(RUNNING_TIMER_KEY);
    devLog(`quarantined unrestorable timer (${reason}); left for manual recovery`);
  } catch (e) {
    devLog(`quarantine failed, blob left in place (${reason}): ${String(e)}`);
  }
}

/** Unwrap a `{ v, state }` envelope; a bare object is treated as its own state. */
function unwrap(parsed: unknown): unknown {
  return parsed !== null && typeof parsed === 'object' && 'v' in (parsed as object)
    ? (parsed as { state?: unknown }).state
    : parsed;
}

function isValidSegment(seg: unknown): seg is Segment {
  if (seg == null || typeof seg !== 'object') return false;
  const p = seg as Partial<Segment>;
  return (
    typeof p.startedAt === 'number' &&
    Number.isFinite(p.startedAt) &&
    typeof p.endedAt === 'number' &&
    Number.isFinite(p.endedAt)
  );
}

/** Structural validation — a bad shape reads as "no timer" (and is quarantined). */
function isValidTimerState(value: unknown): value is TimerState {
  if (value == null || typeof value !== 'object') return false;
  const s = value as { segments?: unknown; runningSince?: unknown };
  if (!Array.isArray(s.segments)) return false;
  const runningOk =
    s.runningSince === null ||
    (typeof s.runningSince === 'number' && Number.isFinite(s.runningSince));
  if (!runningOk) return false;
  return s.segments.every(isValidSegment);
}
